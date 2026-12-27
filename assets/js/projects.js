/* Share of a demo on screen; 85% for the carousel to turn. */
const pjVisible = (d, f = .85) => { const b = d.getBoundingClientRect(); return Math.max(0, Math.min(innerHeight, b.bottom) - Math.max(0,b.top)) / Math.min(b.height, innerHeight) >= f; };
/* Inline demos start nearby. Fetched demos need more lead time and may retry. */
function watchDemo(element, rootMargin, prepare) {
	const observer = new IntersectionObserver(entries => {
		if (entries.some(entry => entry.isIntersecting)) prepare();
	}, {rootMargin});
	observer.observe(element);
	return observer;
}
function projectsDemo(selector, init) {
	const root = document.querySelector(selector);
	const io = watchDemo(root, '500px', boot);
	function boot() {
		if (root.dataset.initialized) return;
		io.disconnect();
		root.dataset.initialized = '1';
		init(root);
	}
	const card = root.closest('.app-card');
	card.addEventListener('focusin', boot, {once:true});
	card.addEventListener('click', boot, {once:true,capture:true});
}
const MO = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), WD = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
const pjStill = matchMedia('(prefers-reduced-motion: reduce)'), pjFocus = el => el && el.focus({ preventScroll: true });
/* SquashBot demo in its own words (src). "Now" is the coming Friday, 9:41am. */
(() => {
'use strict';
const U = 'You';
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const CW = '(\\d{1,2}|one|two|three|four|five)';
const COURT = `\\b(?:courts?|crt|ct|c)\\s*#?\\s*${CW}\\b`;
const MW = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const NOW = 581;
const D = new Date(), T0 = Date.UTC(D.getFullYear(), D.getMonth(), D.getDate() + (12 - D.getDay()) % 7);
const dt = (o) => new Date(T0 + o * 864e5);
const sd = (o) => { const d = dt(o); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}`; };
const cd = (o) => sd(o).replace(' ', ', ');
const ap = (m) => (m < 720 ? 'am' : 'pm');
const mm = (m) => String(m % 60).padStart(2, '0');
const ck = (m) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${mm(m)}` : ''}${ap(m)}`;
const span = (s, e) => (e - s === 60 ? ck(s) : `${ck(s)}–${ck(e)}`);
const slots = (n) => `${n} slot${n === 1 ? '' : 's'}`;
const tag = (n) => `<span class="sq-at">${n}</span>`;
const free = (b) => b.cap - b.ppl.length;
const named = (b) => b.ppl.filter(Boolean);
const TICKS = '<svg viewBox="0 0 16 11" width="15" height="10"><path d="M1 5.8l2.8 2.8L10 2.2M6.4 8.6l.2.2L13 2.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

const intent = (t) => (/\b(?:courts?|crt|squash|book(?:ed|ing)?)\b/.test(t) ? /\d|\b(?:today|tonight|tomorrow|tmr)\b/.test(t)
	: new RegExp(`\\b(?:crt|ct)\\s*#?\\s*${CW}\\b|\\bc#?\\d{1,2}\\b`).test(t) && /\b(?:\d{1,2}(?:[:.]\d{2})?\s*[ap]m|\d{1,2}[:.]\d{2}|(?:[01]?\d|2[0-3])[0-5]\d)\b/.test(t));
function pDate(t) {
	if (/\b(?:tomorrow|tmrw?)\b/.test(t)) return 1;
	if (/\b(?:today|tonight)\b/.test(t)) return 0;
	let m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MW}`));
	if (m) {
		const at = (y) => (Date.UTC(y, MO.findIndex((x) => x.toLowerCase() === m[2]), m[1]) - T0) / 864e5;
		const y = dt(0).getUTCFullYear(), o = at(y) < -180 ? at(y + 1) : at(y);
		/* false: no such day (31 Feb rolled into March), as the bot refuses it. */
		return dt(o).getUTCDate() === +m[1] ? o : false;
	}
	if (!(m = t.match(/\b(next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/))) return null;
	const a = (WD.findIndex((x) => x.toLowerCase() === m[2]) + 2) % 7;
	return m[1] && !a ? 7 : a;
}
const pCourt = (t) => { const m = t.match(new RegExp(COURT)); return m ? String(NUM[m[1]] || +m[1]) : null; };
function pTime(t) {
	t = t.replace(new RegExp(COURT, 'g'), ' ').replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MW}`, 'g'), ' ');
	// Parse first, then infer a missing am/pm in a range such as 8-9:30pm.
	// A stated 24-hour time must never borrow a meridiem from the other end.
	function clock(value, inherited) {
		const m = value.match(/^(\d{1,2})(?:[:.]?(\d{2}))?\s*([ap]m)?$/);
		if (!m) return NaN;
		const h = +m[1], minutes = +(m[2] || 0);
		const suffix = m[3] || (h >= 1 && h <= 12 && inherited);
		if (minutes > 59 || h > 23 || (suffix && (h < 1 || h > 12))) return NaN;
		return (suffix ? h % 12 + (suffix === 'pm' ? 12 : 0) : h) * 60 + minutes;
	}
	const range = t.match(/\b(\d{1,2}(?:[:.]?\d{2})?(?:\s*[ap]m)?)\s*(?:-|–|to)\s*(\d{1,2}(?:[:.]?\d{2})?(?:\s*[ap]m)?)\b/);
	if (range) {
		const [, start, end] = range;
		const suffix = end.match(/[ap]m$/)?.[0];
		const e = clock(end);
		const choices = suffix ? [suffix, suffix === 'pm' ? 'am' : 'pm'] : [null];
		const s = choices.map(a => clock(start, a)).find(value => {
			const duration = (e - value + 1440) % 1440;
			return duration > 0 && duration <= 360;
		});
		return s == null ? false : { s, e };
	}
	const single = t.match(/\b(?:\d{1,2}(?:[:.]?\d{2})?\s*[ap]m|\d{1,2}[:.]?\d{2})\b/);
	if (single) {
		const s = clock(single[0]);
		return Number.isFinite(s) ? { s } : false;
	}
	return null;
}
function draft(text) {
	const t = text.toLowerCase();
	if (!intent(t)) return null;
	const T = pTime(t), tm = T || {}, o = pDate(t);
	return { src: text, o: o === false ? null : o, c: pCourt(t), s: tm.s ?? null, e: tm.e ?? null, ch: {},
		is: [o === false && 'That date does not exist.', T === false && 'Check the time. Bookings can last up to 6 hours.'].filter(Boolean) };
}

function card(d) {
	const f = d.o == null ? 'd' : d.c == null ? 'c' : d.s == null ? 't' : '';
	const ask = '❓ Need your input';
	const L = ['🎾 <b>Confirm this squash booking</b>', '',
		`Date: ${d.o == null ? ask : `<b>${cd(d.o)} ${dt(d.o).getUTCFullYear()}</b>`}`,
		`Court: ${d.c == null ? ask : `<b>Court ${escapeHtml(d.c)}</b>`}`,
		`Time: ${d.s == null ? ask : `<b>${ck(d.s)}–${d.e == null ? `${ck(d.s + 60)} (1 hour)` : ck(d.e)}</b>`}`,
		'', `From: <code>${escapeHtml(d.src)}</code>`];
	if (d.is.length) L.push('', `⚠️ ${d.is.join(' ')}`);
	let kb = [];
	if (f) {
		const [name, q, n, def] = {
			d: ['date', 'Which date?', 2, [0, 1, 2, 3, 4, 5, 6]],
			c: ['court', 'Which court?', 4, ['1', '2', '3', '4'].filter((c) => c !== d.prior)],
			t: ['time', 'What time?', 3, [420, 480, 720, 1020, 1080, 1140, 1200, 1260]],
		}[f];
		const keys = (d.ch[f] = d.ch[f] || def).map((v, i) => ({ t: f === 'd' ? cd(v) : f === 'c' ? `Court ${v}` : ck(v), a: f + i }));
		L.push('', `<b>${q}</b>`);
		for (let i = 0; i < keys.length; i += n) kb.push(keys.slice(i, i + n));
		kb.push([{ t: `✍️ Type another ${name}`, a: `u${f}` }]);
	} else {
		L.push('', 'Nothing is saved until you tap <b>Add booking</b>.');
		kb = [[{ t: '✅ Add booking', a: 'y' }],
			[{ t: '📅 Change date', a: 'xd' }, { t: '🔢 Change court', a: 'xc' }], [{ t: '🕐 Change time', a: 'xt' }]];
	}
	if (!f) kb.push([{ t: '👤 Admin: booked by / free', a: 'admin' }]);
	kb.push([{ t: '✕ Cancel', a: 'n' }]);
	return { html: L, kb };
}

