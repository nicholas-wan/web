/* Finance demo: the app's phone tabs (app/index.html) and words; data invented. */
const NW = [112840, 113730, 114570, 114040, 115740, 116880, 117790, 117110, 119010, 121820, 122210, 123456];
/* Statements run to E, the end of last month. */
const E = new Date; E.setDate(0);
const SY = E.getFullYear(), SM = E.getMonth(), mo = (k, y) => { const t = SY * 12 + SM + k; return MO[t % 12] + (y ? ' ' + (t / 12 | 0) : ''); };
const ST = mo(0, 1), LAST = E.getDate() + ' ' + ST, MONTHS = NW.map((_, i) => mo(i - 11, 1));
const wd = (d, back = 0) => WD[new Date(SY, SM - back, d).getDay()] + ` ${d} ` + mo(-back);
const LO = Math.min(...NW), Y = v => 52 - (v - LO) / (Math.max(...NW) - LO) * 46;
const F = [0, 2].map(d => new Intl.NumberFormat('en-SG', { minimumFractionDigits: d, maximumFractionDigits: d }));

/* Amounts read "S$1,234"; M adds the markup Hide amounts masks. */
const money = (n, d, sign) => (sign ? '+' : '') + 'S$' + F[d ? 1 : 0].format(n);
const M = h => h.replace(/S\$([\d,.]*\d)/g, '<span class="f-m">S$<span class="f-d">$1</span></span>');
const icon = (id, c = '') => `<svg class="f-ic ${c}" aria-hidden="true"><use href="#fi-${id}"/></svg>`;
const rows = s => s.split(';').map(r => r.split('|'));

const CATS = [
	['food', 'Food &amp; dining', 288, 'Watami 30 74.56|Starbucks 22 18.4|Ya Kun 18 5.04|McDonald’s 11 32.8|Watami 4 100'],
	['transport', 'Transport', 104, 'SimplyGo 31 24.96|Grab 24 11.44|TADA 19 7.6|Grab 16 8.8|SimplyGo 8 23.2|Grab 3 8'],
	['travel', 'Travel', 180, 'Trip.com 27 164.8|KKday 27 67.2|Klook 14 16'],
	['delivery', 'Grab + Foodpanda', 224, 'GrabFood 29 67.32|Foodpanda 23 37.08|GrabFood 15 56.6|GrabFood 9 25.92|Foodpanda 2 29.08'],
	['games', 'Games', 120, 'Steam 26 47.92|HoYoverse 20 18.48|Kuro Games 13 35.2|Steam 5 50.4'],
	['flag', 'Possible card testing', 0, 'Uber 27 4.9|Spotify 27 12.3|Netflix 27 19.5']
].map(([k, n, t, s]) => {
	const c = { k, n, t }, tx = c.tx = s.split('|').map(r => { const p = r.split(' '), amt = +p.pop(), day = Math.min(+p.pop(), E.getDate()); return { who: p.join(' '), day, amt, c }; });
	return c;
});
function summary(c) {
	const {t} = c;
	const v = c.v = Math.round(c.x = sum(c.tx)), pc = Math.round((v - t) / t * 100);
	c.tone = Math.abs(pc) < 5 ? '' : pc > 0 ? 'f-bad' : 'f-good';
	c.vs = (Math.abs(pc) < 5 ? 'in line with' : (pc > 0 ? '+' : '−') + Math.abs(pc) + '% vs') + ' typical ' + money(t);
	return c;
}
const FLAG = CATS.pop();
FLAG.tone = 'f-bad';
FLAG.vs = '3 small charges (S$20.00 or less each) on one day from 3 merchants never seen before, S$36.70 in total';
FLAG.x = FLAG.tx.reduce((n, r) => n + r.amt, 0);
const ALL = CATS.concat(FLAG).flatMap(c => c.tx).sort((a, b) => b.day - a.day);
/* Per person: premiums, cash %, policies, past, shortfall; cover needed, in force (S$k): death, TPD, CI. */
const INS = [[1296, 58, 4, '1 past', 'S$60k on critical illness', 240, 260, 240, 260, 120, 60], [872, 71, 3, 'none past', 'S$40k on death and S$40k on TPD', 160, 120, 160, 120, 100, 100]];
/* Home register; 1 needs info, 2 covered, 3 no active cover. */
const HOME = rows(`FortyTwo sofa|1|Cost to confirm|;Hitachi fridge|2|Ends 2 ${mo(4, 1)}|S$860;Daikin aircon|2|Ends 14 ${mo(17, 1)}|S$1,712;Rinnai hob|2|Ends 20 ${mo(32, 1)}|S$344;Bosch washer|3|Expired · 9 ${mo(-2, 1)}|S$476`);

