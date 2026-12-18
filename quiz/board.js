/* CAMM 311 quiz - lecturer board. The lecturer code is typed here, kept only in this tab (sessionStorage), checked on the server.
   The room code is NOT shown here: it goes to the projector view (separate tab) through localStorage. Scores start hidden. */
(function () {
  'use strict';
  var CFG = window.QUIZ_CFG;
  var T = {
    en: {
      code: 'Lecturer code', open: 'Open board', bad: 'Wrong lecturer code.', later: 'Too many wrong codes. The board is paused for a few minutes.', notSet: 'The lecturer code has not been set yet. See the SQL file header.',
      noServer: 'No connection.',
      newRoom: 'New room code', projector: 'Open projector view', roomHint: 'Press "New room code", then open the projector view and show it to the class. The old code stops working for new starts.',
      scoresShow: 'Show scores', scoresHide: 'Hide scores', scoresNote: 'Scores are hidden until you show them or the quiz closes.',
      approveAll: 'Approve all', approve: 'Approve', clear: 'Clear blocks', clearDone: 'Counters cleared: ',
      aPool: 'ALERT: the question pool is smaller than the number of questions. Students cannot start.', aRoom: function (n) { return 'Wrong room codes tried: ' + n; }, aEmail: function (n) { return 'Unknown emails tried: ' + n; }, aLect: function (n) { return 'Wrong lecturer codes: ' + n; },
      legR: 'Left the app', legA: 'Waiting, duplicate start or device reset', legG: 'Finished',
      student: 'Student', section: 'Section', progress: 'Progress', correct: 'Correct', status: 'Status', action: 'Action',
      sLeft: function (n) { return 'Left app x' + n; }, sDup: 'Second start blocked', sReset: 'Reset waiting', sPend: 'Waiting for approval', sDone: 'Finished', sRun: 'In progress', sTime: function (n) { return 'Timeouts ' + n; },
      rollT: function (a, b) { return 'Signed in: ' + a + ' of ' + b + ' signed up'; }, missingT: 'Not signed in yet', allIn: 'Everyone who signed up is in.',
      startQ: 'Start quiz', startConfirm: function (n) { return 'Start the quiz now for ' + n + ' signed-in students? Their 60-second questions begin at once.'; }, runningT: function (h) { return 'Quiz running since ' + h; }, lobbyT: 'Waiting room: students see a wait screen until you press Start.',
      csv: 'Download scores (CSV)', reset: 'Reset device', confirm: 'Reset the device for ', students: 'students', none: 'No one has started yet.',
      device: 'Device', focus: 'Focus', avgS: 'Avg s / answer', focusLost: function (n) { return 'Focus lost x' + n; }, pinned: 'Pinned',
      dev: { web_android: 'Android web', web_ios: 'iPhone web', web_other: 'Other web', app_android: 'Android app', app_ios: 'iPhone app', app_other: 'App' },
      evKind: { blur: 'Short blur', focus_lost: 'Focus lost', hidden: 'Left the app', resize: 'Resize', unpinned: 'Unpinned', pinned: 'Pinned', app_start: 'Started', secure: 'Secure' },
      evQ: 'Question', excuse: 'Excuse', excuseCredit: 'Excuse + credit question', excuseAsk: 'Excuse this focus loss for {s} (question {q})? It will not count any more.', excuseCreditAsk: 'Excuse this focus loss for {s} AND give the point for question {q}? This cannot be undone.', excused: 'excused', evNone: 'No events.', evTime: 'Time', evEvent: 'Event', evDur: 'Seconds',
      fsT: 'Focus rule settings', fsWarn: 'Warn at loss number', fsFlag: 'Show red at loss number', fsClose: 'Close the quiz at loss number (empty = off)', fsReq: 'Require the app',
      fsReqNone: 'No', fsReqAndroid: 'Android phones (advisory: checked in the browser only)', fsSave: 'Save settings', fsSaved: 'Settings saved.', fsBad: 'Check the numbers.'
    },
    gr: {
      code: 'Κωδικός διδάσκοντα', open: 'Άνοιγμα πίνακα', bad: 'Λάθος κωδικός διδάσκοντα.', later: 'Πολλοί λάθος κωδικοί. Ο πίνακας σταματά για λίγα λεπτά.', notSet: 'Ο κωδικός διδάσκοντα δεν έχει οριστεί ακόμη. Δείτε την επικεφαλίδα του αρχείου SQL.',
      noServer: 'Δεν υπάρχει σύνδεση.',
      newRoom: 'Νέος κωδικός αίθουσας', projector: 'Άνοιγμα προβολής', roomHint: 'Πατήστε "Νέος κωδικός αίθουσας", ανοίξτε την προβολή και δείξτε την στην τάξη. Ο παλιός δεν ισχύει πια για νέες εκκινήσεις.',
      scoresShow: 'Εμφάνιση βαθμών', scoresHide: 'Απόκρυψη βαθμών', scoresNote: 'Οι βαθμοί είναι κρυμμένοι μέχρι να τους εμφανίσετε ή να κλείσει το κουίζ.',
      approveAll: 'Έγκριση όλων', approve: 'Έγκριση', clear: 'Καθαρισμός αποκλεισμών', clearDone: 'Καθαρίστηκαν: ',
      aPool: 'ΣΥΝΑΓΕΡΜΟΣ: το σύνολο ερωτήσεων είναι μικρότερο από τον αριθμό ερωτήσεων. Οι φοιτητές δεν μπορούν να ξεκινήσουν.', aRoom: function (n) { return 'Λάθος κωδικοί αίθουσας: ' + n; }, aEmail: function (n) { return 'Άγνωστα email: ' + n; }, aLect: function (n) { return 'Λάθος κωδικοί διδάσκοντα: ' + n; },
      legR: 'Έφυγε από την εφαρμογή', legA: 'Αναμονή, διπλή εκκίνηση ή επαναφορά συσκευής', legG: 'Ολοκληρώθηκε',
      student: 'Φοιτητής', section: 'Τμήμα', progress: 'Πρόοδος', correct: 'Σωστές', status: 'Κατάσταση', action: 'Ενέργεια',
      sLeft: function (n) { return 'Έφυγε από εφαρμογή x' + n; }, sDup: 'Αποκλείστηκε δεύτερη εκκίνηση', sReset: 'Αναμονή επαναφοράς', sPend: 'Αναμονή έγκρισης', sDone: 'Ολοκληρώθηκε', sRun: 'Σε εξέλιξη', sTime: function (n) { return 'Εκπρόθεσμες ' + n; },
      rollT: function (a, b) { return 'Συνδεδεμένοι: ' + a + ' από ' + b + ' εγγεγραμμένους'; }, missingT: 'Δεν έχουν συνδεθεί ακόμη', allIn: 'Όλοι οι εγγεγραμμένοι έχουν συνδεθεί.',
      startQ: 'Έναρξη κουίζ', startConfirm: function (n) { return 'Έναρξη του κουίζ τώρα για ' + n + ' συνδεδεμένους φοιτητές; Οι ερωτήσεις των 60 δευτερολέπτων ξεκινούν αμέσως.'; }, runningT: function (h) { return 'Το κουίζ τρέχει από ' + h; }, lobbyT: 'Αίθουσα αναμονής: οι φοιτητές βλέπουν οθόνη αναμονής μέχρι να πατήσετε Έναρξη.',
      csv: 'Λήψη βαθμολογιών (CSV)', reset: 'Επαναφορά συσκευής', confirm: 'Επαναφορά συσκευής για ', students: 'φοιτητές', none: 'Κανείς δεν έχει ξεκινήσει ακόμη.',
      device: 'Συσκευή', focus: 'Εστίαση', avgS: 'Μ.ό. δ / απάντηση', focusLost: function (n) { return 'Απώλεια εστίασης x' + n; }, pinned: 'Καρφιτσωμένο',
      dev: { web_android: 'Android web', web_ios: 'iPhone web', web_other: 'Άλλο web', app_android: 'Android εφαρμογή', app_ios: 'iPhone εφαρμογή', app_other: 'Εφαρμογή' },
      evKind: { blur: 'Σύντομη απώλεια', focus_lost: 'Απώλεια εστίασης', hidden: 'Έφυγε από την εφαρμογή', resize: 'Αλλαγή μεγέθους', unpinned: 'Ξεκαρφιτσώθηκε', pinned: 'Καρφιτσώθηκε', app_start: 'Έναρξη', secure: 'Ασφαλής οθόνη' },
      evQ: 'Ερώτηση', excuse: 'Άρση', excuseCredit: 'Άρση + πόντος', excuseAsk: 'Άρση αυτής της απώλειας εστίασης για {s} (ερώτηση {q}); Δεν θα προσμετράται πια.', excuseCreditAsk: 'Άρση αυτής της απώλειας εστίασης για {s} ΚΑΙ πόντος για την ερώτηση {q}; Δεν αναιρείται.', excused: 'άρθηκε', evNone: 'Κανένα συμβάν.', evTime: 'Ώρα', evEvent: 'Συμβάν', evDur: 'Δευτερόλεπτα',
      fsT: 'Ρυθμίσεις κανόνα εστίασης', fsWarn: 'Προειδοποίηση στην απώλεια αρ.', fsFlag: 'Κόκκινο στην απώλεια αρ.', fsClose: 'Κλείσιμο κουίζ στην απώλεια αρ. (κενό = όχι)', fsReq: 'Απαίτηση εφαρμογής',
      fsReqNone: 'Όχι', fsReqAndroid: 'Android κινητά (συμβουλευτικό: ελέγχεται μόνο στον περιηγητή)', fsSave: 'Αποθήκευση ρυθμίσεων', fsSaved: 'Οι ρυθμίσεις αποθηκεύτηκαν.', fsBad: 'Ελέγξτε τους αριθμούς.'
    }
  };
  var lang = 'en';
  try { lang = localStorage.getItem('camm311_quiz_lang') || 'en'; } catch (e) {}
  var code = '', quizId = null, timer = 0, data = null, showScores = false, notice = '';
  /* board view state: column sort, one-student search, and who just finished (banner on top for 60 s) */
  var sortKey = 'name', sortDir = 1, find = '', doneAt = null, expanded = {}, fdraft = null, fsMsg = '', fsOpen = false;
  function sortVal(s, k) {
    if (k === 'progress') return s.n ? s.answered / s.n : 0;
    if (k === 'correct') return s.correct == null ? -1 : s.correct;
    if (k === 'focus') return s.focus_lost || 0;
    if (k === 'avg') return s.avg_s == null ? -1 : Number(s.avg_s);
    return String(s[k] || '').toLowerCase();
  }
  function sortBy(k) { if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = (k === 'name' || k === 'section' || k === 'client') ? 1 : -1; } draw(); }
  try { code = sessionStorage.getItem('camm311_quiz_lect') || ''; } catch (e) {}
  var main = document.getElementById('main');
  function t(k) { return T[lang][k]; }
  function el(tag, attrs) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null) continue; n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return n;
  }
  function rpc(fn, body) {
    return fetch(CFG.url + '/rest/v1/rpc/' + fn, { method: 'POST',
      headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.text().then(function (x) { var d = x ? JSON.parse(x) : null; if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return d; }); });
  }
  function langButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.lang button'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-l') === lang));
      b.onclick = function () { lang = b.getAttribute('data-l'); try { localStorage.setItem('camm311_quiz_lang', lang); } catch (e) {} langButtons(); draw(); };
    });
  }

  function login(msg) {
    clearInterval(timer);
    var inp = el('input', { id: 'lc', type: 'password', autocomplete: 'off' });
    var out = el('div', {}); if (msg) out.appendChild(el('div', { class: 'band err' }, msg));
    main.textContent = '';
    main.appendChild(el('div', { class: 'page', style: 'max-width:460px' }, el('h1', {}, 'CAMM 311'),
      el('form', { class: 'panel', onsubmit: function (e) { e.preventDefault(); code = inp.value; try { sessionStorage.setItem('camm311_quiz_lect', code); } catch (x) {} boot(); } },
        el('div', { class: 'field' }, el('label', { for: 'lc' }, t('code')), inp),
        el('button', { class: 'btn block', type: 'submit' }, t('open')), out)));
  }

  /* every lecturer RPC answers 200 with {error} on a bad code; returns true when it handled the error */
  function bad(d) {
    if (!d || !d.error) return false;
    clearInterval(timer);
    code = ''; try { sessionStorage.removeItem('camm311_quiz_lect'); } catch (x) {}
    login(t(d.error === 'rate_limited' ? 'later' : d.error === 'not_set' ? 'notSet' : 'bad'));
    return true;
  }

  function boot() {
    rpc('cut_camm311_quiz_info', {}).then(function (i) { quizId = i.quiz_id; return poll(); })
      .then(function () { if (code) { clearInterval(timer); timer = setInterval(poll, 3000); } })
      .catch(function () { login(t('noServer')); });
  }
  function poll() {
    return rpc('cut_camm311_quiz_board', { p_quiz: quizId, p_code: code, p_scores: showScores }).then(function (d) {
      if (bad(d)) return; data = d; draw();
    }).catch(function () { /* keep the last picture; try again on the next tick */ });
  }
  function act(fn, extra, after) {
    var body = { p_quiz: quizId, p_code: code };
    for (var k in (extra || {})) body[k] = extra[k];
    return rpc(fn, body).then(function (d) { if (bad(d)) return; if (after) after(d); return poll(); }).catch(function () {});
  }

  function newRoom() {
    act('cut_camm311_quiz_room_regen', {}, function (d) {
      try { localStorage.setItem('camm311_quiz_room', d.room); } catch (x) {}
    });
  }
  function openProjector() { window.open('projector.html', 'camm311_projector'); }
  function resetDev(s) {
    if (!window.confirm(t('confirm') + s.name + '?')) return;
    act('cut_camm311_quiz_reset_device', { p_attempt: s.attempt });
  }
  function approve(s) { act('cut_camm311_quiz_approve', { p_attempt: s ? s.attempt : null }); }
  function clearBlocks() { act('cut_camm311_quiz_clear_blocks', {}, function (d) { notice = t('clearDone') + d.cleared; }); }
  function startQuiz() {
    var n = (data && data.students ? data.students.length : 0);
    if (!window.confirm(t('startConfirm')(n))) return;
    act('cut_camm311_quiz_begin', {});
  }
  function downloadCsv() {
    var q = function (v) { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var lines = ['Name,Section,Answered,Correct,Out of,Left app,Timeouts,Finished,Device,Focus lost,Avg seconds'];
    (data && data.students || []).forEach(function (s) {
      lines.push([q(s.name), q(s.section), s.answered, s.correct, s.n, s.left || 0, s.timeouts || 0, s.finished ? 'yes' : 'no', q(devLabel(s.client)), s.focus_lost || 0, s.avg_s == null ? '' : s.avg_s].join(','));
    });
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_CAMM311_quiz_scores.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function fmtTime(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function devLabel(c) { return c ? (t('dev')[c] || c) : ''; }
  function saveFocus() {
    var w = parseInt(fdraft.warn, 10), f = parseInt(fdraft.flag, 10), c = String(fdraft.close).trim() === '' ? null : parseInt(fdraft.close, 10);
    if (!(w >= 1 && w <= 10) || !(f >= 1 && f <= 20) || (c !== null && !(c >= 1 && c <= 30))) { fsMsg = t('fsBad'); draw(); return; }
    act('cut_camm311_quiz_set_focus', { p_warn: w, p_flag: f, p_close: c, p_require_app: fdraft.req }, function (d) {
      if (d && d.ok) { fsMsg = t('fsSaved'); fdraft = null; } else fsMsg = t('fsBad');
    });
  }
  function focusBox() {
    var cur = data.focus || {};
    if (!fdraft) fdraft = { warn: cur.warn == null ? 1 : cur.warn, flag: cur.flag == null ? 2 : cur.flag, close: cur.close == null ? '' : cur.close, req: cur.require_app || 'none' };
    var num = function (key, label) {
      var inp = el('input', { type: 'number', min: '1', 'data-fs': key, style: 'width:80px;padding:6px 8px;font-size:16px', oninput: function () { fdraft[key] = inp.value; } });
      inp.value = fdraft[key];
      return el('label', { style: 'display:block;margin:6px 0' }, label + ' ', inp);
    };
    var sel = el('select', { 'data-fs': 'req', style: 'padding:6px 8px;font-size:16px', onchange: function () { fdraft.req = sel.value; } },
      el('option', { value: 'none' }, t('fsReqNone')), el('option', { value: 'android' }, t('fsReqAndroid')));
    sel.value = fdraft.req;
    var det = el('details', { class: 'panel', id: 'focusset', style: 'margin:10px 0', ontoggle: function (e) { fsOpen = e.target.open; } },
      el('summary', { style: 'cursor:pointer;font-weight:600' }, t('fsT')),
      num('warn', t('fsWarn')), num('flag', t('fsFlag')), num('close', t('fsClose')),
      el('label', { style: 'display:block;margin:6px 0' }, t('fsReq') + ' ', sel),
      el('button', { class: 'btn small', id: 'fssave', type: 'button', onclick: saveFocus }, t('fsSave')),
      fsMsg ? el('span', { style: 'margin-left:10px' }, fsMsg) : null);
    if (fsOpen) det.setAttribute('open', 'open');
    return det;
  }
  function toggleScores() { showScores = !showScores; poll(); }

  function draw() {
    if (!data) return;
    if (document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-fs')) return;
    var rows = data.students || [];
    var hadFocus = document.activeElement && document.activeElement.id === 'findbox';
    var now = Date.now(), first = doneAt === null;
    if (first) doneAt = {};
    rows.forEach(function (s) { if (s.finished && !(s.attempt in doneAt)) doneAt[s.attempt] = first ? 0 : now; });
    var justDone = rows.filter(function (s) { return s.finished && doneAt[s.attempt] && now - doneAt[s.attempt] < 60000; });
    var fin = rows.filter(function (s) { return s.finished; }).length;
    var pend = rows.filter(function (s) { return s.pending; }).length;
    var scores = data.scores_visible === true;
    main.textContent = '';
    var page = el('div', { class: 'page' });
    page.appendChild(el('h1', {}, data.title));
    page.appendChild(el('div', { class: 'room' },
      el('div', {}, el('button', { class: 'btn', id: 'newroom', type: 'button', onclick: newRoom }, t('newRoom')), ' ',
        el('button', { class: 'btn ghost', id: 'projbtn', type: 'button', onclick: openProjector }, t('projector')),
        el('div', { class: 'lab', style: 'margin-top:6px;max-width:420px' }, t('roomHint'))),
      el('div', {}, el('div', { class: 'big', style: 'font-size:40px;letter-spacing:0' }, rows.length + ' / ' + fin),
        el('div', { class: 'lab' }, t('students') + ' / ' + t('sDone'))),
      el('div', {}, el('button', { class: 'btn ghost', id: 'scoretoggle', type: 'button', onclick: toggleScores }, showScores ? t('scoresHide') : t('scoresShow')),
        scores ? el('button', { class: 'btn', id: 'csvbtn', type: 'button', style: 'margin-left:8px', onclick: downloadCsv }, t('csv')) : null,
        el('div', { class: 'lab', style: 'margin-top:6px;max-width:260px' }, t('scoresNote')))));
    var roll = el('div', { class: 'panel', id: 'roll', style: 'margin:10px 0' },
      el('div', { class: 'big', id: 'rollcount', style: 'font-size:34px;letter-spacing:0' }, t('rollT')(rows.length, data.signed_up == null ? '?' : data.signed_up)));
    if (data.running) roll.appendChild(el('div', { class: 'band ok', id: 'runbanner' }, t('runningT')(new Date(data.run_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))));
    else {
      roll.appendChild(el('div', { class: 'lab', style: 'margin:6px 0' }, t('lobbyT')));
      roll.appendChild(el('button', { class: 'btn', id: 'startquiz', type: 'button', onclick: startQuiz }, t('startQ')));
    }
    var miss = data.missing || [];
    if (!data.running) {
      if (miss.length) {
        var ml = el('ul', { id: 'missing', style: 'margin:8px 0 0;padding-left:18px;columns:2' });
        miss.forEach(function (m) { ml.appendChild(el('li', {}, m.name + (m.section ? ' (' + m.section + ')' : ''))); });
        roll.appendChild(el('div', { class: 'lab', style: 'margin-top:10px' }, t('missingT') + ' (' + miss.length + ')'));
        roll.appendChild(ml);
      } else if (data.signed_up != null) roll.appendChild(el('div', { class: 'band ok', id: 'allin' }, t('allIn')));
    }
    page.appendChild(roll);
    var a = data.alerts || {};
    var warn = [];
    if (a.pool_short) warn.push(t('aPool'));
    if (a.room_guesses > 0) warn.push(t('aRoom')(a.room_guesses));
    if (a.unknown_emails > 0) warn.push(t('aEmail')(a.unknown_emails));
    if (a.lecturer_code_fails > 0) warn.push(t('aLect')(a.lecturer_code_fails));
    if (warn.length) page.appendChild(el('div', { class: 'band err', id: 'alerts' }, warn.join('   |   ') + '  ',
      el('button', { class: 'btn ghost small', id: 'clearblocks', type: 'button', onclick: clearBlocks }, t('clear'))));
    if (notice) page.appendChild(el('div', { class: 'band ok' }, notice));
    var bar = el('div', { style: 'margin:10px 0' });
    if (pend) bar.appendChild(el('button', { class: 'btn', id: 'approveall', type: 'button', onclick: function () { approve(null); } }, t('approveAll') + ' (' + pend + ')'));
    if (!warn.length) bar.appendChild(el('button', { class: 'btn ghost small', id: 'clearblocks', type: 'button', style: 'margin-left:8px', onclick: clearBlocks }, t('clear')));
    page.appendChild(bar);
    page.appendChild(focusBox());
    page.appendChild(el('div', { class: 'legend' }, el('span', { class: 'r' }, t('legR')), el('span', { class: 'a' }, t('legA')), el('span', { class: 'g' }, t('legG'))));
    if (justDone.length) {
      page.insertBefore(el('div', { class: 'band', id: 'justdone', style: 'background:#0b7a99;color:#fff;font-size:22px;font-weight:600;padding:14px 18px;margin-bottom:12px' },
        (lang === 'gr' ? 'Μόλις ολοκλήρωσε: ' : 'Just finished: ') + justDone.map(function (s) { return s.name + (scores && s.correct != null ? ' (' + s.correct + '/' + s.n + ')' : ''); }).join(', ')), page.firstChild);
    }
    var fb = el('input', { id: 'findbox', type: 'search', placeholder: lang === 'gr' ? 'Αναζήτηση φοιτητή' : 'Find a student (shows only that student)', autocomplete: 'off',
      style: 'width:100%;max-width:420px;padding:10px 12px;font-size:17px;margin:8px 0', oninput: function () { find = fb.value; draw(); } });
    fb.value = find;
    page.appendChild(fb);
    var q = find.trim().toLowerCase();
    var view = rows.filter(function (s) { return !q || String(s.name).toLowerCase().indexOf(q) >= 0; });
    view.sort(function (a, b) { var x = sortVal(a, sortKey), y = sortVal(b, sortKey); return (x < y ? -1 : x > y ? 1 : 0) * sortDir || String(a.name).localeCompare(String(b.name)); });
    function sh(k, label, cls) {
      var arrow = sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : '';
      return el('th', { class: cls || '', style: 'cursor:pointer;user-select:none', title: 'Sort', onclick: function () { sortBy(k); } }, label + arrow);
    }
    var cols = [sh('name', t('student')), sh('section', t('section')), sh('progress', t('progress')), sh('client', t('device')), sh('focus', t('focus')), sh('avg', t('avgS'), 'avg')];
    if (scores) cols.push(sh('correct', t('correct'), 'num'));
    cols.push(el('th', {}, t('status')), el('th', {}, t('action')));
    var head = el('tr', {}); cols.forEach(function (c) { head.appendChild(c); });
    var tb = el('tbody');
    view.forEach(function (s) {
      var flagAt = (data.focus && data.focus.flag) || 2, fl = s.focus_lost || 0;
      var cls = s.left > 0 || fl >= flagAt ? 'red' : (s.dup > 0 || s.reset_pending || s.pending || fl > 0 ? 'amber' : '');
      var tags = [];
      if (s.left > 0) tags.push(el('span', { class: 'tag r' }, t('sLeft')(s.left)));
      if (s.pending) tags.push(el('span', { class: 'tag a' }, t('sPend')));
      if (s.reset_pending) tags.push(el('span', { class: 'tag a' }, t('sReset')));
      else if (s.dup > 0) tags.push(el('span', { class: 'tag a' }, t('sDup')));
      if (s.timeouts > 0) tags.push(el('span', { class: 'tag a' }, t('sTime')(s.timeouts)));
      if (s.finished) tags.push(el('span', { class: 'tag g' }, t('sDone')));
      else if (!tags.length) tags.push(document.createTextNode(t('sRun')));
      var pct = s.n ? Math.round(100 * s.answered / s.n) : 0;
      var tr = el('tr', { class: cls },
        el('td', {}, s.name), el('td', {}, s.section || ''),
        el('td', {}, el('span', { class: 'prog' }, el('i', { style: 'width:' + pct + '%' })), s.answered + '/' + s.n),
        el('td', {}, devLabel(s.client)),
        el('td', {}, fl > 0 ? el('span', { class: 'tag ' + (fl >= flagAt ? 'r' : 'a') }, t('focusLost')(fl)) : null, s.pinned ? el('span', { class: 'tag b', style: fl > 0 ? 'margin-left:4px' : '' }, t('pinned')) : null),
        el('td', { class: 'avg' }, s.avg_s == null ? '' : Number(s.avg_s).toFixed(1)));
      tr.setAttribute('data-att', s.attempt); tr.style.cursor = 'pointer';
      tr.addEventListener('click', function () { expanded[s.attempt] = !expanded[s.attempt]; draw(); });
      if (scores) tr.appendChild(el('td', { class: 'num' }, String(s.correct)));
      tr.appendChild(el('td', {}, tags.reduce(function (acc, n) { acc.appendChild(n); acc.appendChild(document.createTextNode(' ')); return acc; }, document.createElement('span'))));
      var acts = el('td', { onclick: function (e) { e.stopPropagation(); } });
      if (s.pending) acts.appendChild(el('button', { class: 'btn small', type: 'button', onclick: function () { approve(s); } }, t('approve')));
      acts.appendChild(el('button', { class: 'btn ghost small', type: 'button', onclick: function () { resetDev(s); } }, t('reset')));
      tr.appendChild(acts);
      tb.appendChild(tr);
      if (expanded[s.attempt]) {
        var evs = s.events || [], inner = el('table', { class: 'evtab' }, el('thead', {}, el('tr', {}, el('th', {}, t('evTime')), el('th', {}, t('evEvent')), el('th', {}, t('evQ')), el('th', { class: 'num' }, t('evDur')))));
        var eb = el('tbody');
        evs.forEach(function (ev) {
          eb.appendChild(el('tr', {}, el('td', {}, fmtTime(ev.at)), el('td', {}, (t('evKind')[ev.kind] || ev.kind) + (ev.excused ? ' (' + t('excused') + ')' : ''),
              ev.kind === 'focus_lost' && !ev.excused ? el('button', { class: 'btn ghost small', type: 'button', style: 'margin-left:8px', onclick: function () { if (confirm(t('excuseAsk').replace('{s}', s.name || '').replace('{q}', ev.idx != null ? String(ev.idx + 1) : '-'))) act('cut_camm311_quiz_excuse', { p_event: ev.id, p_credit: false }); } }, t('excuse')) : null,
              ev.kind === 'focus_lost' && !ev.excused ? el('button', { class: 'btn ghost small', type: 'button', style: 'margin-left:4px', onclick: function () { if (confirm(t('excuseCreditAsk').replace('{s}', s.name || '').replace('{q}', ev.idx != null ? String(ev.idx + 1) : '-'))) act('cut_camm311_quiz_excuse', { p_event: ev.id, p_credit: true }); } }, t('excuseCredit')) : null),
            el('td', {}, ev.idx == null ? '' : String(ev.idx + 1)),
            el('td', { class: 'num' }, ev.dur_ms ? (ev.dur_ms / 1000).toFixed(1) : '')));
        });
        inner.appendChild(eb);
        tb.appendChild(el('tr', { class: 'evrow' }, el('td', { colspan: String(cols.length) }, evs.length ? inner : el('span', { class: 'lab' }, t('evNone')))));
      }
    });
    page.appendChild(el('table', { class: 'board' }, el('thead', {}, head), tb));
    if (!rows.length) page.appendChild(el('p', { class: 'lead', style: 'margin-top:14px' }, t('none')));
    main.appendChild(page);
    if (hadFocus) { fb.focus(); try { fb.setSelectionRange(fb.value.length, fb.value.length); } catch (x) {} }
  }

  langButtons();
  if (code) boot(); else login();
})();