function init(root) {
	if (!root.querySelector('.sq [data-chat]')) return;
	root.dataset.sqReady = '1';
	const $ = (s) => root.querySelector(s);
	const [chat, pin, pm, sub, toastEl, input, snd, pinBtn, pinBox] = ['[data-chat]', '[data-pin]', '[data-pm]', '[data-sub]', '[data-toast]', '[data-in]', '.sq-snd', '.sq-pinbtn', '.sq-pin'].map($);
	const motion = pjStill;
	const still = () => motion.matches;
	const keyed = () => document.activeElement?.matches(':focus-visible');
	const focus = pjFocus;
	let S = null; let timers = []; let ptimers = [];
	const later = (ms, fn) => timers.push(setTimeout(fn, still() ? 0 : ms));
	const plater = (ms, fn) => ptimers.push(setTimeout(fn, ms));
	const sorted = () => S.courts.slice().sort((a, b) => a.o - b.o || a.s - b.s);

	function fill(m) {
		const kb = m.kb && m.kb.length;
		m.el.className = `sq-m sq-m--${m.me ? 'me' : 'bot'}${kb ? ' sq-m--kb' : ''}`;
		m.el.innerHTML = `<div class="sq-bub">${m.me ? '' : '<div class="sq-who">SquashBot</div>'}<div class="sq-tx">${m.html.map((l, i, a) => (l
			? `<div>${l}${i === a.length - 1 ? '<span class="sq-sp"></span>' : ''}</div>` : '<div class="sq-gap"></div>')).join('')
		}</div><span class="sq-tm">${m.time || '9:41'}${m.me ? TICKS : ''}</span></div>${kb ? `<div class="sq-kb">${m.kb.map((r) => `<div class="sq-kr">${
			r.map((k) => `<button type="button" class="sq-key" data-a="${k.a}">${k.t}</button>`).join('')}</div>`).join('')}</div>` : ''
		}${m.me ? '' : `<span class="sq-av" aria-hidden="true"><img width="30" height="30" alt="" src="images/projects/icon-squashbot.webp"></span>`}`;
	}
	function regroup() {
		S.msgs.forEach((m, i, a) => {
			m.el.classList.toggle('is-first', !a[i - 1] || !a[i - 1].me !== !m.me);
			const last = !a[i + 1] || !a[i + 1].me !== !m.me;
			m.el.classList.toggle('is-last', last);
			m.el.classList.toggle('is-tail', last && !(m.kb && m.kb.length));
		});
	}
	const bottom = (quiet) => chat.scrollTo({ top: chat.scrollHeight, behavior: quiet || still() ? 'auto' : 'smooth' });
	function post(m, quiet) {
		m.el = document.createElement('div');
		fill(m);
		S.msgs.push(m);
		chat.appendChild(m.el);
		regroup();
		if (!quiet && !still()) {
			m.el.classList.add('is-new');
			void m.el.offsetWidth;
			m.el.classList.remove('is-new');
		}
		bottom(quiet);
		return m;
	}
	function edit(m, props) {
		const had = m.el.contains(document.activeElement) && keyed();
		Object.assign(m, props);
		fill(m);
		regroup();
		bottom();
		if (had) focus(m.el.querySelector('.sq-key') || input);
	}
	function drop(m) {
		const el = m && m.el;
		if (!el) return;
		const had = el.contains(document.activeElement) && keyed();
		m.el = null;
		S.msgs = S.msgs.filter((x) => x !== m);
		regroup();
		if (still()) el.remove();
		else {
			el.style.height = `${el.offsetHeight}px`;
			void el.offsetWidth;
			el.classList.add('is-gone');
			el.style.height = '0';
			later(300, () => el.remove());
		}
		if (had) focus(input);
	}
	function typing(on) {
		sub.textContent = on ? 'SquashBot is typing…' : '4 members';
		sub.classList.toggle('is-typing', on);
	}
	function toast(text, ms = 1700) {
		toastEl.textContent = text;
		toastEl.classList.add('is-on');
		clearTimeout(S.tt);
		timers.push(S.tt = setTimeout(() => toastEl.classList.remove('is-on'), ms));
	}
	const placeholder = (t = 'Try: court 3 sat 7pm') => { input.placeholder = t; };
	const sendState = () => snd.classList.toggle('is-on', !!input.value.trim());

	function showPin(i, flash) {
		S.pin = i;
		pm.textContent = i ? `💰 Tab · owed to Nicholas $2.00 · ${U}` : S.board;
		pin.setAttribute('aria-label', `Pinned message ${2 - i} of 2: ${pm.textContent}`);
		pinBtn.textContent = i ? '🧾 Tab' : '🎾 Courts';
		pinBtn.dataset.mini = i ? 'tab' : 'courts';
		root.querySelectorAll('.sq-pbar span').forEach((s, k) => s.classList.toggle('is-on', k !== i));
		if (flash && !still()) {
			pinBox.classList.remove('is-flash');
			void pinBox.offsetWidth;
			pinBox.classList.add('is-flash');
		}
	}
	function sync(quiet) {
		const rows = ['📌 <b>Courts</b>', ''].concat(sorted().map((b) =>
			`${b.o > 1 ? sd(b.o) : b.o ? 'Tomorrow' : 'Today'} · ${span(b.s, b.e)} · C${escapeHtml(b.c)} · ${free(b) ? `<b>${slots(free(b))}</b>` : 'full'}`));
		const board = rows.join(' ').replace(/<[^>]+>/g, '').replace('  ', ' ');
		if (board !== S.board) {
			S.board = board;
			showPin(0, !quiet);
			if (S.bd) {
				edit(S.bd, { html: rows });
				if (!quiet) {
					S.bd.el.classList.add('sq-hl');
					later(380, () => { const el = S.bd?.el, r = chat.getBoundingClientRect(); if (el) chat.scrollTo({ top: chat.scrollTop + (el.getBoundingClientRect().top - r.top) * chat.offsetHeight / r.height - 6, behavior: still() ? 'auto' : 'smooth' }); });
				}
			}
			else S.bd = post({ html: rows, time: '9:15', kb: [[{ t: '🎾 Courts', a: 'c' }]], on: (a, m, key) => openMini('courts', key) }, quiet);
		}
		const next = sorted().find((b) => free(b) > 0 && (b.o || b.s > NOW));
		const html = next && [`🙋 <b>${slots(free(next))} left on Court ${escapeHtml(next.c)}</b>`,
			`${next.o > 1 ? `In ${next.o} days` : next.o ? 'Tomorrow' : 'Today'} · ${sd(next.o)} · ${span(next.s, next.e)}`,
			`Playing: ${named(next).map(tag).join(', ')}`];
		if (S.av && S.av.court === next) return S.av.html.join() === html.join() || edit(S.av, { html });
		drop(S.av);
		S.av = next && post({ html, court: next, on: onAvail, time: quiet ? '9:15' : 0,
			kb: [[{ t: '🙋 Join', a: 'join' }], [{ t: '⚙️ Admin: add / remove', a: 'admin' }]] }, quiet);
		if (S.av && !quiet) S.av.el.classList.add('sq-hl');
	}
	const onAvail = (a, m) => join(m.court);
	function join(b) {
		if (b.ppl.includes(U)) return toast('You are already on that court.', 2400);
		b.ppl.push(U);
		toast(`You are in: Court ${b.c}, ${sd(b.o)}.`);
		later(400, sync);
	}

	function onCard(a, m) {
		const d = S.draft;
		if (!d || m !== S.card) return;
		const [k, f] = a;
		if (a === 'y') return add(m);
		if (a === 'n') {
			S.draft = S.card = S.pending = null;
			placeholder();
			return edit(m, { html: ['✕ <em>Booking cancelled.</em>'], kb: 0 });
		}
		if (k === 'u') return ask(f);
		if (k === 'x') {
			if (f === 'd') d.o = null;
			if (f === 'c') { d.prior = d.c || d.prior; d.c = null; }
			if (f === 't') d.s = d.e = null;
			d.ch[f] = null;
		} else {
			const v = d.ch[k][+a.slice(1)];
			if (k === 't') { d.s = v; d.e = null; } else d[k === 'd' ? 'o' : 'c'] = v;
			d.ch[k] = null;
		}
		d.is = [];
		edit(m, card(d));
	}
	function add(m) {
		const d = S.draft;
		const e = d.e ?? d.s + 60;
		const err = d.o < 0 || (!d.o && d.s <= NOW) ? 'That booking time has already passed. Change the date or time.'
			: d.s < 420 ? 'Courts open at 7am. Choose a later start time.'
				: d.s > 1260 ? 'The last slot starts at 9pm. Choose an earlier start time.'
						: e <= d.s || e > 1320 ? 'Courts close at 10pm. Choose an earlier finish time.' : '';
		if (err) { d.is = [err]; return edit(m, card(d)); }
		const b = { c: d.c, o: d.o, s: d.s, e, cap: 3, ppl: ['Nicholas', U] };
		S.courts.push(b);
		S.draft = S.card = S.pending = null;
		drop(S.prompt);
		placeholder();
		toast('✅ Booking added');
		drop(m);
		later(450, sync);
	}
	const FLD = { d: ['date', '13 Aug, tomorrow, or Friday'], c: ['court', '4 or Court A'], t: ['time', '9pm or 8pm-9:30pm'] };
	function ask(f, again) {
		const [name, ex] = FLD[f];
		drop(S.prompt);
		S.pending = f;
		S.prompt = post({ html: again ? [`⚠️ ${f === 'c' ? 'Reply with a court number or name, such as 4 or Court A.' : `I couldn’t read that ${name}.`} Please reply again.`]
			: [`${tag(U)}, reply with the ${name}.`, `Example: <code>${ex}</code>`] });
		placeholder(`Type the ${name}`);
		focus(input);
	}
	function reply(f, t, mine) {
		const d = S.draft;
		const v = f === 'd' ? pDate(t) : f === 'c' ? pCourt(`court ${t.replace(/^c[a-z]*\s*/, '')}`) || t.match(/^(?:court\s*)?([a-z])$/)?.[1].toUpperCase() : pTime(t);
		later(500, () => {
			drop(mine);
			if (v == null || v === false) return ask(f, 1);
			if (f === 't') { d.s = v.s; d.e = v.e ?? null; } else d[f === 'd' ? 'o' : 'c'] = v;
			d.ch[f] = null;
			d.is = [];
			drop(S.prompt);
			if (S.card) edit(S.card, card(d));
		});
	}
	function say(text, chip) {
		text = text.trim();
		if (!text) return;
		const mine = post({ me: 1, html: [escapeHtml(text)] });
		const f = !chip && S.draft && S.pending;
		input.value = '';
		sendState();
		placeholder();
		S.pending = null;
		if (f) return reply(f, text.toLowerCase(), mine);
		const d = draft(text);
		if (!d) return toast('Not a booking, so SquashBot stays quiet.', 2600);
		typing(true);
		later(700, () => {
			typing(false);
			drop(S.card);
			drop(S.prompt);
			S.draft = d;
			S.card = post({ ...card(d), on: onCard });
			const k = chat.offsetHeight / chat.getBoundingClientRect().height;
			chat.scrollTo({ top: chat.scrollTop + (S.card.el.getBoundingClientRect().top - chat.getBoundingClientRect().top) * k - 26, behavior: still() ? 'auto' : 'smooth' });
			later(550, () => drop(mine));
		});
	}

	const mini = document.createElement('div');
	mini.className = 'sq-mini'; mini.hidden = true;
	mini.setAttribute('role', 'dialog'); mini.setAttribute('aria-label', 'SquashBot Mini App');
	root.appendChild(mini);
	let miniOpener;
	const group = $('.sq');
	function closeMini() { mini.hidden = true; group.inert = false; focus(miniOpener?.isConnected ? miniOpener : pinBtn); }
	/* Match the Mini App's court list. The demo uses the chat for new bookings. */
	const icon = path => `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
	const calendar = icon('M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z');
	const receipt = icon('M5 2v20l2.3-1.4L9.7 22l2.3-1.4 2.3 1.4 2.4-1.4L19 22V2l-2.3 1.4L14.3 2 12 3.4 9.7 2 7.3 3.4zM9 9h6m-6 4h6');
	const users = icon('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75');
	function courtRow(b, i) {
		const mine = b.ppl.includes(U), room = free(b), guests = b.ppl.length - named(b).length;
		const [day, date, month] = sd(b.o).split(' ');
		const tile = `<div class="sq-date${mine ? ' is-mine' : ''}">${day}<b>${date}</b>${month}</div>`;
		const status = mine ? `<em>You’re in</em> · ${room ? room + ' left' : 'full'}` : room ? slots(room) + ' left' : 'No slots left';
		const pips = `<span class="sq-pips" aria-hidden="true">${'<i></i>'.repeat(b.ppl.length)}${'<i class="free"></i>'.repeat(room)}</span>`;
		const action = mine || room ? `<button type="button" data-mj="${i}" class="${mine ? 'is-out' : ''}">${mine ? 'Leave' : 'Join'}</button>` : '<i>Full</i>';
		return `<div class="sq-mr">${tile}<span><b>${span(b.s, b.e)} · Court ${escapeHtml(b.c)}</b><span class="sq-seats">${pips}${status}</span><span class="sq-names">${users}${named(b).join(', ')}${guests ? ' + ' + guests : ''}</span></span>${action}</div>`;
	}
	function confirmation({ court: b, undo }) {
		return `<div class="sq-msec sq-mr sq-confirm" role="status">${icon('M5 12l4 4L19 6')}<span><b>${b.ppl.includes(U) ? 'You are in.' : 'You are out. Your slot is free again.'}</b>Court ${escapeHtml(b.c)} · ${sd(b.o)} · ${span(b.s, b.e)}</span>${undo ? '<button type="button" data-mu>↩ Undo</button>' : ''}<button type="button" aria-label="Dismiss confirmation" data-md>×</button></div>`;
	}
	function openMini(kind, opener, again) {
		if (opener) miniOpener = opener;
		const tab = kind === 'tab';
		if (opener || tab) S.receipt = null;
		mini.innerHTML = `<div class="sq-mtop"><b>${tab ? 'Tab' : 'Courts'}</b><button type="button" data-mx>Close</button></div><div class="sq-mseg">${[['courts', calendar + 'Courts'], ['tab', receipt + 'Tab']].map(([k, l]) =>
			`<button type="button" data-mk="${k}" aria-pressed="${k === kind}">${l}</button>`).join('')}</div>${tab
			? `<div class="sq-mcard"><strong>$2.00</strong>You owe Nicholas</div><div class="sq-mlbl">Your history</div><div class="sq-msec sq-mr"><span><b>Court 4 · ${sd(-3).slice(4)} · 8pm–9pm</b>$6.00&nbsp;÷&nbsp;3</span><b>$2.00</b></div><p>Courts are $6/hour from 6pm, on weekends and on public holidays, $3/hour otherwise, split across everyone who played.</p>`
			: `${S.receipt ? confirmation(S.receipt) : ''}<div class="sq-msec">${sorted().map(courtRow).join('')}</div><button type="button" class="sq-madd" data-ma>${icon('M12 5v14M5 12h14')}Add booking</button>`}`;
		mini.hidden = false; group.inert = true; toastEl.classList.remove('is-on');
		mini.scrollTop = 0;
		pjFocus(mini.querySelector(again) || mini.querySelector('button'));
	}
	mini.addEventListener('click', (e) => {
		const t = e.target.closest('button'), d = t && t.dataset;
		if (!t) return;
		if (d.mk) return t.matches('[aria-pressed=true]') || openMini(d.mk, 0, `[data-mk="${d.mk}"]`);
		if ('md' in d) {
			S.receipt = null;
			return openMini('courts', 0, '[data-mk="courts"]');
		}
		if (d.mj || 'mu' in d) {
			const b = d.mj ? sorted()[d.mj] : S.receipt.court, k = b.ppl.indexOf(U);
			if (k < 0) b.ppl.push(U); else b.ppl.splice(k, 1);
			S.receipt = { court: b, undo: !!d.mj };
			sync();
			return openMini('courts', 0, d.mj ? '[data-mu]' : '[data-md]');
		}
		closeMini();
		if (d.ma) focus(input);
	});
	root.addEventListener('keydown', e => { if (!mini.hidden && e.key === 'Escape') closeMini(); });
	root.querySelectorAll('[data-mini]').forEach(b => b.addEventListener('click', () => openMini(b.dataset.mini,b)));
	root.addEventListener('demo:reset', () => { mini.hidden = true; group.inert = false; });

	chat.addEventListener('click', (e) => {
		const key = e.target.closest('.sq-key');
		const m = key && S.msgs.find((x) => x.el.contains(key));
		if (key && key.dataset.a === 'admin') return toast('The real app opens a seat picker here for admins.');
		if (m && m.on) m.on(key.dataset.a, m, key);
	});
	pin.addEventListener('click', () => showPin(S.pin ? 0 : 1));
	const chips = root.querySelectorAll('.sq-chip'), send = (c) => { c.hidden = true; say(c.textContent, 1); };
	chips.forEach((c) => c.addEventListener('click', () => send(c)));
	$('[data-form]').addEventListener('submit', (e) => { e.preventDefault(); say(input.value); });
	input.addEventListener('input', sendState);

	const addKey = () => S.card?.el?.querySelector('[data-a="y"]');
	function press(el, fn) {
		if (!el) return;
		el.classList.add('is-press');
		plater(170, () => { el.classList.remove('is-press'); fn(); });
	}
	function stopPreview() {
		S.touched = 1;
		ptimers.forEach(clearTimeout);
		ptimers = [];
		root.querySelectorAll('.is-ring, .is-press').forEach((k) => k.classList.remove('is-ring', 'is-press'));
	}
	root.addEventListener('demo:stop', stopPreview);
	function preview() {
		if (S.touched || still()) return;
		const chip = $('.sq-chip');
		plater(700, () => press(chip, () => send(chip)));
		plater(3300, () => addKey()?.classList.add('is-ring'));
		plater(4100, () => press(addKey(), () => onCard('y', S.card)));
	}

	function build() {
		timers.concat(ptimers).forEach(clearTimeout);
		timers = []; ptimers = [];
		S = { msgs: [], touched: false,
			courts: [{ c: '1', o: 2, s: 600, e: 720, cap: 3, ppl: ['Nicholas'] }, { c: '2', o: 4, s: 1200, e: 1260, cap: 3, ppl: ['Nicholas', '', ''] },
				{ c: '3', o: 6, s: 1140, e: 1230, cap: 3, ppl: ['Nicholas', 'Priya'] }] };
		chat.innerHTML = '<div class="sq-day">Today</div>';
		chips.forEach((c) => { c.hidden = false; });
		toastEl.classList.remove('is-on');
		typing(false);
		input.value = '';
		sendState();
		placeholder();
		sync(1);

		chat.scrollTop = chat.scrollHeight;
	}
	build();
	root.addEventListener('demo:visible', preview);
	root.addEventListener('demo:reset', build);
}

projectsDemo('.app-demo--squash', init);
})();


/* Nag-bot demo, worded as its src/ and Mini App (public/app). */
(() => {
/* Now is the latest Sunday, 7:45 PM. */
const dd = d => { const t = new Date; t.setDate(t.getDate() - t.getDay() + d); return MO[t.getMonth()] + ' ' + t.getDate(); };
const ME = 'Nicholas', CH = 'wash the litter box', NOW = '7:45 PM', MAX = 3, NEXT = `in 42 days · ${dd(42)}, 7:30 PM`;

const PRE = [['30m', '8:15 PM'], ['1h', '8:45 PM'], ['2h', '9:45 PM'], ['3h', '10:45 PM'], ['6h', 'tomorrow 1:45 AM'],
	['🌙 9pm today', '9:00 PM'], ['📅 Tomorrow', 'tomorrow 7:45 PM', 2.5],
	['📅 1 week', `in 7 days · ${dd(7)}, 7:45 PM`, 9], ['📅 2 weeks', `in 14 days · ${dd(14)}, 7:45 PM`, 9]]
	.map(([l, w, post]) => [l, /^[ti]/.test(w) ? w : `today ${w}`, post]);

const CHORES = [['wash', '💩', CH, 'every 6 weeks', '7:30 PM'],
	['plants', '🪴', 'water plants', 'every Mon,Thu', '8:00 AM', 0, ['tomorrow 8:00 AM']],
	['trash', '🗑️', 'trash', 'daily', '7:00 PM', 0, ['tomorrow 7:00 PM']],
	['poop', '💩', 'clear poop', 'every 2 days', '9:00 PM', 'wash', ['tomorrow 9:00 PM', 'in 2 days · Tue 9:00 PM']],
	['shake', '💩', 'shake the litter box', 'every 4 days', '9:00 PM', 'poop', ['in 2 days · Tue 9:00 PM', 'in 4 days · Thu 9:00 PM']],
].map(([id, e, t, cad, at, parent, st]) => ({ id, e, t, cad, at, rep: cad[0].toUpperCase() + cad.slice(1), parent, st }));
const byId = (id) => CHORES.find((c) => c.id === id);

const PEOPLE = [['DodgerBlueee', 5, 3], [ME, 4, 2]], RECENT = [['🗑️', 'trash', ME, dd(0) + ', 7:05 PM'], ['💩', 'clear poop', 'DodgerBlueee', dd(-1) + ', 9:12 PM'], ['🍽️', 'dishes', 'together', dd(-1) + ', 8:40 PM']];
const reduced = () => pjStill.matches;
const B = (label, act, arg, cls, more = '') => `<button type="button"${cls ? ` class="${cls}"` : ''} data-act="${act}"${arg != null ? ` data-arg="${arg}"` : ''}${more}>${label}</button>`;
// Telegram keeps the emoji. The Mini App uses a white line icon on each
// chore's colour. These compact paths cover only the sample chores.
const glyphs = {
	'💩': ['9b7552','M3 21v-5l4-4 5 5-4 4H3Zm6.5-6.5 7-7M15 6l3-3 3 3-3 3z'],
	'🪴': ['2e9f5b','M4 21h16M12 21v-7Q12 8 4 9q0 6 8 6m0 0q0-5 4-5t4-7q-8 0-7 8'],
	'🗑️': ['6c7686','M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7'],
	'🍽️': ['e2622b','M4 3v7h6V3M7 3v18M19 21V3q-5 1-5 11h5']
};
const emo = e => {
	const [color, path] = glyphs[e] || [];
	const icon = path ? `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>` : e;
	return `<span class="n-emo" aria-hidden="true"${color ? ` style="background:#${color}"` : ''}>${icon}</span>`;
};
const main = (t, ...lines) => `<span class="n-main"><span class="n-t">${t}</span>${lines.map((l) => `<span class="n-m">${l}</span>`).join('')}</span>`;
const plain = (html) => html.replace('"n-t"', '"n-p"');
const CHEV = '<span class="n-chev" aria-hidden="true">›</span>';
const NAG_KB = [[['✅ Done', 'done'], ['🤝 Done together', 'tog'], ['😴 Snooze…', 'snooze']], [['🗑 Delete chore', 'del']]];
const SNOOZED_KB = [[...NAG_KB[0].slice(0, 2), ['🕐 Change snooze', 'snooze']], [['🙈 Hide', 'hide'], ...NAG_KB[1]]];
const SNOOZE_KB = [[0, 1, 2], [3, 4, 5], [6, 7, 8]].map((r) => r.map((i) => [PRE[i][0], 'z', i])).concat([[['← Back', 'zb']]]);

function setup(root) {
	if (root.dataset.nagReady || !root.querySelector('.nag .n-live')) return;
	root.dataset.nagReady = '1';
	const $ = (q) => root.querySelector(q);
	const nag = $('.nag'), live = $('.n-live'), pinMsg = $('.n-pinmsg'), sheet = $('.n-sheet'), app = $('.n-app'), sleft = $('.n-sleft'), pinBtn = $('.n-pinbtn');
	const chatToast = $('.n-toast'), appToast = $('.n-atoast'), chat = $('.n-chat'), behind = [$('.n-pin'), chat];
	let s, seq = 0, timers = [], preview = [];
	const later = (ms, fn, list = timers) => list.push(setTimeout(fn, ms));
	const fresh = () => ({ st: 'nagging', used: 0, snz: null, tog: 0, msgs: ['board', 'sn', 'card'].map((k) => ({ id: ++seq, k })) });

	const card = () => s.msgs.find((m) => m.k === 'card');
	const lead = ([t, u]) => (u ? '🔔 ' : '') + t.replace('snoozed · ', '😴 ');
	function go(el) { // scroll el into view, with the board's top if it fits, and flash it
		let y = 0;
		for (let n = el; n && n !== chat; n = n.offsetParent) y += n.offsetTop;
		chat.scrollTop = Math.min(y - 8, Math.max(live.offsetTop - 8, y + el.offsetHeight + 8 - chat.clientHeight));
		el.classList.add('is-flash');
	}
	function view(m) { // board = nag-bot's pinned choreListHtml
		if (m.k === 'board') {
			const rows = board(), due = rows.filter(([, st]) => st[1]).length;
			const status = due ? due + ' due now' : 'all caught up';
			pinMsg.textContent = '🐾 Chores · ' + status;
			return ['<span class="n-name">Nag-Bot</span>🐾 <b>Chores</b> · ' + status + rows.map(([c, st]) => `<span class="n-brow">${lead(st)}\n${c.e} <b>${c.t}</b> · <i>${c.cad}</i></span>`).join(''), [[['🐾 Chores', 'open']]]];
		}
		if (m.k === 'nd') return [`↩️ <b>${CH}</b> — not done after all, says ${ME}.`];
		if (m.k === 'back') return [`↩️ Restored <b>${CH}</b>`, [[['✅ OK', 'ok', m.id]]]];
		if (m.k === 'del') return [`🗑️ ${ME} deleted <s>${CH}</s>`, [[['↩️ Undo', 'undo', m.id], ['✅ OK', 'ok', m.id]]]];
		if (s.st === 'done') {
			return [`😻 <s>${CH}</s> — done by ${ME}${s.tog ? ' &amp; DodgerBlueee' : ''} at ${NOW}. Latte purrs approvingly.` +
				`<span class="n-reset${s.glow ? ' is-glow' : ''}">↪️ Resets too: clear poop, shake the litter box</span>`, [[['↩️ Not done', 'nd'], ['✅ OK', 'ok', m.id]]]];
		}
		const keys = m.kb ? SNOOZE_KB : s.snz ? SNOOZED_KB : NAG_KB;
		if (s.snz) return [`😴 <b>${CH}</b>\n${s.snz[2] ? `Postponed by ${ME} — back` : `Snoozed by ${ME} until`} ${s.snz[1]}.`, keys];
		return [`🐱 <b>${CH}</b> — nag #2\nMocha is watching you. Unblinking. 👀`, keys];
	}
	function renderChat() {
		live.innerHTML = s.msgs.map((m) => {
			const n = m.isNew ? ' is-new' : '', t = `<span class="n-time">${m.k === 'board' ? 'edited 7:30 PM' : (m.ed ? 'edited ' : '') + NOW}</span>`;
			m.isNew = 0;
			if (m.k[0] == 's') return `<div class="n-msg n-stk${n}"><img src="${m.k == 'sn' ? 'images/projects/nag-sticker-nag.webp" alt="Sticker: Mocha' : 'images/projects/nag-sticker-done.webp" alt="Sticker: Latte'}" width="120" height="120">${t}</div>`; // literal paths: the build publishes only images it can find
			const [html, keys] = view(m);
			const kb = keys ? `<div class="n-kb">${keys.map((r) => `<div class="n-row">${r.map(([l, a, arg]) => B(l, a, arg, a === 'done' && s.ring ? 'is-ring' : '')).join('')}</div>`).join('')}</div>` : '';
			return `<div class="n-msg${n}"><div class="n-bubble">${html}${t}</div>${kb}</div>`;
		}).join('');
		live.lastElementChild.classList.add('n-last');
		s.glow = 0;
	}
	function toast(text, el = chatToast) {
		el.textContent = text;
		el.classList.add('is-show');
		clearTimeout(el.t);
		timers.push(el.t = setTimeout(() => el.classList.remove('is-show'), 1400 + text.length * 30));
	}
	const push = (k) => s.msgs.push({ id: ++seq, k, isNew: !reduced() });
	const drop = (id) => { s.msgs = s.msgs.filter((m) => m.id !== +id && m.k !== id); };
	const edit = () => Object.assign(card(), { kb: 0, ed: 1, isNew: !reduced() });
	function complete(tog, app) {
		if (s.st !== 'nagging') return;
		Object.assign(s, { st: 'done', tog, snz: null, glow: !reduced() });
		card() ? edit() : push('card');
		drop('sn');
		push('sd');
		if (!app) toast('Purrs 😻');
		return 1;
	}
	function appDone(tog) {
		if (!complete(tog, 1)) return;
		Object.assign(s, { scr: 'list', chore: null, trail: [] });
		toast(`💩 ${CH} — done · next ${NEXT}`, appToast);
	}
	const act = {
		done: () => complete(0),
		tog: () => complete(1),
		snooze: () => { if (s.used >= MAX) return toast(`😾 No snoozes left (${MAX} used) — time to do it.`); card().kb = 1; },
		zb: () => { card().kb = 0; },
		z: (i) => {
			const p = s.snz = PRE[i], left = MAX - ++s.used;
			edit();
			toast((p[2] ? `Postponed — back ${p[1]} 📅` : `Snoozed until ${p[1]} 😴`) + (left ? ` · ${left} snooze${left > 1 ? 's' : ''} left` : ' · last snooze'));
		},
		hide: () => { drop(card().id); drop('sn'); toast(`Hidden — back ${s.snz[1]} 😴`); },
		nd: () => { Object.assign(s, { st: 'nagging', tog: 0 }); edit(); push('nd'); toast('Taken back ↩️'); },
		ok: drop,
		del: () => { drop(card().id); drop('sn'); s.st = 'deleted'; push('del'); toast('Deleted 🗑 — tap ↩️ Undo in the chat if that was a slip.'); },
		undo: (id) => { Object.assign(s.msgs.find((m) => m.id === +id), { k: 'back', ed: 1 }); s.st = 'back'; toast('Restored 😺'); },
		open: () => sheetOpen(1),
		pin: () => later(0, () => go($('.n-bubble'))),
		close: () => (s.scr === 'chore' ? ([s.scr, s.chore] = s.trail.pop()) : sheetOpen(0)),
		tab: (v) => { s.scr = v; },
		chore: (id) => { s.trail.push([s.scr, s.chore]); Object.assign(s, { scr: 'chore', chore: id }); },
		quick: () => { s.tick = 1; later(380, () => { s.tick = 0; appDone(0); render(); }); },
		adone: () => appDone(0),
		atog: () => appDone(1),
	};

	const alive = (c) => c && (c.id !== 'wash' || s.st !== 'deleted');
	function status(c) { // [text, urgent, board order]
		const after = s.st === 'done';
		if (c.id !== 'wash') return [c.st[after && c.st[1] ? 1 : 0], 0, CHORES.indexOf(c) + after];
		if (after || s.st === 'back') return [NEXT, 0, 9];
		return s.snz ? [`snoozed · ${s.snz[1]}`, 0, s.snz[2] || 0] : ['nagging since 7:30 PM', 1, 0];
	}
	function board() { return CHORES.filter(alive).map((c) => [c, status(c)]).sort((a, b) => a[1][2] - b[1][2]); }
	function list() {
		const due = [], upcoming = [];
		for (const [c, [st, urgent]] of board()) {
			const body = emo(c.e) + main(c.t, st, c.cad + (alive(byId(c.parent)) ? ` · resets with ${byId(c.parent).t}` : '')).replace('"n-m"', urgent ? '"n-m alert"' : '"n-m"');
			if (!urgent) upcoming.push(B(body + CHEV, 'chore', c.id, 'n-r'));
			else due.push(`<div class="n-r">${B(body, 'chore', c.id, 'n-open')}${B(s.tick ? '✓' : 'Done', 'quick', 0, `n-quick${s.tick ? ' done' : ''}`, ` aria-label="Done: ${c.t}"`)}</div>`);
		}
		const group = (label, rows) => `<div class="n-group${rows === due ? ' alert' : ''}">${label} <span>${rows.length}</span></div><div class="n-sec">${rows.join('')}</div>`;
		return (due.length ? group('Due now', due) : `<div class="n-calm">${main('All caught up', 'Nothing is nagging right now.')}</div>`) + group('Upcoming', upcoming);
	}
	function stats() {
		const now = s.st === 'done', tog = 2 + (now && s.tog);
		const people = PEOPLE.map(([n, c, solo]) => (now && (s.tog || n === ME) ? [n, c + 1, solo + !s.tog] : [n, c, solo])).sort((a, b) => b[1] - a[1]);
		const recent = now ? [['💩', CH, s.tog ? 'together' : ME, `${dd(0)}, ${NOW}`], ...RECENT] : RECENT;
		const row = (e, inner, n = '') => {
			const attrs = n && e !== '🤝' ? `class="n-r n-person" style="--score:${n / people[0][1] * 100}%"` : 'class="n-r"';
			return `<div ${attrs}>${emo(e)}${inner}${n !== '' ? `<span class="n-count">${n}</span>` : ''}</div>`;
		};
		return `<div class="n-label">Week of ${dd(-6)} · ${people.reduce((n, p) => n + p[2], tog)} done</div><div class="n-sec">` +
			people.map(([n, c, solo], i) => row(['🥇', '🥈'][i], main(n, [`${solo} solo`, c > solo && `${c - solo} together`, !i && '🔥 3-week reign'].filter(Boolean).join(' · ')), c)).join('') +
			row('🤝', '<span class="n-main">Done together</span>', tog) + '</div><div class="n-note">🪦 1 chore expired with nobody on it</div>' +
			`<div class="n-label">Done</div><div class="n-sec">${recent.map(([e, t, who, when]) => row(e, plain(main(t, `${who} · ${when}`)))).join('')}</div>` +
			'<div class="n-note">Chores count; reminders do not. The week starts on Monday.</div>';
	}
	function chore(c) {
		const [st, urgent] = status(c), fv = (a, b) => `<div class="n-fv">${a}<span>${b}</span></div>`;
		const link = (e, l, a) => B(emo(e) + l, a, null, 'n-r n-link');
		let out = `<div class="n-h">${emo(c.e)}<div>${c.t}<div class="n-sub${urgent ? ' alert' : ''}">${st}</div></div></div>`;
		if (c.id === 'wash' && s.st === 'nagging') {
			out += `${B('Done', 'adone', null, 'n-primary')}<div class="n-sec">${link('🤝', 'Done together', 'atog')}</div>`;
		}
		const fam = [], walk = (k, d) => { if (alive(k)) fam.push([k, d]); CHORES.filter((x) => x.parent === k.id).forEach((x) => walk(x, d + 1)); };
		if (c.e === '💩') walk(CHORES[0], 0);
		if (fam.length > 1) {
			const mine = fam.find(([k]) => k === c)[1];
			out += '<div class="n-label">Family</div><div class="n-sec">' + fam.map(([k, d]) => {
				const self = k === c, rel = self ? 'this chore' : d < mine ? 'doing it resets this' : 'reset when this is done';
				const body = emo(k.e) + main(k.t, ...(self ? [rel] : [status(k)[0], rel])), cls = `n-r n-fam${d ? ' nested' : ''}`, d2 = ` style="--d:${d}"`;
				return self ? `<div class="${cls} self"${d2}>${body}</div>` : B(body + CHEV, 'chore', k.id, cls, d2);
			}).join('') + fv(plain(main('Resets with', 'When that one is done')), alive(byId(c.parent)) ? byId(c.parent).t : 'Nothing') + '</div>';
		}
		return `${out}<div class="n-label">Schedule</div><div class="n-sec">${fv('Time', c.at)}${fv('Repeats', c.rep)}${fv('Nag every', '15, 30, 60 min')}</div>`;
	}
	function renderApp() {
		const c = s.scr === 'chore' && byId(s.chore);
		sleft.textContent = c ? '‹ Back' : 'Close';
		app.innerHTML = c ? chore(c) : `<div class="n-tabs"><div class="n-seg" role="group" aria-label="Section">${[['list', 'Chores'], ['stats', 'Stats']].map(([v, l]) =>
			B(l, 'tab', v, s.scr === v ? 'on' : '', ` aria-pressed="${s.scr === v}"`)).join('')}</div><span class="n-plus" aria-hidden="true">+</span></div>${s.scr === 'stats' ? stats() : list()}`;
	}
	function sheetOpen(on) {
		s.open = on;
		clearTimeout(sheet.t);
		behind.forEach((el) => { el.inert = !!on; });
		if (on) {
			Object.assign(s, { scr: 'list', chore: null, trail: [] });
			renderApp();
			sheet.hidden = false;
		} else timers.push(sheet.t = setTimeout(() => { sheet.hidden = true; }, reduced() ? 0 : 330));
		nag.classList.toggle('is-open', !!on);
		pjFocus(on ? sleft : pinBtn);
	}

	const render = () => { renderChat(); if (s.open) renderApp(); };
	root.addEventListener('click', (e) => {
		const b = e.target.closest('[data-act]');
		if (!b) return;
		const was = s.scr + s.chore, key = b.dataset.act + b.dataset.arg;
		act[b.dataset.act](b.dataset.arg);
		render();
		if (s.open && was !== s.scr + s.chore) { app.scrollTop = 0; pjFocus(sleft); }

		if (!root.contains(document.activeElement)) {
			const same = [...root.querySelectorAll('[data-act]')].find((x) => x.dataset.act + x.dataset.arg === key && x.offsetParent);
			pjFocus(same || (s.open ? sleft : [...live.querySelectorAll('button')].pop()) || pinBtn);
		}
	});
	root.addEventListener('keydown', (e) => {
		if (!s.open) return;
		if (e.key === 'Escape') sheetOpen(0);
		const bs = [...sheet.querySelectorAll('button')].filter((b) => b.offsetParent), [a, z] = e.shiftKey ? [bs[0], bs.pop()] : [bs.pop(), bs[0]];
		if (e.key === 'Tab' && document.activeElement === a) { e.preventDefault(); z.focus(); }
	});

	root.addEventListener('demo:stop', () => {
		preview.forEach(clearTimeout);
		preview = [];
		if (s.ring) { s.ring = 0; renderChat(); }
	});
	root.addEventListener('demo:visible', () => {
		if (reduced()) return;
		later(250, () => { s.msgs.slice(1).forEach((m) => { m.isNew = 1; }); renderChat(); }, preview);
		later(600, () => { s.ring = 1; renderChat(); }, preview);
		later(1450, () => { const d = $('.is-ring'); if (d) d.classList.add('is-press'); }, preview);
		later(1700, () => { s.ring = 0; complete(0); renderChat(); }, preview);
		later(4200, () => go([...live.querySelectorAll('.n-brow')].pop()), preview);
	});
	root.addEventListener('demo:reset', () => {
		timers.concat(preview).forEach(clearTimeout);
		timers = [];
		preview = [];
		[chatToast, appToast].forEach((el) => el.classList.remove('is-show'));
		nag.classList.remove('is-open');
		sheet.hidden = true;
		behind.forEach((el) => { el.inert = false; });
		s = fresh();
		render();
		chat.scrollTop = 0;
	});

	s = fresh();
	renderChat();
}

