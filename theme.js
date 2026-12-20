/* Hell/Dunkel fuer Startseite und Unterseiten. Standard = dunkel; "auto" folgt der Systemeinstellung. Auswahl in localStorage "tl-appearance": auto | light | dark.
   Wird synchron im <head> geladen, damit nichts aufblitzt. Setzt data-scheme am <html>; window.tlTheme() wendet die Wahl neu an. */
(function () {
  var d = document.documentElement, mq = window.matchMedia && matchMedia('(prefers-color-scheme: light)');
  function pref() { try { var p = localStorage.getItem('tl-appearance'); return p === 'light' || p === 'auto' ? p : 'dark'; } catch (e) { return 'dark'; } }
  function eff() { var p = pref(); return p === 'auto' ? (mq && mq.matches ? 'light' : 'dark') : p; }
  function apply() {
    var e = eff(); d.setAttribute('data-scheme', e);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', e === 'light' ? '#f4f1e8' : '#080b14');
    var c = document.querySelector('meta[name=color-scheme]'); if (c) c.setAttribute('content', e);
    try { window.dispatchEvent(new Event('tl-scheme')); } catch (x) { }
  }
  window.tlTheme = apply; window.tlScheme = eff;
  apply();
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply); }
  window.addEventListener('storage', function (ev) { if (ev.key === 'tl-appearance') apply(); });
})();

/* Anzeige-Diagnose (Profil -> Einstellungen -> Konto): zeigt Fenstermasse und Sicherheitsabstaende, falls Kopf/Fuss in der installierten App abgeschnitten sind. Nur lokal, nichts wird gesendet. */
(function () {
  function on() { try { return localStorage.getItem('tl-dbg') === '1' || /[?&]dbg=1/.test(location.search); } catch (e) { return false; } }
  if (!on()) return;
  function start() {
    var p = document.createElement('div'), b = document.createElement('div');
    p.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    b.style.cssText = 'position:fixed;left:6px;right:6px;bottom:90px;z-index:99999;background:rgba(0,0,0,.85);color:#9f9;font:11px/1.35 monospace;padding:6px 8px;border:1px solid #9f9;border-radius:6px;pointer-events:none;white-space:pre-wrap';
    document.body.appendChild(p); document.body.appendChild(b);
    function upd() {
      var c = getComputedStyle(p), vv = window.visualViewport, dm = ['standalone', 'minimal-ui', 'fullscreen', 'browser'].filter(function (m) { return matchMedia('(display-mode: ' + m + ')').matches; })[0];
      b.textContent = 'inner ' + innerWidth + 'x' + innerHeight + '  outer ' + outerWidth + 'x' + outerHeight + '  screen ' + screen.width + 'x' + screen.height + '  dpr ' + devicePixelRatio
        + '\nvisualViewport ' + (vv ? Math.round(vv.width) + 'x' + Math.round(vv.height) + ' off ' + Math.round(vv.offsetTop) : '-') + '  scrollY ' + Math.round(scrollY)
        + '\nsafe-area t/r/b/l ' + c.paddingTop + ' ' + c.paddingRight + ' ' + c.paddingBottom + ' ' + c.paddingLeft + '  display-mode ' + dm
        + '\nheader top ' + (document.querySelector('.top') ? Math.round(document.querySelector('.top').getBoundingClientRect().top) : '-') + '  UA ' + navigator.userAgent.replace(/^Mozilla\/5.0 /, '').slice(0, 90);
    }
    upd(); setInterval(upd, 800);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
