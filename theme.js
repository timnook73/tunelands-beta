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