projectsDemo('.app-demo--nag', setup);
})();


/* Load each of the two later demos near the viewport or on intent. */
document.querySelectorAll('.app-demo[data-module]').forEach(app => {
 const card = app.closest('.app-card'), tab = document.getElementById('tab-' + card.id);
 const panel = app.querySelector('.f-scroll');
 let pending, styles, generation = 0;
 // A reset while the module is in flight supersedes earlier clicks.
 app.addEventListener('demo:reset', () => { generation++; });
 function stylesheet() {
  if (!app.dataset.style) return;
  return styles ||= new Promise((resolve,reject) => {
   const link = document.createElement('link');
   link.rel = 'stylesheet';
   link.href = app.dataset.style;
   link.onload = resolve;
   link.onerror = () => { link.remove(); styles = null; reject(); };
   document.querySelector('[data-href*="projects.css"]').before(link);
  });
 }
 function prepare() {
  if (pending) return pending;
  app.setAttribute('aria-busy','true');
  if (panel) panel.textContent = 'Loading sample statements…';
  pending = Promise.all([import(new URL(app.dataset.module,document.baseURI)), stylesheet()]).then(([module]) => {
   module.default(app);
   app.dataset.initialized = '1';
   app.removeAttribute('aria-busy');
   io.disconnect();
   document.dispatchEvent(new Event('scroll'));
  }).catch(() => {
   pending = null;
   app.removeAttribute('aria-busy');
   if (panel) panel.innerHTML = '<button class="f-row" type="button">Retry sample data</button>';
   else if (!app.querySelector('.pk-retry')) app.insertAdjacentHTML('beforeend','<button class="pk-retry" type="button">Retry demo</button>');
  });
  return pending;
 }
 const io = watchDemo(card, '900px 0px', prepare);
 tab.addEventListener('pointerenter',prepare,{once:true});
 tab.addEventListener('focus',prepare,{once:true});
 card.addEventListener('focusin',prepare);
 card.addEventListener('click',e => {
  if (app.dataset.initialized) return;
  const action = e.target.closest('.pj-try,.f-tab,[data-act="eye"]');
  const queued = generation;
  prepare().then(() => {
   if (action && queued === generation && app.dataset.initialized && !card.hidden && !card.inert) action.click();
  });
  if (action) e.stopPropagation();
 },true);
 if (location.hash === '#' + card.id) prepare();
});

