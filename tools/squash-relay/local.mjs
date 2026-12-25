// Runs worker.js in plain Node, for the tests and for playing on one machine: no Cloudflare account, no wrangler.
//   node tools/squash-relay/local.mjs [port=4872] [origins, by commas=http://127.0.0.1:4321] [limits]
// "limits" also applies the per-address limits of wrangler.toml, which tests from one address would trip over.
// Only the few pieces of Cloudflare's runtime that worker.js uses are here, and nothing is kept on disk.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

class Socket {
  constructor() { this.open = true; this.queue = []; }
  accept() {}
  send(text) { if (!this.open) throw new Error('closed'); this.write(frame(Buffer.from(text), 1)); }
  close() { if (this.open) { this.open = false; this.write(frame(Buffer.alloc(0), 8)); this.wire?.end(); } }
  write(data) { this.wire ? this.wire.write(data) : this.queue.push(data); }
  serializeAttachment(value) { this.note = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.note); }
}
function frame(data, op) {
  const n = data.length;
  return Buffer.concat([n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]), data]);
}
class Reply {
  constructor(body, { status = 200, webSocket } = {}) { Object.assign(this, { body, status, webSocket }); }
}
function context(object) {
  const kept = new Map(), sockets = [];
  let timer;
  return { sockets, storage: {
    get: async key => structuredClone(kept.get(key)), put: async (key, value) => { kept.set(key, structuredClone(value)); },
    delete: async key => kept.delete(key), list: async () => new Map(kept), deleteAll: async () => kept.clear(),
    setAlarm: async at => { clearTimeout(timer); timer = setTimeout(() => object().alarm(), Math.max(0, at - Date.now())); }
  }, getWebSockets: tag => sockets.filter(s => s.open && s.tags.includes(tag)), acceptWebSocket(socket, tags) { socket.tags = tags; socket.of = object(); sockets.push(socket); } };
}
function objects(Type, env) {
  const all = new Map();
  return { idFromName: name => name, get(name) {
    if (!all.has(name)) { const ctx = context(() => all.get(name)); all.set(name, new Type(ctx, env)); }
    const it = all.get(name);
    return { fetch: (url, request) => it.fetch({ url, headers: request.headers }), open: () => it.open(), close: code => it.close(code) };
  } };
}
const limiter = (limit, seen = new Map()) => ({ limit: async ({ key }) => {
  const recent = (seen.get(key) || []).filter(at => at > Date.now() - 60e3);
  const success = recent.length < limit;
  if (success) recent.push(Date.now());
  seen.set(key, recent);
  return { success };
} });

export async function start(port = 4872, origins = 'http://127.0.0.1:4321', limits = false) {
  const code = fs.readFileSync(new URL('worker.js', import.meta.url), 'utf8').replace("import { DurableObject } from 'cloudflare:workers';", 'const { DurableObject, Response, WebSocketPair } = globalThis.squashRelay;');
  globalThis.squashRelay = { Response: Reply, DurableObject: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }, WebSocketPair: class { constructor() { this[0] = this[1] = new Socket(); } } };
  const { default: worker, Door, Room } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const toml = fs.readFileSync(new URL('wrangler.toml', import.meta.url), 'utf8'), most = name => limits ? +toml.match(new RegExp('name = "' + name + '"[^\\[]*?limit = (\\d+)'))[1] : Infinity;
  const env = { ORIGINS: origins, OPENS: limiter(most('OPENS')), KNOCKS: limiter(most('KNOCKS')) };
  env.DOOR = objects(Door, env);
  env.ROOM = objects(Room, env);

  const wires = new Set(), server = http.createServer((req, res) => { res.writeHead(426); res.end('WebSocket only'); });
  server.on('upgrade', async (req, wire) => {
    wires.add(wire);
    wire.on('error', () => {});
    wire.on('end', () => wire.end());
    wire.on('close', () => wires.delete(wire));
    const answer = await worker.fetch({ url: 'http://relay' + req.url, headers: new Headers(Object.entries(req.headers)) }, env), socket = answer.webSocket;
    if (!socket) return wire.end('HTTP/1.1 ' + answer.status + ' No\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    wire.setNoDelay(true);
    wire.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '
      + crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    socket.wire = wire;
    for (const data of socket.queue) wire.write(data);
    if (!socket.open) return wire.end();
    let rest = Buffer.alloc(0), chain = Promise.resolve();
    // One event at a time, as in a Durable Object.
    const then = f => { chain = chain.then(f).catch(e => console.error(e)); };
    wire.on('data', chunk => {
      rest = Buffer.concat([rest, chunk]);
      while (rest.length > 5) {
        const op = rest[0] & 15, short = rest[1] & 127, at = short === 126 ? 4 : 2;
        // Browsers send these small messages whole. Anything else is not from the game.
        if (!(rest[0] & 128) || !(rest[1] & 128) || short === 127) return wire.destroy();
        const n = short === 126 ? rest.readUInt16BE(2) : short;
        if (rest.length < at + 4 + n) return;
        const mask = rest.subarray(at, at + 4), data = Buffer.from(rest.subarray(at + 4, at + 4 + n));
        for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
        rest = rest.subarray(at + 4 + n);
        if (op === 8) { socket.close(); return; }
        // Open or not is asked when the message comes, not when its turn does: a last word and the close after it
        // may come in one packet, and a Durable Object hands over the word first.
        if (op === 1 && socket.open) then(() => socket.of.webSocketMessage(socket, data.toString()));
      }
    });
    wire.on('close', () => {
      const { sockets } = socket.of.ctx, i = sockets.indexOf(socket);
      socket.open = false;
      if (i >= 0) sockets.splice(i, 1);
      then(() => socket.of.webSocketClose(socket));
    });
  });
  await new Promise((done, failed) => { server.once('error', failed); server.listen(port, '127.0.0.1', done); });
  return { port: server.address().port, stop: () => new Promise(done => { for (const wire of wires) wire.destroy(); server.close(done); }) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { port } = await start(+process.argv[2] || undefined, process.argv[3], process.argv[4] === 'limits');
  console.log('The relay is at ws://127.0.0.1:' + port);
}
