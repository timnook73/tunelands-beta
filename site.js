/* Gemeinsames Skript der Unterseiten (und das Menü der Startseite): Menü, Sprache, Links aus config.js, Einblenden. */
(function () {
  'use strict';
  var cfg = window.__KK_CFG__ || {};
  var sub = document.body.classList.contains('sub');
  var $ = function (id) { return document.getElementById(id); };
  var LANG = 'de';
  try { LANG = localStorage.getItem('kk-lang') || (/^de/i.test(navigator.language || '') ? 'de' : 'en'); } catch (e) { LANG = /^de/i.test(navigator.language || '') ? 'de' : 'en'; }
  var pick = function (v) { return (v && typeof v === 'object') ? (v[LANG] || v.de || v.en || '') : (v || ''); };

  /* Menü (Handy) */
  var menu = $('menu'), nav = $('nav');
  function setMenu(open) { if (!menu || !nav) return; nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  if (menu && nav) {
    menu.addEventListener('click', function (e) { e.stopPropagation(); setMenu(!nav.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', function (e) { if (!e.target.closest('#nav')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* Profilsymbol: wer angemeldet ist, sieht seinen Anfangsbuchstaben (profile.js merkt ihn sich) */
  window.tlMarkProf = function () {
    try {
      if (!localStorage.getItem('tl-session')) return;
      var ini = localStorage.getItem('tl-pinit');
      document.querySelectorAll('.profbtn').forEach(function (a) { a.classList.add('in'); if (ini) { a.textContent = ''; var b = document.createElement('span'); b.className = 'pinit'; b.textContent = ini; a.appendChild(b); } });
    } catch (e) { }
  };
  window.tlMarkProf();

  /* Sternenhimmel hinter allen Seiten: wenige, ruhig funkelnde Punkte (nur transform/opacity = Grafikkarte, kein Neuzeichnen) und ab und zu eine Sternschnuppe */
  (function () {
    if (document.querySelector('.sky')) return;
    var sky = document.createElement('div'); sky.className = 'sky'; sky.setAttribute('aria-hidden', 'true');
    var seed = 11, rnd = function () { return (seed = (seed * 16807) % 2147483647) / 2147483647; }, cols = ['#f6f1e6', '#f6f1e6', '#f6f1e6', '#c9d6f5', '#f3e9d2'], lay = ['', '', '', ''];
    for (var i = 0; i < 110; i++) { var k = i % 4, r = (.5 + rnd() * rnd() * 1.9).toFixed(1); lay[k] += '<circle cx="' + (rnd() * 1000).toFixed(0) + '" cy="' + (rnd() * 1000).toFixed(0) + '" r="' + r + '" fill="' + cols[(rnd() * cols.length) | 0] + '" fill-opacity="' + (.3 + rnd() * .5).toFixed(2) + '"/>'; }
    var VB = 'viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice"';
    sky.innerHTML = '<svg class="sg dr" ' + VB + '>' + lay[0] + '</svg><svg class="sg dr d2" ' + VB + '>' + lay[1] + '</svg>' +
      '<svg class="sg tw" ' + VB + '>' + lay[2] + '</svg><svg class="sg tw t2" ' + VB + '>' + lay[3] + '</svg><i class="shoot"></i><i class="shoot s2"></i>';
    document.body.insertBefore(sky, document.body.firstChild);
  })();

  /* App installieren (Handy, nur Startseite): Android/Chrome ueber beforeinstallprompt, iPhone mit Hinweis auf "Zum Home-Bildschirm" */
  (function () {
    if (sub || !/^https?:/.test(location.protocol)) return;
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (standalone || !(window.matchMedia && matchMedia('(max-width: 800px)').matches)) return;
    try { if (localStorage.getItem('tl-install-off') === '1') return; } catch (e) { }
    var en = (document.documentElement.lang || 'de').slice(0, 2) === 'en', ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), evt = null;
    var bar = document.createElement('div'); bar.className = 'inst'; bar.hidden = true;
    bar.innerHTML = '<img src="icon-192.png" alt="" width="40" height="40"><div class="it"><b>' + (en ? 'Install Tunelands' : 'Tunelands als App') + '</b><span></span></div><button type="button" class="ig"></button><button type="button" class="ix" aria-label="' + (en ? 'Close' : 'Schließen') + '">&times;</button>';
    var sp = bar.querySelector('span'), go = bar.querySelector('.ig');
    function show() { document.body.appendChild(bar); bar.hidden = false; }
    function off() { bar.hidden = true; try { localStorage.setItem('tl-install-off', '1'); } catch (e) { } }
    bar.querySelector('.ix').addEventListener('click', off);
    if (ios) {
      sp.textContent = en ? 'Tap Share, then “Add to Home Screen”.' : 'Tippe auf Teilen, dann „Zum Home-Bildschirm“.'; go.style.display = 'none'; setTimeout(show, 2500);
    } else {
      window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); evt = e; sp.textContent = en ? 'Opens like an app, works offline.' : 'Öffnet wie eine App und startet auch offline.'; go.textContent = en ? 'Install' : 'Installieren'; setTimeout(show, 2500); });
      go.addEventListener('click', function () { if (!evt) return; evt.prompt(); evt.userChoice.then(function () { evt = null; bar.hidden = true; }); });
      window.addEventListener('appinstalled', function () { bar.hidden = true; });
    }
  })();

  if (!sub) return;   // Startseite: Sprache, Fußzeile usw. macht app.js

  /* Sprache */
  function links() {
    var fb = pick(cfg.feedback), don = pick(cfg.donate);
    [['foot-fb', fb], ['foot-donate', don], ['about-fb', fb]].forEach(function (p) { var el = $(p[0]); if (el && p[1]) { el.href = p[1]; el.classList.remove('hidden'); } });
    Array.prototype.forEach.call(document.querySelectorAll('[data-fb]'), function (el) { if (fb) el.href = fb; else el.classList.add('hidden'); });
    Array.prototype.forEach.call(document.querySelectorAll('.kofi-only'), function (el) { el.classList.toggle('hidden', !don); });
    var s = $('aboutsocial');
    if (s && cfg.social) {
      s.textContent = '';
      [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube']].forEach(function (k) { if (!cfg.social[k[0]]) return; var a = document.createElement('a'); a.href = cfg.social[k[0]]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = k[1]; s.appendChild(a); });
    }
    if (cfg.social) ['instagram', 'tiktok', 'youtube'].forEach(function (n) { var a = document.querySelector('.f-soc .fsoc-' + n); if (!a) return; if (cfg.social[n]) a.href = cfg.social[n]; else a.classList.add('hidden'); });
    if (cfg.beta && $('betachip')) $('betachip').hidden = false;
  }
  function apply() {
    document.documentElement.lang = LANG;
    var b = document.body, t = b.getAttribute('data-title-' + LANG), d = b.getAttribute('data-desc-' + LANG), m = document.querySelector('meta[name=description]');
    if (t) document.title = t;
    if (m && d) m.setAttribute('content', d);
    links();
  }
  var lb = $('lang');
  if (lb) lb.addEventListener('click', function () { LANG = LANG === 'de' ? 'en' : 'de'; try { localStorage.setItem('kk-lang', LANG); } catch (e) { } apply(); });
  apply();
  /* Sprache nachziehen: Zurueck-/Vor-Navigation holt Seiten aus dem Zwischenspeicher des Browsers (bfcache) - dort steht noch die alte Sprache; auch Wechsel in einem anderen Tab */
  function resync() { try { var l = localStorage.getItem('kk-lang'); if (l && l !== LANG) { LANG = l; apply(); } } catch (e) { } }
  window.addEventListener('pageshow', function (e) { if (e.persisted) resync(); });
  window.addEventListener('storage', function (e) { if (e.key === 'kk-lang') resync(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) resync(); });

  /* Einblenden beim Scrollen (nicht bei „weniger Bewegung“) */
  try {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .08, rootMargin: '0px 0px -4% 0px' });
      Array.prototype.forEach.call(document.querySelectorAll('.pcard, .skel, .pv, .fmock, .pfmock, .bigsteps li, .phero .pin'), function (el, i) { el.classList.add('rv'); el.style.setProperty('--d', Math.min(i % 4, 4)); io.observe(el); });
    }
  } catch (e) { }

  /* Programmdateien für Offline-Start zwischenspeichern */
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () { });
})();
