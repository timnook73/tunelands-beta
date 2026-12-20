/* Profilseite: Anmeldung, Nutzername, Freunde, gespeicherte Karte. Zeichnet sich in #acct, sobald window.TL (account.js) aktiv ist.
   Alle Texte kommen per textContent in die Seite (nie innerHTML), damit Namen anderer Leute nichts einschleusen koennen. */
(function () {
  'use strict';
  var root = document.getElementById('acct'), TL = window.TL;
  if (!root || !TL || !TL.enabled) return;                       // ohne Konfiguration bleibt die Seite beim Hinweis "bald"
  document.querySelectorAll('[data-acct-off]').forEach(function (e) { e.hidden = true; });
  document.querySelectorAll('[data-acct-on]').forEach(function (e) { e.hidden = false; });
  root.hidden = false;

  var lang = function () { return (document.documentElement.lang || 'de').slice(0, 2) === 'en' ? 'en' : 'de'; };
  var t = function (de, en) { return lang() === 'en' ? en : de; };
  function h(tag, a, kids) {
    var e = document.createElement(tag); a = a || {};
    Object.keys(a).forEach(function (k) { if (k === 'text') e.textContent = a[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k] === true ? '' : a[k]); });
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var state = { msg: null, groups: null, gmembers: {}, gopen: null, friends: null, myMap: undefined, mapBusy: false, sent: false, locals: null };
  function say(text, kind) { state.msg = text ? { text: text, kind: kind || 'ok' } : null; render(); }
  var ERR = {
    username_taken: ['Dieser Nutzername ist schon vergeben.', 'That username is already taken.'],
    username_reserved: ['Dieser Nutzername ist reserviert.', 'That username is reserved.'],
    username_format: ['Nutzername: 3 bis 20 Zeichen, nur Kleinbuchstaben, Zahlen und Unterstrich.', 'Username: 3 to 20 characters, lowercase letters, digits and underscore only.'],
    no_profile: ['Lege zuerst dein Profil an.', 'Create your profile first.'],
    name_invalid: ['Der Gruppenname braucht 1 bis 40 Zeichen.', 'The group name needs 1 to 40 characters.'],
    too_many_groups: ['Du kannst höchstens 10 Gruppen anlegen.', 'You can create at most 10 groups.'],
    too_big: ['Die Karte ist zu groß zum Speichern (über 25 MB).', 'The map is too large to save (over 25 MB).']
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

  /* ---------- Daten holen ---------- */
  async function refreshFriends() { try { state.friends = await TL.friends(); } catch (e) { state.friends = []; state.msg = { text: errText(e), kind: 'err' }; } }
  async function refreshGroups() {
    try { state.groups = await TL.groups(); } catch (e) { state.groups = []; state.msg = { text: errText(e), kind: 'err' }; }
    if (state.gopen && !(state.groups || []).some(function (g) { return g.group_id === state.gopen && g.my_status === 'member'; })) state.gopen = null;
    if (state.gopen) { try { state.gmembers[state.gopen] = await TL.groupMembers(state.gopen); } catch (e) { } }
  }
  async function refreshMap() { try { state.myMap = await TL.myMap(); } catch (e) { state.myMap = null; } }
  async function enter() { if (TL.profile) { await Promise.all([refreshFriends(), refreshGroups(), refreshMap()]); state.locals = await localMaps(); } render(); }

  /* ---------- Bausteine ---------- */
  function field(id, label, ph, value, hint) {
    return h('label', { class: 'af' }, [h('span', { text: label }), h('input', { id: id, type: 'text', placeholder: ph || '', value: value || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), hint ? h('small', { text: hint }) : null]);
  }
  function btn(text, fn, cls, dis) { return h('button', { type: 'button', class: 'go ' + (cls === undefined ? 'ghostgo' : cls) + ' abtn', text: text, onclick: fn, disabled: dis ? true : false }); }
  function section(title, kids, cls) { return h('article', { class: 'pcard acard ' + (cls || '') }, [h('h2', { text: title }), h('div', { class: 'ptxt' }, kids)]); }
  var val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };

  function viewOut() {
    var nodes = [];
    if (state.sent) {
      nodes.push(h('p', { text: t('Der Link ist unterwegs. Öffne die E-Mail auf diesem Gerät und tippe auf den Link, dann bist du angemeldet. Schau auch im Spam-Ordner nach.', 'The link is on its way. Open the email on this device and tap the link to sign in. Check your spam folder too.') }));
      nodes.push(btn(t('Andere Adresse verwenden', 'Use another address'), function () { state.sent = false; render(); }));
    } else {
      nodes.push(h('p', { text: t('Kein Passwort nötig: Du bekommst einen Link per E-Mail. Mit einem Konto kommen Freunde dazu und deine Karte ist auf allen Geräten da.', 'No password needed: we email you a link. With an account you get friends, and your map on all your devices.') }));
      nodes.push(h('label', { class: 'af' }, [h('span', { text: t('E-Mail-Adresse', 'Email address') }), h('input', { id: 'a-mail', type: 'email', placeholder: 'name@example.com', autocomplete: 'email' })]));
      nodes.push(h('div', { class: 'arow' }, [btn(t('Link senden', 'Send link'), async function () {
        var m = val('a-mail'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return say(t('Bitte eine gültige E-Mail-Adresse eingeben.', 'Please enter a valid email address.'), 'err');
        try { await TL.signInEmail(m); state.sent = true; state.msg = null; render(); } catch (e) { say(errText(e), 'err'); }
      }, '')]));
      var names = { google: 'Google', apple: 'Apple' }, prov = (TL.providers || []).filter(function (p) { return names[p]; });
      if (prov.length) {
        nodes.push(h('p', { class: 'muted', text: t('Oder melde dich mit einem Konto an:', 'Or sign in with an account:') }));
        nodes.push(h('div', { class: 'arow' }, prov.map(function (p) { return btn(t('Mit ', 'Continue with ') + names[p] + t(' anmelden', ''), function () { TL.signInOAuth(p); }); })));
      }
    }
    return section(t('Anmelden', 'Sign in'), nodes);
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
    return section(t('Dein Profil anlegen', 'Create your profile'), nodes);
  }

  function viewVisibility() {
    var vis = TL.profile.visibility, sel = h('select', { id: 'a-vis' }, [h('option', { value: 'private', text: t('Privat – nur ich', 'Private – only me') }), h('option', { value: 'friends', text: t('Freunde dürfen meine Karte ansehen', 'Friends can view my map') })]);
    sel.value = vis;
    sel.addEventListener('change', async function () { try { await TL.updateProfile({ visibility: sel.value }); await refreshFriends(); say(t('Gespeichert.', 'Saved.')); } catch (e) { say(errText(e), 'err'); } });
    return section(t('Wer darf was sehen?', 'Who can see what?'), [h('p', { text: t('Standard ist privat. Nur bestätigte Freunde können deine gespeicherte Karte öffnen, und nur wenn du das hier erlaubst.', 'The default is private. Only confirmed friends can open your saved map, and only if you allow it here.') }), h('label', { class: 'af' }, [h('span', { text: t('Freigabe', 'Sharing') }), sel])]);
  }

  function viewMap() {
    var nodes = [], mm = state.myMap, fmtD = function (s) { try { return new Date(s).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
    if (mm) {
      var s = mm.summary || {};
      nodes.push(h('p', { text: t('Gespeichert am ', 'Saved on ') + fmtD(mm.updated_at) + ' · ' + (s.artists || 0) + ' Artists · ' + (s.streams || 0) + ' Streams' + ((s.top || []).length ? ' · ' + s.top.slice(0, 3).join(', ') : '') }));
    } else nodes.push(h('p', { text: t('Noch keine Karte gespeichert.', 'No map saved yet.') }));
    var locals = state.locals || [];
    if (locals.length) {
      var sel = h('select', { id: 'a-local' }, locals.map(function (m, i) { return h('option', { value: String(i), text: m.user + ' · ' + m.n + ' Artists · ' + fmtD(m.at) }); }));
      nodes.push(h('label', { class: 'af' }, [h('span', { text: t('Karte aus diesem Browser', 'Map from this browser') }), sel]));
      nodes.push(h('div', { class: 'arow' }, [btn(state.mapBusy ? t('Lädt hoch …', 'Uploading …') : (mm ? t('Karte ersetzen', 'Replace map') : t('Karte speichern', 'Save map')), async function () {
        var it = locals[Number(document.getElementById('a-local').value)]; if (!it) return;
        state.mapBusy = true; render();
        try { await TL.saveMap(it.D); await refreshMap(); state.mapBusy = false; say(t('Karte gespeichert.', 'Map saved.')); } catch (e) { state.mapBusy = false; say(errText(e), 'err'); }
      }, '', state.mapBusy), mm ? btn(t('Gespeicherte Karte löschen', 'Delete saved map'), async function () {
        if (!confirm(t('Gespeicherte Karte auf dem Server löschen? Deine lokale Karte bleibt erhalten.', 'Delete the saved map on the server? Your local map stays.'))) return;
        try { await TL.deleteMap(); await refreshMap(); await refreshFriends(); say(t('Gelöscht.', 'Deleted.')); } catch (e) { say(errText(e), 'err'); }
      }) : null]));
    } else nodes.push(h('p', { class: 'muted' }, [t('Erstelle zuerst auf der ', 'First create a map on the '), h('a', { href: './', text: t('Startseite', 'start page') }), t(' eine Karte, dann kannst du sie hier speichern.', ', then you can save it here.')]));
    var auto = false; try { auto = localStorage.getItem('tl-autosave') === '1'; } catch (e) { }
    nodes.push(h('label', { class: 'acheck' }, [h('input', { type: 'checkbox', checked: auto, onchange: function (ev) { try { localStorage.setItem('tl-autosave', ev.target.checked ? '1' : '0'); } catch (e) { } } }),
      h('span', { text: t('Neu erstellte Karten automatisch speichern, damit Freunde und Gruppen immer deinen aktuellen Stand sehen (nur in diesem Browser).', 'Save newly generated maps automatically so friends and groups always see your latest state (this browser only).') })]));
    return section(t('Meine Karte', 'My map'), nodes);
  }

  function friendRow(f) {
    var name = f.display_name ? f.display_name + ' (@' + f.username + ')' : '@' + f.username, acts = [];
    if (f.status === 'pending' && f.direction === 'in') {
      acts.push(btn(t('Annehmen', 'Accept'), async function () { try { await TL.respond(f.friendship_id, true); await refreshFriends(); say(t('Ihr seid jetzt befreundet.', 'You are now friends.')); } catch (e) { say(errText(e), 'err'); } }, ''));
      acts.push(btn(t('Ablehnen', 'Decline'), async function () { try { await TL.respond(f.friendship_id, false); await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }));
    } else if (f.status === 'pending') {
      acts.push(h('span', { class: 'muted', text: t('Anfrage gesendet', 'Request sent') }));
      acts.push(btn(t('Zurückziehen', 'Withdraw'), async function () { try { await TL.removeFriendship(f.friendship_id); await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }));
    } else {
      if (f.has_map) acts.push(h('a', { class: 'go ghostgo abtn', href: 'index.html#cloud=' + encodeURIComponent(f.other_id), text: t('Karte ansehen', 'View map') }));
      else acts.push(h('span', { class: 'muted', text: t('Keine Karte freigegeben', 'No map shared') }));
      acts.push(btn(t('Entfernen', 'Remove'), async function () { if (!confirm(t('Freundschaft mit ', 'End friendship with ') + name + '?')) return; try { await TL.removeFriendship(f.friendship_id); await refreshFriends(); render(); } catch (e) { say(errText(e), 'err'); } }));
    }
    var sub = f.statsfm_name ? 'stats.fm: ' + f.statsfm_name : '';
    return h('li', { class: 'frow' }, [h('div', { class: 'fwho' }, [h('b', { text: name }), sub ? h('small', { text: sub }) : null]), h('div', { class: 'arow' }, acts)]);
  }
  function viewFriends() {
    var list = state.friends || [], inc = list.filter(function (f) { return f.status === 'pending' && f.direction === 'in'; }), out = list.filter(function (f) { return f.status === 'pending' && f.direction === 'out'; }), fr = list.filter(function (f) { return f.status === 'accepted'; });
    var nodes = [
      h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Freund hinzufügen (Nutzername)', 'Add a friend (username)') }), h('input', { id: 'a-find', type: 'text', placeholder: 'nutzername', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })]),
        btn(t('Anfrage senden', 'Send request'), async function () {
          var n = val('a-find').replace(/^@/, ''); if (!n) return;
          try {
            var r = await TL.sendRequest(n), M = {
              sent: ['Anfrage gesendet.', 'Request sent.'], accepted: ['Ihr seid jetzt befreundet.', 'You are now friends.'], already_pending: ['Es gibt schon eine offene Anfrage.', 'There is already a pending request.'],
              already_friends: ['Ihr seid schon befreundet.', 'You are already friends.'], not_found: ['Diesen Nutzernamen gibt es nicht.', 'No user with that name.'], self: ['Das bist du selbst.', 'That is you.'],
              too_many: ['Zu viele offene Anfragen. Warte, bis einige beantwortet sind.', 'Too many open requests. Wait until some are answered.'], no_profile: ['Lege zuerst dein Profil an.', 'Create your profile first.']
            }[r] || [String(r), String(r)];
            await refreshFriends(); say(t(M[0], M[1]), r === 'sent' || r === 'accepted' ? 'ok' : 'err');
          } catch (e) { say(errText(e), 'err'); }
        }, '')])
    ];
    if (inc.length) { nodes.push(h('h3', { text: t('Anfragen an dich', 'Requests for you') })); nodes.push(h('ul', { class: 'flist' }, inc.map(friendRow))); }
    if (out.length) { nodes.push(h('h3', { text: t('Gesendet', 'Sent') })); nodes.push(h('ul', { class: 'flist' }, out.map(friendRow))); }
    nodes.push(h('h3', { text: t('Freunde', 'Friends') + ' (' + fr.length + ')' }));
    nodes.push(fr.length ? h('ul', { class: 'flist' }, fr.map(friendRow)) : h('p', { class: 'muted', text: t('Noch keine Freunde. Schick jemandem eine Anfrage mit dem Nutzernamen. Niemand sieht etwas von dir, bevor er bestätigt hat.', 'No friends yet. Send someone a request using their username. Nobody sees anything of yours until they are confirmed.') }));
    return section(t('Freunde', 'Friends'), nodes);
  }

  function memberRow(g, m) {
    var name = m.display_name ? m.display_name + ' (@' + m.username + ')' : '@' + m.username, acts = [], me = TL.user && m.user_id === TL.user.id;
    var tag = m.is_owner ? t('Ersteller:in', 'Owner') : (m.status === 'invited' ? t('eingeladen', 'invited') : '');
    if (m.status === 'member' && !me) {
      if (m.has_map) acts.push(h('a', { class: 'go ghostgo abtn', href: 'index.html#cloud=' + encodeURIComponent(m.user_id), text: t('Karte ansehen', 'View map') }));
      else acts.push(h('span', { class: 'muted', text: t('Noch keine Karte gespeichert', 'No saved map yet') }));
    }
    if (g.is_owner && !me) acts.push(btn(m.status === 'invited' ? t('Einladung zurückziehen', 'Withdraw invite') : t('Entfernen', 'Remove'), async function () {
      if (!confirm((m.status === 'invited' ? t('Einladung zurückziehen: ', 'Withdraw invite: ') : t('Aus der Gruppe entfernen: ', 'Remove from group: ')) + name + '?')) return;
      try { await TL.removeGroupMember(g.group_id, m.user_id); await refreshGroups(); render(); } catch (e) { say(errText(e), 'err'); }
    }));
    return h('li', { class: 'frow' }, [h('div', { class: 'fwho' }, [h('b', { text: name + (me ? t(' (du)', ' (you)') : '') }), tag ? h('small', { text: tag }) : null]), h('div', { class: 'arow' }, acts)]);
  }
  function groupCard(g) {
    var open = state.gopen === g.group_id, ms = state.gmembers[g.group_id] || [], kids = [];
    kids.push(h('div', { class: 'frow' }, [h('div', { class: 'fwho' }, [h('b', { text: g.name }), h('small', { text: g.member_count + ' ' + (g.member_count === 1 ? t('Mitglied', 'member') : t('Mitglieder', 'members')) + (g.invited_count ? ' · ' + g.invited_count + ' ' + t('eingeladen', 'invited') : '') + (g.is_owner ? '' : ' · ' + t('von ', 'by ') + '@' + g.owner_username) })]),
      h('div', { class: 'arow' }, [btn(open ? t('Zuklappen', 'Close') : t('Öffnen', 'Open'), async function () { state.gopen = open ? null : g.group_id; if (state.gopen) { try { state.gmembers[g.group_id] = await TL.groupMembers(g.group_id); } catch (e) { say(errText(e), 'err'); return; } } render(); })])]));
    if (open) {
      kids.push(h('ul', { class: 'flist gsub' }, ms.map(function (m) { return memberRow(g, m); })));
      if (g.is_owner) {
        kids.push(h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Freund einladen (Nutzername)', 'Invite a friend (username)') }), h('input', { id: 'a-ginv-' + g.group_id, type: 'text', placeholder: 'nutzername', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })]),
          btn(t('Einladen', 'Invite'), async function () {
            var n = val('a-ginv-' + g.group_id).replace(/^@/, ''); if (!n) return;
            try {
              var r = await TL.inviteToGroup(g.group_id, n), M = {
                invited: ['Einladung gesendet.', 'Invitation sent.'], not_found: ['Diesen Nutzernamen gibt es nicht.', 'No user with that name.'], self: ['Das bist du selbst.', 'That is you.'],
                not_friend: ['Nur bestätigte Freunde können eingeladen werden. Schick zuerst eine Freundschaftsanfrage.', 'Only confirmed friends can be invited. Send a friend request first.'],
                already: ['Diese Person ist schon dabei oder eingeladen.', 'This person is already in or invited.'], full: ['Die Gruppe ist voll (höchstens 6 Plätze, offene Einladungen zählen mit).', 'The group is full (6 spots at most, open invitations count).'], not_owner: ['Nur die Ersteller:in kann einladen.', 'Only the owner can invite.']
              }[r] || [String(r), String(r)];
              await refreshGroups(); say(t(M[0], M[1]), r === 'invited' ? 'ok' : 'err');
            } catch (e) { say(errText(e), 'err'); }
          }, '')]));
        kids.push(btn(t('Gruppe löschen', 'Delete group'), async function () {
          if (!confirm(t('Gruppe „', 'Delete group "') + g.name + t('“ für alle löschen?', '" for everyone?'))) return;
          try { await TL.deleteGroup(g.group_id); state.gopen = null; await refreshGroups(); say(t('Gruppe gelöscht.', 'Group deleted.')); } catch (e) { say(errText(e), 'err'); }
        }, 'dangergo'));
      }
      kids.push(btn(t('Gruppe verlassen', 'Leave group'), async function () {
        if (!confirm(t('Gruppe verlassen? Die anderen sehen deine Karte dann nicht mehr.', 'Leave the group? The others will no longer see your map.'))) return;
        try { await TL.leaveGroup(g.group_id); state.gopen = null; await refreshGroups(); say(t('Du hast die Gruppe verlassen.', 'You left the group.')); } catch (e) { say(errText(e), 'err'); }
      }));
      var withMap = ms.filter(function (m) { return m.status === 'member' && m.has_map; }).length;
      kids.push(withMap >= 2 ? h('div', { class: 'arow' }, [h('a', { class: 'go abtn', href: 'index.html#group=' + g.group_id, text: t('Gruppenkarte öffnen', 'Open group map') })])
        : h('p', { class: 'muted', text: t('Für die gemeinsame Gruppenkarte brauchen mindestens zwei Mitglieder eine gespeicherte Karte (aktuell ' + withMap + ').', 'The shared group map needs at least two members with a saved map (currently ' + withMap + ').') }));
    }
    return h('div', { class: 'gcard' }, kids);
  }
  function viewGroups() {
    var list = state.groups || [], inv = list.filter(function (g) { return g.my_status === 'invited'; }), mine = list.filter(function (g) { return g.my_status === 'member'; }), nodes = [];
    nodes.push(h('p', { text: t('Bis zu 6 Personen. Eingeladen werden nur bestätigte Freunde. Wer beitritt, gibt seine gespeicherte Karte für die Mitglieder dieser Gruppe frei, bis er die Gruppe verlässt.', 'Up to 6 people. Only confirmed friends can be invited. Anyone who joins shares their saved map with the group’s members until they leave.') }));
    if (inv.length) {
      nodes.push(h('h3', { text: t('Einladungen', 'Invitations') }));
      nodes.push(h('ul', { class: 'flist' }, inv.map(function (g) {
        return h('li', { class: 'frow' }, [h('div', { class: 'fwho' }, [h('b', { text: g.name }), h('small', { text: t('von ', 'by ') + '@' + g.owner_username })]), h('div', { class: 'arow' }, [
          btn(t('Beitreten', 'Join'), async function () {
            if (!confirm(t('Mit dem Beitritt dürfen alle Mitglieder dieser Gruppe deine gespeicherte Karte ansehen, bis du die Gruppe verlässt. Beitreten?', 'By joining, all members of this group can view your saved map until you leave. Join?'))) return;
            try { await TL.respondGroupInvite(g.group_id, true); state.gopen = g.group_id; await refreshGroups(); say(t('Du bist jetzt in der Gruppe.', 'You joined the group.')); } catch (e) { say(errText(e), 'err'); }
          }, ''),
          btn(t('Ablehnen', 'Decline'), async function () { try { await TL.respondGroupInvite(g.group_id, false); await refreshGroups(); render(); } catch (e) { say(errText(e), 'err'); } })])]);
      })));
    }
    nodes.push(h('div', { class: 'arow aadd' }, [h('label', { class: 'af' }, [h('span', { text: t('Neue Gruppe', 'New group') }), h('input', { id: 'a-gname', type: 'text', maxlength: '40', placeholder: t('z. B. Roadtrip-Playlist', 'e.g. Road trip crew'), autocomplete: 'off' })]),
      btn(t('Gruppe anlegen', 'Create group'), async function () {
        var n = val('a-gname'); if (!n) return;
        try { var id = await TL.createGroup(n); state.gopen = id; await refreshGroups(); say(t('Gruppe angelegt.', 'Group created.')); } catch (e) { say(errText(e), 'err'); }
      }, '')]));
    if (mine.length) { nodes.push(h('h3', { text: t('Deine Gruppen', 'Your groups') })); mine.forEach(function (g) { nodes.push(groupCard(g)); }); }
    return section(t('Gruppen', 'Groups'), nodes);
  }

  function viewAccount() {
    var p = TL.profile;
    return section(t('Konto', 'Account'), [
      h('p', { text: t('Angemeldet als ', 'Signed in as ') + '@' + p.username + (TL.user && TL.user.email ? ' (' + TL.user.email + ')' : '') }),
      h('div', { class: 'arow' }, [btn(t('Abmelden', 'Sign out'), function () { TL.signOut(); }), btn(t('Konto löschen', 'Delete account'), async function () {
        if (!confirm(t('Konto endgültig löschen? Profil, gespeicherte Karte und Freundschaften werden entfernt. Das lässt sich nicht rückgängig machen.', 'Delete your account permanently? Profile, saved map and friendships are removed. This cannot be undone.'))) return;
        try { await TL.deleteAccount(); state.friends = null; state.myMap = undefined; say(t('Dein Konto wurde gelöscht.', 'Your account has been deleted.')); } catch (e) { say(errText(e), 'err'); }
      }, 'dangergo')])
    ]);
  }

  /* ---------- Zeichnen ---------- */
  function render() {
    var keep = {}; ['a-mail', 'a-user', 'a-disp', 'a-fm', 'a-find', 'a-gname'].forEach(function (id) { var e = document.getElementById(id); if (e) keep[id] = e.value; });
    root.textContent = '';
    if (TL.error) { root.appendChild(h('p', { class: 'amsg err', text: t('Anmeldung fehlgeschlagen: ', 'Sign-in failed: ') + TL.error })); }
    if (state.msg) root.appendChild(h('p', { class: 'amsg ' + state.msg.kind, role: 'status', text: state.msg.text }));
    if (!TL.user) root.appendChild(viewOut());
    else if (!TL.profile) root.appendChild(viewNeedProfile());
    else [viewMap(), viewVisibility(), viewFriends(), viewGroups(), viewAccount()].forEach(function (n) { root.appendChild(n); });
    Object.keys(keep).forEach(function (id) { var e = document.getElementById(id); if (e) e.value = keep[id]; });
  }

  root.appendChild(h('p', { class: 'muted', text: '…' }));
  TL.onchange(function () { enter(); });
  TL.ready.then(function () { enter(); });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
