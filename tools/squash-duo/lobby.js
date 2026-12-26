// Two players: the lobby, the connection and the two ends' clocks. squash.js calls this once, when somebody
// picks Host or Join, or opens a match link. Only `connect` knows about WebSocket.
window.heroPictures.lobby = function (frame) {
  'use strict';
  const { intro, relay, play, exit } = frame;
  // A code is four letters. Six are still taken: the codes of before 25 Dec 2026, and a relay not yet moved on.
  // The box has room for a space or a dash as well.
  const LENGTH = 6, CODE = /^[A-Z]{4,6}$/, RATE = 30, now = () => performance.now(), min = Math.min, max = Math.max;
  const stats = { out: 0, outBytes: 0, in: 0, inBytes: 0, lag: [], buffer: 0 };

  /* ---------- connection ---------- */

  // The other player's browser is a stranger's. Nothing it sends may be markup, and no number endless.
  const clean = (key, v) => key === '__proto__' ? undefined : typeof v === 'string' ? v.replace(/[<>&"`]/g, '').slice(0, 300) : typeof v === 'number' && !Number.isFinite(v) ? 0 : v;
  function connect(as, code, hear) {
    let ws, key = '', shut = false, tries = 0, been = false;
    // The relay cannot ask whether this end is still there, so this end says so.
    const alive = setInterval(() => ws.readyState === 1 && ws.send('{"ping":1}'), 5000);
    const end = () => { shut = true; clearInterval(alive); };
    (function open() {
      const at = ws = new WebSocket(relay + '/ws?as=' + as + '&room=' + (code || '') + '&key=' + key);
      // A network that swallows the call would keep the page waiting for minutes.
      const late = setTimeout(() => lost(), 5000);
      let over = false;
      function lost() {
        clearTimeout(late);
        if (over || shut) return;
        over = true;
        at.close();
        hear({ sys: 'lost' });
        if (++tries < (been ? 15 : 2)) setTimeout(() => shut || open(), been && tries > 2 ? 2000 : 1000);
        else { end(); hear({ sys: been ? 'none' : 'away' }); }
      }
      at.onmessage = e => {
        if (over || shut) return;
        stats.in++;
        stats.inBytes += e.data.length;
        let m;
        try { m = JSON.parse(e.data, clean); } catch { return; }
        // The relay passes on whatever the other player sends, so a word of its own may be forged: the worst it can do is end the match.
        if (!m || m.sys === 'in' && !CODE.test(m.code)) return;
        if (m.sys === 'in') { clearTimeout(late); code = m.code; key = encodeURIComponent(m.key || ''); tries = 0; been = true; }
        // The relay still holds the seat of a line that died without a word, for up to 20 seconds. It is our own seat.
        if (m.sys === 'full' && been) return;
        if (m.sys === 'none' || m.sys === 'full' || m.sys === 'busy') { clearTimeout(late); end(); }
        hear(m);
      };
      at.onclose = lost;
    })();
    return {
      send(m) {
        if (ws.readyState !== 1) return false;
        const text = JSON.stringify(m);
        stats.out++;
        stats.outBytes += text.length;
        ws.send(text);
        return true;
      },
      close() { end(); ws.close(); }
    };
  }

  /* ---------- the two ends ---------- */

  function common(line, ended) {
    const D = { on: true, why: '', stats, line,
      leave() { clean?.(); D.gone = true; if (!D.guest) line.send({ bye: 1 }); line.close(); ended(); } };
    let clean;
    D.open = (s, api) => {
      D.s = s;
      D.api = api;
      const back = () => D.s.audio?.mute(D.s.silent || D.s.away);
      window.addEventListener('focus', back);
      const stop = D.start?.();
      clean = () => { window.removeEventListener('focus', back); stop?.(); };
    };
    return D;
  }
  // The keys a guest may press here, and nothing else.
  const KEYS = new Set([...'wasdeuiojklrv ', 'skip', 'drop', 'pause', 'go', 'again']);
  function host(line, ended) {
    const D = common(line, ended);
    // `asked`: the guest wants the next game, and this end's card is still to come.
    let sent = {}, id, last = 0, ran = 0, seq = 0, all = true, asked = false;
    D.heard = 0;
    D.key = D.drop = () => {};
    // Somebody came (back): both ends count from nothing, and the next snapshot has everything in it.
    const whole = () => { sent = {}; all = true; };
    D.fresh = () => { D.heard = 0; asked = false; whole(); };
    // Browsers stop drawing a hidden tab. A worker's clock still runs, so the
    // rival's match goes on.
    D.start = () => {
      const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'])), clock = new Worker(url);
      clock.onmessage = () => { const t = now(); if (t - ran > 60 && !D.gone) { D.api.game(D.s, t); D.frame(t); } };
      return () => { clock.terminate(); URL.revokeObjectURL(url); };
    };
    D.frame = t => {
      ran = now();
      if (!D.s.game || !D.on) return;
      if (!D.s.game.over) asked = false;
      // The host reads the result first, for a moment.
      else if (asked && D.s.game.card && ran - D.s.game.card > 1500) { asked = false; D.s.restart(); return; }
      const { fast, also, slow } = D.api.view(D.s), m = { h: Math.round(t), q: seq + 1, n: D.s.game.duoShot, f: fast };
      for (const k in also) { m.also = also; break; }
      if (slow.id !== id) { id = slow.id; whole(); }
      if (all) m.all = 1;
      let news = false;
      const texts = {};
      for (const k in slow) {
        const text = JSON.stringify(slow[k]);
        if (text === undefined || text === sent[k]) continue;
        texts[k] = text;
        m[k] = slow[k];
        news = true;
      }
      const quiet = D.s.away || D.s.game.over || D.s.reel;
      if ((news || t - last >= (quiet ? 200 : 1000 / RATE - 4)) && line.send(m)) { last = t; seq++; all = false; Object.assign(sent, texts); }
    };
    D.hear = m => {
      const { s, api } = D;
      if (!s?.game) return;
      if (m.lost) return whole();
      // Every message has all the keys not yet answered for, so one that is lost costs nothing but time.
      for (const [i, k, d] of Array.isArray(m.keys) ? m.keys.filter(Array.isArray) : []) {
        if (!(i > D.heard) || !KEYS.has(k)) continue;
        D.heard = i;
        if (k === 'drop') api.rivalDrop(s);
        else if (k === 'pause') { if (!s.game.over && (!s.away || s.waiting)) { if (s.waiting) { s.waiting = false; s.game.away = ''; } s.away = true; s.audio?.mute(true); } }
        else if (k === 'again') { if (s.game.card) s.restart(); else asked = !!s.game.over; }
        else api.rivalKey(s, k, !!d);
      }
    };
    return D;
  }
  function guest(line, ended) {
    const D = common(line, ended), queue = [], keys = [];
    let off = Infinity, jitter = 8, a, buffer = 25, seq = 0, torn = true, asked = 0, resent = 0;
    D.guest = true;
    D.sent = 0;
    D.last = {};
    const post = () => { resent = now(); line.send({ keys: keys.map(k => k.slice(0, 3)) }); };
    D.key = (k, d) => { keys.push([++D.sent, k, +!!d, now()]); post(); };
    D.drop = pause => { D.key('drop'); if (pause) D.key('pause'); };
    D.torn = () => { torn = true; };
    // The other player may still be watching the end. The button is itself again on the next card.
    D.again = () => {
      const { s } = D, g = s.game;
      D.key('again');
      setTimeout(() => {
        if (D.gone || s.game !== g || !g.card || !s.again) return;
        s.again.textContent = s.status.textContent = 'Waiting for the other player';
        s.again.removeAttribute('aria-keyshortcuts');
      }, 250);
    };
    D.hear = m => {
      if (!m.h) return;
      // A gap in the count: a snapshot was lost, and with it whatever changed. Ask for all of it.
      if (m.all) torn = false;
      else if (m.q !== seq + 1) torn = true;
      seq = m.q;
      if (torn && now() - asked > 300) { asked = now(); line.send({ lost: 1 }); }
      // The least-delayed snapshot tells the two clocks apart. The rest show the jitter.
      const late = now() - m.h;
      off = min(off + .02, late);
      jitter = max(jitter * .995, min(150, late - off));
      queue.push(m);
    };
    // The snapshots due by now, and the two to draw between.
    D.take = t => {
      // Just enough to hide the jitter: a hit is sent the moment it happens, and
      // between snapshots lay() runs the same ball path and stride on.
      buffer += (6 + jitter - buffer) * .02;
      stats.buffer = buffer;
      const h = t - off - buffer, due = [];
      // Never let a stalled tab replay its backlog in slow motion.
      while (queue.length && queue[0].h <= h) { a = queue.shift(); Object.assign(D.last, a); due.push(a); }
      const b = queue[0];
      return { due, a, b, u: a && b ? max(0, (h - a.h) / (b.h - a.h)) : 0, on: a && !b ? min(.1, max(0, (h - a.h) / 1000)) : 0 };
    };
    // After the paint: how long each key took to come back in the picture.
    D.frame = () => {
      while (keys.length && D.last.echo?.[0] >= keys[0][0]) stats.lag.push(now() - keys.shift()[3]);
      if (keys.length && now() - max(resent, keys[0][3]) > 250) post();
    };
    D.fresh = () => { queue.length = keys.length = seq = asked = D.sent = 0; torn = true; off = Infinity; D.last = {}; };
    return D;
  }

  /* ---------- the lobby ---------- */

  const box = document.createElement('dialog');
  box.className = 'duo';
  box.setAttribute('aria-labelledby', 'duo-title');
  box.innerHTML = `<style>
    #intro .duo{position:fixed;inset:0;margin:auto;height:fit-content;box-sizing:border-box;width:min(94vw,440px);max-width:none;max-height:100%;padding:28px;border:1px solid #9df4de55;border-radius:12px;background:#04121e;color:#b9d5d9;font:500 16px/22px Display,Arial,sans-serif;text-align:left}
    #intro .duo::backdrop{background:#020912e8}
    #intro .duo strong{display:block;margin:0 0 10px;font:600 30px/1.1 Display,Arial,sans-serif;letter-spacing:-.01em;color:#fff4e0}
    #intro .duo p{margin:0;max-width:none;font:inherit;text-align:left}
    #intro .duo form,#intro .duo .row{display:flex;gap:10px;margin:14px 0}
    #intro .duo input{box-sizing:border-box;flex:1;min-width:0;width:auto;height:42px;margin:0;padding:0 12px;border:1px solid #9df4de60;border-radius:8px;background:#0a2230;box-shadow:none;color:#fff4e0;font:600 15px/1 Display,Arial,sans-serif;letter-spacing:0}
    #intro .duo [name=code]{font-size:20px;letter-spacing:.16em;text-transform:uppercase}#intro .duo [name=code]::placeholder{color:#7d999e}
    #intro .duo output{display:block;margin:2px 0 14px;font:600 44px/1.15 Display,Arial,sans-serif;letter-spacing:.14em;color:#ffca83}
    #intro .duo .court-play{padding:9px 18px;border-radius:21px;box-shadow:none;color:#051923!important;font:600 16px/24px Display,Arial,sans-serif;text-align:center}
    #intro .duo .soft{background:none;outline:1px solid #9df4de80;color:#9df4de!important}#intro .duo .soft:hover{background:#9df4de22}
    #intro .duo .go{display:flex;gap:12px;margin-top:22px}
    #intro .duo :is(.court-play,input):focus-visible{outline:2px solid #ffca83;outline-offset:2px}
    @media(max-width:640px){#intro .court-rest>span{white-space:normal}}
    #intro .duo .wait::before{content:"";display:inline-block;width:9px;height:9px;margin-right:9px;border-radius:50%;background:#9df4de}
    @media(prefers-reduced-motion:no-preference){#intro .duo .wait::before{animation:duo 1s ease-in-out infinite alternate}}@keyframes duo{to{opacity:.25}}
    #intro .duo [role=alert]{color:#ffca83}#intro .duo [role=alert]:empty{display:none}</style><div></div>`;
  const page = box.lastChild;
  intro.append(box);
  let line, end, last;
  const button = (what, text, soft) => '<button type="button" class="court-play' + (soft ? ' soft' : '') + '" data-do="' + what + '">' + text + '</button>';
  const go = (...all) => '<div class="go">' + all.join('') + '</div>', wait = text => '<p class="wait" role="status">' + text + '</p>';
  // The address bar keeps the code of a match you joined, so that a reload leads back into it.
  const address = code => history.replaceState(history.state, '', location.pathname + location.search + (code ? '#' + code : ''));
  function show(title, html, focus) {
    page.innerHTML = '<strong id="duo-title">' + title + '</strong>' + html;
    if (!box.open) box.showModal();
    page.querySelector(focus || 'button')?.focus({ preventScroll: true });
  }
  // Said on its own, after a match or when there is nothing to type again.
  const notice = (title, text, again) => show(title, '<p role="alert">' + text + '</p>' + go(again ? button('again', 'Try again') : '', button('close', 'Close', again)));
  function ask(note = '', code = '') {
    show('Join a match', '<p>Enter the code the host sent you.</p><form><input name="code" placeholder="Code" maxlength="' + (LENGTH + 2) + '" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Match code" aria-describedby="duo-note"><button class="court-play">Join</button></form><p role="alert" id="duo-note"></p>' + go(button('close', 'Cancel', true)), 'input');
    const input = page.querySelector('input');
    input.value = code;
    input.select();
    page.querySelector('[role=alert]').textContent = note;
  }
  function invite(code) {
    show('Host a match', '<p>Send this link to the other player.</p><div class="row"><input name="link" readonly aria-label="Link to send" value="' + location.origin + location.pathname + '#' + code + '">' + button('copy', 'Copy') + '</div><p>Or tell them the code.</p><output>' + code + '</output>' + wait('Waiting for the other player…') + go(button('close', 'Cancel', true)), '[data-do=copy]');
  }
  const drop = () => { line?.close(); line = end = null; };
  function close() {
    drop();
    address();
    if (box.open) box.close();
  }
  function start(as, code) {
    drop();
    last = [as, code];
    show(as === 'host' ? 'Host a match' : 'Join a match', wait('Connecting…') + go(button('close', 'Cancel', true)));
    let gone = '', theirs = null, hue = 0, due = 0, opens = null;
    // Two builds of the match would not play the same game, so each says which it is before the court opens
    // (owner, 25 Dec 2026: "two games on different version shouldnt be allowed to play"). A page from before
    // this rule says nothing, and after four seconds counts as older.
    const own = String(window.heroPictures.version || ''), same = () => theirs === own;
    const apart = () => 'The two games are different versions: yours is ' + own + (theirs ? ', the other player’s ' + theirs : ', the other player’s is older') + '. '
      + (theirs && theirs.localeCompare(own, undefined, { numeric: true }) > 0 ? 'Reload this page and start again.' : 'Ask the other player to reload the page, then start again.');
    const settle = () => {
      clearTimeout(due);
      if (line !== mine || !opens) return;
      if (theirs === null) return due = setTimeout(() => { theirs = ''; settle(); }, 4000);
      const begin = opens;
      opens = null;
      if (same()) return begin();
      drop();
      address();
      notice('Match for two', apart());
    };
    const mine = line = connect(as, code, m => {
      if (line && line !== mine) return;
      if (!m.sys && 'ver' in m) {
        theirs = String(m.ver).slice(0, 40);
        hue = m.hue | 0;
        if (end) end.hue = hue;
        if (opens) settle();
        else if (end && !same()) { end.ending = apart(); exit(); }
        return;
      }
      if (!m.sys) {
        if (m.bye && as === 'guest' && end) { end.ending = 'The other player left.'; return exit(); }
        return end?.hear(m);
      }
      // Both are here: open the court. Closing it comes back to the first screen.
      const begin = () => {
        const D = end = (as === 'host' ? host : guest)(line, () => {
          if (end === D) line = end = null;
          address();
          if (D.ending) setTimeout(() => end || notice('Match over', D.ending));
        });
        D.hue = hue;
        D.code = code;
        box.close();
        play(D);
      };
      const meet = () => { mine.send({ ver: own, hue: window.heroPictures.colour }); if (!end) { opens = begin; settle(); } };
      if (m.sys === 'in') {
        code = m.code;
        if (as === 'guest') address(m.code);
        if (m.other) meet();
        if (end) { end.on = m.other; end.fresh(); }
        else if (as === 'host') invite(m.code);
        else if (!m.other) show('Join a match', wait('Waiting for the other player…') + go(button('close', 'Cancel', true)));
      } else if (m.sys === 'joined') {
        meet();
        if (end) { end.on = true; end.fresh(); }
      } else if (m.sys === 'left' || m.sys === 'lost') {
        // Whoever comes next says its own version. It is forgotten here, not when the next one joins: what a
        // page says may arrive a moment before the word that it joined.
        theirs = null;
        if (!end) return;
        gone = m.sys;
        end.on = false;
        end.why = m.sys === 'lost' ? 'Connection lost, trying again' : 'The other player left' + (as === 'host' ? '. The link still works' : '');
        if (as === 'host' && end.s) end.api.rivalDrop(end.s);
      } else if (end) {
        end.ending = gone === 'left' ? 'The other player left.' : 'The connection was lost.';
        exit();
      } else {
        address();
        line = null;
        if (m.sys === 'none') ask('No match has that code.', code);
        else if (m.sys === 'full') ask('That match already has two players.', code);
        else if (m.sys === 'busy') notice('Host a match', 'Too many matches are open. Try again later.', true);
        else notice(as === 'host' ? 'Host a match' : 'Join a match', 'The match server can’t be reached. Try again in a minute.', true);
      }
    });
  }
  box.onclick = async e => {
    const what = e.target.dataset?.do;
    if (what === 'close') close();
    if (what === 'again') start(...last);
    if (what === 'copy') {
      const link = page.querySelector('[name=link]');
      link.select();
      try { await navigator.clipboard.writeText(link.value); } catch { document.execCommand('copy'); }
      e.target.textContent = 'Copied';
    }
  };
  box.onsubmit = e => {
    e.preventDefault();
    // Typed in any case, and with whatever spaces or dashes it was read out with.
    const code = page.querySelector('[name=code]').value.replace(/[\s-]/g, '').toUpperCase();
    if (CODE.test(code)) start('guest', code);
    else {
      page.querySelector('[role=alert]').textContent = 'That is not a match code.';
      page.querySelector('input').focus();
    }
  };
  // Keys here are the lobby's. The court behind it hears none of them.
  box.onkeydown = box.onkeyup = e => e.stopPropagation();
  box.oncancel = e => { e.preventDefault(); close(); };
  // The host's page is the match: when it goes, the other side is told at once.
  window.addEventListener('pagehide', () => { if (end && !end.guest) line?.send({ bye: 1 }); });
  return { host: () => start('host'), ask: () => ask(), join: code => start('guest', code.toUpperCase()) };
};