(() => {
const wide = matchMedia('(min-width:1100px)');
function companions(){
 if (!wide.matches) return;
 wide.removeEventListener('change',companions);
 new Set([...document.querySelectorAll('[data-script]')].map(f => f.dataset.script)).forEach(src => document.head.append(Object.assign(document.createElement('script'), { src })));
}
wide.addEventListener('change',companions);
companions();
})();


/* Desktop tabs select one interactive project at a time. */
(() => {
const rail = document.querySelector('.app-rail');
if (!rail) return;
const play = document.querySelector('.pj-play'), tabs = [...rail.children], wide = matchMedia('(min-width: 981px)'), still = pjStill;
tabs.forEach(t => t.querySelector('span').dataset.name=t.textContent);
const cards = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
// Mono Squash has no phone demo: its stage is the clip.
const stage = c => c.querySelector('.app-demo,.pj-game__clip');
// A gallery bookmark belongs to its parent project, including on desktop
// where the other three cards are hidden.
const at = () => {
	const target = document.getElementById(location.hash.slice(1));
	return cards.indexOf(target?.closest('.app-card'));
};
let cur = Math.max(0, at()), stopped = at() >= 0;
function show(i, focus) {
	const turn = i !== cur && !still.matches;
	if (turn) rail.classList.add('is-turn');
	cur = i;
	tabs.forEach((t, k) => {
		const on = k === i;
		t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
		const c = cards[k], off = wide.matches && !on;
		// The leaving card fades over the arriving one.
		if (wide.matches) c.setAttribute('role','tabpanel'); else c.removeAttribute('role');
		c.inert = off;
		if (!off) c.classList.remove('is-out');
		if (turn && off && !c.hidden && !c.classList.contains('is-out')) { c.classList.add('is-out'); setTimeout(() => { c.classList.remove('is-out'); c.hidden = wide.matches && k !== cur; document.dispatchEvent(new Event('scroll')); }, 300); } else c.hidden = off;
	});
	if (focus) tabs[i].focus();
	if (wide.matches && stopped && at() !== i) history.replaceState(history.state, '', '#' + cards[i].id);
	rail.style.setProperty('--dwell', [9, 8, 14.5, 10, 10][i] + 's');
	hold();
	document.dispatchEvent(new Event('scroll'));
}
let auto = false, over = false;
// Turns itself while 85% of the phone shows, pointer off phone and rail; a click or key ends it.
function hold() { if (wide.matches) rail.classList.toggle('is-hold', !!over || !pjVisible(stage(cards[cur]))); }
function rotate(on) {
	auto = on;
	rail.classList.toggle('is-auto', !!on);
	play.title = on ? 'Pause rotation' : 'Play rotation';
	play.setAttribute('aria-label',play.title);
}
const quit = () => { stopped = true; rotate(false); };
play.onclick = () => {
	stopped = !!auto;
	if (!stopped && at() >= 0) history.replaceState(history.state, '', location.pathname + location.search);
	rotate(!stopped); hold();
};
rail.addEventListener('animationend', e => { if (!auto || e.animationName !== 'pj-fill') return; const n = (cur + 1) % tabs.length, d = cards[n].querySelector('.app-demo'); if (d && !d.dataset.user) delete d.dataset.seen; show(n); });
[rail, ...document.querySelectorAll('.app-phone,.pj-game__clip')].forEach(el => { el.addEventListener('pointerenter', () => { over = 1; hold(); }); el.addEventListener('pointerleave', () => { over = 0; hold(); }); });
[rail, ...cards].forEach(c => ['pointerup', 'keydown', 'focusin'].forEach(t => c.addEventListener(t, quit)));
addEventListener('scroll', hold);
rail.addEventListener('click', e => { const t = e.target.closest('[role=tab]'); if (t) { quit(); show(tabs.indexOf(t)); } });
rail.addEventListener('keydown', e => { const n = tabs.length, d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: n - 1, ArrowUp: n - 1, Home: n - cur, End: n - 1 - cur || n }[e.key]; if (d) { e.preventDefault(); quit(); show((cur + d) % n, 1); } });
addEventListener('hashchange', () => {
	const i = at();
	if (i < 0) return;
	quit();
	show(i);
	const heading = cards[i].querySelector('.app-more h3');
	if (heading && location.hash === '#' + heading.id) heading.scrollIntoView({ block:'start' });
	else if (wide.matches) scrollTo(0, 0);
});
const start = () => {
	play.hidden = !wide.matches || still.matches;
	rotate(!play.hidden && !stopped);
	show(cur);
};
[wide, still].forEach(m => m.addEventListener('change', start));
// Phones: the Menu pill steps aside while a demo's top bar is under it.
addEventListener('scroll', () => document.body.classList.toggle('pj-under', !wide.matches && cards.some(c => { const d = c.querySelector('.app-demo'), r = d && d.getBoundingClientRect(); return r && r.top < 76 && r.bottom > 76; })));
start();
})();

