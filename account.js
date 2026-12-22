/* Tunelands-Konto: schlanker Client fuer Supabase (Anmeldung, Profil, Freunde, gespeicherte Karte).
   Ohne Fremdbibliothek: nur fetch gegen die Supabase-Schnittstellen (Auth, REST, Storage), damit nichts von einem CDN nachgeladen wird.
   Ein- und ausgeschaltet wird alles ueber config.js:  cloud: { url: 'https://<projekt>.supabase.co', key: '<oeffentlicher anon-Schluessel>', providers: ['google'] }
   Ohne url/key bleibt window.TL.enabled = false und die Seite zeigt nur den Hinweis "bald".
   Sicherheit: der anon-Schluessel ist oeffentlich gedacht; geschuetzt wird durch Row Level Security in backend/schema.sql. Niemals den service_role-Schluessel eintragen. */
/* Saubere Kartendaten: nur die Felder, die die Berechnung liefert. Der Viewer haengt im Betrieb viele Hilfsfelder und Verweise an die Objekte
   (Rueckverweise Song -> Artist -> Region ...); wuerde man D danach speichern, waere es ein Vielfaches groesser. Wird vor dem Speichern angewendet. */
window.TLClean = function (D) {
  var pick = function (o, keys) { var r = {}; for (var i = 0; i < keys.length; i++) { var k = keys[i]; if (o[k] !== undefined) r[k] = o[k]; } return r; };
  var A = ['n', 'x', 'y', 'R', 'F', 'k', 'r', 's', 'm', 'st', 'h', 'hc', 'g', 'sp', 'f', 'l', 'dy', 'tr', 'ft', 'nb', 'u', 'fo', 'po', 'al', 'gq'],
    T = ['n', 'a', 'al', 'm', 'st', 'f', 'l', 'dy', 'sp', 'pv', 'd', 'ex', 'p', 'x', 'y', 'r', 'ring', 't'],
    B = ['n', 'a', 'm', 'st', 't', 'tr', 'y', 'sp', 'u', 'h', 'hc', 'f', 'l', 'dy'],
    R = ['id', 'en', 'sub', 'anchor', 'cx', 'cy', 'rad', 'n', 'key', 'sd', 'short_en', 'hue', 'm', 'share', 'top', 'sc', 'tt'],
    S = ['id', 'reg', 'en', 'sub', 'cx', 'cy', 'rad', 'n', 'm'];
  return {
    genreMode: D.genreMode, hud: D.hud, edges: D.edges, tags: D.tags, atlas: D.atlas, plan: D.plan, bounds: D.bounds, missingAlbums: D.missingAlbums, profile: D.profile,
    regions: (D.regions || []).map(function (o) { var r = pick(o, R); r.name = o.de || o.name; r.color = o.color0 || o.color; return r; }),
    scenes: (D.scenes || []).map(function (o) { var r = pick(o, S); r.name = o.de || o.name; return r; }),
    artists: (D.artists || []).map(function (o) { var r = pick(o, A); r.c = o.c0 || o.c; return r; }),
    tracks: (D.tracks || []).map(function (o) { return pick(o, T); }),
    albums: (D.albums || []).map(function (o) { return pick(o, B); })
  };
};
(function () {
  'use strict';
  var cfg = (window.__KK_CFG__ || {}).cloud || {};
  var URL_ = String(cfg.url || '').replace(/\/+$/, ''), KEY = String(cfg.key || '');
  var SK = 'tl-session', listeners = [];
  var TL = window.TL = { enabled: !!(URL_ && KEY), providers: cfg.providers || ['google'], user: null, profile: null, error: null };
  if (!TL.enabled) return;

  /* ---------- Sitzung ---------- */
  function loadSess() { try { return JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { return null; } }
  function saveSess(s) { try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) { } }
  function now() { return Math.floor(Date.now() / 1000); }
  function emit() { listeners.forEach(function (f) { try { f(TL); } catch (e) { console.error(e); } }); }
  TL.onchange = function (f) { listeners.push(f); };
  function redirectUrl() { return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'profile.html'; }

  /* ---------- Anfragen ---------- */
  function ApiError(status, body) { var e = new Error((body && (body.message || body.msg || body.error_description || body.error)) || ('HTTP ' + status)); e.status = status; e.code = body && (body.code || body.error_code || body.error); e.body = body; return e; }
  async function raw(method, path, o) {
    o = o || {}; var h = { apikey: KEY }, tok = o.anon ? null : await token();
    h.Authorization = 'Bearer ' + (tok || KEY);
    if (o.headers) Object.keys(o.headers).forEach(function (k) { h[k] = o.headers[k]; });
    var body = o.body;
    if (body !== undefined && !(body instanceof Blob) && !(body instanceof ArrayBuffer) && typeof body !== 'string') { body = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    var r = await fetch(URL_ + path, { method: method, headers: h, body: body });
    if (!r.ok) { var j = null; try { j = await r.json(); } catch (e) { } throw ApiError(r.status, j); }
    return r;
  }
  async function json(method, path, o) { var r = await raw(method, path, o); var t = await r.text(); return t ? JSON.parse(t) : null; }

  var refreshing = null;
  async function token() {
    var s = loadSess(); if (!s) return null;
    if (s.expires_at - now() > 60) return s.access_token;
    if (!refreshing) refreshing = (async function () {
      try {
        var r = await fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
        if (!r.ok) { saveSess(null); TL.user = null; TL.profile = null; emit(); return null; }
        var d = await r.json(); var ns = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || (now() + d.expires_in) };
        saveSess(ns); return ns.access_token;
      } catch (e) { return s.access_token; }
      finally { refreshing = null; }
    })();
    return refreshing;
  }

  /* ---------- Anmelden / Abmelden ---------- */
  TL.signInEmail = function (email) {
    return json('POST', '/auth/v1/otp?redirect_to=' + encodeURIComponent(redirectUrl()), { anon: true, body: { email: String(email).trim(), create_user: true } });
  };
  TL.signInOAuth = function (provider) { location.href = URL_ + '/auth/v1/authorize?provider=' + encodeURIComponent(provider) + '&redirect_to=' + encodeURIComponent(redirectUrl()); };
  TL.signOut = async function () {
    try { await raw('POST', '/auth/v1/logout?scope=local'); } catch (e) { }
    saveSess(null); TL.user = null; TL.profile = null; emit();
  };
  /* Rueckkehr vom Link/Anbieter: die Tokens stehen im Teil nach #. Sofort aus der Adresszeile entfernen. */
  function takeHash() {
    var h = location.hash || ''; if (!/access_token=|error_description=/.test(h)) return;
    var p = new URLSearchParams(h.replace(/^#/, ''));
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    if (p.get('error_description')) { TL.error = p.get('error_description').replace(/\+/g, ' '); return; }
    if (p.get('access_token') && p.get('refresh_token')) saveSess({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Number(p.get('expires_at')) || (now() + (Number(p.get('expires_in')) || 3600)) });
  }

  /* ---------- Profil ---------- */
  TL.loadProfile = async function () {
    if (!TL.user) { TL.profile = null; return null; }
    var rows = await json('GET', '/rest/v1/profiles?id=eq.' + TL.user.id + '&select=*');
    TL.profile = rows && rows[0] || null; return TL.profile;
  };
  function mapProfileError(e) {
    var m = String(e.message || '');
    if (e.status === 409 || e.code === '23505') return 'username_taken';
    if (/username_reserved/.test(m)) return 'username_reserved';
    if (/username_format|violates check/.test(m)) return 'username_format';
    return e.message;
  }
  TL.createProfile = async function (f) {
    try {
      var rows = await json('POST', '/rest/v1/profiles', { headers: { Prefer: 'return=representation' }, body: { id: TL.user.id, username: String(f.username).trim().toLowerCase(), display_name: f.display_name || null, statsfm_name: f.statsfm_name || null } });
      TL.profile = rows[0]; emit(); return TL.profile;
    } catch (e) { var c = new Error(mapProfileError(e)); c.code = c.message; throw c; }
  };
  TL.updateProfile = async function (patch) {
    var rows = await json('PATCH', '/rest/v1/profiles?id=eq.' + TL.user.id, { headers: { Prefer: 'return=representation' }, body: patch });
    TL.profile = rows[0] || TL.profile; emit(); return TL.profile;
  };

  /* ---------- Freunde ---------- */
  TL.friends = function () { return json('POST', '/rest/v1/rpc/my_friends', { body: {} }); };
  TL.sendRequest = function (username) { return json('POST', '/rest/v1/rpc/send_friend_request', { body: { p_username: username } }); };   // 'sent' | 'accepted' | 'already_pending' | 'already_friends' | 'not_found' | 'self' | 'too_many' | 'no_profile'
  TL.respond = function (id, accept) { return json('POST', '/rest/v1/rpc/respond_friend_request', { body: { p_id: id, p_accept: !!accept } }); };
  TL.removeFriendship = function (id) { return raw('DELETE', '/rest/v1/friendships?id=eq.' + encodeURIComponent(id)); };

  /* ---------- Gruppen (bis 6 Personen, nur Ersteller:in laedt bestaetigte Freunde ein) ---------- */
  function rpc(name, body) { return json('POST', '/rest/v1/rpc/' + name, { body: body || {} }); }
  function rpcErr(e) { var m = String(e && e.message || ''), k = /no_profile|name_invalid|too_many_groups/.exec(m); if (k) { var c = new Error(k[0]); c.code = k[0]; return c; } return e; }
  TL.groups = function () { return rpc('my_groups'); };
  TL.groupMembers = function (gid) { return rpc('group_members_of', { p_group: gid }); };
  TL.createGroup = function (name) { return rpc('create_group', { p_name: name }).catch(function (e) { throw rpcErr(e); }); };
  TL.inviteToGroup = function (gid, username) { return rpc('invite_to_group', { p_group: gid, p_username: username }); };   // 'invited' | 'not_owner' | 'not_found' | 'self' | 'not_friend' | 'already' | 'full'
  TL.respondGroupInvite = function (gid, accept) { return rpc('respond_group_invite', { p_group: gid, p_accept: !!accept }); };
  TL.leaveGroup = function (gid) { return rpc('leave_group', { p_group: gid }); };
  TL.removeGroupMember = function (gid, uid) { return rpc('remove_group_member', { p_group: gid, p_user: uid }); };
  TL.deleteGroup = function (gid) { return rpc('delete_group', { p_group: gid }); };

  /* Reaktionen: nur vorgegebene Kennungen (kind), kein Freitext. react() schaltet um: 'added' | 'removed' | 'not_friend' | 'too_many' | 'denied' */
  TL.react = function (toId, target, label, kind) { return rpc('react', { p_to: toId, p_target: target, p_label: String(label || '').slice(0, 120), p_kind: kind }); };
  TL.reactionsReceived = function (limit) { return rpc('my_reactions', { p_limit: limit || 30 }); };
  TL.reactionsGiven = function (toId) { return rpc('reactions_given', { p_to: toId }); };

  /* ---------- Gespeicherte Karte ---------- */
  var MAX_BYTES = 25 * 1024 * 1024;
  async function gzip(text) { return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); }
  async function gunzip(buf) { return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
  /* kleiner Steckbrief fuer Listen: keine Rohdaten, nur Summen und die Spitze der Karte */
  /* Kurzfassung der Karte fuer die Profilseite (muss unter 20 kB bleiben): Kennzahlen, Top-Artists/Songs mit Bildkennung, Kontinent-Anteile, Highlights. v = 2 */
  TL.summarize = function (D) {
    var h = D.hud || {}, A = D.artists || [], T = D.tracks || [], B = D.albums || [], R = D.regions || [];
    var topA = A.slice().sort(function (a, b) { return (b.m || 0) - (a.m || 0); }).slice(0, 10);
    var topT = T.slice().sort(function (a, b) { return (b.m || 0) - (a.m || 0); }).slice(0, 8);
    var regs = R.slice().sort(function (a, b) { return (b.share || 0) - (a.share || 0); }).slice(0, 7).map(function (r) { return { n: r.name || r.de || '', s: Math.round((r.share || 0) * 1000) / 1000, c: r.color0 || r.color || '' }; });
    var hour = h.hour || [], wd = h.weekday || [], pk = function (arr) { var b = 0; for (var i = 1; i < arr.length; i++) if (arr[i] > arr[b]) b = i; return arr.length ? b : null; };
    var newest = null; A.forEach(function (a) { if ((a.m || 0) >= 60 && (!newest || (a.f || 0) > (newest.f || 0))) newest = a; });
    var day0 = h.day0 || 0, dayIso = function (d) { try { return new Date((day0 + d) * 86400000).toISOString().slice(0, 10); } catch (e) { return null; } };
    return {
      v: 2, streams: h.streams || 0, minutes: Math.round(h.minutes || 0), artists: h.artists || A.length, tracks: h.tracks || T.length, albums: h.albums || B.length, first: h.first || null, last: h.last || null,
      top: topA.slice(0, 5).map(function (a) { return a.n || a.name || ''; }), regions: regs, genreMode: D.genreMode || null,
      img: (D.profile && typeof D.profile.image === 'string' && D.profile.image.length < 300) ? D.profile.image : null,
      ta: topA.map(function (a) { return { n: a.n || a.name || '', u: a.u || '', m: Math.round(a.m || 0) }; }),
      tt: topT.map(function (t) { var al = t.al >= 0 ? B[t.al] : null, ar = A[t.p]; return { n: t.n || '', a: ar ? ar.n : '', u: al && al.u || '', m: Math.round(t.m || 0) }; }),
      hl: { hour: pk(hour), wd: pk(wd), best: h.best_day || null, longest: h.longest ? { m: h.longest.minutes || 0, n: h.longest.n || 0, d: h.longest.date || '' } : null,
        newest: newest ? { n: newest.n || '', u: newest.u || '', d: dayIso(newest.f || 0), m: Math.round(newest.m || 0) } : null }
    };
  };
  TL.friendSummary = async function (id) { var r = await json('GET', '/rest/v1/maps?user_id=eq.' + encodeURIComponent(id) + '&select=summary,updated_at'); return r && r[0] || null; };
  /* Ansicht ("view"): Einstellungen, Farben/Lage der Kontinente und Korrekturen, so wie sie in diesem Browser fuer die Karte gespeichert sind.
     Sie wird mit der Karte hochgeladen, damit die Karte bei allen genauso aussieht wie bei dir. Beim Oeffnen wirkt sie nur im Arbeitsspeicher (app.js), eigene Einstellungen des Betrachters bleiben unberuehrt. */
  TL.captureView = function (D) {
    try {
      var u = D && D.hud && D.hud.user; if (!u) return null;
      var keys = ['klangkarte-einstellungen-v2', 'klangkarte-kontinente-v4:' + u, 'kk-fix:' + u], out = {}, any = false;
      keys.forEach(function (k) { var v = null; try { v = localStorage.getItem(k); } catch (e) { } out[k] = v; if (v) any = true; });
      return any ? { v: 1, keys: out } : null;
    } catch (e) { return null; }
  };
  function dataWithView(D, view) { var d = window.TLClean(D); var v = view === undefined ? TL.captureView(D) : view; if (v) d.view = v; return d; }
  TL.saveMap = async function (D) {
    if (!TL.profile) throw new Error('no_profile');
    var blob = await gzip(JSON.stringify(dataWithView(D))); if (blob.size > MAX_BYTES) { var e = new Error('too_big'); e.code = 'too_big'; throw e; }
    var path = TL.user.id + '/map.json.gz';
    await raw('POST', '/storage/v1/object/maps/' + path, { headers: { 'x-upsert': 'true', 'Content-Type': 'application/gzip' }, body: blob });
    await json('POST', '/rest/v1/maps?on_conflict=user_id', { headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: TL.user.id, summary: TL.summarize(D), data_path: path, bytes: blob.size, updated_at: new Date().toISOString() } });
    return blob.size;
  };
  TL.myMap = async function () { var r = await json('GET', '/rest/v1/maps?user_id=eq.' + TL.user.id + '&select=summary,bytes,updated_at'); return r && r[0] || null; };
  TL.loadMap = async function (ownerId) {
    var r = await raw('GET', '/storage/v1/object/authenticated/maps/' + encodeURIComponent(ownerId) + '/map.json.gz');
    return JSON.parse(await gunzip(await r.arrayBuffer()));
  };
  TL.deleteMap = async function () {
    try { await raw('DELETE', '/storage/v1/object/maps/' + TL.user.id + '/map.json.gz'); } catch (e) { if (e.status !== 404 && e.status !== 400) throw e; }
    await raw('DELETE', '/rest/v1/maps?user_id=eq.' + TL.user.id);
  };
  /* ---------- Mehrere Karten ("Slots"), Galerie, Suche ---------- */
  var enc = encodeURIComponent;
  function uuid() { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); var h = '0123456789abcdef', o = ''; for (var i = 0; i < 36; i++) o += (i === 8 || i === 13 || i === 18 || i === 23) ? '-' : i === 14 ? '4' : h[Math.floor(Math.random() * 16)]; return o; }
  var SLOT_COLS = 'id,user_id,title,visibility,summary,bytes,updated_at,created_at';
  TL.slots = function (userId) { return json('GET', '/rest/v1/map_slots?user_id=eq.' + enc(userId || TL.user.id) + '&select=' + SLOT_COLS + '&order=updated_at.desc'); };
  var slotPath = function (owner, id) { return owner + '/s-' + id + '.json.gz'; };
  function slotErr(e) { var m = String(e && e.message || ''); if (/too_many_maps/.test(m)) { var c = new Error('too_many_maps'); c.code = 'too_many_maps'; return c; } return e; }
  /* o = { id?, title, visibility, view? }: neue Karte (ohne id) oder bestehende ersetzen. view: undefined = Ansicht dieses Browsers uebernehmen, null = keine */
  TL.saveSlot = async function (D, o) {
    if (!TL.profile) throw new Error('no_profile');
    var data = dataWithView(D, o.view), blob = await gzip(JSON.stringify(data)); if (blob.size > MAX_BYTES) { var e = new Error('too_big'); e.code = 'too_big'; throw e; }
    var id = o.id, created = false, title = String(o.title || '').trim().slice(0, 60) || 'Meine Karte';
    if (!id) {
      id = uuid();
      try { await json('POST', '/rest/v1/map_slots', { headers: { Prefer: 'return=minimal' }, body: { id: id, user_id: TL.user.id, title: title, visibility: o.visibility || 'private', summary: {} } }); created = true; }
      catch (er) { throw slotErr(er); }
    }
    try { await raw('POST', '/storage/v1/object/maps/' + slotPath(TL.user.id, id), { headers: { 'x-upsert': 'true', 'Content-Type': 'application/gzip' }, body: blob }); }
    catch (er) { if (created) { try { await raw('DELETE', '/rest/v1/map_slots?id=eq.' + id); } catch (x) { } } throw er; }
    var patch = { summary: TL.summarize(D), bytes: blob.size, updated_at: new Date().toISOString() };
    if (o.id) { if (o.title) patch.title = title; if (o.visibility) patch.visibility = o.visibility; }
    await json('PATCH', '/rest/v1/map_slots?id=eq.' + id, { headers: { Prefer: 'return=minimal' }, body: patch });
    return id;
  };
  TL.updateSlot = function (id, patch) { return json('PATCH', '/rest/v1/map_slots?id=eq.' + enc(id), { headers: { Prefer: 'return=minimal' }, body: patch }); };   // title, visibility
  TL.loadSlot = async function (ownerId, id) {
    var r = await raw('GET', '/storage/v1/object/authenticated/maps/' + enc(ownerId) + '/s-' + enc(id) + '.json.gz');
    return gunzip(await r.arrayBuffer());      // Text (JSON); der Aufrufer liest ihn mit JSON.parse und behaelt ihn zum erneuten Speichern
  };
  TL.deleteSlot = async function (id) {
    try { await raw('DELETE', '/storage/v1/object/maps/' + slotPath(TL.user.id, id)); } catch (e) { if (e.status !== 404 && e.status !== 400) throw e; }
    await raw('DELETE', '/rest/v1/map_slots?id=eq.' + enc(id));
  };
  TL.searchUsers = function (prefix) { return rpc('search_users', { p_prefix: prefix }); };
  TL.gallery = function (q, offset, limit) { return rpc('public_gallery', { p_limit: limit || 24, p_offset: offset || 0, p_q: q || '' }); };

  TL.deleteAccount = async function () {
    try { var sl = await TL.slots(); for (var i = 0; i < sl.length; i++) { try { await raw('DELETE', '/storage/v1/object/maps/' + slotPath(TL.user.id, sl[i].id)); } catch (e) { } } } catch (e) { }
    try { await TL.deleteMap(); } catch (e) { }
    await json('POST', '/rest/v1/rpc/delete_account', { body: {} });
    saveSess(null); TL.user = null; TL.profile = null; emit();
  };

  /* ---------- Start ---------- */
  TL.ready = (async function () {
    takeHash();
    if (loadSess()) {
      try { TL.user = await json('GET', '/auth/v1/user'); await TL.loadProfile(); }
      catch (e) { if (e.status === 401 || e.status === 403) { saveSess(null); TL.user = null; } else TL.error = e.message; }
    }
    emit(); return TL;
  })();
})();
