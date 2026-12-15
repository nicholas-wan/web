// Only explicitly tagged photos get actions. Keep each map query separate
// from the local name a visitor might want to paste into another app.
const places = {
  tower: ['Nidec Kyoto Tower', 'ニデック京都タワー', '京都市下京区東塩小路町721-1'],
  ala: ['Ala Hotel Kyōto', 'アルアホテル京都', '京都市'],
  museum: ['Nintendo Museum', 'ニンテンドーミュージアム', '宇治市'],
  sandbar: ['Amanohashidate', '天橋立', '京都府宮津市'],
  ine: ['Ine Fishing Village', '伊根の舟屋', '京都府伊根町'],
  cafe: ['café du pin', 'カフェ・ドゥ・パン', '天橋立'],
  grill: ['Yakiniku', '焼肉とビール 市場小路 四条烏丸店', '京都市']
};

export function render(context, key, city) {
  if (!places[key]) return;
  const [name, local, area] = places[key];
  const caption = context.parentNode;
  const pair = document.createElement('div');
  pair.className = 'place-pair';
  pair.innerHTML = `
    <span class="place-names"><strong></strong><span lang="ja"></span></span>
    <a class="place-pin" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></svg>Maps
    </a>
    <button class="name-copy" type="button">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1"/></svg>
      <span>Copy name</span>
    </button>`;
  pair.querySelector('strong').textContent = name;
  pair.querySelector('[lang]').textContent = local;
  const link = pair.querySelector('a');
  link.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(local + ' ' + area);
  link.setAttribute('aria-label', 'Open ' + name + ' in Google Maps (new tab)');
  const button = pair.querySelector('button');
  button.setAttribute('aria-label', 'Copy Japanese name for ' + name);
  const count = context.textContent.match(/\d+ of \d+/);
  const detail = count ? city + ' · ' + count[0] : context.textContent;
  context.textContent = detail;
  caption.replaceChildren(pair, context);

  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(local);
    } catch {
      if (button.closest('.lightbox.is-visible')) window.prompt('Copy Japanese name', local);
      return;
    }
    if (!button.closest('.lightbox.is-visible')) return;
    clearTimeout(timer);
    const label = button.querySelector('span');
    label.textContent = 'Copied';
    context.textContent = 'Japanese name copied';
    context.classList.add('success');
    timer = setTimeout(() => {
      label.textContent = 'Copy name';
      context.textContent = detail;
      context.classList.remove('success');
    }, 2000);
  });
}