/* One guided preview at a time: 500 ms settled at 70% visible, on to 40%; a tap or key hands over. */
(() => {
const demos = [...document.querySelectorAll('.app-demo')];
const motion = pjStill;
let active = null, paused = null, settle = 0, finish = 0, busy = null, busyAt = 0;
const emit = (d, name) => d.dispatchEvent(new CustomEvent(name));
function stop() {
	clearTimeout(finish);
	if (active) { emit(active,'demo:stop'); delete active.dataset.playing; active = null; }
}
function choose() {
	if (active || paused || motion.matches || document.hidden) return;
	const wait = busyAt + 8000 - Date.now();
	if (busy && wait > 0 && pjVisible(busy)) { settle = setTimeout(choose, wait); return; }
	const d = demos.find(d => d.dataset.initialized && !d.dataset.seen && !d.dataset.user && pjVisible(d, .7));
	if (!d) return;
	active=d; d.dataset.playing='1'; d.dataset.seen='1';
	emit(d,'demo:reset'); emit(d,'demo:visible');
	finish=setTimeout(() => { stop(); schedule(); }, d.dataset.demo === 'finance' ? 11000 : 6500);
}
function schedule() { clearTimeout(settle); settle=setTimeout(choose,500); }
document.addEventListener('scroll', () => {
	if (active && !pjVisible(active, .4)) { const d=active; stop(); delete d.dataset.seen; }
	schedule();
}, true);
addEventListener('resize',schedule);
document.addEventListener('visibilitychange', () => { if (document.hidden) { const d = active; stop(); if (d) delete d.dataset.seen; } else schedule(); });
motion.addEventListener('change', () => { stop(); schedule(); });
demos.forEach(d => {
	d.addEventListener('pointerdown', () => { if (active === d) { paused=d; stop(); } }, true);
	d.addEventListener('pointercancel', () => { if (paused === d) { paused=null; delete d.dataset.seen; schedule(); } });
	const own = () => { d.querySelectorAll('[data-demo-live]').forEach(e => e.setAttribute('aria-live','polite')); d.dataset.user='1'; busy = d; busyAt = Date.now(); if (paused === d) paused=null; if (active === d) stop(); emit(d,'demo:stop'); schedule(); };
	d.addEventListener('pointerup',own,true);
	d.addEventListener('keydown',own,{capture:true});
	const card = d.closest('.app-card'), reset = card.querySelector('.app-demo__reset');
	const action = card.querySelector('.pj-try');
	action.addEventListener('click', () => {
		own();
		const control = d.querySelector(action.dataset.target);
		if (control) control.click();
		if (!pjVisible(d, .96)) d.scrollIntoView({block:'center',behavior:pjStill.matches?'instant':'smooth'});
	});
	reset.addEventListener('click', () => {
		if (active === d) stop(); if (paused === d) paused=null;
		d.dataset.user='1'; emit(d,'demo:reset'); pjFocus(reset); schedule();
	});
});
schedule();
})();

