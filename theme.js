/* شركة جوكر — مبدّل الستايل
   كل الستايلات توكنز في theme.css، والاختيار بيتحفظ على الجهاز. */
(function () {
  'use strict';

  var LS = 'joker-company.theme.v1';

  var THEMES = [
    { id: 'royal',    label: 'ملكي',  sw: '#e6bd63', meta: '#08090b' },
    { id: 'midnight', label: 'ليلي',  sw: '#7fb3ff', meta: '#060a12' },
    { id: 'emerald',  label: 'زمردي', sw: '#5fd0a8', meta: '#05100c' },
    { id: 'rose',     label: 'وردي',  sw: '#ff8fb1', meta: '#0d070a' },
    { id: 'day',      label: 'أبيض',  sw: '#e8e4dc', meta: '#f6f5f2' },
    { id: 'pixel',    label: 'بكسل',  sw: '#7fd6a0', meta: '#0a0c0e' }
  ];

  function known(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return null;
  }

  function apply(id) {
    var t = known(id) || THEMES[0];
    document.documentElement.setAttribute('data-theme', t.id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.meta);
    try { localStorage.setItem(LS, t.id); } catch (e) {}
    paint();
  }

  function current() {
    var saved = '';
    try { saved = localStorage.getItem(LS) || ''; } catch (e) {}
    return known(saved) ? saved : 'royal';
  }

  function paint() {
    var bar = document.getElementById('jv-themebar');
    if (!bar) return;
    var on = current();
    var btns = bar.querySelectorAll('.jv-theme');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-on', btns[i].getAttribute('data-theme-id') === on);
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-theme-id') === on ? 'true' : 'false');
    }
  }

  function build() {
    if (document.getElementById('jv-themebar')) return;
    var tabs = document.getElementById('jv-tabs');
    if (!tabs || !tabs.parentNode) return;
    var bar = document.createElement('div');
    bar.className = 'jv-themebar';
    bar.id = 'jv-themebar';
    bar.innerHTML = '<span class="jv-themebar-label">الستايل</span><div class="jv-themes" role="group" aria-label="ستايل التطبيق">'
      + THEMES.map(function (t) {
        return '<button type="button" class="jv-theme" data-theme-id="' + t.id + '" style="--sw:' + t.sw + '">'
          + '<i aria-hidden="true"></i>' + t.label + '</button>';
      }).join('')
      + '</div>';
    bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('.jv-theme');
      if (!b) return;
      apply(b.getAttribute('data-theme-id'));
    });
    tabs.parentNode.insertBefore(bar, tabs.nextSibling);
    paint();
  }

  apply(current());

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }

  window.JVTHEME = { apply: apply, current: current, themes: THEMES };
})();
