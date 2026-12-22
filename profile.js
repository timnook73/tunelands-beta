/* Profilseite: Anmeldung, Nutzername, Freunde, gespeicherte Karte. Zeichnet sich in #acct, sobald window.TL (account.js) aktiv ist.
   Alle Texte kommen per textContent in die Seite (nie innerHTML), damit Namen anderer Leute nichts einschleusen koennen. */
(function () {
  'use strict';
  var root = document.getElementById('acct'), TL = window.TL;
  if (!root || !TL || !TL.enabled) return;                       // ohne Konfiguration bleibt die Seite beim Hinweis "bald"
  var PAGE = root.getAttribute('data-page') || 'profile';          // profile | friends | gallery
  if (PAGE === 'profile') document.querySelectorAll('[data-acct-off]').forEach(function (e) { e.hidden = true; });
  root.hidden = false;
  /* Freundschafts-Link (profile.html#add=name): merken, falls zuerst angemeldet werden muss */
  (function () { var m = /^#add=([a-z0-9_]{3,20})$/.exec(location.hash || ''); if (m) { try { sessionStorage.setItem('tl-add', m[1]); } catch (e) { } try { history.replaceState(null, '', location.pathname); } catch (e) { } } })();

  var lang = function () { return (document.documentElement.lang || 'de').slice(0, 2) === 'en' ? 'en' : 'de'; };
  var t = function (de, en) { return lang() === 'en' ? en : de; };
  function h(tag, a, kids) {
    var e = document.createElement(tag); a = a || {};
    Object.keys(a).forEach(function (k) { if (k === 'text') e.textContent = a[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k] === true ? '' : a[k]); });
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var state = { tab: PAGE === 'friends' ? 'friends' : 'home', live: null, liveAt: 0, top: null, topKind: 'artists', slots: null, sres: null, sq: '', sseq: 0, addName: null, gal: { q: '', items: [], busy: false, done: false, err: null }, fslots: {}, msg: null, groups: null, gmembers: {}, gopen: null, friends: null, myMap: undefined, mapBusy: false, sent: false, locals: null, activity: [], fopen: null, fsum: {}, fgiven: {}, ftarget: null };
  function say(text, kind) { state.msg = text ? { text: text, kind: kind || 'ok' } : null; render(); }
  var ERR = {
    username_taken: ['Dieser Nutzername ist schon vergeben.', 'That username is already taken.'],
    username_reserved: ['Dieser Nutzername ist reserviert.', 'That username is reserved.'],
    username_format: ['Nutzername: 3 bis 20 Zeichen, nur Kleinbuchstaben, Zahlen und Unterstrich.', 'Username: 3 to 20 characters, lowercase letters, digits and underscore only.'],
    no_profile: ['Lege zuerst dein Profil an.', 'Create your profile first.'],
    name_invalid: ['Der Gruppenname braucht 1 bis 40 Zeichen.', 'The group name needs 1 to 40 characters.'],
    too_many_groups: ['Du kannst höchstens 10 Gruppen anlegen.', 'You can create at most 10 groups.'],
    too_many: ['Zu viele Reaktionen heute. Versuch es morgen wieder.', 'Too many reactions today. Try again tomorrow.'],
    too_big: ['Die Karte ist zu groß zum Speichern (über 25 MB).', 'The map is too large to save (over 25 MB).'],
    too_many_maps: ['Du kannst höchstens 5 Karten speichern. Lösche zuerst eine.', 'You can save at most 5 maps. Delete one first.']
  };
  function errText(e) { var k = e && (e.code || e.message), m = ERR[k]; return m ? t(m[0], m[1]) : t('Das hat nicht geklappt: ', 'That did not work: ') + ((e && e.message) || ''); }

  /* ---------- lokale Karten (IndexedDB der Startseite) ---------- */
  function localMaps() {
    return new Promise(function (res) {
      var rq = indexedDB.open('klangkarte', 1); rq.onerror = function () { res([]); };
      rq.onupgradeneeded = function () { rq.transaction.abort(); res([]); };
      rq.onsuccess = function () {
        var db = rq.result; if (!db.objectStoreNames.contains('maps')) { res([]); return; }
        var out = [], c = db.transaction('maps', 'readonly').objectStore('maps').openCursor();
        c.onsuccess = function () { var cur = c.result; if (cur) { var v = cur.value; if (v && v.D) out.push({ key: cur.key, user: v.user, at: v.at, n: v.n, D: v.D }); cur.continue(); } else { db.close(); res(out.sort(function (a, b) { return b.at - a.at; })); } };
        c.onerror = function () { res([]); };
      };
    });
  }

  /* ---------- Bausteine ---------- */
  function field(id, label, ph, value, hint) {
    return h('label', { class: 'af' }, [h('span', { text: label }), h('input', { id: id, type: 'text', placeholder: ph || '', value: value || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), hint ? h('small', { text: hint }) : null]);
  }
  function btn(text, fn, cls, dis) { return h('button', { type: 'button', class: 'go ' + (cls === undefined ? 'ghostgo' : cls) + ' abtn', text: text, onclick: fn, disabled: dis ? true : false }); }
  function section(title, kids, cls) { return h('article', { class: 'pcard acard ' + (cls || '') }, [h('h2', { text: title }), h('div', { class: 'ptxt' }, kids)]); }
  var val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };

  /* ---------- Hilfen ---------- */
  var lc = function () { return lang() === 'en' ? 'en-GB' : 'de-DE'; };
  var fmtN = function (n) { try { return Number(n || 0).toLocaleString(lc()); } catch (e) { return String(n || 0); } };
  var fmtD = function (s) { try { return new Date(s).toLocaleDateString(lc(), { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
  var fmtH = function (min) { var h = Math.round((min || 0) / 60); return fmtN(h) + ' ' + t('Std.', 'h'); };
  var WD = { de: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] };
  function imgUrl(ref, kind) {
    if (!ref) return null; if (/^https?:/.test(ref)) return ref.replace(/\{S\}/g, '160');
    return 'https://i.scdn.co/image/' + (kind === 'a' ? 'ab6761610000f178' : 'ab67616d00004851') + ref;
  }
  function av(name, url, cls) {
    var e = h('span', { class: 'pf-av ' + (cls || '') }, [h('b', { text: ((name || '?').trim()[0] || '?').toUpperCase() })]);
    if (url) { var i = h('img', { src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }); i.addEventListener('error', function () { i.remove(); }); e.appendChild(i); }
    return e;
  }
  function link(text, href, cls) { return h('a', { class: 'go abtn ' + (cls || ''), href: href, text: text }); }
  function card(title, kids, cls, sub) { return h('article', { class: 'pf-card ' + (cls || '') }, [title ? h('h2', { text: title }) : null, sub ? h('p', { class: 'pf-sub', text: sub }) : null].concat(kids)); }
  function nameOf(p) { return p.display_name || p.username; }
  function kpi(v, l) { return h('div', { class: 'pf-kpi' }, [h('b', { text: v }), h('span', { text: l })]); }

  /* Reaktionen: feste Kennungen, kein Freitext */
  var KINDS = {
    fire: ['🔥', 'Feuer', 'Fire'], heart: ['❤️', 'Liebe', 'Love'], mind: ['🤯', 'Wow', 'Mind blown'], clap: ['👏', 'Applaus', 'Applause'], same: ['🤝', 'Gleicher Geschmack', 'Same taste'],
    same_here: ['', 'Das höre ich auch!', 'I listen to this too!'], new_to_me: ['', 'Kannte ich noch nicht', 'New to me'], nice_taste: ['', 'Starker Geschmack', 'Great taste'],
    rec_me: ['', 'Was empfiehlst du mir?', 'What do you recommend?'], ask_song: ['', 'Welcher Song ist dein Favorit?', 'Which song is your favorite?'], together: ['', 'Lass uns mal zusammen hören', 'Let’s listen together']
  };
  var KSETS = { map: ['fire', 'heart', 'same', 'nice_taste', 'rec_me', 'ask_song', 'together'], artist: ['fire', 'heart', 'mind', 'same_here', 'new_to_me'], track: ['fire', 'heart', 'mind', 'same_here', 'new_to_me'] };
  var kText = function (k) { var x = KINDS[k]; return x ? (x[0] ? x[0] + ' ' : '') + t(x[1], x[2]) : k; };

  var fmtMs = function (ms) { var m = Math.round((ms || 0) / 60000); return m < 90 ? fmtN(m) + ' ' + t('Min.', 'min') : (Math.round(m / 6) / 10).toLocaleString(lc()) + ' ' + t('Std.', 'h'); };
  var ago = function (iso) { var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); if (!isFinite(m) || m < 0) return ''; if (m < 2) return t('gerade eben', 'just now'); if (m < 60) return t('vor ', '') + m + ' ' + t('Min.', 'min') + (lang() === 'en' ? ' ago' : ''); var hh = Math.round(m / 60); if (hh < 36) return t('vor ', '') + hh + ' ' + t('Std.', 'h') + (lang() === 'en' ? ' ago' : ''); var d = Math.round(hh / 24); return t('vor ', '') + d + ' ' + t('Tagen', 'days') + (lang() === 'en' ? ' ago' : ''); };
  var debounce = function (fn, ms) { var id = 0; return function () { var a = arguments, me = this; clearTimeout(id); id = setTimeout(function () { fn.apply(me, a); }, ms); }; };
  var byId = function (id) { return document.getElementById(id); };

  /* ---------- stats.fm: live + Top-Listen (nur wenn im Profil ein stats.fm-Name steht; öffentliche Daten, direkt aus dem Browser) ---------- */
  var FM = 'https://api.stats.fm/api/v1/users/';
  function fmName() { return TL.profile && TL.profile.statsfm_name ? String(TL.profile.statsfm_name).trim() : ''; }
  async function fm(path) { var r = await fetch(FM + encodeURIComponent(fmName()) + path, { cache: 'no-store' }); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
  function hiddenArtists() { try { var g = (window.__KK_CFG__ || {}).globalFix || {}, n = fmName().toLowerCase(), k = Object.keys(g).filter(function (x) { return x.toLowerCase() === n; })[0]; return (k && g[k].hideArtists) || []; } catch (e) { return []; } }
  async function pollLive() {
    if (!fmName() || document.hidden) return;
    try { var d = await fm('/streams/current'); state.live = d.item || null; state.liveAt = Date.now(); state.liveErr = false; } catch (e) { state.liveErr = true; }
    paintLive();
  }
  function liveNode() {
    var it = state.live, tr = it && it.track, hid = hiddenArtists();
    if (!tr || (tr.artists || []).some(function (a) { return hid.indexOf(a.name) >= 0; })) return h('section', { class: 'pf-live idle', id: 'pf-live' }, [h('i', { class: 'lv-dot' }), h('div', { class: 'lv-t' }, [h('b', { text: t('Gerade läuft nichts', 'Nothing playing right now') }), h('small', { text: state.liveErr ? t('stats.fm antwortet gerade nicht', 'stats.fm is not responding') : t('Sobald du etwas hörst, erscheint es hier.', 'As soon as you play something it shows up here.') })])]);
    var on = !!it.isPlaying, pct = on && tr.durationMs ? Math.min(100, Math.round(100 * ((it.progressMs || 0) + (Date.now() - state.liveAt)) / tr.durationMs)) : 0;
    var cover = tr.albums && tr.albums[0] && tr.albums[0].image;
    return h('section', { class: 'pf-live ' + (on ? 'on' : 'off'), id: 'pf-live' }, [
      av(tr.name, cover, 'sm sq'),
      h('div', { class: 'lv-t' }, [h('span', { class: 'lv-tag' }, [h('i', { class: 'lv-dot' }), on ? 'LIVE' : t('Zuletzt gehört', 'Last played') + (it.date ? ' · ' + ago(it.date) : '')]),
        h('b', { text: tr.name }), h('small', { text: (tr.artists || []).map(function (a) { return a.name; }).join(', ') })]),
      on ? h('div', { class: 'lv-bar' }, [h('i', { style: 'width:' + pct + '%' })]) : null]);
  }
  function paintLive() { var old = byId('pf-live'); if (!old || !fmName()) return; old.replaceWith(liveNode()); }
  function livePrompt() { return h('section', { class: 'pf-live idle', id: 'pf-live' }, [h('i', { class: 'lv-dot' }), h('div', { class: 'lv-t' }, [h('b', { text: t('Zeig, was du gerade hörst', 'Show what you are listening to') }), h('small', {}, [t('Trag in den ', 'Add your stats.fm name in the '), h('a', { href: '#settings', onclick: function (e) { e.preventDefault(); setTab('settings'); }, text: t('Einstellungen', 'settings') }), t(' deinen stats.fm-Namen ein.', '.')])])]); }

  var RANGES = [['today', 'Heute', 'Today'], ['week', 'Diese Woche', 'This week'], ['month', 'Dieser Monat', 'This month'], ['all', 'Gesamt', 'All time']];
  function rangeQ(k) { var n = Date.now(); return k === 'today' ? 'range=today' : k === 'all' ? 'range=lifetime' : 'after=' + (n - (k === 'week' ? 7 : 30) * 864e5) + '&before=' + n; }
  function normTop(kind, x) {
    if (kind === 'artists') return x.artist ? { n: x.artist.name, img: x.artist.image, v: x.playedMs } : null;
    var tr = x.track; return tr ? { n: tr.name, s: (tr.artists || []).map(function (a) { return a.name; }).join(', '), img: tr.albums && tr.albums[0] && tr.albums[0].image, v: x.playedMs } : null;
  }
  async function loadTop(kind) {
    var cur = state.top && state.top[kind]; if (cur && (cur.busy || Date.now() - cur.at < 300000)) return;
    state.top = state.top || {}; var box = state.top[kind] = { at: Date.now(), busy: true, r: {} }, hid = hiddenArtists();
    await Promise.all(RANGES.map(async function (rg) {
      try { var d = await fm('/top/' + kind + '?' + rangeQ(rg[0]) + '&limit=12'); box.r[rg[0]] = (d.items || []).map(function (x) { return normTop(kind, x); }).filter(function (x) { return x && !(kind === 'artists' ? hid.indexOf(x.n) >= 0 : false); }).slice(0, 5); }
      catch (e) { box.r[rg[0]] = null; }
    }));
    if (kind === 'tracks' && hid.length) { /* Songs hidden Artists: der Artist-Name steht im Untertitel */ RANGES.forEach(function (rg) { if (box.r[rg[0]]) box.r[rg[0]] = box.r[rg[0]].filter(function (x) { return !hid.some(function (n) { return (x.s || '').split(', ').indexOf(n) >= 0; }); }); }); }
    box.busy = false; paintTop();
  }
  function topColumns() {
    var kind = state.topKind, box = state.top && state.top[kind];
    if (!box || box.busy) return h('p', { class: 'muted', text: t('Lädt …', 'Loading …') });
    return h('div', { class: 'pf-cols' }, RANGES.map(function (rg) {
      var list = box.r[rg[0]];
      return h('div', { class: 'pf-col' }, [h('h3', { text: t(rg[1], rg[2]) }),
        list === null ? h('p', { class: 'muted', text: t('Nicht abrufbar', 'Not available') }) : !list.length ? h('p', { class: 'muted', text: '–' }) :
        h('ol', { class: 'pf-rank' }, list.map(function (x, i) { return h('li', {}, [h('span', { class: 'rk', text: String(i + 1) }), av(x.n, x.img, 'sm' + (kind === 'artists' ? '' : ' sq')), h('div', { class: 'tt' }, [h('b', { text: x.n }), h('small', { text: kind === 'artists' ? fmtMs(x.v) : (x.s || '') + (x.s ? ' · ' : '') + fmtMs(x.v) })])]); }))]);
    }));
  }
  function paintTop() { var b = byId('pf-top-body'); if (b) { b.textContent = ''; b.appendChild(topColumns()); } }
  function topCard() {
    var seg = h('div', { class: 'pf-seg', role: 'radiogroup' }, [['artists', t('Artists', 'Artists')], ['tracks', t('Songs', 'Songs')]].map(function (o) {
      return h('button', { type: 'button', role: 'radio', 'aria-checked': state.topKind === o[0] ? 'true' : 'false', class: state.topKind === o[0] ? 'on' : '', onclick: function () { state.topKind = o[0]; loadTop(o[0]); render(); } }, [o[1]]);
    }));
    setTimeout(function () { loadTop(state.topKind); }, 0);
    return card(t('Top-Listen', 'Top lists'), [seg, h('div', { id: 'pf-top-body' }, [topColumns()]), h('p', { class: 'pf-sub', text: t('Live von stats.fm. „Woche“ und „Monat“ sind die letzten 7 bzw. 30 Tage.', 'Live from stats.fm. “Week” and “month” are the last 7 and 30 days.') })], 'pf-tops');
  }

  /* ---------- Profil teilen ---------- */
  async function shareProfile() {
    var url = location.origin + location.pathname.replace(/[^\/]*$/, '') + 'profile.html#add=' + TL.profile.username;
    try { if (navigator.share) { await navigator.share({ title: 'Tunelands', text: t('Mein Tunelands-Profil: ', 'My Tunelands profile: '), url: url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); say(t('Profil-Link kopiert: ', 'Profile link copied: ') + url); } catch (e) { window.prompt(t('Profil-Link kopieren:', 'Copy profile link:'), url); }
  }

  /* ---------- Daten holen ---------- */
  async function refreshFriends() { try { state.friends = await TL.friends(); } catch (e) { state.friends = []; state.msg = { text: errText(e), kind: 'err' }; } }
  async function refreshGroups() {
    try { state.groups = await TL.groups(); } catch (e) { state.groups = []; state.msg = { text: errText(e), kind: 'err' }; }
    var mine = (state.groups || []).filter(function (g) { return g.my_status === 'member'; });
    await Promise.all(mine.map(async function (g) { try { state.gmembers[g.group_id] = await TL.groupMembers(g.group_id); } catch (e) { } }));
  }
  async function refreshSlots() { try { state.slots = await TL.slots(); } catch (e) { state.slots = []; } }
  async function refreshMap() { try { state.myMap = await TL.myMap(); } catch (e) { state.myMap = null; } }
  async function refreshActivity() { try { state.activity = await TL.reactionsReceived(25); } catch (e) { state.activity = []; } }
  async function enter() {
    if (TL.profile) {
      try { localStorage.setItem('tl-pinit', ((TL.profile.display_name || TL.profile.username || '?').trim()[0] || '?').toUpperCase()); } catch (e) { } if (window.tlMarkProf) window.tlMarkProf();
      var ret = null; try { ret = sessionStorage.getItem('tl-return'); if (ret) sessionStorage.removeItem('tl-return'); } catch (e) { }
      if (ret && /^index\.html#(slot|cloud|group)=/.test(ret)) { location.href = ret; return; }
      var ad = null; try { ad = sessionStorage.getItem('tl-add'); } catch (e) { } if (ad && ad !== TL.profile.username) state.addName = ad; try { sessionStorage.removeItem('tl-add'); } catch (e) { }
      if (PAGE === 'profile' && state.addName) state.tab = 'friends';
      await Promise.all([refreshFriends(), refreshGroups(), refreshMap(), refreshActivity(), refreshSlots()]); state.locals = await localMaps();
      if (state.timer) clearInterval(state.timer); state.timer = setInterval(pollLive, 15000); pollLive();
    }
    render();
  }
  var setTab = function (k) { state.tab = k; if (PAGE === 'profile') { try { history.replaceState(null, '', k === 'home' ? location.pathname : '#' + k); } catch (e) { } } render(); window.scrollTo(0, 0); };

  /* ---------- Anmelden / Profil anlegen ---------- */
  function viewOut() {
    var nodes = [];
    if (state.sent) {
      nodes.push(h('p', { text: t('Der Link ist unterwegs. Öffne die E-Mail auf diesem Gerät und tippe auf den Link, dann bist du angemeldet. Schau auch im Spam-Ordner nach.', 'The link is on its way. Open the email on this device and tap the link to sign in. Check your spam folder too.') }));
      nodes.push(btn(t('Andere Adresse verwenden', 'Use another address'), function () { state.sent = false; render(); }));
    } else {
      var names = { google: 'Google', apple: 'Apple' }, prov = (TL.providers || []).filter(function (p) { return names[p]; });
      if (prov.length) nodes.push(h('div', { class: 'arow' }, prov.map(function (p) { return btn(t('Mit ', 'Continue with ') + names[p] + t(' anmelden', ''), function () { TL.signInOAuth(p); }, ''); })));
      nodes.push(h('p', { class: 'muted', text: prov.length ? t('Oder ohne Passwort per E-Mail-Link:', 'Or without a password, with an email link:') : t('Kein Passwort nötig: Du bekommst einen Link per E-Mail.', 'No password needed: we email you a link.') }));
      nodes.push(h('label', { class: 'af' }, [h('span', { text: t('E-Mail-Adresse', 'Email address') }), h('input', { id: 'a-mail', type: 'email', placeholder: 'name@example.com', autocomplete: 'email' })]));
      nodes.push(h('div', { class: 'arow' }, [btn(t('Link senden', 'Send link'), async function () {
        var m = val('a-mail'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return say(t('Bitte eine gültige E-Mail-Adresse eingeben.', 'Please enter a valid email address.'), 'err');
        try { await TL.signInEmail(m); state.sent = true; state.msg = null; render(); } catch (e) { say(errText(e), 'err'); }
      })]));
    }
    return card(t('Anmelden', 'Sign in'), nodes, 'pf-narrow');
  }
  function viewNeedProfile() {
    var u = TL.user || {}, nodes = [
      h('p', { text: t('Fast fertig. Wähle einen Nutzernamen, unter dem dich Freunde finden. Er lässt sich später nicht mehr ändern.', 'Almost done. Pick a username your friends can find you by. It cannot be changed later.') }),
      field('a-user', t('Nutzername', 'Username'), 'z. B. mia_hört', '', t('3 bis 20 Zeichen: a–z, 0–9 und _', '3 to 20 characters: a–z, 0–9 and _')),
      field('a-disp', t('Anzeigename (optional)', 'Display name (optional)'), '', ''),
      field('a-fm', t('stats.fm-Name (optional)', 'stats.fm name (optional)'), 'timnook73', '', t('Nur Freunde sehen ihn, und nur wenn du die Karte freigibst.', 'Only friends can see it, and only if you share your map.')),
      h('p', { class: 'muted' }, [t('Mit dem Anlegen stimmst du der Verarbeitung nach der ', 'By creating the profile you agree to the processing described in the '), h('a', { href: 'datenschutz.html', text: t('Datenschutzerklärung', 'privacy notice') }), t(' zu. Angemeldet als ', '. Signed in as ') + (u.email || '')]),
      h('div', { class: 'arow' }, [btn(t('Profil anlegen', 'Create profile'), async function () {
        var name = val('a-user').toLowerCase(); if (!/^[a-z0-9_]{3,20}$/.test(name)) return say(t.apply(null, ERR.username_format), 'err');
        try { await TL.createProfile({ username: name, display_name: val('a-disp'), statsfm_name: val('a-fm') }); state.msg = null; await enter(); } catch (e) { say(errText(e), 'err'); }
      }, ''), btn(t('Abmelden', 'Sign out'), function () { TL.signOut(); })])
    ];
    return card(t('Dein Profil anlegen', 'Create your profile'), nodes, 'pf-narrow');
  }

  /* ---------- Kopf ---------- */
  function viewHead() {
    var p = TL.profile, s = (state.myMap && state.myMap.summary) || {}, friends = (state.friends || []).filter(function (f) { return f.status === 'accepted'; }).length, groups = (state.groups || []).filter(function (g) { return g.my_status === 'member'; }).length;
    var vis = p.visibility === 'friends' ? t('Freunde sehen deine Karte', 'Friends can see your map') : t('Privat', 'Private');
    var cs = (s.regions || []).map(function (r) { return r.c; }).filter(function (c) { return /^#[0-9a-f]{6}$/i.test(c || ''); });
    return h('header', { class: 'pf-head', style: '--g1:' + (cs[0] || '#f3e9d2') + ';--g2:' + (cs[1] || cs[0] || '#7ea6f0') + ';--g3:' + (cs[2] || cs[1] || cs[0] || '#e68bb3') }, [av(nameOf(p), imgUrl(s.img), 'big'), h('div', { class: 'pf-who' }, [
      h('h1', { text: nameOf(p) }), h('p', { class: 'pf-handle', text: '@' + p.username + (p.statsfm_name ? ' · stats.fm ' + p.statsfm_name : '') }),
      h('p', { class: 'pf-chips' }, [h('span', { class: 'chip', text: friends + ' ' + (friends === 1 ? t('Freund', 'friend') : t('Freunde', 'friends')) }), h('span', { class: 'chip', text: groups + ' ' + (groups === 1 ? t('Gruppe', 'group') : t('Gruppen', 'groups')) }), h('span', { class: 'chip ' + (p.visibility === 'friends' ? 'on' : ''), text: vis })])]),
      h('button', { type: 'button', class: 'pf-share', onclick: shareProfile, 'aria-label': t('Profil teilen', 'Share profile') }, [h('span', { text: t('Profil teilen', 'Share profile') })])]);
  }
  function viewTabs() {
    var inc = (state.friends || []).filter(function (f) { return f.status === 'pending' && f.direction === 'in'; }).length, inv = (state.groups || []).filter(function (g) { return g.my_status === 'invited'; }).length;
    var tabs = PAGE === 'friends' ? [['friends', t('Freunde', 'Friends'), inc], ['groups', t('Gruppen', 'Groups'), inv]] : [['home', t('Übersicht', 'Overview'), 0], ['maps', t('Karten', 'Maps'), 0], ['friends', t('Freunde', 'Friends'), inc], ['groups', t('Gruppen', 'Groups'), inv], ['settings', t('Einstellungen', 'Settings'), 0]];
    return h('nav', { class: 'pf-tabs', role: 'tablist' }, tabs.map(function (x) {
      return h('button', { type: 'button', role: 'tab', class: 'pf-tab' + (state.tab === x[0] ? ' on' : ''), 'aria-selected': state.tab === x[0] ? 'true' : 'false', onclick: function () { setTab(x[0]); } }, [x[1], x[2] ? h('i', { class: 'dot', text: String(x[2]) }) : null]);
    }));
  }

  /* ---------- Übersicht ---------- */
  function mapCard() {
    var mm = state.myMap, s = mm && mm.summary || {}, locals = state.locals || [], kids = [];
    if (mm) {
      kids.push(h('div', { class: 'pf-kpis' }, [kpi(fmtN(s.artists), 'Artists'), kpi(fmtN(s.streams), 'Streams'), kpi(fmtH(s.minutes), t('Hörzeit', 'Listening')), kpi(s.first ? String(s.first).slice(0, 4) : '–', t('seit', 'since'))]));
      kids.push(h('div', { class: 'arow' }, [link(t('Meine Karte öffnen', 'Open my map'), 'index.html#cloud=' + encodeURIComponent(TL.user.id), 'pf-main')]));
      kids.push(h('p', { class: 'pf-sub', text: t('Gespeichert am ', 'Saved on ') + fmtD(mm.updated_at) + t('. Das ist die Karte, die Freunde und Gruppen sehen.', '. This is the map friends and groups see.') }));
    } else {
      kids.push(h('p', { text: t('Du hast noch keine Karte gespeichert. Erstelle eine Karte und speichere sie, dann ist sie auf all deinen Geräten da und deine Freunde können sie ansehen.', 'You have not saved a map yet. Create one and save it, then it is on all your devices and your friends can view it.') }));
      kids.push(h('div', { class: 'arow' }, [link(t('Karte erstellen', 'Create a map'), './', 'pf-main')]));
    }
    var det = [];
    if (locals.length) {
      det.push(h('label', { class: 'af' }, [h('span', { text: t('Karte aus diesem Browser', 'Map from this browser') }), h('select', { id: 'a-local' }, locals.map(function (m, i) { return h('option', { value: String(i), text: m.user + ' · ' + m.n + ' Artists · ' + fmtD(m.at) }); }))]));
      det.push(h('div', { class: 'arow' }, [btn(state.mapBusy ? t('Lädt hoch …', 'Uploading …') : (mm ? t('Karte ersetzen', 'Replace map') : t('Karte speichern', 'Save map')), async function () {
        var it = locals[Number(document.getElementById('a-local').value)]; if (!it) return;
        state.mapBusy = true; render();
        try { await TL.saveMap(it.D); await refreshMap(); state.mapBusy = false; say(t('Karte gespeichert.', 'Map saved.')); } catch (e) { state.mapBusy = false; say(errText(e), 'err'); }
      }, '', state.mapBusy)]));
    } else det.push(h('p', { class: 'muted' }, [t('Zum Aktualisieren erstelle zuerst auf der ', 'To update, first create a map on the '), h('a', { href: './', text: t('Startseite', 'start page') }), t(' eine neue Karte in diesem Browser.', ' in this browser.')]));
    if (mm) det.push(btn(t('Gespeicherte Karte löschen', 'Delete saved map'), async function () {
      if (!confirm(t('Gespeicherte Karte auf dem Server löschen? Deine lokale Karte bleibt erhalten.', 'Delete the saved map on the server? Your local map stays.'))) return;
      try { await TL.deleteMap(); await refreshMap(); await refreshFriends(); say(t('Gelöscht.', 'Deleted.')); } catch (e) { say(errText(e), 'err'); }
    }, 'dangergo'));
    kids.push(h('details', { class: 'pf-more' }, [h('summary', { text: mm ? t('Aktualisieren oder löschen', 'Update or delete') : t('Karte aus diesem Browser speichern', 'Save a map from this browser') })].concat(det)));
    return card(t('Meine Karte', 'My map'), kids, 'pf-hero', t('Hauptkarte für Freunde und Gruppen', 'Main map for friends and groups'));
  }
  function groupsQuick() {
    var mine = (state.groups || []).filter(function (g) { return g.my_status === 'member'; }), inv = (state.groups || []).filter(function (g) { return g.my_status === 'invited'; }), out = [];
    inv.forEach(function (g) { out.push(card(t('Einladung: ', 'Invitation: ') + g.name, [h('p', { text: t('von ', 'by ') + '@' + g.owner_username }), h('div', { class: 'arow' }, [joinBtn(g), declineBtn(g)])], 'pf-alert')); });
    mine.forEach(function (g) {
      var ms = state.gmembers[g.group_id] || [], withMap = ms.filter(function (m) { return m.status === 'member' && m.has_map; }).length;
      if (withMap >= 2) out.push(card(g.name, [memberStack(ms), h('div', { class: 'arow' }, [link(t('Gruppenkarte öffnen', 'Open group map'), 'index.html#group=' + g.group_id, 'pf-main')])], 'pf-hero pf-group', g.member_count + ' ' + t('Mitglieder', 'members')));
    });
    return out;
  }
  function memberStack(ms) { return h('div', { class: 'pf-stack' }, ms.filter(function (m) { return m.status === 'member'; }).map(function (m) { return av(nameOf(m), null, 'sm' + (m.has_map ? '' : ' off')); })); }
  function statsCards() {
    var mm = state.myMap, s = mm && mm.summary; if (!mm) return [];
    if (!s || s.v !== 2) return fmName() ? [] : [card(t('Statistik', 'Statistics'), [h('p', { text: t('Speichere deine Karte einmal neu, dann erscheinen hier deine Top-Artists, Top-Songs und Highlights.', 'Save your map once more and your top artists, top songs and highlights appear here.') })], '')];
    var out = [], hl = s.hl || {};
    if (!fmName() && (s.ta || []).length) out.push(card(t('Top-Artists', 'Top artists'), [h('div', { class: 'pf-artists' }, s.ta.slice(0, 8).map(function (a) {
      return h('div', { class: 'pf-art' }, [av(a.n, imgUrl(a.u, 'a'), 'md'), h('b', { text: a.n }), h('small', { text: fmtH(a.m) })]);
    }))], ''));
    if (!fmName() && (s.tt || []).length) out.push(card(t('Top-Songs', 'Top songs'), [h('ol', { class: 'pf-tracks' }, s.tt.slice(0, 6).map(function (x) {
      return h('li', {}, [av(x.n, imgUrl(x.u, 'b'), 'sm sq'), h('div', { class: 'tt' }, [h('b', { text: x.n }), h('small', { text: x.a })]), h('span', { class: 'mn', text: fmtN(x.m) + ' min' })]);
    }))], ''));
    if ((s.regions || []).length) {
      var tot = s.regions.reduce(function (p, r) { return p + (r.s || 0); }, 0) || 1;
      out.push(card(t('Dein Geschmack', 'Your taste'), [h('div', { class: 'pf-bar' }, s.regions.map(function (r) { return h('i', { style: 'flex:' + (r.s / tot) + ';background:' + (r.c || '#888'), title: r.n }); })),
        h('ul', { class: 'pf-legend' }, s.regions.slice(0, 5).map(function (r) { return h('li', {}, [h('i', { style: 'background:' + (r.c || '#888') }), h('span', { text: r.n }), h('b', { text: Math.round((r.s || 0) * 100) + ' %' })]); }))], ''));
    }
    var hi = [];
    if (hl.wd != null) hi.push([t('Lieblingstag', 'Favorite day'), WD[lang()][hl.wd]]);
    if (hl.hour != null) hi.push([t('Lieblings-Uhrzeit', 'Favorite hour'), hl.hour + ':00 – ' + ((hl.hour + 1) % 24) + ':00']);
    if (hl.best && hl.best[0]) hi.push([t('Stärkster Tag', 'Strongest day'), fmtD(hl.best[0]) + ' · ' + fmtH(hl.best[1])]);
    if (hl.longest && hl.longest.m) hi.push([t('Längste Session', 'Longest session'), fmtH(hl.longest.m) + (hl.longest.d ? ' · ' + fmtD(hl.longest.d) : '')]);
    if (hl.newest && hl.newest.n) hi.push([t('Neueste Entdeckung', 'Newest discovery'), hl.newest.n + (hl.newest.d ? ' · ' + fmtD(hl.newest.d) : '')]);
    if (hi.length) out.push(card(t('Highlights', 'Highlights'), [h('dl', { class: 'pf-hl' }, hi.reduce(function (a, x) { a.push(h('dt', { text: x[0] }), h('dd', { text: x[1] })); return a; }, []))], ''));
    return out;
  }
  function activityCard() {
    var list = state.activity || []; if (!list.length) return null;
    return card(t('Aktivität', 'Activity'), [h('ul', { class: 'pf-act' }, list.slice(0, 8).map(function (r) {
      return h('li', {}, [h('b', { text: r.display_name || '@' + r.username }), h('span', { text: ' ' + kText(r.kind) + (r.label ? ' · ' + r.label : (r.target === 'map' ? ' · ' + t('deine Karte', 'your map') : '')) }), h('small', { text: fmtD(r.created_at) })]);
    }))], '');
  }
  function viewHome() {
    var out = [], inc = (state.friends || []).filter(function (f) { return f.status === 'pending' && f.direction === 'in'; });
    if (state.addName) out.push(addCard());
    if (inc.length) out.push(card(t('Freundschaftsanfragen', 'Friend requests'), [h('ul', { class: 'flist' }, inc.map(friendRow))], 'pf-alert'));
    var gq = groupsQuick(); gq.filter(function (c) { return /pf-alert/.test(c.className); }).forEach(function (c) { out.push(c); });
    out.push(mapCard());
    if (fmName()) out.push(topCard());
    gq.filter(function (c) { return !/pf-alert/.test(c.className); }).forEach(function (c) { out.push(c); });
    var a = activityCard(); if (a) out.push(a);
    statsCards().forEach(function (c) { out.push(c); });
    return out;
  }

  /* ---------- Karten (mehrere, mit eigener Freigabe) ---------- */
  var visLabel = function (v) { return v === 'public' ? t('Öffentlich', 'Public') : v === 'friends' ? t('Freunde', 'Friends') : t('Privat', 'Private'); };
  var PUBLIC_WARN = function () { return t('Öffentlich: Jede angemeldete Person kann diese Karte in der Galerie finden und öffnen (alle Artists, Songs und Hörzeiten darin). Du kannst das jederzeit wieder ändern. Öffentlich machen?', 'Public: every signed-in person can find and open this map in the gallery (all artists, songs and listening times in it). You can change this at any time. Make it public?'); };
  function visSelect(cur, onchange) {
    var sel = h('select', {}, [['private', t('Privat – nur ich', 'Private – only me')], ['friends', t('Freunde und Gruppen', 'Friends and groups')], ['public', t('Öffentlich – Galerie', 'Public – gallery')]].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    sel.value = cur; sel.addEventListener('change', function () { onchange(sel.value, sel); }); return sel;
  }
  async function slotAction(fn, okText) { try { await fn(); await refreshSlots(); say(okText); } catch (e) { say(errText(e), 'err'); } }
  function slotRow(sl) {
    var s = sl.summary || {}, locals = state.locals || [], rid = 'a-sr-' + sl.id, det = [];
    det.push(h('label', { class: 'af' }, [h('span', { text: t('Titel', 'Title') }), h('input', { id: 'a-st-' + sl.id, type: 'text', maxlength: '60', value: sl.title, autocomplete: 'off' })]));
    det.push(h('div', { class: 'arow' }, [btn(t('Titel speichern', 'Save title'), function () { var v = val('a-st-' + sl.id); if (!v) return; slotAction(function () { return TL.updateSlot(sl.id, { title: v.slice(0, 60) }); }, t('Gespeichert.', 'Saved.')); })]));
    if (locals.length) {
      det.push(h('label', { class: 'af' }, [h('span', { text: t('Mit Karte aus diesem Browser ersetzen (inkl. Aussehen)', 'Replace with a map from this browser (incl. look)') }), h('select', { id: rid }, locals.map(function (m, i) { return h('option', { value: String(i), text: m.user + ' · ' + m.n + ' Artists · ' + fmtD(m.at) }); }))]));
      det.push(h('div', { class: 'arow' }, [btn(t('Ersetzen', 'Replace'), function () { var it = locals[Number(byId(rid).value)]; if (!it) return; slotAction(function () { return TL.saveSlot(it.D, { id: sl.id, title: sl.title, visibility: sl.visibility }); }, t('Karte ersetzt.', 'Map replaced.')); })]));
    }
    det.push(btn(t('Karte löschen', 'Delete map'), function () { if (!confirm(t('Diese gespeicherte Karte löschen? Das lässt sich nicht rückgängig machen.', 'Delete this saved map? This cannot be undone.'))) return; slotAction(function () { return TL.deleteSlot(sl.id); }, t('Gelöscht.', 'Deleted.')); }, 'dangergo'));
    return h('li', { class: 'pf-slot' }, [
      h('div', { class: 'pf-slot-h' }, [h('b', { text: sl.title }), h('span', { class: 'chip' + (sl.visibility !== 'private' ? ' on' : ''), text: visLabel(sl.visibility) })]),
      h('small', { class: 'pf-sub', text: fmtN(s.artists) + ' Artists · ' + (s.top || []).slice(0, 3).join(', ') + ' · ' + fmtD(sl.updated_at) }),
      h('div', { class: 'arow' }, [link(t('Öffnen', 'Open'), 'index.html#slot=' + TL.user.id + '/' + sl.id, 'pf-main-s'),
        visSelect(sl.visibility, function (v, sel) { if (v === 'public' && !confirm(PUBLIC_WARN())) { sel.value = sl.visibility; return; } slotAction(function () { return TL.updateSlot(sl.id, { visibility: v }); }, t('Freigabe gespeichert.', 'Sharing saved.')); })]),
      h('details', { class: 'pf-more' }, [h('summary', { text: t('Mehr', 'More') })].concat(det))]);
  }
  function viewMaps() {
    var out = [mapCard()], slots = state.slots || [], locals = state.locals || [], kids = [];
    kids.push(h('p', { class: 'muted', text: t('Bis zu 5 weitere Karten mit eigenem Titel. Jede Karte behält ihr Aussehen (Farben, Schrift, verschobene Kontinente, Korrekturen), so wie du es in diesem Browser eingestellt hast, und hat eine eigene Freigabe.', 'Up to 5 more maps with their own title. Each map keeps its look (colors, font, moved continents, corrections) as set in this browser, and has its own sharing.') }));
    kids.push(slots.length ? h('ul', { class: 'pf-slots' }, slots.map(slotRow)) : h('p', { class: 'pf-sub', text: t('Noch keine weitere Karte gespeichert.', 'No further map saved yet.') }));
    if (locals.length && slots.length < 5) {
      kids.push(h('h3', { text: t('Neue Karte speichern', 'Save a new map') }));
      kids.push(h('label', { class: 'af' }, [h('span', { text: t('Karte aus diesem Browser', 'Map from this browser') }), h('select', { id: 'a-nl' }, locals.map(function (m, i) { return h('option', { value: String(i), text: m.user + ' · ' + m.n + ' Artists · ' + fmtD(m.at) }); }))]));
      kids.push(field('a-nt', t('Titel', 'Title'), t('z. B. Sommer 2026', 'e.g. Summer 2026'), ''));
      var vs = visSelect('private', function () { }); vs.id = 'a-nv';
      kids.push(h('label', { class: 'af' }, [h('span', { text: t('Freigabe', 'Sharing') }), vs]));
      kids.push(h('div', { class: 'arow' }, [btn(state.mapBusy ? t('Lädt hoch …', 'Uploading …') : t('Als neue Karte speichern', 'Save as new map'), async function () {
        var it = locals[Number(byId('a-nl').value)], title = val('a-nt') || (it ? it.user + ' · ' + fmtD(it.at) : ''), v = byId('a-nv').value; if (!it) return;
        if (v === 'public' && !confirm(PUBLIC_WARN())) return;
        state.mapBusy = true; render();
        try { await TL.saveSlot(it.D, { title: title, visibility: v }); await refreshSlots(); state.mapBusy = false; say(t('Karte gespeichert.', 'Map saved.')); } catch (e) { state.mapBusy = false; say(errText(e), 'err'); }
      }, '', state.mapBusy)]));
    } else if (!locals.length) kids.push(h('p', { class: 'muted' }, [t('Erstelle zuerst auf der ', 'First create a map on the '), h('a', { href: './', text: t('Startseite', 'start page') }), t(' eine Karte in diesem Browser. Gestalte sie so, wie du sie speichern willst.', ' in this browser. Style it the way you want to save it.')]));
    else kids.push(h('p', { class: 'pf-sub', text: t('Du hast 5 Karten gespeichert, das ist das Maximum. Lösche eine, um Platz zu schaffen.', 'You have saved 5 maps, the maximum. Delete one to make room.') }));
    out.push(card(t('Weitere Karten', 'More maps'), kids, ''));
    out.push(card(t('Galerie', 'Gallery'), [h('p', { class: 'muted', text: t('Karten mit der Freigabe „Öffentlich“ erscheinen in der Galerie, wo jede angemeldete Person sie öffnen kann.', 'Maps set to “Public” appear in the gallery, where every signed-in person can open them.') }), h('div', { class: 'arow' }, [link(t('Zur Galerie', 'Open the gallery'), 'gallery.html', '')])], ''));
    return out;
  }

  /* ---------- Freunde ---------- */
  var REQ = {
    sent: ['Anfrage gesendet.', 'Request sent.'], accepted: ['Ihr seid jetzt befreundet.', 'You are now friends.'], already_pending: ['Es gibt schon eine offene Anfrage.', 'There is already a pending request.'],
    already_friends: ['Ihr seid schon befreundet.', 'You are already friends.'], not_found: ['Diesen Nutzernamen gibt es nicht.', 'No user with that name.'], self: ['Das bist du selbst.', 'That is you.'],
    too_many: ['Zu viele offene Anfragen. Warte, bis einige beantwortet sind.', 'Too many open requests. Wait until some are answered.'], no_profile: ['Lege zuerst dein Profil an.', 'Create your profile first.']
  };
  async function sendReq(n) {
    try { var r = await TL.sendRequest(n), M = REQ[r] || [String(r), String(r)]; await refreshFriends(); say(t(M[0], M[1]), r === 'sent' || r === 'accepted' ? 'ok' : 'err'); return r; }
    catch (e) { say(errText(e), 'err'); }
  }
  function addCard() {
    var n = state.addName;
    return card(t('Freundschaftsanfrage', 'Friend request'), [h('p', { text: '@' + n + t(' hat dir den Profil-Link geschickt. Möchtest du eine Freundschaftsanfrage senden?', ' sent you their profile link. Do you want to send a friend request?') }),
      h('div', { class: 'arow' }, [btn(t('Anfrage senden', 'Send request'), async function () { state.addName = null; await sendReq(n); }, ''), btn(t('Nicht jetzt', 'Not now'), function () { state.addName = null; render(); })])], 'pf-alert');
  }
  function relOf(name) { return (state.friends || []).filter(function (x) { return x.username === name; })[0] || null; }
  function searchRow(u) {
    var f = relOf(u.username), act;
    if (f && f.status === 'accepted') act = h('span', { class: 'muted', text: t('Befreundet', 'Friends') });
    else if (f && f.status === 'pending' && f.direction === 'in') act = btn(t('Annehmen', 'Accept'), async function () { try { await TL.respond(f.friendship_id, true); await refreshFriends(); say(t('Ihr seid jetzt befreundet.', 'You are now friends.')); } catch (e) { say(errText(e), 'err'); } }, '');
    else if (f) act = h('span', { class: 'muted', text: t('Angefragt', 'Requested') });
    else act = btn(t('Anfrage senden', 'Send request'), function () { sendReq(u.username); }, '');
    var um = state.umaps && state.umaps[u.id], kids = [h('div', { class: 'frow' }, [av(nameOf(u), null, 'sm'), h('div', { class: 'fwho' }, [h('b', { text: nameOf(u) }), h('small', { text: '@' + u.username + (u.public_maps ? ' · ' + u.public_maps + ' ' + t('öffentliche Karten', 'public maps') : '') })]),
      h('div', { class: 'arow' }, [u.public_maps ? btn(um ? t('Zuklappen', 'Close') : t('Karten ansehen', 'View maps'), function () { toggleUserMaps(u); }) : null, act])])];
    if (um) kids.push(h('ul', { class: 'pf-ulist' }, um.map(function (m) { return h('li', {}, [link(m.title, 'index.html#slot=' + u.id + '/' + m.id, 'pf-main-s'), h('small', { class: 'pf-sub', text: fmtN((m.summary || {}).artists) + ' Artists' })]); })));
    return h('li', { class: 'fitem' }, kids);
  }
  async function toggleUserMaps(u) {
    state.umaps = state.umaps || {}; if (state.umaps[u.id]) { delete state.umaps[u.id]; paintSearch(); return; }
    try { state.umaps[u.id] = (await TL.slots(u.id)).filter(function (m) { return m.visibility === 'public'; }); } catch (e) { state.umaps[u.id] = []; }
    paintSearch();
  }
  function searchResNode() {
    var r = state.sres, q = state.sq;
    if (q.length < 2) return h('p', { class: 'pf-sub', text: t('Tippe mindestens zwei Buchstaben des Namens.', 'Type at least two letters of the name.') });
    if (r == null) return h('p', { class: 'muted', text: '…' });
    if (!r.length) return h('p', { class: 'muted', text: t('Niemand gefunden. Wer sich unsichtbar gemacht hat, lässt sich nur mit dem genauen Namen hinzufügen (unten).', 'Nobody found. Someone who turned off discoverability can only be added with the exact name (below).') });
    return h('ul', { class: 'flist' }, r.map(searchRow));
  }
  function paintSearch() { var b = byId('pf-sres'); if (b) { b.textContent = ''; b.appendChild(searchResNode()); } }
  var runSearch = debounce(async function () {
    var q = val('a-search').replace(/^@/, '').toLowerCase(); state.sq = q; var seq = ++state.sseq;
    if (q.length < 2) { state.sres = []; paintSearch(); return; }
    state.sres = null; paintSearch();
    try { var rows = await TL.searchUsers(q); if (seq !== state.sseq) return; state.sres = rows || []; } catch (e) { if (seq !== state.sseq) return; state.sres = []; }
    paintSearch();
  }, 260);
  function searchCard() {
    var inp = h('label', { class: 'af' }, [h('span', { text: t('Name suchen', 'Search by name') }), h('input', { id: 'a-search', type: 'search', placeholder: t('Anfangsbuchstaben tippen, z. B. „ti“', 'Type the first letters, e.g. “ti”'), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: runSearch })]);
    var exact = h('details', { class: 'pf-more' }, [h('summary', { text: t('Genauen Nutzernamen eingeben', 'Enter an exact username') }), h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Nutzername', 'Username') }), h('input', { id: 'a-find', type: 'text', placeholder: 'nutzername', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })]),
      btn(t('Anfrage senden', 'Send request'), function () { var n = val('a-find').replace(/^@/, ''); if (n) sendReq(n); }, '')])]);
    var share = h('div', { class: 'arow' }, [btn(t('Mein Profil teilen', 'Share my profile'), shareProfile)]);
    return card(t('Freunde finden', 'Find friends'), [inp, h('div', { id: 'pf-sres' }, [searchResNode()]), exact, h('p', { class: 'pf-sub', text: t('Oder schick deinen Profil-Link. Wer ihn öffnet, kann dir direkt eine Anfrage senden.', 'Or send your profile link. Whoever opens it can send you a request right away.') }), share], '');
  }

  /* ---------- Galerie (öffentliche Karten) ---------- */
  async function loadGallery(reset) {
    var g = state.gal; if (g.busy) return; if (reset) { g.items = []; g.done = false; }
    g.busy = true; paintGal();
    try { var rows = await TL.gallery(g.q, g.items.length, 24) || []; g.items = g.items.concat(rows); if (rows.length < 24) g.done = true; g.err = null; } catch (e) { g.err = errText(e); g.done = true; }
    g.busy = false; paintGal();
  }
  function galCard(it) {
    var s = it.summary || {}, ta = (s.ta || []).slice(0, 4), tot = (s.regions || []).reduce(function (p, r) { return p + (r.s || 0); }, 0) || 1;
    return h('article', { class: 'pf-gcard' }, [
      h('div', { class: 'pf-stack gc-top' }, ta.map(function (a) { return av(a.n, imgUrl(a.u, 'a'), 'md'); })),
      h('h3', { text: it.title }), h('p', { class: 'pf-sub', text: '@' + it.username + ' · ' + fmtN(s.artists) + ' Artists' }),
      (s.regions || []).length ? h('div', { class: 'pf-bar' }, s.regions.map(function (r) { return h('i', { style: 'flex:' + ((r.s || 0) / tot) + ';background:' + (/^#[0-9a-f]{6}$/i.test(r.c || '') ? r.c : '#888'), title: r.n }); })) : null,
      h('p', { class: 'pf-sub', text: (s.top || []).slice(0, 3).join(', ') }),
      link(t('Karte öffnen', 'Open map'), 'index.html#slot=' + it.owner_id + '/' + it.slot_id, 'pf-main-s')]);
  }
  function galBody() {
    var g = state.gal, kids = [];
    if (g.err) kids.push(h('p', { class: 'amsg err', text: g.err }));
    if (g.items.length) kids.push(h('div', { class: 'pf-ggrid' }, g.items.map(galCard)));
    else if (!g.busy) kids.push(h('p', { class: 'muted', text: g.q ? t('Keine Karte gefunden.', 'No map found.') : t('Noch keine öffentliche Karte. Mach als Erste:r eine Karte öffentlich: Profil → Karten.', 'No public map yet. Be the first: Profile → Maps.') }));
    if (g.busy) kids.push(h('p', { class: 'muted', text: t('Lädt …', 'Loading …') }));
    else if (!g.done && g.items.length) kids.push(h('div', { class: 'arow' }, [btn(t('Mehr laden', 'Load more'), function () { loadGallery(false); })]));
    return h('div', {}, kids);
  }
  function paintGal() { var b = byId('pf-gal'); if (b) { b.textContent = ''; b.appendChild(galBody()); } }
  var galSearch = debounce(function () { state.gal.q = val('a-gq'); loadGallery(true); }, 300);
  function viewGallery() {
    if (!state.gal.started) { state.gal.started = true; setTimeout(function () { loadGallery(true); }, 0); }
    return [card(t('Öffentliche Karten', 'Public maps'), [h('p', { class: 'muted', text: t('Karten, die Mitglieder bewusst öffentlich gemacht haben. Du siehst sie, weil du angemeldet bist.', 'Maps members chose to make public. You can see them because you are signed in.') }),
      h('label', { class: 'af' }, [h('span', { text: t('Suchen', 'Search') }), h('input', { id: 'a-gq', type: 'search', placeholder: t('Titel oder Nutzername', 'Title or username'), autocomplete: 'off', value: state.gal.q, oninput: galSearch })]),
      h('div', { id: 'pf-gal' }, [galBody()])], '')];
  }
  function viewGuest() {
    return card(PAGE === 'gallery' ? t('Galerie ansehen', 'View the gallery') : t('Freunde und Gruppen', 'Friends and groups'), [h('p', { text: PAGE === 'gallery' ? t('Melde dich an, um die öffentlichen Karten zu sehen. Das Konto ist kostenlos und freiwillig.', 'Sign in to see the public maps. The account is free and optional.') : t('Mit einem Konto kannst du Freunde finden, Karten teilen und gemeinsame Gruppenkarten bauen.', 'With an account you can find friends, share maps and build shared group maps.') }),
      h('div', { class: 'arow' }, [link(TL.user ? t('Profil anlegen', 'Create profile') : t('Anmelden', 'Sign in'), 'profile.html', 'pf-main')])], 'pf-narrow');
  }

  function friendRow(f) {
    var name = nameOf(f), acts = [];
    if (f.status === 'pending' && f.direction === 'in') {
      acts.push(btn(t('Annehmen', 'Accept'), async function () { try { await TL.respond(f.friendship_id, true); await refreshFriends(); say(t('Ihr seid jetzt befreundet.', 'You are now friends.')); } catch (e) { say(errText(e), 'err'); } }, ''));
      acts.push(btn(t('Ablehnen', 'Decline'), async function () { try { await TL.respond(f.friendship_id, false); await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }));
    } else if (f.status === 'pending') {
      acts.push(h('span', { class: 'muted', text: t('Anfrage gesendet', 'Request sent') }));
      acts.push(btn(t('Zurückziehen', 'Withdraw'), async function () { try { await TL.removeFriendship(f.friendship_id); await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }));
    } else {
      acts.push(f.has_map ? btn(state.fopen === f.other_id ? t('Zuklappen', 'Close') : t('Ansehen', 'View'), function () { toggleFriend(f); }, '') : h('span', { class: 'muted', text: t('Keine Karte freigegeben', 'No map shared') }));
    }
    var li = [h('div', { class: 'frow' }, [av(name, null, 'sm'), h('div', { class: 'fwho' }, [h('b', { text: name }), h('small', { text: '@' + f.username + (f.statsfm_name ? ' · stats.fm ' + f.statsfm_name : '') })]), h('div', { class: 'arow' }, acts)])];
    if (f.status === 'accepted' && state.fopen === f.other_id) li.push(friendPanel(f));
    return h('li', { class: 'fitem' }, li);
  }
  async function toggleFriend(f) {
    if (state.fopen === f.other_id) { state.fopen = null; render(); return; }
    state.fopen = f.other_id; state.ftarget = null; render();
    try { var r = await Promise.all([TL.friendSummary(f.other_id), TL.reactionsGiven(f.other_id), TL.slots(f.other_id).catch(function () { return []; })]); state.fsum[f.other_id] = r[0]; state.fgiven[f.other_id] = (r[1] || []).map(function (x) { return x.target + '|' + x.label + '|' + x.kind; }); state.fslots[f.other_id] = r[2] || []; } catch (e) { state.fsum[f.other_id] = null; state.fgiven[f.other_id] = []; }
    render();
  }
  async function doReact(f, target, label, kind) {
    try {
      var r = await TL.react(f.other_id, target, label, kind), key = target + '|' + label + '|' + kind, g = state.fgiven[f.other_id] || (state.fgiven[f.other_id] = []);
      if (r === 'added') g.push(key); else if (r === 'removed') state.fgiven[f.other_id] = g.filter(function (x) { return x !== key; });
      else { say(r === 'too_many' ? t.apply(null, ERR.too_many) : t('Das ging nicht.', 'That did not work.'), 'err'); return; }
      render();
    } catch (e) { say(errText(e), 'err'); }
  }
  function reactBar(f, target, label) {
    var g = state.fgiven[f.other_id] || [];
    return h('div', { class: 'pf-react' }, KSETS[target].map(function (k) {
      var on = g.indexOf(target + '|' + label + '|' + k) >= 0;
      return h('button', { type: 'button', class: 'pf-r' + (on ? ' on' : '') + (KINDS[k][0] ? ' em' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: function () { doReact(f, target, label, k); } }, [kText(k)]);
    }));
  }
  function friendPanel(f) {
    var rec = state.fsum[f.other_id], s = rec && rec.summary, kids = [];
    if (rec === undefined) return h('div', { class: 'pf-fpanel' }, [h('p', { class: 'muted', text: '…' })]);
    if (!s) return h('div', { class: 'pf-fpanel' }, [h('p', { class: 'muted', text: t('Diese Karte ist nicht freigegeben.', 'This map is not shared.') })]);
    kids.push(h('div', { class: 'pf-kpis' }, [kpi(fmtN(s.artists), 'Artists'), kpi(fmtN(s.streams), 'Streams'), kpi(fmtH(s.minutes), t('Hörzeit', 'Listening'))]));
    kids.push(h('div', { class: 'arow' }, [link(t('Karte öffnen', 'Open map'), 'index.html#cloud=' + encodeURIComponent(f.other_id), 'pf-main')]));
    var fs = state.fslots[f.other_id] || [];
    if (fs.length) { kids.push(h('h3', { text: t('Weitere Karten', 'More maps') })); kids.push(h('ul', { class: 'pf-ulist' }, fs.map(function (m) { return h('li', {}, [link(m.title, 'index.html#slot=' + f.other_id + '/' + m.id, 'pf-main-s'), h('small', { class: 'pf-sub', text: fmtN((m.summary || {}).artists) + ' Artists · ' + visLabel(m.visibility) })]); }))); }
    var pick = state.ftarget && state.ftarget.id === f.other_id ? state.ftarget : null;
    if ((s.ta || []).length) {
      kids.push(h('h3', { text: t('Top-Artists (antippen zum Reagieren)', 'Top artists (tap to react)') }));
      kids.push(h('div', { class: 'pf-artists tight' }, s.ta.slice(0, 6).map(function (a) {
        return h('button', { type: 'button', class: 'pf-art' + (pick && pick.label === a.n && pick.target === 'artist' ? ' sel' : ''), onclick: function () { state.ftarget = { id: f.other_id, target: 'artist', label: a.n }; render(); } }, [av(a.n, imgUrl(a.u, 'a'), 'md'), h('b', { text: a.n })]);
      })));
    }
    if ((s.tt || []).length) {
      kids.push(h('h3', { text: t('Top-Songs', 'Top songs') }));
      kids.push(h('ol', { class: 'pf-tracks' }, s.tt.slice(0, 4).map(function (x) {
        return h('li', { class: 'tap' + (pick && pick.label === x.n && pick.target === 'track' ? ' sel' : ''), onclick: function () { state.ftarget = { id: f.other_id, target: 'track', label: x.n }; render(); } }, [av(x.n, imgUrl(x.u, 'b'), 'sm sq'), h('div', { class: 'tt' }, [h('b', { text: x.n }), h('small', { text: x.a })])]);
      })));
    }
    if (pick) kids.push(h('div', { class: 'pf-rbox' }, [h('p', { class: 'pf-sub', text: t('Reagieren auf: ', 'React to: ') + pick.label }), reactBar(f, pick.target, pick.label)]));
    kids.push(h('div', { class: 'pf-rbox' }, [h('p', { class: 'pf-sub', text: t('Reaktion auf die ganze Karte', 'Reaction to the whole map') }), reactBar(f, 'map', '')]));
    kids.push(h('p', { class: 'muted', text: t('Nur vorgegebene Reaktionen, kein Freitext. Tippe erneut, um sie zurückzunehmen.', 'Preset reactions only, no free text. Tap again to undo.') }));
    kids.push(btn(t('Freundschaft beenden', 'End friendship'), async function () { if (!confirm(t('Freundschaft mit ', 'End friendship with ') + nameOf(f) + '?')) return; try { await TL.removeFriendship(f.friendship_id); state.fopen = null; await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }, 'dangergo'));
    return h('div', { class: 'pf-fpanel' }, kids);
  }
  function viewFriends() {
    var list = state.friends || [], inc = list.filter(function (f) { return f.status === 'pending' && f.direction === 'in'; }), out = list.filter(function (f) { return f.status === 'pending' && f.direction === 'out'; }), fr = list.filter(function (f) { return f.status === 'accepted'; });
    var add = searchCard();
    var out2 = [];
    if (inc.length) out2.push(card(t('Anfragen an dich', 'Requests for you'), [h('ul', { class: 'flist' }, inc.map(friendRow))], 'pf-alert'));
    out2.push(card(t('Freunde', 'Friends') + ' (' + fr.length + ')', [fr.length ? h('ul', { class: 'flist' }, fr.map(friendRow)) : h('p', { class: 'muted', text: t('Noch keine Freunde. Schick jemandem eine Anfrage mit dem Nutzernamen. Niemand sieht etwas von dir, bevor er bestätigt hat.', 'No friends yet. Send someone a request using their username. Nobody sees anything of yours until they are confirmed.') })], ''));
    out2.unshift(add);
    if (state.addName) out2.unshift(addCard());
    if (out.length) out2.push(card(t('Gesendet', 'Sent'), [h('ul', { class: 'flist' }, out.map(friendRow))], ''));
    return out2;
  }

  /* ---------- Gruppen ---------- */
  function joinBtn(g) {
    return btn(t('Beitreten', 'Join'), async function () {
      if (!confirm(t('Mit dem Beitritt dürfen alle Mitglieder dieser Gruppe deine gespeicherte Karte ansehen, bis du die Gruppe verlässt. Beitreten?', 'By joining, all members of this group can view your saved map until you leave. Join?'))) return;
      try { await TL.respondGroupInvite(g.group_id, true); await refreshGroups(); say(t('Du bist jetzt in der Gruppe.', 'You joined the group.')); } catch (e) { say(errText(e), 'err'); }
    }, '');
  }
  function declineBtn(g) { return btn(t('Ablehnen', 'Decline'), async function () { try { await TL.respondGroupInvite(g.group_id, false); await refreshGroups(); render(); } catch (e) { say(errText(e), 'err'); } }); }
  function memberRow(g, m) {
    var name = nameOf(m), acts = [], me = TL.user && m.user_id === TL.user.id;
    var tag = m.is_owner ? t('Ersteller:in', 'Owner') : (m.status === 'invited' ? t('eingeladen', 'invited') : (m.has_map ? '' : t('noch keine Karte', 'no map yet')));
    if (g.is_owner && !me) acts.push(btn(m.status === 'invited' ? t('Zurückziehen', 'Withdraw') : t('Entfernen', 'Remove'), async function () {
      if (!confirm((m.status === 'invited' ? t('Einladung zurückziehen: ', 'Withdraw invite: ') : t('Aus der Gruppe entfernen: ', 'Remove from group: ')) + name + '?')) return;
      try { await TL.removeGroupMember(g.group_id, m.user_id); await refreshGroups(); render(); } catch (e) { say(errText(e), 'err'); }
    }));
    return h('li', { class: 'frow' }, [av(name, null, 'sm' + (m.has_map || m.status === 'invited' ? '' : ' off')), h('div', { class: 'fwho' }, [h('b', { text: name + (me ? t(' (du)', ' (you)') : '') }), tag ? h('small', { text: tag }) : null]), h('div', { class: 'arow' }, acts)]);
  }
  function groupCard(g) {
    var ms = state.gmembers[g.group_id] || [], withMap = ms.filter(function (m) { return m.status === 'member' && m.has_map; }).length, kids = [memberStack(ms)];
    kids.push(withMap >= 2 ? h('div', { class: 'arow' }, [link(t('Gruppenkarte öffnen', 'Open group map'), 'index.html#group=' + g.group_id, 'pf-main')])
      : h('p', { class: 'muted', text: t('Für die Gruppenkarte brauchen mindestens zwei Mitglieder eine gespeicherte Karte (aktuell ' + withMap + ').', 'The group map needs at least two members with a saved map (currently ' + withMap + ').') }));
    var man = [h('ul', { class: 'flist gsub' }, ms.map(function (m) { return memberRow(g, m); }))];
    if (g.is_owner) man.push(h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Freund einladen (Nutzername)', 'Invite a friend (username)') }), h('input', { id: 'a-ginv-' + g.group_id, type: 'text', placeholder: 'nutzername', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })]),
      btn(t('Einladen', 'Invite'), async function () {
        var n = val('a-ginv-' + g.group_id).replace(/^@/, ''); if (!n) return;
        try {
          var r = await TL.inviteToGroup(g.group_id, n), M = {
            invited: ['Einladung gesendet.', 'Invitation sent.'], not_found: ['Diesen Nutzernamen gibt es nicht.', 'No user with that name.'], self: ['Das bist du selbst.', 'That is you.'],
            not_friend: ['Nur bestätigte Freunde können eingeladen werden. Schick zuerst eine Freundschaftsanfrage.', 'Only confirmed friends can be invited. Send a friend request first.'],
            already: ['Diese Person ist schon dabei oder eingeladen.', 'This person is already in or invited.'], full: ['Die Gruppe ist voll (höchstens 6 Plätze, offene Einladungen zählen mit).', 'The group is full (6 spots at most, open invitations count).']
          }[r] || [String(r), String(r)];
          await refreshGroups(); say(t(M[0], M[1]), r === 'invited' ? 'ok' : 'err');
        } catch (e) { say(errText(e), 'err'); }
      }, '')]));
    var acts = [];
    if (g.is_owner) acts.push(btn(t('Gruppe löschen', 'Delete group'), async function () {
      if (!confirm(t('Gruppe „', 'Delete group "') + g.name + t('“ für alle löschen?', '" for everyone?'))) return;
      try { await TL.deleteGroup(g.group_id); await refreshGroups(); say(t('Gruppe gelöscht.', 'Group deleted.')); } catch (e) { say(errText(e), 'err'); }
    }, 'dangergo'));
    acts.push(btn(t('Gruppe verlassen', 'Leave group'), async function () {
      if (!confirm(t('Gruppe verlassen? Die anderen sehen deine Karte dann nicht mehr.', 'Leave the group? The others will no longer see your map.'))) return;
      try { await TL.leaveGroup(g.group_id); await refreshGroups(); say(t('Du hast die Gruppe verlassen.', 'You left the group.')); } catch (e) { say(errText(e), 'err'); }
    }, 'dangergo'));
    man.push(h('div', { class: 'arow' }, acts));
    kids.push(h('details', { class: 'pf-more' }, [h('summary', { text: t('Mitglieder und Verwaltung', 'Members and management') })].concat(man)));
    return card(g.name, kids, withMap >= 2 ? 'pf-hero pf-group' : '', g.member_count + ' ' + t('Mitglieder', 'members'));
  }
  function viewGroups() {
    var list = state.groups || [], inv = list.filter(function (g) { return g.my_status === 'invited'; }), mine = list.filter(function (g) { return g.my_status === 'member'; }), out = [];
    inv.forEach(function (g) { out.push(card(t('Einladung: ', 'Invitation: ') + g.name, [h('p', { text: t('von ', 'by ') + '@' + g.owner_username + t('. Mit dem Beitritt wird deine gespeicherte Karte für die Mitglieder freigegeben.', '. Joining shares your saved map with the members.') }), h('div', { class: 'arow' }, [joinBtn(g), declineBtn(g)])], 'pf-alert')); });
    mine.forEach(function (g) { out.push(groupCard(g)); });
    if (!mine.length && !inv.length) out.push(card(t('Gruppen', 'Groups'), [h('p', { class: 'muted', text: t('Noch keine Gruppe. Lege eine an und lade bis zu fünf Freunde ein. Ihr bekommt eine gemeinsame Karte.', 'No group yet. Create one and invite up to five friends. You get a shared map.') })], ''));
    out.push(card(t('Neue Gruppe', 'New group'), [h('p', { class: 'muted', text: t('Bis zu 6 Personen. Eingeladen werden nur bestätigte Freunde. Wer beitritt, gibt seine gespeicherte Karte für die Mitglieder dieser Gruppe frei, bis er die Gruppe verlässt.', 'Up to 6 people. Only confirmed friends can be invited. Anyone who joins shares their saved map with the members of this group until they leave.') }),
      h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Name', 'Name') }), h('input', { id: 'a-gname', type: 'text', maxlength: '40', placeholder: t('z. B. Roadtrip-Playlist', 'e.g. Road trip crew'), autocomplete: 'off' })]),
        btn(t('Gruppe anlegen', 'Create group'), async function () {
          var n = val('a-gname'); if (!n) return;
          try { await TL.createGroup(n); await refreshGroups(); say(t('Gruppe angelegt.', 'Group created.')); } catch (e) { say(errText(e), 'err'); }
        }, '')])], ''));
    return out;
  }

  /* ---------- Einstellungen ---------- */
  function appearanceSeg() {
    var cur = 'dark'; try { cur = localStorage.getItem('tl-appearance') || 'dark'; } catch (e) { }
    var opts = [['auto', t('Automatisch', 'Automatic')], ['light', t('Hell', 'Light')], ['dark', t('Dunkel', 'Dark')]];
    return h('div', { class: 'pf-seg', role: 'radiogroup' }, opts.map(function (o) {
      return h('button', { type: 'button', role: 'radio', 'aria-checked': cur === o[0] ? 'true' : 'false', class: cur === o[0] ? 'on' : '', onclick: function () { try { localStorage.setItem('tl-appearance', o[0]); } catch (e) { } if (window.tlTheme) window.tlTheme(); render(); } }, [o[1]]);
    }));
  }
  function viewSettings() {
    var p = TL.profile, out = [];
    out.push(card(t('Profil', 'Profile'), [
      field('a-edisp', t('Anzeigename', 'Display name'), '', p.display_name || ''),
      field('a-efm', t('stats.fm-Name', 'stats.fm name'), 'timnook73', p.statsfm_name || '', t('Nur Freunde sehen ihn, und nur wenn du die Karte freigibst.', 'Only friends can see it, and only if you share your map.')),
      h('div', { class: 'arow' }, [btn(t('Speichern', 'Save'), async function () {
        try { await TL.updateProfile({ display_name: val('a-edisp'), statsfm_name: val('a-efm') }); say(t('Gespeichert.', 'Saved.')); } catch (e) { say(errText(e), 'err'); }
      }, '')])], ''));
    var sel = h('select', { id: 'a-vis' }, [h('option', { value: 'private', text: t('Privat – nur ich', 'Private – only me') }), h('option', { value: 'friends', text: t('Freunde dürfen meine Karte ansehen', 'Friends can view my map') })]);
    sel.value = p.visibility;
    sel.addEventListener('change', async function () { try { await TL.updateProfile({ visibility: sel.value }); await refreshFriends(); say(t('Gespeichert.', 'Saved.')); } catch (e) { say(errText(e), 'err'); } });
    out.push(card(t('Wer darf was sehen?', 'Who can see what?'), [h('p', { class: 'muted', text: t('Standard ist privat. Nur bestätigte Freunde können deine gespeicherte Karte öffnen, und nur wenn du das hier erlaubst. Gruppenmitglieder sehen sie, solange du in der Gruppe bist.', 'The default is private. Only confirmed friends can open your saved map, and only if you allow it here. Group members see it as long as you are in the group.') }), h('label', { class: 'af' }, [h('span', { text: t('Freigabe', 'Sharing') }), sel])], ''));
    out.push(card(t('Auffindbarkeit', 'Discoverability'), [h('label', { class: 'acheck' }, [h('input', { type: 'checkbox', checked: p.discoverable !== false, onchange: async function (ev) { try { await TL.updateProfile({ discoverable: ev.target.checked }); say(t('Gespeichert.', 'Saved.')); } catch (e) { say(errText(e), 'err'); } } }),
      h('span', { text: t('Andere können mich über die Namenssuche finden (Nutzername und Anzeigename). Meine Karten sehen sie dadurch nicht, nur öffentliche. Ohne Haken lässt du dich nur mit dem genauen Nutzernamen hinzufügen.', 'Others can find me with the name search (username and display name). They do not see my maps through this, only public ones. Without the tick people can only add you by your exact username.') })])], ''));
    var auto = false; try { auto = localStorage.getItem('tl-autosave') === '1'; } catch (e) { }
    out.push(card(t('Darstellung und Karte', 'Appearance and map'), [h('p', { class: 'pf-sub', text: t('Farbschema', 'Color scheme') }), appearanceSeg(),
      h('label', { class: 'acheck' }, [h('input', { type: 'checkbox', checked: auto, onchange: function (ev) { try { localStorage.setItem('tl-autosave', ev.target.checked ? '1' : '0'); } catch (e) { } } }),
        h('span', { text: t('Neu erstellte Karten automatisch speichern, damit Freunde und Gruppen immer deinen aktuellen Stand sehen (nur in diesem Browser).', 'Save newly generated maps automatically so friends and groups always see your latest state (this browser only).') })])], ''));
    out.push(card(t('Konto', 'Account'), [
      h('p', { text: t('Angemeldet als ', 'Signed in as ') + '@' + p.username + (TL.user && TL.user.email ? ' (' + TL.user.email + ')' : '') }),
      h('p', { class: 'muted' }, [h('a', { href: 'datenschutz.html', text: t('Datenschutz', 'Privacy') }), ' · ', h('a', { href: 'impressum.html', text: t('Impressum', 'Legal notice') })]),
      h('label', { class: 'acheck' }, [h('input', { type: 'checkbox', checked: (function () { try { return localStorage.getItem('tl-dbg') === '1'; } catch (e) { return false; } })(), onchange: function (ev) { try { localStorage.setItem('tl-dbg', ev.target.checked ? '1' : '0'); } catch (e) { } location.reload(); } }), h('span', { text: t('Anzeige-Diagnose einblenden (hilft bei abgeschnittenem Kopf oder Fuß, bleibt nur auf diesem Gerät)', 'Show display diagnostics (helps if the header or footer is cut off, stays on this device)') })]),
      (function () { var dbg = false; try { dbg = localStorage.getItem('tl-dbg') === '1'; } catch (e) { } if (!dbg) return null;
        var inp = function (k, lab, def) { var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) { } return h('label', { class: 'af' }, [h('span', { text: lab }), h('input', { type: 'number', min: '0', max: '120', inputmode: 'numeric', placeholder: String(def), value: v, onchange: function (ev) { try { if (ev.target.value === '') localStorage.removeItem(k); else localStorage.setItem(k, ev.target.value); } catch (e) { } if (window.tlInsetRun) window.tlInsetRun(); location.reload(); } })]); };
        return h('div', { class: 'arow aadd' }, [inp('tl-inset-t', t('Abstand oben (px)', 'Top inset (px)'), 32), inp('tl-inset-b', t('Abstand unten (px)', 'Bottom inset (px)'), 46)]); })(),
      h('div', { class: 'arow' }, [btn(t('Abmelden', 'Sign out'), function () { TL.signOut(); }), btn(t('Konto löschen', 'Delete account'), async function () {
        if (!confirm(t('Konto endgültig löschen? Profil, gespeicherte Karte, Reaktionen und Freundschaften werden entfernt. Das lässt sich nicht rückgängig machen.', 'Delete your account permanently? Profile, saved map, reactions and friendships are removed. This cannot be undone.'))) return;
        try { await TL.deleteAccount(); state.friends = null; state.myMap = undefined; say(t('Dein Konto wurde gelöscht.', 'Your account has been deleted.')); } catch (e) { say(errText(e), 'err'); }
      }, 'dangergo')])], ''));
    return out;
  }

  /* ---------- Zeichnen ---------- */
  function render() {
    var keep = {}, af = document.activeElement && document.activeElement.id; ['a-mail', 'a-user', 'a-disp', 'a-fm', 'a-find', 'a-search', 'a-gq', 'a-gname', 'a-edisp', 'a-efm', 'a-nt'].forEach(function (id) { var e = byId(id); if (e) keep[id] = e.value; });
    var full = !!(TL.user && TL.profile);
    document.querySelectorAll('[data-acct-on]').forEach(function (e) { e.hidden = full; });
    if (PAGE !== 'profile') document.querySelectorAll('[data-acct-off]').forEach(function (e) { e.hidden = full; });
    root.textContent = ''; root.classList.toggle('pf', full); root.classList.toggle('shell', full && PAGE === 'profile');
    if (TL.error) root.appendChild(h('p', { class: 'amsg err', text: t('Anmeldung fehlgeschlagen: ', 'Sign-in failed: ') + TL.error }));
    if (!full) {
      if (state.msg) root.appendChild(h('p', { class: 'amsg ' + state.msg.kind, role: 'status', text: state.msg.text }));
      root.appendChild(PAGE !== 'profile' ? viewGuest() : !TL.user ? viewOut() : viewNeedProfile());
    } else {
      if (PAGE === 'profile') { root.appendChild(viewHead()); root.appendChild(fmName() ? liveNode() : livePrompt()); root.appendChild(viewTabs()); }
      else if (PAGE === 'friends') root.appendChild(viewTabs());
      var body = h('div', { class: 'pf-body' });
      if (state.msg) body.appendChild(h('p', { class: 'amsg ' + state.msg.kind, role: 'status', text: state.msg.text }));
      var parts = PAGE === 'gallery' ? viewGallery() : state.tab === 'friends' ? viewFriends() : state.tab === 'groups' ? viewGroups() : state.tab === 'settings' && PAGE === 'profile' ? viewSettings() : state.tab === 'maps' && PAGE === 'profile' ? viewMaps() : viewHome();
      parts.forEach(function (n) { if (n) body.appendChild(n); });
      root.appendChild(body);
    }
    Object.keys(keep).forEach(function (id) { var e = byId(id); if (e) e.value = keep[id]; });
    if (af && keep[af] !== undefined) { var fe = byId(af); if (fe) { try { fe.focus(); var n = fe.value.length; if (fe.setSelectionRange) fe.setSelectionRange(n, n); } catch (e) { } } }
  }

  if (PAGE === 'profile') (function () { var m = /^#(friends|groups|settings|maps)$/.exec(location.hash || ''); if (m) state.tab = m[1]; })();
  root.appendChild(h('p', { class: 'muted', text: '…' }));
  TL.onchange(function () { enter(); });
  TL.ready.then(function () { enter(); });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
