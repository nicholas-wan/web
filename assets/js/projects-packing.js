/* Packing demo: items and rules from data/seed.json, quantities as computeQty. */
const CATS = [
	['Clothes', '#B2452C', '#9E3B24', '178,69,44', [
		['Basics', [['Underwear', 'hanger', [1, 1, 3, 8]], ['Sleep Shirt', 'shirt', [0.5, 1, 2, 4]], ['Shorts', 'hanger', [0.5, 0, 2, 4]]]],
		['Casual', [['Shirts', 'shirt', [0.6, 0, 2, 6]], ['Polo Shirts', 'shirt', [0.6, 1, 2, 5], 'One worn on the day'],
			['Pants', 'hanger', [0.5, 1, 2, 4], 'One worn on the day'], ['Socks', 'sock', [0.8, 0, 3, 7]], ['Thick Socks', 'sock', [0.5, 0, 2, 4], '', 'x']]],
		['Footwear', [['Sports Shoes', 'shoe', 1], ['Slippers', 'shoe', 1], ['Boots', 'shoe', 1, 'Thick shoes for cold trips', 'x']]]]],
	['Basics', '#0F6E6B', '#0C5F5C', '15,110,107', [
		['Backpack', [['Earpiece', 'headphones', 1], ['Portable Charger', 'battery-charging', 2, 'Plus one wire each', 'e'], ['eSIM', 'device-mobile', 1, 'Buy and install before flying', 'e']]],
		['Funds', [['Wallet', 'wallet', 1, '', 'e'], ['Debit/Credit Cards', 'credit-card', 1, '', 'e'], ['Travel Adaptor', 'plug', 1, '', 'e']]],
		['Travel Info', [['Passport', 'id', 1, '', 'e'], ['Travel Confirmations', 'file-check', 1, '', 'e']]]]],
	['Hygiene', '#2E5FA6', '#27508F', '46,95,166', [
		['Dental', [['Toothbrush', 'dental', 1], ['Toothpaste', 'dental', 1]]], ['Others', [['Retainer', 'dental', 1, '', 'e']]]]],
];
CATS.sort((a,b) => ['Basics','Hygiene','Clothes'].indexOf(a[0]) - ['Basics','Hygiene','Clothes'].indexOf(b[0]));
const ITEMS = CATS.flatMap(([cat, , , , groups]) => groups.flatMap(([group, list]) => list.map(([name, icon, rule, note, f = '']) =>
	({ id: name.toLowerCase().replace(/\W+/g, '-'), name, icon, rule, note, cat, group, ess: f.includes('e'), ext: f.includes('x') }))));