const row = (attrs, cls, ico, title, sub, end, tag = 'button') => `<${tag} class="f-row ${cls}" ${attrs}><span class="f-ico">${icon(ico)}</span><span class="f-rt"><span>${title}</span><span>${sub}</span></span>${end}${tag < 'c' ? icon('right', 'f-chev') : ''}</${tag}>`;
const info = (ico, title, sub, end) => row('', '', ico, title, sub, `<span class="f-rv">${end}</span>`, 'div');
const ALERT_ICONS = { Uber: 'images/projects/uber.png', Spotify: 'images/projects/spotify.png', Netflix: 'images/projects/netflix.png' };
const LOGO = 'Grab Foodpanda Klook Steam SimplyGo Ya Trip FortyTwo Hitachi Daikin Rinnai Bosch Watami Starbucks McDonald TADA KKday HoYoverse Kuro'.split(' ');
const line = (cls, who, sub, end, tag = 'div') => `<${tag} class="f-tr ${cls}"><span class="f-ini" style="${ALERT_ICONS[who] ? `background-image:url(${ALERT_ICONS[who]})` : `--i:${LOGO.findIndex(n => who.startsWith(n))}`}" aria-hidden="true"></span><span class="f-tn"><span>${who}</span><span>${sub}</span></span><span class="f-ta">${end}</span></${tag.slice(0, 6)}>`;
const txs = (list, back = 0) => `<div>${list.map((r, i) =>
	(i && list[i - 1].day === r.day ? '' : `<div class="f-day">${wd(r.day, back)}</div>`) +
	line('c-' + r.c.k, r.who, r.c === FLAG ? 'New merchant' : r.c.n, '−' + money(r.amt, 2), r.c === FLAG ? 'button data-act="risk"' : 'div')).join('')}</div>`;