/* More features: a page counter and arrows beside the heading while the row scrolls sideways (under 1280px; owner,
   17 Nov 2026, more-features-large). A page is the cards wholly in view, and an arrow moves one page. */
const pjNarrow = matchMedia('(max-width:980px)');
document.querySelectorAll('.app-more').forEach(s => {
	const ul = s.querySelector('ul'), bar = document.createElement('div'), b = (d, l) => `<button type="button" aria-label="${l} features"><svg viewBox="0 0 16 16"><path d="${d}"/></svg></button>`;
	bar.className = 'mf-bar'; s.prepend(bar); bar.append(s.querySelector('h3'));
	bar.insertAdjacentHTML('beforeend', `<div class="mf-nav" hidden><span></span>${b('M10 3 5 8l5 5', 'Previous')}${b('M6 3l5 5-5 5', 'Next')}</div>`);
	const nav = bar.lastChild, [count, prev, next] = nav.children, [c0, c1] = ul.children;
	// Keep the same heading and list on resize. Only phones disclose the screenshots.
	const h = bar.firstChild, title = h.textContent, toggle = document.createElement('button');
	toggle.className = 'mf-toggle';
	toggle.setAttribute('aria-controls', ul.id = h.id + '-list');
	toggle.innerHTML = `${title}<small>${ul.children.length} screenshots</small>`;
	let open = location.hash === '#' + h.id;
	function render() {
		toggle.setAttribute('aria-expanded', open);
		ul.hidden = pjNarrow.matches && !open;
	}
	toggle.onclick = () => { open = !open; render(); };
	addEventListener('hashchange', () => {
		if (location.hash === '#' + h.id) { open = true; render(); }
	});
	function layout() {
		h.replaceChildren(pjNarrow.matches ? toggle : title);
		render();
	}
	pjNarrow.addEventListener('change', layout);
	layout();
	const step = () => c1.offsetLeft - c0.offsetLeft, per = () => Math.max(1, Math.floor((ul.clientWidth + 2) / step()));
	const sync = () => {
		const x = ul.scrollLeft, end = ul.scrollWidth - ul.clientWidth - 2, k = per(), pages = Math.ceil(ul.children.length / k);
		if (nav.hidden = end < 0) return;
		count.textContent = `${x > end ? pages : Math.min(pages, Math.round(x / k / step()) + 1)} / ${pages}`;
		prev.disabled = x < 2; next.disabled = x > end;
	};
	ul.addEventListener('scroll', sync); new ResizeObserver(sync).observe(ul);
	nav.addEventListener('click', e => { const t = e.target.closest('button'); if (t) ul.scrollBy({ left: (t === next ? 1 : -1) * per() * step(), behavior: pjStill.matches ? 'auto' : 'smooth' }); });
});
/* Mono Squash's rally (26 Dec 2026). The still arrives when its card is near, or on a laptop once the page has
   loaded, since the card is one tab away. The clip is fetched and played only while it is on screen, never with
   reduced motion, and starts just past its fade-in so the still and the first frame are the same picture.
   Printing gets the still. */