const qtyFor = (r, nights) => r.length ? Math.max(r[2], Math.min(r[3], Math.ceil(nights * r[0]) + r[1])) : r;
const svg = (id, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#pk-${id}"/></svg>`;
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function init(root) {
	if (root.dataset.pkReady || !root.querySelector('.pk .pk-cubes')) return;
	root.dataset.pkReady = 1;
	/* Pass dates N days out. */
	root.querySelectorAll('[data-day]').forEach(e => e.textContent = new Date(Date.now() + e.dataset.day * 864e5).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));
	const $ = s => root.querySelector(s), cubes = $('.pk-cubes'), tap = $('.pk-tap'), scroller = $('.pk-scroll');
	const box = id => cubes.querySelector(`[data-id="${id}"] input`);
	let S, timers = [], previewing = false, touched = false;
	/* A trip under way, so category counts and bars say something. */
	const PRE = Object.fromEntries('earpiece wallet debit-credit-cards toothbrush toothpaste shorts slippers'.split(' ').map(k => [k, true]));
	const fresh = () => ({ key: 'normal', hide: false, last: false, folded: new Set(), normal: { nights: 4, ...PRE }, extended: { nights: 7 } });
	const items = (L = S[S.key]) => ITEMS.filter(i => S.key === 'extended' || !i.ext)
		.map(i => ({ ...i, packed: !!L[i.id], qty: L[i.id + '#'] || qtyFor(i.rule, L.nights) }));
	const shown = i => (!S.last || (i.ess && !i.packed)) && (!S.hide || !i.packed);
	const later = (fn, ms, keep) => { const t = setTimeout(() => { timers = timers.filter(x => x.t !== t); fn(); }, ms); timers.push({ t, keep }); };
	const stop = all => { timers = timers.filter(x => !all && x.keep || clearTimeout(x.t)); };

	const row = i => `<div class="pk-item${i.packed ? ' packed' : ''}${i.qty === 1 ? ' one' : ''}" data-id="${i.id}">
<label class="pk-check"><input type="checkbox"${i.packed ? ' checked' : ''} aria-label="${i.name}${i.ess ? ', essential' : ''}"></label>${svg('t-' + i.icon, 'pk-ti')}
<div class="pk-label"><div class="pk-name"><span>${i.name}</span>${i.ess ? svg('tag') : ''}</div>${i.note ? `<div class="pk-sub">${i.note}</div>` : ''}</div>
<div class="pk-qty"><button type="button" data-act="qty" data-d="-1" aria-label="Fewer ${i.name}">${svg('minus')}</button><output>${i.qty}</output><button type="button" data-act="qty" data-d="1" aria-label="More ${i.name}">${svg('plus')}</button></div></div>`;

	function render() {
		const all = items();
		root.querySelectorAll('.pk-tab').forEach(t => t.setAttribute('aria-pressed', t.dataset.key === S.key));
		root.dataset.key = S.key;
		$('[data-act=hide]').setAttribute('aria-pressed', S.hide);
		$('.pk-lc').setAttribute('aria-pressed', S.last);
		cubes.innerHTML = CATS.map(([cat, head, ink, rgb, groups]) => {
			const ci = all.filter(i => i.cat === cat), open = !S.folded.has(cat);
			if (S.last && !ci.some(shown)) return '';
			return `<div class="pk-cube${open ? '' : ' collapsed'}" data-cat="${cat}" style="--c-head:${head};--c-ink:${ink};--c-soft:rgba(${rgb},.16)">
<div class="pk-chead-wrap"><button class="pk-chead" type="button" data-act="fold" aria-expanded="${open}"><span class="pk-cname">${cat}</span>
<span class="pk-count"><span class="pk-num"></span>${svg('check', 'pk-tick')}${svg('chevron', 'pk-chev')}</span><span class="pk-cbar"></span></button></div>
<div class="pk-cbody"><div class="pk-cinner">${groups.map(([g]) => {
				const gs = ci.filter(i => i.group === g && shown(i));
				return gs.length ? `<div class="pk-group" data-group="${g}"><div class="pk-ghead"><span class="pk-gname">${g}</span><span class="pk-gcount"></span></div>${
					[...gs.filter(i => !i.packed), ...gs.filter(i => i.packed)].map(row).join('')}</div>` : '';
			}).join('')}</div></div></div>`;
		}).join('');
		refresh();
	}

	function refresh() {
		const all = items(), n = all.filter(i => i.packed).length, pct = Math.round(n / all.length * 100);
		const left = all.filter(i => i.ess && !i.packed).length, bar = $('.pk-bar'), note = $('.pk-note');
		const nightsLabel=count(S[S.key].nights, 'night').replace(/^\d+/, '<b>$&</b>');
		if ($('.pk-nlabel').innerHTML !== nightsLabel) $('.pk-nlabel').innerHTML=nightsLabel;
		const ready = n === all.length, normal = S.key === 'normal', days = normal ? 12 : 40;
		$('.pk-status-title').textContent = ready ? 'All packed' : days + ' days to go';
		$('.pk-wet').textContent = ready ? 'Leaves in ' + days + ' days' : normal ? (S.normal.nights > 1 ? 'Chengdu · rain on 2 of ' + (S.normal.nights + 1) + ' days' : 'Chengdu · rain every day') : 'Last call opens the day before';
		$('.pk-plabel').innerHTML = `<b>${n}</b> of ${all.length} packed`;
		bar.style.setProperty('--fill', pct + '%');
		bar.setAttribute('aria-valuenow', pct);
		$('.pk-lc use').setAttribute('href', left ? '#pk-alert' : '#pk-check');
		$('.pk-lcn').textContent = left ? left + ' left' : 'Clear';
		note.className = `pk-note${S.last ? ' on' : ''}${left ? '' : ' clear'}`;
		note.innerHTML = S.last ? svg(left ? 'alert' : 'check') + (left ? `<div><b>${count(left, 'essential')} still to pack</b>Only unpacked essentials are shown.</div>`
			: '<div><b>Every essential is packed</b>Your last-call check is clear.</div>') + '<button type="button" data-act="last">Show everything</button>' : '';
		cubes.querySelectorAll('.pk-cube').forEach(cube => {
			const ci = all.filter(i => i.cat === cube.dataset.cat), p = ci.filter(i => i.packed).length;
			cube.classList.toggle('done', p === ci.length);
			cube.querySelector('.pk-num').textContent = p === ci.length ? 'Packed' : `${p} of ${ci.length}`;
			cube.querySelector('.pk-cbar').style.setProperty('--fill', p / ci.length * 100 + '%');
			cube.querySelectorAll('.pk-group').forEach(g => {
				const gi = ci.filter(i => i.group === g.dataset.group);
				g.querySelector('.pk-gcount').textContent = gi.filter(i => i.packed).length + '/' + gi.length;
			});
		});
	}

	function tick(el, packed) {
		const id = el.dataset.id, leaving = packed && (S.hide || S.last);
		S[S.key][id] = packed;
		el.classList.toggle('packed', packed);
		el.classList.toggle('leaving', leaving);
		refresh();
		later(() => {
			const focused = el.contains(document.activeElement), top = scroller.scrollTop;
			const next = [...cubes.querySelectorAll('.pk-item:not(.leaving)')].find(r => el.compareDocumentPosition(r) & 4);
			render();
			scroller.scrollTop = top;
			if (focused) pjFocus(leaving ? next ? box(next.dataset.id) : $('.pk-lc') : box(id));
		}, leaving ? 300 : 260, true);
	}

	function nights(d) {
		const L = S[S.key], before = items();
		L.nights = Math.max(1, Math.min(120, L.nights + d));
		items().forEach((i, k) => {
			const out = cubes.querySelector(`[data-id="${i.id}"] output`);
			if (!out || i.qty === before[k].qty) return;
			out.textContent = i.qty;
			out.classList.remove('pk-bump'); void out.offsetWidth; out.classList.add('pk-bump');
		});
		refresh();
		$('.pk-nlabel b').classList.add('pk-pop');
	}

	root.addEventListener('click', e => {
		const el = e.target.closest('[data-act], .pk-label, .pk-ti'), act = el && el.dataset.act;
		if (!el) return;
		if (!act) el.parentNode.querySelector('input').click();
		else if (act === 'list' && S.key !== el.dataset.key) { S.key = el.dataset.key; render(); scroller.scrollTop = 0; }
		else if (act === 'nights') nights(+el.dataset.d);
		else if (act === 'hide') { S.hide = !S.hide; render(); }
		else if (act === 'last') { S.last = !S.last; render(); if (el.closest('.pk-note')) $('.pk-lc').focus(); }
		else if (act === 'fold') {
			const cube = el.closest('.pk-cube'), cat = cube.dataset.cat, open = S.folded.delete(cat);
			if (!open) S.folded.add(cat);
			cube.classList.toggle('collapsed', !open);
			el.setAttribute('aria-expanded', open);
		} else if (act === 'qty') {
			const id = el.closest('.pk-item').dataset.id, it = items().find(i => i.id === id);
			const q = el.parentNode.querySelector('output').textContent = S[S.key][id + '#'] = Math.max(1, Math.min(99, it.qty + +el.dataset.d));
			el.closest('.pk-item').classList.toggle('one', q === 1);
		}
	});
	root.addEventListener('change', e => tick(e.target.closest('.pk-item'), e.target.checked));
	root.addEventListener('animationend', e => e.target.classList.remove('pk-pop', 'pk-bump'));

	root.addEventListener('demo:stop', e => {
		touched = true;
		if (previewing) { previewing = false; stop(); tap.className = 'pk-tap'; }
	});
	function moveTap(el, jump) {
		const r = el.getBoundingClientRect(), p = root.getBoundingClientRect(), k = root.offsetWidth / p.width;
		tap.style.transition = jump ? 'none' : '';
		tap.style.translate = `${(r.left + r.width / 2 - p.left) * k}px ${(r.top + r.height / 2 - p.top) * k}px`;
	}
	function preview() {
		if (previewing || touched || pjStill.matches) return;
		previewing = true;
		const plus = () => $('[data-act=nights][data-d="1"]'), head = c => () => $(`[data-cat="${c}"] .pk-chead`), to = (top, at) => later(() => scroller.scrollTo({ top, behavior: 'smooth' }), at);
		moveTap(head('Basics')(), true);
		later(() => tap.classList.add('on'), 60);
		[[head('Basics'), 450], [head('Hygiene'), 900], [plus, 2050], [plus, 2600], [head('Basics'), 3300], [() => $('.pk-lc'), 4000], [() => box('esim'), 5150], [() => $('.pk-note [data-act=last]'), 5850]].forEach(([get, at], k) => {
			if (k) later(() => moveTap(get()), at - 420);
			later(() => { tap.classList.remove('press'); void tap.offsetWidth; tap.classList.add('press'); get().click(); }, at);
		});
		/* The list follows the taps: stepper, Last call's note, back to top. */
		to(112, 950); to(222, 4050); to(0, 5900);
		later(() => tap.classList.remove('on'), 6050);
		later(() => { previewing = false; tap.className = 'pk-tap'; }, 6350);
	}

	root.addEventListener('demo:visible', () => later(preview, 250));
	root.addEventListener('demo:reset', () => {
		previewing = false;
		touched = false;
		stop(true);
		root.classList.add('pk-instant');
		tap.className = 'pk-tap';
		S = fresh();
		render();
		scroller.scrollTop = 0;
		requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('pk-instant')));
	});
	S = fresh();
	render();
}