const T = t => `<div class="f-title">${t}</div>`;
const seg = (names, on, c = 'f-seg', b = 0) => `<div class="${c}">${names.map((n, i) => `<button data-sub="${i + b}" aria-pressed="${i + b === on}">${n}</button>`).join('')}</div>`;
const tiles = t => `<div class="f-stats">${t.map(([l, v, s = '']) => `<span>${l}<b>${v}</b><small>${s}</small></span>`).join('')}</div>`;
const card = (lbl, fig, note) => `<div class="f-card"><span class="f-lbl">${lbl}</span><span class="f-fig">${fig}</span><span class="f-note">${note}</span></div>`;
const hero = link => {
	const line = NW.map((v, i) => (i ? 'L' : 'M') + (i * 300 / 11).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
	const short = m => m.slice(0, 3) + ' ’' + m.slice(-2);
	return `<div class="f-worth">${link ? `<button class="f-lbl" data-tab="wealth">Net worth${icon('right')}</button>` : '<span class="f-lbl">Net worth</span>'}<span class="f-fig">${money(NW[11])}</span>
<span class="f-chg"><span><b class="f-good">${money(NW[11] - NW[9], 0, 1)}</b> since your visit on 14 ${mo(-2)}</span><span>${money(NW[11] - NW[0], 0, 1)} <span class="f-good">(+${((NW[11] - NW[0]) / NW[0] * 100).toFixed(1)}%)</span> since 8 ${MONTHS[0]}</span></span>
<div class="f-trend"><div class="f-spark" tabindex="0" role="slider" aria-label="Net worth by month" aria-valuemin="0" aria-valuemax="11">
<svg viewBox="0 0 300 56" preserveAspectRatio="none" aria-hidden="true"><path fill="url(#fi-fill)" d="${line}L300 56L0 56Z"/><path d="${line}"/><path d="M300 6h0" stroke-width="14" opacity=".2"/><path d="M300 6h0" stroke-width="6"/><line y1="0" y2="56"/></svg></div>
<span class="f-axis"><span>${short(MONTHS[0])}</span><span>${short(MONTHS[11])}</span></span></div></div>`;
};
// The selected statement never changes the current balance. Older sample
// ledgers are scaled copies without the current statement's flagged charges.
let period = 0;
const ledger = [ALL, ...[1.32, 1.25].map(scale => ALL.filter(r => r.c !== FLAG)
	.map(r => ({...r, day: Math.min(r.day,28), amt: Math.round(r.amt * scale * 100) / 100})))];
const sum = list => list.reduce((n, r) => n + r.amt, 0);
const samples = [
	[3370, Math.round(sum(ALL)), 900],
	[3220, Math.round(sum(ledger[1])), 800],
	[3250, Math.round(sum(ledger[2])), 700],
	[3150, 1295, 720], [3200, 1471, 780], [3280, 1160, 750],
	[3150, 1385, 700], [3150, 1125, 690]
];
const breakdowns = ledger.map(month => CATS.map(c => summary({...c, tx: month.filter(r => r.c === c)})));
const selected = () => mo(-period,true);
function statement() {
	const [salary, spend, invested] = samples[period];
	const names = ['Salary credits', 'Card spending', 'Net invested'];
	const metric = (glyph, label, note, amount, link = false) => row(link ? 'data-tab="activity"' : '', link ? '' : 'f-pv',
		glyph, label, note, '<b>' + money(amount) + '</b>', link ? 'button' : 'div');
	const range = end => mo(-end-2, (SM-end+12)%12 < 2) + '–' + mo(-end, true);
	const changes = names.map((_, i) => {
		const total = end => samples.slice(end, end+3).reduce((n, a) => n + a[i], 0);
		const now = total(period), prior = total(period + 3);
		return {now, prior, delta: now - prior};
	});
	const pct = (value, base) => {
		const n = Math.round(100 * (value/base - 1));
		return n ? (n > 0 ? '+' : '−') + Math.abs(n) + '% vs ' : 'Same as ';
	};
	const cards = changes[1];
	const median = samples.slice(period, period + 6).map(a => a[1]).sort((a,b) => a-b);
	const avg = Math.round(Math.abs(cards.delta / cards.prior * 100));
	return `<div class="f-picker">Statement<div><button data-period="1" aria-label="Previous statement" ${period === ledger.length - 1 ? 'disabled' : ''}>${icon('right')}</button><select aria-label="Statement month">${ledger.map((_, i)=>`<option value="${i}"${i === period ? ' selected' : ''}>${mo(-i, true)}</option>`).join('')}</select><button data-period="-1" aria-label="Next statement" ${period === 0 ? 'disabled' : ''}>${icon('right')}</button></div></div>
<div class="f-list f-month">
${metric('wallet',names[0],pct(salary,PAY)+'regular salary',salary)}
${metric('spending',names[1],pct(spend,(median[2]+median[3])/2)+'6-statement median',spend,true)}
${metric('statements','Left over','Salary less card spending',salary-spend)}
${metric('up',names[2],pct(invested,800)+'monthly average',invested)}
</div>
<details class="f-list f-compare"><summary>3-month totals<span>${range(period)}</span></summary>
<p>Change from ${range(period+3)}</p>
<table><thead><tr><th>Measure</th><th>Total</th><th>Change</th></tr></thead><tbody>
${changes.map(({now,delta},i)=>`<tr class="${i===1?'':'f-pv'}"><th scope="row">${names[i]}</th><td>${money(now)}</td><td>${delta<0?'−':''}${money(Math.abs(delta),0,delta>0)}</td></tr>`).join('')}
</tbody></table><p>Card spending averaged ${money(cards.now/3)} a month, ${avg ? avg+'% '+(cards.delta<0?'lower':'higher') : 'about the same'}.</p></details>`;
}
function activity(games) {
	const rows = ledger[period].filter(r => !games || r.c.k === 'games');
	return T('Activity') + seg(['Transactions','Games'], games) +
		`<div class="f-cnt">${rows.length} ${games ? 'purchases' : 'card transactions'}<b>${money(sum(rows))} spent</b></div>` + txs(rows, period);
}
/* Wealth's income follows the same salary credits as the statements. */
const PAY = 3250, PAID = Array.from({ length: SM + 1 }, (_, k) => samples[k] ? samples[k][0] : PAY).reduce((a, b) => a + b);
const YEAR = PAID + PAY * (11 - SM), FLOOR = PAID + 3000 * (11 - SM);
// Illustrative monthly balances. The bands reconcile to the same history as Overview.
const groups = ['Cash', 'CPF', 'Investments', 'Property', 'Liabilities'];
const balances = NW.map((v,i) => {
	// A sample purchase in month seven adds both the property and its loan.
	const ago = 11 - i, property = i < 6 ? 0 : 150000, debt = property ? 130000 + ago * 310 : 0;
	const cpf = 32000 - ago * 270, invested = 51360 - ago * 480;
	return [v + debt - cpf - invested - property, cpf, invested, property, -debt];
});
function breakdown() {
	const y = v => (108 - v / 2500).toFixed(1);
	const steps = values => values.map((v,i) => (i ? 'V' : 'M0 ') + y(v) + 'h25').join('');
	let sums = NW.map(() => 0);
	// Draw from the outside in so each band ends at the next asset boundary.
	const layers = groups.map((_,k) => {
		sums = balances.map((row,i) => (k === 4 ? 0 : sums[i]) + row[k]);
		return '<path class="g' + k + '" d="' + steps(sums) + 'V108H0Z"/>';
	}).reverse().join('');
	return `<div class="f-worth f-detail">
	<span class="f-lbl">Net worth</span><span class="f-fig">${money(NW[11])}</span>
	<span class="f-chg"><span class="f-good">${money(NW[11]-NW[0],0,1)} over 12 months</span></span>
	<div class="f-spark" tabindex="0" role="slider" aria-label="Net worth by month" aria-valuemin="0" aria-valuemax="11">
	<svg viewBox="0 0 300 166" preserveAspectRatio="none" aria-hidden="true">
	<g>${layers}</g><path class="f-grid" d="M0 28H300 M0 68H300 M0 148H300"/><path class="f-zero" d="M0 108H300"/><path class="f-net" d="${steps(NW)}"/><circle cx="298" cy="${y(NW[11])}" r="4" fill="white"/><line y1="0" y2="166"/></svg></div>
	<span class="f-axis"><span>${MONTHS[0]}</span><span>Home · ${mo(-5)}</span><span>${MONTHS[11]}</span></span>
	<div class="f-legend">${groups.map((name,k)=>`<button class="g${k}" type="button" data-group="${k}" aria-pressed="false">${name}<b></b></button>`).join('')}</div></div>`;
}
const PAGES = {
	overview: () => T('Overview') + `
<div class="f-ok">${icon('ok')}186 rows checked against their statements</div>${hero(true)}
<div class="f-list">${row('data-cat="flag"', 'is-bad', 'flag', 'Needs attention', 'Possible card testing' + (period ? ' · ' + mo(0) : ''), '<span class="f-badge">1</span>')}
${row('data-tab="spending"', '', 'spending', 'Key spending', selected() + ' against typical', `<span class="f-rv">${money(sum(ledger[period].filter(r => r.c !== FLAG)))}</span>`)}</div>
${statement()}
<details class="f-list"><summary class="f-row"><span class="f-ico">${icon('calendar')}</span>Coming up<span class="f-hint">2 renewals</span>${icon('right','f-chev')}</summary>
${info('wallet', 'Card membership', '3 ' + mo(2), 'S$196.20')}${info('shield', 'Home insurance', '12 ' + mo(2), 'S$88.00')}</details>`,
	/* The eye hides all of Wealth, as privacy.js hides #pane-wealth. */
	wealth: s => T('Wealth') + seg(['Income', 'Net worth', 'Investments'], s) + `<div class="f-page f-pv">${[
		`<div class="f-card"><span class="f-lbl">Income outlook · salary credits through ${ST}</span>${tiles([[SY + ' take-home pay so far', money(PAID), '+4.2% vs same period ' + (SY - 1)], [SY + ' take-home forecast', money(YEAR), money(FLOOR) + ' floor']])}</div>
<div class="f-card"><span class="f-lbl">Long-range forecast · 5% midpoint</span>${tiles([3, 5, 10].map(y => [y + ' years', money(YEAR * 1.05 ** y), 'in ' + (SY + y)]))}</div>`,
		breakdown(),
		card('Portfolio · 2 accounts', 'S$51,360', '<span class="f-pill">+S$3,940 (+8.3%)</span> past year') +
		`<div class="f-list">${info('wallet', 'Interactive Brokers', `statements to ${LAST} · <span class="f-good">✓ numbers tally</span>`, '+S$3,648')}${info('wallet', 'SRS', 'Phillip Securities (POEMS) · statement to ' + LAST, '+S$292')}</div>`
	][s]}</div>`,
	insurance: s => {
		const [p, cash, n, past, short, ...g] = INS[s], gap = i => g[i * 2] - g[i * 2 + 1];
		return T('Insurance') + seg(['You', 'Partner'], s) + `<div class="f-why">Cover short ${short}</div>
${tiles([['Total premiums', money(p), `${cash}% cash · ${100 - cash}% CPF`], ['Active policies', n, past]])}<div class="f-card"><span class="f-lbl">Where the cover falls short</span>${['Death', 'TPD', 'Critical illness'].map((b, i) => `<div class="f-gap">${b}<span class="f-${gap(i) > 0 ? 'bad">Short S$' + gap(i) + ',000' : 'good">Covered'}</span><i style="--w:${Math.min(100, g[i * 2 + 1] / g[i * 2] * 100)}%"></i></div>`).join('')}</div>`;
	},
	home: s => T('Home') + card('Your home · 5 items', 'S$3,392', 'Recorded home costs · 4 priced · 1 unpriced') +
		seg(['Needs info', 'Covered', 'No active cover'].map((n, i) => `${n}<b><i class="k${i + 1}"></i>${HOME.filter(h => h[1] == i + 1).length}</b>`), s, 'f-chips', 1) + `<div>${HOME.filter(h => !s || h[1] == s).map(([n, k, w, v]) => line('k' + k, n, w, v)).join('')}</div>`,
	activity,
	spending: () => `<div class="f-title">Key spending</div><div class="f-hint">${selected()} (bar) against your typical statement (tick). Tap one for its charges.</div>
<div class="f-list">${breakdowns[period].map(c => `<button class="f-row f-key c-${c.k}" data-cat="${c.k}"><span class="f-ico">${icon(c.k)}</span><span class="f-kn">${c.n}</span><span class="f-rv">${money(c.v)}</span>${icon('right', 'f-chev')}<span class="f-kd ${c.tone}">${c.vs}</span><span class="f-kb" aria-hidden="true"><i style="width:${c.v / 3.6}%"></i><b style="left:${c.t / 3.6}%"></b></span></button>`).join('')}</div>`,
	cat: c => `<div class="f-title">${c.n}</div><div class="f-sum">${money(c.x, 2)}</div><div class="f-hint ${c === FLAG ? 'f-bad' : ''}">${c === FLAG ? wd(27) + ' · tap a charge for its check' : `${c.tx.length} charges in ${selected()} · <span class="${c.tone}">${c.vs}</span>`}</div>${txs(c.tx,c === FLAG ? 0 : period)}`
};

export default function init(root) {
	const fd = root.querySelector('.fd');
	if (!fd || fd.dataset.ready) return;
	fd.dataset.ready = 1;
	const $ = s => fd.querySelector(s);
	const scroll = $('.f-scroll'), wrap = $('.f-sheet-wrap'), sheet = $('.f-sheet'), finger = $('.f-finger'), eye = $('[data-act="eye"]');
	const still = () => pjStill.matches;
	let tab, cat, sub, opener, savedTop = 0, timers = [], raf = 0, playing = false, touched = false, scrub;

	function render(push) {
		const c = cat && breakdowns[period].concat(FLAG).find(x => x.k === cat);
		$('.f-top').hidden = !!c; $('.f-bar').hidden = !c && tab !== 'spending';
		$('.f-back span').textContent = c && c !== FLAG ? 'Key spending' : 'Overview';
		scroll.innerHTML = M(`<div class="f-page${push && !still() ? ' is-push' : ''}">${c ? PAGES.cat(c) : PAGES[tab](sub[tab] ?? +(tab === 'wealth'))}</div>`);
		$('.f-top .f-title')?.remove();
		if (!$('.f-top').hidden) $('.f-mark').after($('.f-scroll .f-title'));
		fd.querySelectorAll('.f-tab').forEach(t => t.setAttribute('aria-pressed', t.dataset.tab === (tab === 'spending' ? 'overview' : tab)));
		scrub = $('.f-spark') && bindScrub();
	}
	function go(t) { tab = t; cat = null; render(); scroll.scrollTop = 0; }

	function bindScrub() {
		const worth = $('.f-worth'), spark = $('.f-spark'), fig = $('.f-fig'), axis = $('.f-axis'), mk = $('line');
		const rest = [fig.innerHTML, axis.innerHTML];
		const legend = [...worth.querySelectorAll('.f-legend b')];
		// Keep the selected band legible on touch screens as the reader scrubs.
		const bands = [...worth.querySelectorAll('g path')];
		legend.forEach((value,k) => {
			const button = value.parentNode;
			button.onclick = () => {
				const on = button.getAttribute('aria-pressed') !== 'true';
				legend.forEach((item,i) => item.parentNode.setAttribute('aria-pressed', on && i === k));
				bands.forEach(path => path.style.opacity = !on || path.classList.contains('g' + k) ? 1 : .18);
			};
		});
		const sync = i => legend.forEach((el,k) => el.innerHTML = M((k===4?'−':'') + money(Math.abs(balances[i][k]))));
		let idx = 11, down = false;
		const at = i => {
			idx = Math.max(0, Math.min(11, i));
			const x = legend.length ? idx * 25 + 12.5 : idx * 300 / 11;
			sync(idx);
			mk.setAttribute('x1', x); mk.setAttribute('x2', x);
			worth.classList.add('is-scrub');
			fig.innerHTML = M(money(NW[idx]));
			axis.innerHTML = `<span class="f-at">${MONTHS[idx]}</span>`;
			aria(idx);
		};
		const aria = i => { spark.setAttribute('aria-valuenow', i); spark.setAttribute('aria-valuetext', MONTHS[i] + (fd.classList.contains('is-masked') ? ', hidden' : ', ' + money(NW[i]))); };
		const end = () => { down = false; idx = 11; worth.classList.remove('is-scrub'); fig.innerHTML = rest[0]; axis.innerHTML = rest[1]; sync(11); aria(11); };
		const fromX = x => { const b = spark.getBoundingClientRect(); at(legend.length ? Math.floor((x - b.left) * 12 / b.width) : Math.round((x - b.left) * 11 / b.width)); };
		spark.addEventListener('pointerdown', e => { down = true; try { spark.setPointerCapture(e.pointerId); } catch (_) {} fromX(e.clientX); });
		spark.addEventListener('pointermove', e => { if (down) fromX(e.clientX); });
		['pointerup', 'pointercancel'].forEach(t => spark.addEventListener(t, () => { if (down) end(); }));
		spark.addEventListener('keydown', e => {
			const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
			if (k) { e.preventDefault(); at((worth.classList.contains('is-scrub') ? idx : 11) + k); } else if (e.key === 'Escape') end();
		});
		spark.addEventListener('blur', end);
		end();
		return { at, end, refresh: () => aria(idx) };
	}

	/* The check drawer in the app's words; a paired phone is a read-only copy. */
	function openSheet(user) {
		opener = user;
		sheet.innerHTML = `<div class="f-sh"><span><b>Medium priority check</b><span class="f-hint">${wd(27)} · 3 charges</span></span><button class="f-done" data-act="close">Done</button></div>
<p class="f-why">${FLAG.vs}</p><p class="f-hint">Refunds are netted before this check. This is an anomaly, not a fraud verdict.</p>
<button class="f-rec" disabled>I recognize this</button><div class="f-res is-no" role="status"><b>Read-only copy</b>Open Finances on the computer to save this.</div>`;
		if (user) sheet.setAttribute('aria-modal', 'true'); else sheet.removeAttribute('aria-modal');
		wrap.hidden = false;
		if (user) $('.f-done').focus();
	}
	function closeSheet() {
		if (wrap.hidden) return;
		wrap.hidden = true; sheet.innerHTML = '';
		pjFocus(opener);
		opener = null;
	}

	fd.addEventListener('change', e => {
		if (!e.target.matches('.f-picker select')) return;
		period = +e.target.value;
		// Keep the opened comparison open while the reader steps through months.
		const open = [...fd.querySelectorAll('details')].map(d => d.open);
		render();
		fd.querySelectorAll('details').forEach((d, i) => { d.open = open[i]; });
		pjFocus($('.f-picker select'));
	});
	fd.addEventListener('click', e => {
		const move = e.target.closest('[data-period]');
		if (move) {
			const select = $('.f-picker select');
			select.value = period + +move.dataset.period;
			select.dispatchEvent(new Event('change',{bubbles:true}));
			const next = $('.f-picker [data-period="' + move.dataset.period + '"]');
			if (!next.disabled) pjFocus(next);
			return;
		}
		const t = e.target.closest('[data-act],[data-tab],[data-cat],[data-sub]');
		if (!t) return;
		const a = t.dataset.act;
		if (a === 'eye') {
			const on = fd.classList.toggle('is-masked');
			scrub?.refresh();
			eye.setAttribute('aria-pressed', on);
			eye.setAttribute('aria-label', on ? 'Show amounts' : 'Hide amounts');
			eye.firstChild.firstChild.setAttribute('href', on ? '#fi-eye-off' : '#fi-eye');
		} else if (a === 'back') {
			const k = cat; cat = null; if (!k || k === 'flag') go('overview'); else render(); scroll.scrollTop = savedTop;
			pjFocus(k ? $(`[data-cat="${k}"]`) : $('[data-tab="spending"]'));
		} else if (a === 'close') closeSheet();
		else if (a === 'risk') openSheet(t);
		else if (t.dataset.tab) {
			if (t.classList.contains('f-lbl')) sub.wealth = 1;
			if (t.closest('.f-month')) sub.activity = 0;
			go(t.dataset.tab); pjFocus($(`.f-tab[data-tab="${tab === 'spending' ? 'overview' : tab}"]`));
		}
		else if (t.dataset.sub) { const i = +t.dataset.sub; sub[tab] = tab === 'home' && sub.home === i ? null : i; render(); $(`[data-sub="${i}"]`).focus(); }
		else { savedTop = scroll.scrollTop; cat = t.dataset.cat; render(1); scroll.scrollTop = 0; $('.f-back').focus(); }
	});
	fd.addEventListener('keydown', e => {
		if (!wrap.hidden && (e.key === 'Escape' || (e.key === 'Tab' && opener))) { e.preventDefault(); if (e.key === 'Tab') $('.f-done').focus(); else closeSheet(); }
		else if (e.key === 'Escape' && cat) $('.f-back').click();
	});

	const later = (ms, fn) => timers.push(setTimeout(fn, ms)), fc = (c, on) => finger.classList.toggle(c, on);
	const place = (el, fx) => {
		const r = fd.getBoundingClientRect(), b = el.getBoundingClientRect(), k = fd.offsetWidth / r.width || 1;
		finger.style.setProperty('--finger-x', (b.left - r.left + b.width * fx) * k + 'px');
		finger.style.setProperty('--finger-y', (b.top - r.top + b.height / 2) * k + 'px');
	};
	const sweep = (from, to, ms, done) => {
		const t0 = performance.now();
		fc('is-drag', 1);
		const step = now => {
			const p = Math.min(1, (now - t0) / ms), x = from + (to - from) * (p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
			place($('.f-spark'), x / 11);
			scrub.at(Math.round(x));
			if (p < 1) raf = requestAnimationFrame(step); else { fc('is-drag', 0); done(); }
		};
		raf = requestAnimationFrame(step);
	};
	const tap = (sel, ms, fn) => {
		later(ms, () => place($(sel), .5));
		later(ms + 350, () => fc('is-on', 1));
		later(ms + 550, () => fc('is-down', 1));
		later(ms + 700, () => { fc('is-down', 0); fc('is-on', 0); fn(); });
	};
	function play() {
		if (playing || touched || still()) return;
		playing = true;
		later(250, () => { place($('.f-spark'), 1); fc('is-on', 1); });
		later(650, () => {
			fc('is-down', 1);
			sweep(11, 3, 1500, () => sweep(3, 7, 650, () => {
				later(250, () => { fc('is-down', 0); scrub.end(); });
				tap('[data-cat="flag"]', 350, () => { cat = 'flag'; render(1); });
				tap('[data-act="risk"]', 2000, openSheet);
				tap('.f-done', 5600, closeSheet);
				tap('.f-back', 6800, () => go('overview'));
				later(7700, () => playing = false);
			}));
		});
	}
	function stop() {
		touched = true;
		if (!playing) return;
		playing = false;
		timers.forEach(clearTimeout); timers = [];
		cancelAnimationFrame(raf);
		finger.className = 'f-finger';
		if (scrub) scrub.end();
	}
	root.addEventListener('demo:stop', stop);

	function reset() {
		playing = true; stop(); touched = false;
		opener = null; closeSheet();
		if (fd.classList.contains('is-masked')) eye.click();
		period = 0; sub = {}; go('overview');
	}
	root.addEventListener('demo:visible', play);
	root.addEventListener('demo:reset', reset);
	reset();
}