(() => {
	const clip = document.querySelector('.pj-game__clip video');
	if (!clip) return;
	const map = document.querySelector('.pj-game__map');
	let near = false, on = false, diagram, review, loading;
	const wrap = clip.closest('.pj-review');
	const visible = () => on && !diagram?.open && !document.hidden;
	function controls() {
		if (!loading) loading = import(new URL(wrap.dataset.module, document.baseURI)).then(module => {
			review = module.default(clip, visible);
			review.sync();
		}).catch(() => { loading = null; });
	}
	const run = () => {
		if (near && !clip.poster) clip.poster = clip.dataset.poster;
		if (on) controls();
		if (review) return review.sync();
		if (visible() && !pjStill.matches) {
			if (!clip.src) clip.src = clip.dataset.src + '#t=.35';
			const playing = clip.play();
			if (playing) playing.catch(() => {});
		} else if (!clip.paused) clip.pause();
	};
	map.hidden = false;
	map.onclick = async () => {
		if (map.disabled) return;
		map.disabled = true;
		map.textContent = 'Loading…';
		try {
			if (!diagram) {
				const module = await import(new URL(map.dataset.module, document.baseURI));
				diagram = module.default();
				diagram.addEventListener('close', run);
			}
			map.textContent = 'Court movement';
			if (!map.closest('[hidden],[inert]') && !diagram.open) {
				map.disabled = false;
				map.focus({ preventScroll:true });
				diagram.showModal();
				run();
			}
		} catch {
			map.textContent = 'Retry diagram';
		} finally {
			map.disabled = false;
		}
	};
	new IntersectionObserver(entries => { near = near || entries.some(entry => entry.isIntersecting); run(); }, { rootMargin: '600px' }).observe(clip);
	new IntersectionObserver(entries => { on = entries[entries.length - 1].intersectionRatio >= .35; run(); }, { threshold: .35 }).observe(clip);
	pjStill.addEventListener('change', run);
	document.addEventListener('visibilitychange', run);
	const ready = () => { near = true; run(); };
	addEventListener('beforeprint', ready);
	if (matchMedia('(min-width: 981px)').matches) document.readyState === 'complete' ? ready() : addEventListener('load', ready);
})();
