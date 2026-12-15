/* The map and archive shortcuts also work while search results are open. */
(function () {
  'use strict';
  var nav = document.querySelector('.travel-portals');
  if (!nav) return;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  var form = document.getElementById('photo-search');
  var examples = form && form.querySelector('.photo-search__meta');
  var phone = matchMedia('(max-width: 736px)');

  // On phones, blur hides the example searches between press and release.
  // Hold their space until the browser has picked the click target, then
  // restore the layout before the shortcut measures its scroll destination.
  document.addEventListener('mousedown', function (event) {
    if (event.button !== 0 || !phone.matches || !examples || form.contains(event.target) ||
        !form.contains(document.activeElement) || !examples.offsetHeight) return;
    var previous = form.style.minHeight;
    var timer;
    form.style.minHeight = form.getBoundingClientRect().height + 'px';

    function restore() {
      clearTimeout(timer);
      form.style.minHeight = previous;
      document.removeEventListener('click', restore, true);
      document.removeEventListener('mouseup', release, true);
      document.removeEventListener('dragend', restore, true);
      window.removeEventListener('blur', restore);
    }
    // A release outside the pressed element can end without a click.
    function release() { timer = setTimeout(restore, 0); }
    document.addEventListener('click', restore, true);
    document.addEventListener('mouseup', release, true);
    document.addEventListener('dragend', restore, true);
    window.addEventListener('blur', restore);
  }, true);

  nav.querySelectorAll('[data-portal]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      var mapLink = link.dataset.portal === 'map';
      var target = document.querySelector(mapLink ? '.travel-atlas__layout' : '#travel-archive-title');
      if (!target) return;
      event.preventDefault();
      var clear = form && form.querySelector('[data-clear]');
      if (clear && (form.q.value || form.classList.contains('is-active'))) clear.click();
      requestAnimationFrame(function () {
        if (mapLink && matchMedia('(max-width:520px)').matches) {
          var opener = document.querySelector('[data-map-open]');
          if (opener) { opener.click(); return; }
        }
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        var margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        var edge = mapLink && target.previousElementSibling || target; // map: its heading
        window.scrollTo({ top: window.scrollY + edge.getBoundingClientRect().top - margin, behavior: reduced.matches ? 'instant' : 'smooth' });
      });
    });
  });
})();
