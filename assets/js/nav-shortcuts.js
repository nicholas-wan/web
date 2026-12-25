// Loaded when a menu is requested. Keep the normal section links independent.
const groups = {
	work: ['Interactive demos', [
		['Plan a threat hunt', 'DSTA', 'work#demo-agentic', 'M12 2 21 5v6c0 5-4 9-9 11-5-2-9-6-9-11V5z M14 10.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0m-1 2.5 3 3'],
		['Classify a listing', 'Shopee', 'work#demo-shopee', 'M3 4h9l9 9-8 8-10-10z M9 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0'],
		['Review a profile', 'The League', 'work#demo-league', 'M14 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M2 21v-1a7 7 0 0 1 10-6.3 M14 18l2.5 2.5L22 15']
	]],
	projects: ['Project demos', [
		['SquashBot', 'Book a court', 'projects#demo-squashbot', 'images/projects/icon-squashbot.webp'],
		['Nag-bot', 'Household chores', 'projects#demo-nag-bot', 'images/projects/icon-nag-bot.svg'],
		['Finance tracker', 'Track net worth', 'projects#demo-finance-tracker', 'images/projects/icon-finance.svg'],
		['Travel Packing', 'Packing checklist', 'projects#demo-travel-packing', 'images/projects/icon-packing.svg'],
		['Mono Squash', 'Play a match', 'https://mono-squash.pages.dev/', 'images/projects/icon-squash.svg']
	]],
	personal: ['Photo albums', [
		['Our home', '10 photos', 'house', 'images/personal/house/house_12-480.webp'],
		['Pre-wedding', '25 photos', 'prewed', 'images/personal/prewed/0064-min-480.webp']
	]],
	travel: ['Explore', [
		['Animated journals', '10 trips, newest first', 'travel#demo-timeline', 'M6 3h12a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M4 19a2 2 0 0 1 2-2h14 M10 7l5 3-5 3z'],
		['Trip map', 'Trips by region', 'travel#demo-map', 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
		['Photo search', 'By place or subject', 'travel#demo-find', 'M14 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3 M2 16l6-6 3 3 M20 15.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 18.5l3 3']
	]]
};
const captions = {
	house: ['Living room','Display shelves','Entrance hall','Dining area','Kitchen counter','Galley kitchen','Hob and microwave','Dining table','Bathroom vanity','Main bedroom','Book at the foot of the bed'],
	prewed: ['By the reservoir','A kiss under the pines','Beneath the trees','Looking back with the bouquet','Forehead kiss','Looking across the water','Veil by the reservoir','Seated portrait','Adjusting the cuff','On the reservoir wall','Leaning back','Embrace by the Singapore Flyer','Holding hands by the Flyer','On the bench','Marina Bay Sands','Walking towards the skyline','Lifting the gown','Rooftop over Marina Bay','Outdoor portrait','Against the blue sky','On the grassy ridge','Blue train on the lawn','Hilltop kiss','Marina Bay embrace','Closing portrait']
};

const pop = document.createElement('div');
pop.className = 'nav-shortcuts';
pop.popover = 'auto';
let trigger, hover, leaveTimer;
export function dismiss() {
	if (trigger) pop.hidePopover();
}
export function leave(button) {
	if (!hover || trigger !== button) return;
	clearTimeout(leaveTimer);
	leaveTimer = setTimeout(() => {
		if (hover && trigger === button && !pop.matches(':hover,:focus-within') && !button.parentElement.matches(':hover')) dismiss();
	}, 240);
}
pop.onpointerenter = () => clearTimeout(leaveTimer);
pop.onpointerleave = () => leave(trigger);
matchMedia('(max-width:980px)').addEventListener('change', dismiss);
addEventListener('pagehide', dismiss);
function place() {
	if (!trigger) return;
	const box = trigger.getBoundingClientRect();
	if (box.bottom <= 0 || box.top >= innerHeight) return dismiss();
	const below = box.bottom + 12;
	// Keep every shortcut reachable even in a short split-screen window.
	const room = Math.max(box.top - 24, innerHeight - below - 12);
	pop.style.maxHeight = Math.max(0, room) + 'px';
	const above = box.top - pop.offsetHeight - 12;
	pop.style.top = (below + pop.offsetHeight > innerHeight - 12 && above >= 12 ? above : below) + 'px';
	pop.style.left = Math.max(12, Math.min(innerWidth - pop.offsetWidth - 12, box.left + (box.width - pop.offsetWidth) / 2)) + 'px';
}
pop.addEventListener('beforetoggle', event => {
	if (event.newState !== 'closed') return;
	clearTimeout(leaveTimer);
	hover = false;
	trigger.setAttribute('aria-expanded', 'false');
	trigger = null;
	removeEventListener('scroll', place);
	removeEventListener('resize', place);
});
export function show(button, key, byHover) {
	clearTimeout(leaveTimer);
	if (button === trigger) return;
	dismiss();
	hover = byHover;
	trigger = button;
	document.body.append(pop);
	fill(pop, key);
	pop.showPopover({source: button});
	if (!byHover && button.matches(':focus-visible')) pop.querySelector('a,button')?.focus({preventScroll:true});
	button.setAttribute('aria-expanded', 'true');
	place();
	addEventListener('scroll', place);
	addEventListener('resize', place);
}

function add(parent, tag, text) {
	const el = document.createElement(tag);
	if (text) el.textContent = text;
	parent.append(el);
	return el;
}
// Shortcut links and pictures are written from the site root, so resolve them
// there: the 404 page is also served at nested paths (19 Dec 2026).
const siteRoot = new URL('../../', import.meta.url);
function destination(parent, name, sub, href, art) {
	const a = add(parent, 'a');
	a.href = href.startsWith('#') ? href : new URL(href, siteRoot).href;
	if (art && art.startsWith('M')) {
		a.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + art + '"/></svg>';
	} else if (art) {
		const image = add(a, 'img');
		image.alt = '';
		image.loading = 'lazy';
		image.src = new URL(art, siteRoot).href;
	}
	const label = add(a, 'span');
	add(label, 'strong', name);
	add(label, 'small', sub);
	a.onclick = event => {
		if (!isPlainClick(event)) return;
		if (trigger) pop.hidePopover();
		if (a.href === location.href && a.hash.startsWith('#demo-')) land();
	};
	return a;
}

document.getElementById('navPanel').addEventListener('keydown', event => {
	if (event.key === ' ' && event.target.matches('.links a[role="button"]')) {
		event.preventDefault();
		event.target.click();
	}
});

export function fill(panel, key) {
	const [heading, entries] = groups[key];
	const slug = location.pathname.split('/').pop().replace(/\.html$/, '');
	const album = key === 'personal' && captions[slug];
	const list = album ? document.querySelectorAll('#main img.content-image') :
		key === 'travel' ? document.querySelectorAll('#main h2[id^="trip-section-"]') : [];
	panel.replaceChildren();
	panel.scrollTop = 0;
	panel.dataset.section = key;
	const title = add(panel, 'div');
	title.className = 'nav-topic';
	function overview() {
		if (panel === pop) return;
		const labels = {work:'All work', projects:'All projects', personal:'Timeline', travel:'All travel'};
		panel.previousElementSibling.querySelectorAll('a').forEach(a => {
			const icon = a.querySelector('.nav-icon').dataset.icon;
			if (icon === 'index') return;
			a.setAttribute('role', 'button');
			a.setAttribute('aria-expanded', String(icon === key));
			if (icon === key) add(title, 'a', labels[key] + ' →').href = a.href;
		});
	}
	if (!list.length) {
		title.textContent = panel !== pop && key === 'work' ? 'Demos' : heading;
		overview();
		const grid = add(panel, 'div');
		grid.className = 'nav-cards';
		if (key === 'work' || key === 'travel') grid.classList.add('nav-list');
		entries.forEach(item => destination(grid, ...item));
		return;
	}
	title.textContent = album ? entries.find(item => item[2] === slug)[0] :
		document.querySelector('#main h1').textContent.trim();
	// Keep long destination names within the two-line heading on narrow phones.
	if (panel !== pop && !album) title.textContent = title.textContent.replace(/ travel journal$/, '');
	overview();
	const jump = add(panel, 'button', album ? 'Jump to a photo' : 'Jump to a chapter');
	add(jump, 'b', String(list.length));
	// Use the photograph already on screen for the phone's fixed-height preview.
	if (panel !== pop) {
		const cover = album ? list[0] : document.querySelector('.journal-banner');
		if (cover?.complete && cover.naturalWidth) {
			jump.style.setProperty('--cover', 'url("' + cover.currentSrc + '")');
			jump.className = 'nav-photo-jump';
		}
	}
	jump.onclick = () => {
		jump.remove();
		title.querySelector('a')?.remove();
		const back = add(title, 'button', '← Back');
		back.onclick = () => {
			fill(panel, key);
			place();
			panel.querySelector('button').focus({preventScroll:true});
		};
		const rows = add(panel, 'div');
		rows.className = 'nav-entries';
		list.forEach((item, i) => {
			if (album) {
				const photo = item.srcset.split(',')[0].trim().split(' ')[0] || item.src;
				destination(rows, album[i] || item.alt, 'Photo ' + (i+1), '#demo-photo-' + (i+1), photo);
			} else {
				const parts = item.textContent.trim().match(/^(Day \d+) – (.+)$/);
				destination(rows, parts ? parts[2] : item.textContent.trim(), parts ? parts[1] : 'Chapter ' + (i+1), '#' + item.id);
			}
		});
		place();
		back.focus({preventScroll:true});
	};
}

// Use each page's own controls, including the project switcher and the map loader.
export function land() {
	const key = location.hash.slice(6);
	if (key.startsWith('photo-')) {
		// The gallery reserves space on the wrapper while distant images are hidden.
		const photo = document.querySelectorAll('#main img.content-image')[Number(key.slice(6)) - 1];
		return photo?.parentElement.scrollIntoView({block:'center', behavior:'instant'});
	}
	if (key === 'timeline') {
		document.querySelector('.journal-show-all[aria-pressed="true"]')?.click();
		return document.querySelector('[data-portal="journals"]')?.click();
	}
	if (key === 'map') return document.querySelector('[data-portal="map"]')?.click();
	if (key === 'find') {
		const input = document.getElementById('photo-search-input');
		input?.focus({preventScroll:true});
		input?.scrollIntoView({block:'center'});
		return;
	}
	const demo = document.getElementById(key)?.querySelector('.app-demo');
	if (demo) {
		if (matchMedia('(min-width:981px)').matches) document.getElementById('tab-' + key)?.click();
		demo.scrollIntoView({block:'center',behavior:'instant'});
		if (key === 'squashbot') return;
		const card = demo.closest('.app-card'), calm = e => e.target.blur();
		// The view opens by script: drop the focus it sets until a tap or key, so no ring is drawn.
		if (!document.activeElement?.matches(':focus-visible')) {
			card.addEventListener('focusin', calm);
			['pointerdown','keydown'].forEach(t => addEventListener(t, () => card.removeEventListener('focusin', calm), {once:true, capture:true}));
		}
		card.querySelector('.pj-try')?.click();
		return;
	}
	// The threat hunt walkthrough is always open in its card and plays once it is on screen:
	// show all of it when it fits, else its title, control and console.
	if (key === 'agentic') {
		const hunt = document.querySelector('#agentic-ai .hunt');
		return hunt?.scrollIntoView({block: hunt.offsetHeight < innerHeight - 80 ? 'center' : 'start', behavior:'instant'});
	}
	if (!['league','shopee'].includes(key)) return;
	const section = document.querySelector('[data-company="' + key + '"]');
	const chip = section?.querySelector('.internship-demo-peek__chip');
	if (chip?.getAttribute('aria-expanded') === 'false') chip.click();
	else section?.querySelector('.internship-demo-card')?.scrollIntoView({block:'center'});
}
