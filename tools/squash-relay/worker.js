// The relay for squash for two: passes messages between the two players of a room, and nothing else.
// A Cloudflare Worker with two kinds of Durable Object: one Door that hands out codes and counts the
// open rooms, and one Room per match. No game rules here, nothing about the players is stored.
import { DurableObject } from 'cloudflare:workers';

// Four letters, easy to say and to type (owner, 25 Dec 2026: "hosted game code should be easier to type").
// Six are still let in, for a match made before the change.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', LENGTH = 4, LONGEST = 6;
const LIMITS = {
  rooms: 40,              // open at once
  text: 8192,             // characters in one message
  rate: 90, burst: 180,   // messages a second from one player (the host sends about 30)
  quiet: 20e3,            // silent this long while the other is talking: gone
  grace: 20e3,            // a host that drops may come back this long
  empty: 15 * 60e3,       // a room nobody has joined
  whole: 3 * 3600e3       // any room
};
const text = (status, message) => new Response(message, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), ask = url.searchParams;
    if (url.pathname !== '/ws') return text(404, 'Not found');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return text(426, 'WebSocket only');
    // A page anywhere else may not use this relay.
    if (!env.ORIGINS.split(',').map(o => o.trim()).includes(request.headers.get('Origin'))) return text(403, 'Not from here');
    const as = ask.get('as') === 'host' ? 'host' : 'guest', who = request.headers.get('CF-Connecting-IP') || 'local';
    // Also what stops somebody from trying codes one after another.
    if (!(await env.KNOCKS.limit({ key: who })).success) return text(429, 'Too many tries');
    let code = (ask.get('room') || '').toUpperCase();
    if (!code && as === 'host') {
      if (!(await env.OPENS.limit({ key: who })).success) return text(429, 'Too many matches');
      code = await env.DOOR.get(env.DOOR.idFromName('door')).open();
    }
    if (code && !new RegExp('^[' + LETTERS + ']{' + LENGTH + ',' + LONGEST + '}$').test(code)) code = '';
    // An empty code goes to a room that never exists, so the page still gets a proper answer.
    return env.ROOM.get(env.ROOM.idFromName(code || 'none')).fetch('https://room/?as=' + as + '&room=' + code + '&key=' + encodeURIComponent(ask.get('key') || '') + (ask.get('room') ? '' : '&new=1'), request);
  }
};

// The codes in use, each with the time it lapses.
export class Door extends DurableObject {
  async open(now = Date.now()) {
    const open = await this.ctx.storage.list();
    let n = 0;
    for (const [code, till] of open) if (till < now) await this.ctx.storage.delete(code); else n++;
    if (n >= LIMITS.rooms) return '';
    let code;
    do code = Array.from(crypto.getRandomValues(new Uint32Array(LENGTH)), v => LETTERS[v % LETTERS.length]).join(''); while (open.has(code));
    await this.ctx.storage.put(code, now + LIMITS.whole + LIMITS.grace);
    return code;
  }
  async close(code) { await this.ctx.storage.delete(code); }
}

// One match. Stored: { code, key, made } and `end`, when it is over. The sockets are kept by the
// platform, so the object may sleep while the host waits for somebody.
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.seen = {}; this.had = {}; }
  socket(as) { return this.ctx.getWebSockets(as).find(ws => !ws.deserializeAttachment()?.gone); }
  tell(ws, message) { try { ws?.send(JSON.stringify(message)); } catch {} }
  leave(ws, why) {
    ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true });
    if (why) this.tell(ws, { sys: why });
    try { ws.close(1000, why || 'bye'); } catch {}
  }
  async until(ms) {
    const room = await this.ctx.storage.get('room');
    if (room) await this.ctx.storage.setAlarm(Math.min(Date.now() + ms, room.made + LIMITS.whole));
  }
  async fetch(request) {
    const ask = new URL(request.url).searchParams, as = ask.get('as'), other = as === 'host' ? 'guest' : 'host', code = ask.get('room');
    const [client, ws] = Object.values(new WebSocketPair());
    let room = await this.ctx.storage.get('room');
    if (!room && as === 'host' && ask.get('new') && code) await this.ctx.storage.put('room', room = { code, key: crypto.randomUUID(), made: Date.now() });
    const no = !room ? as === 'host' && ask.get('new') ? 'busy' : 'none' : as === 'host' ? ask.get('key') !== room.key && !ask.get('new') ? 'full' : '' : this.socket('guest') ? 'full' : '';
    if (no) {
      ws.accept();
      ws.send(JSON.stringify({ sys: no }));
      ws.close(1000, no);
      return new Response(null, { status: 101, webSocket: client });
    }
    const old = this.socket(as);
    if (old) this.leave(old);
    this.ctx.acceptWebSocket(ws, [as]);
    ws.serializeAttachment({ as });
    this.seen[as] = Date.now();
    delete this.had[as];
    const there = this.socket(other);
    this.tell(ws, { sys: 'in', code: room.code, key: as === 'host' ? room.key : undefined, other: !!there });
    this.tell(there, { sys: 'joined' });
    await this.until(!this.socket('host') ? LIMITS.grace : !this.socket('guest') ? LIMITS.empty : LIMITS.whole);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, message) {
    const { as, gone } = ws.deserializeAttachment() || {}, now = Date.now(), other = as === 'host' ? 'guest' : 'host';
    if (gone) return;
    const pot = this.had[as] ||= { left: LIMITS.burst, at: now };
    pot.left = Math.min(LIMITS.burst, pot.left + (now - pot.at) / 1000 * LIMITS.rate) - 1;
    pot.at = now;
    if (typeof message !== 'string' || message.length > LIMITS.text || pot.left < 0) return this.gone(ws, as);
    this.seen[as] = now;
    // The page says it is still there every five seconds. That goes no further.
    if (message === '{"ping":1}') return;
    const to = this.socket(other);
    if (!to) return;
    // Its line may have died without a word.
    if (now - (this.seen[other] ||= now) > LIMITS.quiet) return this.gone(to, other);
    try { to.send(message); } catch {}
  }
  webSocketClose(ws) { return this.gone(ws, ws.deserializeAttachment()?.as); }
  webSocketError(ws) { return this.gone(ws, ws.deserializeAttachment()?.as); }
  async gone(ws, as) {
    if (ws.deserializeAttachment()?.gone) return;
    this.leave(ws);
    this.tell(this.socket(as === 'host' ? 'guest' : 'host'), { sys: 'left', who: as });
    await this.until(this.socket('host') ? LIMITS.empty : LIMITS.grace);
  }
  async alarm() {
    const room = await this.ctx.storage.get('room');
    if (!room) return;
    // Nothing is left behind: not the sockets, the code or the key.
    for (const as of ['host', 'guest']) { const ws = this.socket(as); if (ws) this.leave(ws, 'none'); }
    await this.env.DOOR.get(this.env.DOOR.idFromName('door')).close(room.code);
    await this.ctx.storage.deleteAll();
  }
}
