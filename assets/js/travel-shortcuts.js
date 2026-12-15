/* The map and archive shortcuts also work while search results are open. */
(function () {
  'use strict';
  var nav = document.querySelector('.travel-portals');
  if (!nav) return;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  nav.querySelectorAll('[data-portal]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      var mapLink = link.dataset.portal === 'map';
      var target = document.querySelector(mapLink ? '.travel-atlas__layout' : '#travel-archive-title');
      if (!target) return;
      event.preventDefault();
      var form = document.getElementById('photo-search');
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
