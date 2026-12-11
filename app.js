/* شركة جوكر — المنطق */
(function () {
  'use strict';

  var SOURCE = window.JOKER_TEAM || { company: {}, agents: [] };
  var LS_ROSTER = 'joker-company.roster.v1';
  var LS_LOG = 'joker-company.log.v1';

  var STATUS = {
    working: { label: 'شغال', color: '#e6bd63', glow: 'rgba(230,189,99,.55)' },
    ready:   { label: 'جاهز', color: '#9aa3ad', glow: 'rgba(154,163,173,.30)' },
    done:    { label: 'خلص',  color: '#49d98a', glow: 'rgba(73,217,138,.45)' }
  };
  var STATE_ORDER = ['working', 'ready', 'done'];
  var TEAM_ORDER = ['video', 'code', 'social', 'office'];
  var TEAM_LABEL = { video: 'فيديو', code: 'برمجة', social: 'سوشيال', office: 'مكتب المدير' };
  var TABS = [
    { id: 'overview', label: 'نظرة عامة' },
    { id: 'video', label: 'فيديو' },
    { id: 'code', label: 'برمجة' },
    { id: 'social', label: 'سوشيال' },
    { id: 'office', label: 'مكتب المدير' }
  ];

  /* مواضع الجلوس في الأوضة (إحداثيات الـ SVG 1000×820) */
  var ARENA = [[500, 160], [268, 160], [732, 160], [128, 372], [872, 372], [268, 580], [500, 580], [732, 580]];

  var FEED = SOURCE.feed || null;
  var LS_FEED = 'joker-company.feed.v1';

  var state = { tab: 'overview', roster: [], view: [], editing: null, selected: null, log: [], live: {}, feed: { items: [], at: null, error: '', busy: false } };

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function initial(name) {
    var n = String(name || '').replace(/^[\s«"'\-]+/, '').trim();
    if (!n) return '؟';
    var first = n.split(/\s+/)[0];
    var bare = first.replace(/^ال(?=.)/, '');
    return (bare || first).charAt(0);
  }
  function st(a) { return STATUS[a.state] || STATUS.ready; }
  function byId(id) {
    for (var i = 0; i < state.roster.length; i++) if (state.roster[i].id === id) return state.roster[i];
    return null;
  }
  function merged(a) {
    var l = state.live && state.live[a.id];
    if (!l) return a;
    var o = { id: a.id, name: a.name, role: a.role, team: a.team };
    o.state = l.state || a.state;
    o.note = (l.note != null ? l.note : a.note);
    o.liveNote = (l.note != null);
    return o;
  }
  function refreshView() {
    state.view = state.roster.map(merged);
  }
  function nowLabel() {
    try {
      return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  /* ---------- تخزين ---------- */
  function loadRoster() {
    var base = clone(SOURCE.agents || []);
    try {
      var raw = localStorage.getItem(LS_ROSTER);
      if (raw) {
        var saved = JSON.parse(raw);
        if (Array.isArray(saved) && saved.length) {
          var known = {};
          saved.forEach(function (a) { if (a && a.id) known[a.id] = true; });
          base.forEach(function (a) { if (!known[a.id]) saved.push(a); });
          return saved;
        }
      }
    } catch (e) {}
    return base;
  }
  function saveRoster() {
    try { localStorage.setItem(LS_ROSTER, JSON.stringify(state.roster)); } catch (e) {}
  }
  function loadLog() {
    try { return JSON.parse(localStorage.getItem(LS_LOG) || '[]') || []; } catch (e) { return []; }
  }
  function saveLog() {
    try { localStorage.setItem(LS_LOG, JSON.stringify(state.log.slice(0, 6))); } catch (e) {}
  }

  /* ---------- الأوضة ---------- */
  function slotsFor(n) {
    if (n <= ARENA.length) return ARENA.slice(0, n);
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * (2 * Math.PI / n);
      out.push([500 + 400 * Math.cos(a), 375 + 205 * Math.sin(a)]);
    }
    return out;
  }

  function gridLines() {
    var out = '';
    for (var k = -16; k <= 16; k++) {
      var c = k * 38;
      var x0 = -260, x1 = 1260;
      var y0a = 375 + (x0 - 500) * 0.5 + c, y1a = 375 + (x1 - 500) * 0.5 + c;
      out += '<line x1="' + x0 + '" y1="' + y0a + '" x2="' + x1 + '" y2="' + y1a + '" stroke="rgba(230,189,99,.115)" stroke-width="1"/>';
      var y0b = 375 - (x0 - 500) * 0.5 + c, y1b = 375 - (x1 - 500) * 0.5 + c;
      out += '<line x1="' + x0 + '" y1="' + y0b + '" x2="' + x1 + '" y2="' + y1b + '" stroke="rgba(230,189,99,.065)" stroke-width="1"/>';
    }
    return out;
  }

  function deskSVG(x, y) {
    var w = 56, h = 32, d = 26;
    var top = [[x, y - h], [x + w, y], [x, y + h], [x - w, y]].map(function (p) { return p.join(','); }).join(' ');
    var right = [[x, y + h], [x + w, y], [x + w, y + d], [x, y + h + d]].map(function (p) { return p.join(','); }).join(' ');
    var left = [[x - w, y], [x, y + h], [x, y + h + d], [x - w, y + d]].map(function (p) { return p.join(','); }).join(' ');
    var rim = [[x - w, y], [x, y - h], [x + w, y]].map(function (p) { return p.join(','); }).join(' ');
    return '<g>'
      + '<ellipse cx="' + x + '" cy="' + (y + 20) + '" rx="' + (w + 14) + '" ry="26" fill="rgba(230,189,99,.05)"/>'
      + '<polygon points="' + left + '" fill="#0c0e11"/>'
      + '<polygon points="' + right + '" fill="#181c21"/>'
      + '<polygon points="' + top + '" fill="#2d343d"/>'
      + '<polyline points="' + rim + '" fill="none" stroke="rgba(230,189,99,.5)" stroke-width="1.6" stroke-linejoin="round"/>'
      + '<polygon points="' + [[x - 16, y - 4], [x, y + 5], [x + 16, y - 4], [x, y - 13]].map(function (p) { return p.join(','); }).join(' ') + '" fill="rgba(230,189,99,.14)"/>'
      + '</g>';
  }

  function ringSVG(x, y, agent) {
    var s = st(agent);
    return '<ellipse cx="' + x + '" cy="' + (y + 12) + '" rx="30" ry="15" fill="none" stroke="' + s.color + '" stroke-width="4" opacity=".32" filter="url(#jvGlow)"/>'
      + '<ellipse cx="' + x + '" cy="' + (y + 12) + '" rx="30" ry="15" fill="none" stroke="' + s.color + '" stroke-width="1.8" opacity="1"/>';
  }

  function crownSVG(x, y, scale) {
    return '<g transform="translate(' + x + ',' + y + ') scale(' + scale + ')">'
      + '<path d="M-24 14 L-24 -8 L-10 3 L0 -16 L10 3 L24 -8 L24 14 Z" fill="url(#jvGold)" filter="url(#jvGlow)"/>'
      + '<rect x="-25" y="14" width="50" height="7" rx="2.5" fill="url(#jvGold)"/>'
      + '<circle cx="-24" cy="-10" r="3.2" fill="#f7e3a8"/>'
      + '<circle cx="0" cy="-18" r="3.8" fill="#f7e3a8"/>'
      + '<circle cx="24" cy="-10" r="3.2" fill="#f7e3a8"/>'
      + '</g>';
  }

  function roomSVG() {
    var slots = slotsFor(state.view.length);
    var s = '<svg class="jv-svg" viewBox="0 0 1000 750" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
    s += '<defs>'
      + '<radialGradient id="jvFloor" cx="50%" cy="48%" r="58%">'
      + '<stop offset="0" stop-color="#1c1710"/>'
      + '<stop offset="52%" stop-color="#101216"/>'
      + '<stop offset="100%" stop-color="#08090b"/>'
      + '</radialGradient>'
      + '<linearGradient id="jvGold" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0" stop-color="#f7e3a8"/><stop offset=".55" stop-color="#e3b95c"/><stop offset="1" stop-color="#a87c22"/>'
      + '</linearGradient>'
      + '<radialGradient id="jvHalo" cx="50%" cy="50%" r="50%">'
      + '<stop offset="0" stop-color="rgba(230,189,99,.26)"/><stop offset="1" stop-color="rgba(230,189,99,0)"/>'
      + '</radialGradient>'
      + '<filter id="jvGlow" x="-60%" y="-60%" width="220%" height="220%">'
      + '<feGaussianBlur stdDeviation="7"/>'
      + '</filter>'
      + '<clipPath id="jvClip"><polygon points="500,5 1300,375 500,745 -300,375"/></clipPath>'
      + '</defs>';

    s += '<g clip-path="url(#jvClip)">';
    s += '<polygon points="500,5 1300,375 500,745 -300,375" fill="url(#jvFloor)"/>';
    s += gridLines();
    s += '</g>';

    /* المنصة الوسط */
    s += '<ellipse cx="500" cy="375" rx="235" ry="118" fill="url(#jvHalo)"/>';
    s += '<ellipse cx="500" cy="379" rx="150" ry="73" fill="#12141a" stroke="rgba(230,189,99,.45)" stroke-width="1.6"/>';
    s += '<ellipse cx="500" cy="379" rx="94" ry="45" fill="#0c0e12" stroke="rgba(230,189,99,.22)" stroke-width="1"/>';
    s += crownSVG(500, 366, 1.7);

    /* المكاتب من الخلف للأمام */
    var order = state.view.map(function (a, i) { return { a: a, p: slots[i] || [500, 400] }; })
      .sort(function (x, y) { return x.p[1] - y.p[1]; });
    order.forEach(function (o) {
      s += deskSVG(o.p[0], o.p[1]);
      s += ringSVG(o.p[0], o.p[1], o.a);
    });
    s += '</svg>';
    return s;
  }

  function chipsHTML() {
    var slots = slotsFor(state.view.length);
    return state.view.map(function (a, i) {
      var p = slots[i] || [500, 380];
      var s = st(a);
      var dim = state.tab !== 'overview' && a.team !== state.tab;
      return '<button type="button" class="jv-agent' + (dim ? ' is-dim' : '') + (state.selected === a.id ? ' is-sel' : '') + '"'
        + ' data-id="' + esc(a.id) + '" style="left:' + (p[0] / 10) + '%;top:' + (p[1] / 7.5) + '%"'
        + ' aria-label="' + esc(a.name) + ' — ' + s.label + '">'
        + '<span class="jv-name">' + esc(a.name) + '</span>'
        + '<span class="jv-disc" data-state="' + esc(a.state) + '" style="--c:' + s.color + ';--g:' + s.glow + '">' + esc(initial(a.name)) + '</span>'
        + '</button>';
    }).join('');
  }

  function renderRoom() {
    var room = document.getElementById('jv-room');
    room.innerHTML = roomSVG() + chipsHTML();
    var legend = document.getElementById('jv-legend');
    legend.innerHTML = STATE_ORDER.map(function (k) {
      return '<span class="jv-lg"><i style="background:' + STATUS[k].color + '"></i>' + STATUS[k].label + '</span>';
    }).join('');
    if (window.JV3D) { try { window.JV3D.sync(); } catch (e) {} }
  }

  /* ---------- الهيدر والتابات ---------- */
  function renderHead() {
    var total = state.view.length;
    var working = state.view.filter(function (a) { return a.state === 'working'; }).length;
    document.getElementById('jv-stats').innerHTML =
      '<span class="jv-stat"><b>' + total + '</b> وكلاء</span>'
      + '<span class="jv-stat"><i class="jv-dot-live"></i><b>' + working + '</b> شغالين دلوقتي</span>';

    document.getElementById('jv-tabs').innerHTML = TABS.map(function (t) {
      var on = state.tab === t.id;
      return '<button type="button" role="tab" class="jv-tab' + (on ? ' is-on' : '') + '" data-tab="' + t.id + '" aria-selected="' + on + '">' + t.label + '</button>';
    }).join('');
  }

  /* ---------- الكروت ---------- */
  function cardsHTML() {
    var list = state.view.filter(function (a) { return state.tab === 'overview' || a.team === state.tab; });
    if (!list.length) {
      return '<p class="jv-empty">مفيش وكلاء في القسم ده لسه. اضغط «＋ وكيل جديد» وضيف واحد.</p>';
    }
    return list.map(function (a) {
      var s = st(a);
      return '<button type="button" class="jv-card' + (state.selected === a.id ? ' is-sel' : '') + '" data-id="' + esc(a.id) + '">'
        + '<span class="jv-card-state" style="--c:' + s.color + '"><i></i>' + s.label + '</span>'
        + '<span class="jv-card-name">' + esc(a.name) + '</span>'
        + '<span class="jv-card-role">' + esc(a.role) + '</span>'
        + (a.note ? '<span class="jv-card-note">' + (a.liveNote ? '<i class="jv-dot-live"></i>' : '') + '<b>دلوقتي:</b> ' + esc(a.note) + '</span>' : '')
        + '</button>';
    }).join('');
  }

  function renderCards() {
    var t = TABS.filter(function (x) { return x.id === state.tab; })[0];
    document.getElementById('jv-cards-title').textContent = state.tab === 'overview' ? 'الفريق' : ('قسم ' + t.label);
    document.getElementById('jv-cards').innerHTML = cardsHTML();
  }

  /* ---------- المحرر ---------- */
  function openEditor(agent) {
    state.editing = agent ? { id: agent.id } : { isNew: true };
    state.selected = agent ? agent.id : null;
    renderEditor();
    renderRoom();
    renderCards();
    var box = document.getElementById('jv-editor');
    box.hidden = false;
    try { box.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
  }

  function closeEditor() {
    state.editing = null;
    document.getElementById('jv-editor').hidden = true;
    document.getElementById('jv-editor').innerHTML = '';
  }

  function renderEditor() {
    var box = document.getElementById('jv-editor');
    if (!state.editing) { box.hidden = true; box.innerHTML = ''; return; }
    var isNew = !!state.editing.isNew;
    var a = isNew
      ? { name: '', role: '', note: '', team: (state.tab === 'overview' ? 'video' : state.tab), state: 'ready' }
      : (byId(state.editing.id) || {});
    if (!a.id && !isNew) { closeEditor(); return; }
    var team = TEAM_LABEL[a.team] ? a.team : 'video';
    var stt = STATUS[a.state] ? a.state : 'ready';

    box.innerHTML =
      '<div class="jv-editor-top">'
      + '<h3>' + (isNew ? 'وكيل جديد' : 'تعديل: ' + esc(a.name)) + '</h3>'
      + '<button type="button" class="jv-x" id="jv-ed-cancel" aria-label="إغلاق">✕</button>'
      + '</div>'
      + '<label class="jv-field"><span>الاسم</span><input id="jv-ed-name" type="text" value="' + esc(a.name) + '" placeholder="مثال: وكيل المونتاج"></label>'
      + '<label class="jv-field"><span>الشغلة</span><input id="jv-ed-role" type="text" value="' + esc(a.role) + '" placeholder="مثال: بيقطّع الفيديوهات ويجهّزها للنشر"></label>'
      + '<label class="jv-field"><span>ملاحظة قصيرة</span><input id="jv-ed-note" type="text" value="' + esc(a.note || '') + '" placeholder="مثال: مستني موافقتك"></label>'
      + '<div class="jv-field"><span>القسم</span><div class="jv-choice" data-field="team">'
      + TEAM_ORDER.map(function (k) {
        return '<button type="button" data-val="' + k + '"' + (k === team ? ' class="is-on"' : '') + '>' + TEAM_LABEL[k] + '</button>';
      }).join('')
      + '</div><input type="hidden" id="jv-ed-team" value="' + team + '"></div>'
      + '<div class="jv-field"><span>الحالة</span><div class="jv-choice" data-field="state">'
      + STATE_ORDER.map(function (k) {
        return '<button type="button" data-val="' + k + '"' + (k === stt ? ' class="is-on"' : '') + '>'
          + '<i style="background:' + STATUS[k].color + '"></i>' + STATUS[k].label + '</button>';
      }).join('')
      + '</div><input type="hidden" id="jv-ed-state" value="' + stt + '"></div>'
      + '<div class="jv-editor-actions">'
      + '<button type="button" class="jv-btn jv-btn-gold" id="jv-ed-save">' + (isNew ? 'ضيف الوكيل' : 'حفظ') + '</button>'
      + '<button type="button" class="jv-btn" id="jv-ed-cancel2">إلغاء</button>'
      + (!isNew ? '<button type="button" class="jv-btn jv-btn-danger" id="jv-ed-del">حذف</button>' : '')
      + '</div>'
      + '<p class="jv-hint" id="jv-ed-msg"></p>';

    var msg = function (t) { document.getElementById('jv-ed-msg').textContent = t; };

    box.querySelectorAll('.jv-choice').forEach(function (grp) {
      grp.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-val]');
        if (!b) return;
        grp.querySelectorAll('button').forEach(function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
        document.getElementById(grp.dataset.field === 'team' ? 'jv-ed-team' : 'jv-ed-state').value = b.dataset.val;
      });
    });

    var cancel = function () { closeEditor(); renderRoom(); renderCards(); };
    document.getElementById('jv-ed-cancel').addEventListener('click', cancel);
    document.getElementById('jv-ed-cancel2').addEventListener('click', cancel);

    document.getElementById('jv-ed-save').addEventListener('click', function () {
      var name = document.getElementById('jv-ed-name').value.trim();
      var role = document.getElementById('jv-ed-role').value.trim();
      if (!name) { msg('الاسم مطلوب.'); return; }
      if (!role) { msg('اكتب شغلة الوكيل في سطر.'); return; }
      var data = {
        name: name,
        role: role,
        note: document.getElementById('jv-ed-note').value.trim(),
        team: document.getElementById('jv-ed-team').value,
        state: document.getElementById('jv-ed-state').value
      };
      if (isNew) {
        var id = 'a' + Date.now().toString(36);
        state.roster.push({
          id: id, name: data.name, role: data.role, note: data.note, team: data.team, state: data.state
        });
        state.selected = id;
      } else {
        var cur = byId(state.editing.id);
        if (cur) {
          cur.name = data.name; cur.role = data.role; cur.note = data.note;
          cur.team = data.team; cur.state = data.state;
        }
      }
      saveRoster();
      closeEditor();
      refreshView();
      renderHead(); renderRoom(); renderCards();
    });

    var del = document.getElementById('jv-ed-del');
    if (del) {
      var armed = false;
      del.addEventListener('click', function () {
        if (!armed) {
          armed = true;
          del.textContent = 'متأكد؟ اضغط تاني';
          del.classList.add('is-armed');
          return;
        }
        state.roster = state.roster.filter(function (x) { return x.id !== state.editing.id; });
        state.selected = null;
        saveRoster();
        refreshView();
        closeEditor();
        renderHead(); renderRoom(); renderCards();
      });
    }
  }

  /* ---------- مكتب المدير ---------- */
  var QUICK = [
    'عايز فيديو جديد لسطرين',
    'جهّز بوستات بكرة',
    'حدّث الجدول والمهام',
    'راجع قناة القرآن',
    'عايز بحث عن حاجة جديدة'
  ];

  /* ---------- الإرسال الحقيقي للمدير ---------- */
  var ORDERS_URL = 'https://joker-orders.17yh2h.workers.dev';
  var LS_DEVICE = 'joker-company.device.v2';
  var LS_ORDERS = 'joker-company.orders.v1';

  function deviceKey() {
    var d = '';
    try { d = localStorage.getItem(LS_DEVICE) || ''; } catch (e) {}
    if (d && d.length >= 24) return d;
    var bytes = new Uint8Array(32);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    d = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem(LS_DEVICE, d); } catch (e) {}
    return d;
  }

  function setupDevice(cb) {
    var d = deviceKey();
    fetch(ORDERS_URL + '/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device: d })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { cb(r.status, j); }); })
      .catch(function () { cb(0, {}); });
  }

  function sendOrder(text, cb) {
    var d = deviceKey();
    var ts = String(Date.now());
    var nonce = Math.random().toString(36).slice(2) + ts;
    fetch(ORDERS_URL + '/order', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-joker-device': d,
        'x-joker-ts': ts,
        'x-joker-nonce': nonce
      },
      body: JSON.stringify({ text: text, agent: 'manager' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { cb(r.status, j); });
    }).catch(function () { cb(0, {}); });
  }

  function officeHTML() {
    return '<div class="jv-office-panel">'
      + '<h2 class="jv-h2">مكتب المدير</h2>'
      + '<p class="jv-office-lede">اكتب اللي عايزه هنا، وبعدها ابعت الأمر للمدير.</p>'
      + '<textarea id="jv-instr" class="jv-instr" rows="3" placeholder="مثال: عايز فيديو جديد لسطرين عن سر الصور القديمة"></textarea>'
      + '<div class="jv-quick">' + QUICK.map(function (q) {
        return '<button type="button" class="jv-chip" data-fill="' + esc(q) + '">' + esc(q) + '</button>';
      }).join('') + '</div>'
      + '<div class="jv-office-actions">'
      + '<button type="button" class="jv-btn jv-btn-gold" id="jv-send">ابعت للمدير</button>'
      + '<button type="button" class="jv-btn" id="jv-copy">انسخ الأمر</button>'
      + '<button type="button" class="jv-btn" id="jv-clear">امسح</button>'
      + '</div>'
      + '<p class="jv-hint" id="jv-copy-msg"></p>'
      + '<div class="jv-send-state" id="jv-send-state" hidden></div>'
      + '<div class="jv-callout"><b>زر «ابعت للمدير» بيوصل الأمر فعلاً.</b> أول مرة بيسجّل جهازك بمفتاح بيتولّد هنا ويفضل على الموبايل بس. لو مفيش نت أو السيرفر مردّش، هيكتب «مبعوتش» — مش هيقول «وصل» غير لما السيرفر يأكّد ويقدر يقرأ الأمر تاني.</div>'
      + '<div class="jv-log" id="jv-log"></div>'
      + '<div class="jv-data">'
      + '<h3>بيانات الفريق</h3>'
      + '<p>الفريق الأصلي في ملف <bdi>data.js</bdi> في الريبو — وكيل جديد = بلوك واحد. اللي بتعدّله من الصفحة بيتحفظ على الموبايل، وبيفضل موجود لما ترجع.</p>'
      + '<div class="jv-office-actions">'
      + '<button type="button" class="jv-btn" id="jv-export">انسخ بيانات الفريق</button>'
      + '<button type="button" class="jv-btn" id="jv-reset">رجّع الفريق الأصلي</button>'
      + '</div>'
      + '<p class="jv-hint" id="jv-data-msg"></p>'
      + '</div>'
      + '</div>';
  }

  function renderOffice() {
    var host = document.getElementById('jv-office');
    if (state.tab !== 'office') { host.innerHTML = ''; return; }
    host.innerHTML = officeHTML();

    var ta = document.getElementById('jv-instr');
    var note = document.getElementById('jv-copy-msg');

    host.querySelectorAll('.jv-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        ta.value = b.dataset.fill;
        ta.focus();
      });
    });

    document.getElementById('jv-clear').addEventListener('click', function () {
      ta.value = ''; note.textContent = '';
    });

    var sendState = document.getElementById('jv-send-state');
    var sendBtn = document.getElementById('jv-send');
    var tick = null;

    function showState(html, kind) {
      sendState.hidden = false;
      sendState.className = 'jv-send-state is-' + kind;
      sendState.innerHTML = html;
    }

    function startTimer(from) {
      if (tick) clearInterval(tick);
      var t0 = from;
      tick = setInterval(function () {
        var el = document.getElementById('jv-send-timer');
        if (!el) { clearInterval(tick); tick = null; return; }
        var s = Math.max(0, Math.round((Date.now() - t0) / 1000));
        var m = Math.floor(s / 60);
        el.textContent = m ? (m + ' د ' + (s % 60) + ' ث') : (s + ' ث');
      }, 1000);
    }

    sendBtn.addEventListener('click', function () {
      var text = ta.value.trim();
      if (!text) { note.textContent = 'اكتب الأمر الأول.'; return; }
      sendBtn.disabled = true;
      showState('بنبعت…', 'pending');
      setupDevice(function () {
        sendOrder(text, function (status, j) {
          sendBtn.disabled = false;
          if (status === 200 && j && j.ok && j.id) {
            var at = Date.now();
            showState('<b>وصل ✓</b> <span class="jv-send-id">' + esc(j.id) + '</span> · <span id="jv-send-timer">0 ث</span>', 'ok');
            startTimer(at);
            state.log.unshift({ text: text, at: nowLabel() });
            saveLog();
            renderLog();
          } else {
            var why = (j && j.error) ? j.error : (status ? ('HTTP ' + status) : 'مفيش اتصال');
            showState('<b>مبعوتش</b> — ' + esc(why) + '. الأمر لسه في الخانة، جرّب تاني أو انسخه.', 'fail');
          }
        });
      });
    });

    document.getElementById('jv-copy').addEventListener('click', function () {
      var text = ta.value.trim();
      if (!text) { note.textContent = 'اكتب الأمر الأول.'; return; }
      copyText(text, function (ok) {
        note.textContent = ok ? 'اتنسخ ✓ — الصقه في شات إنستنكت على واتساب.' : 'النسخ اتمنع من المتصفح. ظلّل النص وانسخه بإيدك.';
        if (ok) {
          state.log.unshift({ text: text, at: nowLabel() });
          saveLog();
          renderLog();
        }
      });
    });

    document.getElementById('jv-export').addEventListener('click', function () {
      var payload = JSON.stringify(state.roster, null, 2);
      copyText(payload, function (ok) {
        document.getElementById('jv-data-msg').textContent = ok
          ? 'بيانات الفريق اتنسخت ✓ — ابعتها للمدير لو عايزها تتحفظ في الملف.'
          : 'النسخ اتمنع من المتصفح.';
      });
    });

    document.getElementById('jv-reset').addEventListener('click', function () {
      try { localStorage.removeItem(LS_ROSTER); } catch (e) {}
      state.roster = clone(SOURCE.agents || []);
      state.selected = null;
      closeEditor();
      renderHead(); renderRoom(); renderCards();
      document.getElementById('jv-data-msg').textContent = 'رجّعنا الفريق الأصلي اللي في الملف.';
    });

    renderLog();
  }

  function renderLog() {
    var host = document.getElementById('jv-log');
    if (!host) return;
    if (!state.log.length) {
      host.innerHTML = '<p class="jv-log-empty">لسه مفيش أوامر مكتوبة.</p>';
      return;
    }
    host.innerHTML = '<h3>آخر أوامرك</h3>' + state.log.map(function (r) {
      return '<div class="jv-log-row"><span class="jv-log-time">' + esc(r.at || '') + '</span><span class="jv-log-text">' + esc(r.text) + '</span></div>';
    }).join('');
  }

  function copyText(text, done) {
    function fallback() {
      var t = document.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.top = '-1000px';
      document.body.appendChild(t);
      t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(t);
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }


  /* ---------- آخر التحديثات ---------- */
  function stripJson(body) {
    return String(body || '').replace(/```json[\s\S]*?```/g, '').trim();
  }
  function jsonBlocks(body) {
    var out = [], re = /```json\s*([\s\S]*?)```/g, m;
    while ((m = re.exec(String(body || '')))) {
      try { out.push(JSON.parse(m[1])); } catch (e) {}
    }
    return out;
  }
  function mdHtml(t) {
    var h = esc(t);
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
    h = h.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
    return h;
  }
  function fmtWhen(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var t = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return t;
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' · ' + t;
  }

  function renderFeed() {
    var host = document.getElementById('jv-feed');
    if (!host) return;
    var items = state.feed.items || [];
    var head = '<div class="jv-feed-head"><h2 class="jv-h2">آخر التحديثات</h2>'
      + '<span class="jv-live-note"><i class="jv-dot-live"></i>' + (state.feed.busy ? 'بيحدّث…' : 'بيتحدّث لوحده') + '</span></div>';
    var status = '';
    if (state.feed.error) status = '<p class="jv-hint">' + esc(state.feed.error) + '</p>';
    else if (state.feed.at) status = '<p class="jv-hint">آخر سحب من السيرفر: ' + esc(fmtWhen(state.feed.at)) + '</p>';
    var body;
    if (!items.length) {
      body = '<p class="jv-empty">' + (state.feed.busy ? 'بيجيب التحديثات…' : 'لسه مفيش تحديثات.') + '</p>';
    } else {
      body = items.map(function (it) {
        var txt = stripJson(it.body);
        var changed = jsonBlocks(it.body).length > 0;
        return '<article class="jv-feed-item">'
          + '<div class="jv-feed-top"><span class="jv-feed-time">' + esc(fmtWhen(it.created_at)) + '</span>'
          + (changed ? '<span class="jv-feed-tag">حدّث الحالات</span>' : '')
          + '</div><div class="jv-feed-body">' + mdHtml(txt) + '</div></article>';
      }).join('');
    }
    host.innerHTML = head + status + body;
  }

  function applyLive(items) {
    var live = {};
    items.slice().reverse().forEach(function (it) {
      jsonBlocks(it.body).forEach(function (blk) {
        (blk.agents || []).forEach(function (a) {
          if (!a || !a.id) return;
          var prev = live[a.id] || {};
          live[a.id] = {
            state: a.state || prev.state,
            note: (a.note != null ? a.note : prev.note)
          };
        });
      });
    });
    state.live = live;
    refreshView();
    renderHead();
    renderRoom();
    renderCards();
  }

  function loadFeed(force) {
    if (!FEED || !FEED.owner || !FEED.repo || !FEED.issue) return;
    if (state.feed.busy) return;
    state.feed.busy = true;
    renderFeed();
    var url = 'https://api.github.com/repos/' + FEED.owner + '/' + FEED.repo + '/issues/' + FEED.issue + '/comments?per_page=100';
    var headers = { 'Accept': 'application/vnd.github+json' };
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(LS_FEED) || 'null'); } catch (e) {}
    if (!force && cached && cached.etag) headers['If-None-Match'] = cached.etag;
    fetch(url, { headers: headers }).then(function (r) {
      if (r.status === 304 && cached) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var etag = r.headers.get('ETag');
      return r.json().then(function (data) { return { data: data, etag: etag }; });
    }).then(function (res) {
      if (res) {
        state.feed.items = res.data.filter(function (c) { return !c.pull_request; });
        state.feed.at = new Date().toISOString();
        try {
          localStorage.setItem(LS_FEED, JSON.stringify({ etag: res.etag, items: state.feed.items, at: state.feed.at }));
        } catch (e) {}
      } else if (cached) {
        state.feed.items = cached.items || [];
        state.feed.at = cached.at || null;
      }
      state.feed.error = '';
      state.feed.busy = false;
      applyLive(state.feed.items);
      renderFeed();
    }).catch(function () {
      state.feed.busy = false;
      state.feed.error = 'مفيش تحديثات جديدة دلوقتي.';
      renderFeed();
    });
  }

  /* ---------- الأحداث ---------- */
  function renderAll() {
    refreshView();
    var fh = document.getElementById('jv-feed');
    if (fh) fh.hidden = state.tab !== 'overview';
    renderHead();
    renderRoom();
    renderCards();
    renderOffice();
    document.getElementById('jv-office').hidden = state.tab !== 'office';
  }

  document.getElementById('jv-tabs').addEventListener('click', function (ev) {
    var b = ev.target.closest('.jv-tab');
    if (!b) return;
    state.tab = b.dataset.tab;
    state.selected = null;
    closeEditor();
    renderAll();
    try { history.replaceState(null, '', '#' + state.tab); } catch (e) {}
  });

  document.getElementById('jv-room').addEventListener('click', function (ev) {
    var b = ev.target.closest('.jv-agent');
    if (!b) return;
    var a = byId(b.dataset.id);
    if (!a) return;
    state.selected = (state.selected === a.id) ? null : a.id;
    renderRoom();
    renderCards();
    if (state.selected) {
      var card = document.querySelector('.jv-card[data-id="' + state.selected + '"]');
      if (card) { try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
    }
  });

  document.getElementById('jv-cards').addEventListener('click', function (ev) {
    var b = ev.target.closest('.jv-card');
    if (!b) return;
    var a = byId(b.dataset.id);
    if (a) openEditor(a);
  });

  document.getElementById('jv-add').addEventListener('click', function () { openEditor(null); });

  /* ---------- إقلاع ---------- */
  state.roster = loadRoster();
  state.log = loadLog();
  try {
    var cachedFeed = JSON.parse(localStorage.getItem(LS_FEED) || 'null');
    if (cachedFeed && cachedFeed.items) {
      state.feed.items = cachedFeed.items;
      state.feed.at = cachedFeed.at || null;
    }
  } catch (e) {}
  var hashTab = (location.hash || '').replace('#', '');
  if (TABS.some(function (t) { return t.id === hashTab; })) state.tab = hashTab;
  renderAll();
  renderFeed();
  loadFeed(false);
  setInterval(function () { if (!document.hidden) loadFeed(false); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) loadFeed(false); });
})();
