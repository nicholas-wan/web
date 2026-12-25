// Runs the relay on this machine (no account, nothing sent out) and tries it, for about a minute.
//   node tools/squash-relay/test.mjs                                     worker.js in plain Node (local.mjs)
//   node tools/squash-relay/test.mjs <path of wrangler/bin/wrangler.js>  the same in wrangler's local mode
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), PORT = 4872, HOME = 'https://nicholaswan.me';
const state = path.join(here, '.wrangler');
fs.rmSync(state, { recursive: true, force: true });
const run = spawn(process.execPath, !process.argv[2] ? [path.join(here, 'local.mjs'), String(PORT), HOME, 'limits'] : [path.resolve(process.argv[2]), 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--var', 'ORIGINS:' + HOME + '', '--show-interactive-dev-session=false'], { cwd: here, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
let out = '', bad = 0;
run.stdout.on('data', d => out += d); run.stderr.on('data', d => out += d);
const nap = ms => new Promise(f => setTimeout(f, ms));
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what, more); };
// Node's own WebSocket cannot set Origin, so the opening is done by hand and frames are small.
function join(query, origin = HOME) {
  return new Promise(done => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/ws?' + query, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': 13, 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), ...origin && { Origin: origin } } });
    req.on('response', r => { r.resume(); done({ status: r.statusCode }); });
    req.on('error', () => done({ status: 0 }));
    req.on('upgrade', (r, socket, head) => {
      const it = { status: 101, got: [], open: true, socket };
      let rest = Buffer.alloc(0);
      const read = d => {
        rest = Buffer.concat([rest, d]);
        while (rest.length > 1) {
          const op = rest[0] & 15, short = rest[1] & 127, at = short === 126 ? 4 : 2, n = short === 126 ? rest.readUInt16BE(2) : short;
          if (rest.length < at + n) return;
          const body = rest.subarray(at, at + n).toString();
          rest = rest.subarray(at + n);
          if (op === 1) it.got.push(JSON.parse(body)); else if (op === 8) { it.open = false; socket.end(); }
        }
      };
      socket.on('data', read); socket.on('close', () => it.open = false); socket.on('error', () => {});
      it.send = m => {
        const data = Buffer.from(typeof m === 'string' ? m : JSON.stringify(m)), mask = crypto.randomBytes(4), n = data.length;
        for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
        socket.write(Buffer.concat([n < 126 ? Buffer.from([0x81, 0x80 | n]) : Buffer.from([0x81, 0xfe, n >> 8, n & 255]), mask, data]));
      };
      it.last = () => it.got.at(-1);
      if (head.length) read(head);
      done(it);
    });
    req.end();
  });
}
try {
  for (let i = 0; i < 60 && (await join('as=guest&room=XXXXXX')).status !== 101; i++) await nap(500);
  ok('another site is refused', (await join('as=host', 'https://example.com')).status === 403);
  ok('no origin is refused', (await join('as=host', '')).status === 403);
  const wrong = await join('as=guest&room=BCDFGH'); await nap(200);
  ok('a wrong code', wrong.last()?.sys === 'none');
  const host = await join('as=host&room=&key='); await nap(300);
  const { code, key } = host.last() || {};
  ok('a host gets a code of four letters', /^[B-Z]{4}$/.test(code) && !!key && host.last().other === false, code);
  const guest = await join('as=guest&room=' + code.toLowerCase()); await nap(200);
  ok('a guest comes in', guest.last()?.sys === 'in' && guest.last().other && !guest.last().key && host.last().sys === 'joined');
  const third = await join('as=guest&room=' + code), thief = await join('as=host&room=' + code + '&key=x'); await nap(200);
  ok('a third player and a false host are refused', third.last()?.sys === 'full' && thief.last()?.sys === 'full');
  const n0 = guest.got.length, times = [];
  for (let i = 0; i < 90; i++) { host.send({ i, at: performance.now() }); await nap(33); }
  guest.send({ keys: [[1, 'j', 1]] }); guest.send('{"ping":1}'); await nap(200);
  const got = guest.got.slice(n0);
  ok('ninety messages arrive in order', got.length === 90 && got.every((m, i) => m.i === i));
  ok('and the other way, without the pings', host.last().keys && host.got.filter(m => m.ping).length === 0);
  guest.socket.destroy(); await nap(400);
  ok('a guest leaves', host.last()?.sys === 'left' && host.last().who === 'guest');
  const back = await join('as=guest&room=' + code); await nap(200);
  ok('and comes back', back.last()?.sys === 'in' && host.last().sys === 'joined');
  host.socket.destroy(); await nap(400);
  ok('a host drops', back.last()?.sys === 'left');
  const again = await join('as=host&room=' + code + '&key=' + key); await nap(300);
  ok('and comes back to the same room', again.last()?.sys === 'in' && again.last().other && back.last().sys === 'joined');
  for (let i = 0; i < 800; i++) back.send({ i });
  // Local mode hands a flood on slowly.
  for (let i = 0; i < 200 && (back.open || again.last()?.sys !== 'left'); i++) await nap(100);
  ok('a flood is cut off', !back.open && again.last()?.sys === 'left');
  const big = await join('as=guest&room=' + code); await nap(200); big.send('x'.repeat(9000)); await nap(400);
  ok('so is a message that is too long', !big.open);
  const last = await join('as=guest&room=' + code); await nap(200);
  again.socket.destroy(); await nap(21500);
  ok('without a host the room closes after 20 s', last.last()?.sys === 'none' && !last.open);
  const gone = await join('as=guest&room=' + code); await nap(200);
  ok('and its code is dead', gone.last()?.sys === 'none');
  let refused = 0; for (let i = 0; i < 12; i++) if ((await join('as=host')).status === 429) refused++;
  ok('opening one match after another is refused', refused > 3, refused + ' of 12');
  refused = 0; for (let i = 0; i < 40; i++) if ((await join('as=guest&room=BCDFGH')).status === 429) refused++;
  ok('so is trying codes', refused > 5, refused + ' of 40');
} catch (e) { bad++; console.log('FAIL', e.stack); }
if (bad) console.log(out.slice(-3000));
console.log(bad ? bad + ' FAILED' : 'all ok');
// wrangler starts workerd as its child: end both, by the id of the one started here.
if (process.platform === 'win32') spawn('taskkill', ['/pid', String(run.pid), '/t', '/f']); else run.kill();
setTimeout(() => { try { fs.rmSync(state, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} process.exit(bad ? 1 : 0); }, 1500);
