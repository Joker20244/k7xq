/* =========================================================
   شركة جوكر — ستايل البكسل
   ---------------------------------------------------------
   أوضة أيزومترك مرسومة على canvas (بيكسل حقيقي)، مركز قيادة
   بتابات، وشريط أعضاء تحت.
   اللي جاي من السيرفر: الفيد (آخر التحديثات) وأوامرك المحفوظة.
   اللي محاكاة: حركة الأعضاء وحالتهم (زي شريط «دلوقتي في الشركة»).
   ========================================================= */
window.JVPIXEL = (function () {
  'use strict';

  var MEMBERS = (window.JOKER_CHAT_MEMBERS || []).slice();
  var VW = 720, VH = 430, TW = 64, TH = 32, TOP = 96;

  var SEATS = { joker: [4, 0], koshary: [0, 2], barei: [8, 2], bool: [2, 5], moob: [6, 5] };
  var SKIN = '#e8c39a', HAIR = '#2b2320';

  var host = null, canvas = null, ctx = null;
  var labels = {};
  var since = {};
  var lastText = {};
  var tab = 'terminal';
  var built = false;

  function nowMs() { return Date.now(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function elapsed(ts) {
    var s = Math.max(0, Math.round((nowMs() - ts) / 1000));
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }
  function mem(id) {
    for (var i = 0; i < MEMBERS.length; i++) if (MEMBERS[i].id === id) return MEMBERS[i];
    return { id: id, name: id, color: '#7fd6a0', init: '?', tag: '', role: '' };
  }
  function roleOf(id) {
    var t = window.JOKER_TEAM && window.JOKER_TEAM.agents ? window.JOKER_TEAM.agents : [];
    var map = { koshary: 'manager', barei: 'barei', bool: 'bool', moob: 'moob' };
    for (var i = 0; i < t.length; i++) if (t[i].id === map[id]) return t[i].role;
    return id === 'joker' ? 'المالك والأدمن' : '';
  }
  function presence(id) {
    if (id === 'joker') return { text: 'معاك دلوقتي', working: true, real: true };
    var p = window.JVLIVE && window.JVLIVE.get ? window.JVLIVE.get(id) : null;
    return p || { text: '—', working: false, real: false };
  }

  /* ---------- رسم الأوضة ---------- */
  function iso(x, y) { return [VW / 2 + (x - y) * (TW / 2), TOP + (x + y) * (TH / 2)]; }

  function tile(x, y, fill, stroke) {
    var c = iso(x, y);
    var hw = TW / 2, hh = TH / 2;
    ctx.beginPath();
    ctx.moveTo(c[0], c[1] - hh);
    ctx.lineTo(c[0] + hw, c[1]);
    ctx.lineTo(c[0], c[1] + hh);
    ctx.lineTo(c[0] - hw, c[1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function px(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

  function desk(x, y, tint) {
    var c = iso(x, y);
    var w = 52, h = 12;
    /* ظل */
    px(c[0] - w / 2, c[1] + 6, w, 5, 'rgba(0,0,0,.35)');
    /* جسم المكتب */
    px(c[0] - w / 2, c[1] - 8, w, h, '#8a6440');
    px(c[0] - w / 2, c[1] - 8, w, 3, '#a87c50');
    px(c[0] - w / 2, c[1] + 2, w, 2, '#5e4229');
    /* أرجل */
    px(c[0] - w / 2 + 2, c[1] + 4, 3, 8, '#4a3320');
    px(c[0] + w / 2 - 5, c[1] + 4, 3, 8, '#4a3320');
    /* شاشة */
    px(c[0] - 9, c[1] - 24, 18, 13, '#1b2228');
    px(c[0] - 7, c[1] - 22, 14, 9, tint || '#4f7f63');
    px(c[0] - 3, c[1] - 11, 6, 3, '#2b343c');
    /* كرسي */
    px(c[0] + 14, c[1] - 2, 8, 6, '#33404a');
    px(c[0] + 15, c[1] + 3, 6, 6, '#26323b');
  }

  function avatar(x, y, color) {
    var c = iso(x, y);
    var bx = c[0] - 6, by = c[1] - 30;
    px(bx + 2, by, 8, 6, SKIN);          /* راس */
    px(bx + 2, by, 8, 2, HAIR);          /* شعر */
    px(bx + 1, by + 6, 10, 9, color);    /* جسم */
    px(bx + 3, by + 8, 6, 5, '#00000022');/* تفصيلة */
    px(bx + 1, by + 15, 4, 5, '#1c242a'); /* رجل */
    px(bx + 7, by + 15, 4, 5, '#1c242a');
  }

  function plant(x, y) {
    var c = iso(x, y);
    px(c[0] - 5, c[1] - 6, 10, 9, '#7a4b2e');
    px(c[0] - 5, c[1] - 6, 10, 2, '#9a6038');
    px(c[0] - 7, c[1] - 20, 4, 12, '#3f7d4f');
    px(c[0] + 1, c[1] - 24, 4, 16, '#4b9159');
    px(c[0] - 3, c[1] - 17, 4, 9, '#356b44');
  }

  function table(x, y, len) {
    var a = iso(x, y);
    var w = len * 26;
    px(a[0] - w / 2, a[1] - 8, w, 12, '#8a6440');
    px(a[0] - w / 2, a[1] - 8, w, 3, '#a87c50');
    px(a[0] - w / 2 + 3, a[1] + 4, 3, 9, '#4a3320');
    px(a[0] + w / 2 - 6, a[1] + 4, 3, 9, '#4a3320');
  }

  function draw() {
    if (!canvas || !ctx) return;
    var w = canvas.clientWidth || 720;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round((w * VH / VW) * dpr);
    canvas.style.height = Math.round(w * VH / VW) + 'px';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(canvas.width / VW, canvas.width / VW);
    ctx.imageSmoothingEnabled = false;

    /* أرضية */
    ctx.fillStyle = '#0a0e11';
    ctx.fillRect(0, 0, VW, VH);
    for (var x = 0; x < 10; x++) {
      for (var y = 0; y < 8; y++) {
        var dark = (x + y) % 2 === 0;
        tile(x, y, dark ? '#3b5545' : '#334b3d', 'rgba(0,0,0,.18)');
      }
    }

    /* حيطة خلفية */
    var top = iso(0, 0);
    px(top[0] - 320, top[1] - 54, 640, 46, '#1b2228');
    px(top[0] - 320, top[1] - 54, 640, 3, '#2b343c');

    /* طاولة وسط */
    table(5, 3, 4);

    /* نباتات */
    plant(0, 7); plant(9, 0); plant(9, 7);

    /* المكاتب والأعضاء بترتيب العمق */
    var seats = Object.keys(SEATS).map(function (id) { return { id: id, p: SEATS[id] }; })
      .sort(function (a, b) { return (a.p[0] + a.p[1]) - (b.p[0] + b.p[1]); });

    seats.forEach(function (s) {
      var m = mem(s.id);
      desk(s.p[0], s.p[1], s.id === 'joker' ? '#7a6a3a' : '#4f7f63');
      avatar(s.p[0], s.p[1], m.color || '#7fd6a0');
    });

    /* الكرسي الملكي فوق */
    var c = iso(4, 0);
    px(c[0] - 10, c[1] - 44, 20, 6, '#e6c56a');
    px(c[0] - 4, c[1] - 52, 8, 8, '#e6c56a');

    paintLabels(seats);
  }

  function paintLabels(seats) {
    seats.forEach(function (s) {
      var el = labels[s.id];
      if (!el) return;
      var c = iso(s.p[0], s.p[1]);
      var m = mem(s.id);
      var p = presence(s.id);
      el.style.left = (c[0] / VW * 100) + '%';
      el.style.top = ((c[1] + 16) / VH * 100) + '%';
      el.className = 'px-label' + (p.working ? ' is-work' : '');
      el.innerHTML = '<i></i><b>' + m.name + '</b>';
    });
  }

  /* ---------- مركز القيادة ---------- */
  var TABS = [
    { id: 'terminal', label: 'terminal' },
    { id: 'monitor', label: 'مراقبة' },
    { id: 'tasks', label: 'مهام' },
    { id: 'graph', label: 'رسم' },
    { id: 'memory', label: 'ذاكرة' },
    { id: 'skills', label: 'مهارات' }
  ];

  var LOG = [];

  function pushLog(line, real) {
    LOG.push({ at: nowMs(), line: line, real: !!real });
    if (LOG.length > 60) LOG = LOG.slice(-60);
  }

  function feedLines() {
    var out = [];
    var items = document.querySelectorAll('#jv-feed .jv-feed-item');
    for (var i = 0; i < Math.min(items.length, 6); i++) {
      var t = items[i].querySelector('.jv-feed-time');
      var b = items[i].querySelector('.jv-feed-body');
      if (!b) continue;
      out.push({ at: t ? t.textContent : '', line: (b.textContent || '').replace(/\s+/g, ' ').slice(0, 150), real: true });
    }
    return out;
  }

  function bodyHTML() {
    if (tab === 'terminal') {
      var lines = LOG.slice(-24).map(function (l) {
        return '<span class="px-term-line' + (l.real ? ' is-real' : '') + '">'
          + '<span class="t">' + clock(l.at) + '</span> <span class="n">' + (l.real ? 'feed' : 'sim') + '</span> · '
          + escapeHtml(l.line) + '</span>';
      }).join('');
      var real = feedLines().map(function (l) {
        return '<span class="px-term-line is-real"><span class="t">' + escapeHtml(l.at) + '</span> <span class="n">feed</span> · '
          + escapeHtml(l.line) + '</span>';
      }).join('');
      return lines + real + '<span class="px-term-line"><span class="t">' + clock(nowMs()) + '</span> <span class="n">›</span> <span class="px-caret">&nbsp;</span></span>';
    }
    if (tab === 'monitor') {
      return MEMBERS.map(function (m) {
        var p = presence(m.id);
        return '<div class="px-row"><span class="px-dot' + (p.working ? ' is-work' : '') + '"></span><b>' + m.name + '</b>'
          + '<span>' + escapeHtml(p.text) + '</span></div>';
      }).join('');
    }
    if (tab === 'tasks') {
      var log = [];
      try { log = JSON.parse(localStorage.getItem('joker-company.log.v1') || '[]') || []; } catch (e) {}
      var pins = [];
      try {
        var chat = JSON.parse(localStorage.getItem('joker-company.chat.v2') || 'null');
        if (chat && chat.msgs) {
          Object.keys(chat.msgs).forEach(function (k) {
            (chat.msgs[k] || []).forEach(function (msg) { if (msg.pin) pins.push(msg); });
          });
        }
      } catch (e) {}
      var a = log.length ? log.map(function (r) {
        return '<div class="px-row"><b>' + escapeHtml(r.at || '') + '</b><span>' + escapeHtml(r.text) + '</span></div>';
      }).join('') : '<div class="px-row"><span>لسه مفيش أوامر مكتوبة من مكتب المدير.</span></div>';
      var b2 = pins.length ? pins.slice(0, 6).map(function (p) {
        return '<div class="px-row"><b>📌 ' + escapeHtml(mem(p.from).name) + '</b><span>' + escapeHtml(p.text.slice(0, 70)) + '</span></div>';
      }).join('') : '<div class="px-row"><span>مفيش رسايل مثبتة في الشات.</span></div>';
      return '<div class="px-row"><b>أوامرك</b><span>من مكتب المدير</span></div>' + a
        + '<div class="px-row"><b>مثبّت</b><span>من الشات</span></div>' + b2;
    }
    if (tab === 'graph') {
      var counts = {}, max = 1;
      try {
        var ch = JSON.parse(localStorage.getItem('joker-company.chat.v2') || 'null');
        MEMBERS.forEach(function (m) {
          var n = 0;
          if (ch && ch.msgs) Object.keys(ch.msgs).forEach(function (k) {
            (ch.msgs[k] || []).forEach(function (msg) { if (msg.from === m.id) n++; });
          });
          counts[m.id] = n;
          if (n > max) max = n;
        });
      } catch (e) {}
      return '<div class="px-bars">' + MEMBERS.map(function (m) {
        var n = counts[m.id] || 0;
        var h = Math.max(4, Math.round(n / max * 84));
        return '<div class="px-bar"><u>' + n + '</u><i style="height:' + h + 'px;background:' + m.color + '33;border-color:' + m.color + '"></i><b>' + m.name + '</b></div>';
      }).join('') + '</div>';
    }
    if (tab === 'memory') {
      var team = (window.JOKER_TEAM && window.JOKER_TEAM.agents) || [];
      return team.map(function (a) {
        return '<div class="px-row"><b>' + escapeHtml(a.name) + '</b><span>' + escapeHtml(a.note || a.role) + '</span></div>';
      }).join('');
    }
    return '<div class="px-row"><b>الشات</b><span>شات لكل عضو، تثبيت، ريأكشن، منشن بيروّت الرد</span></div>'
      + '<div class="px-row"><b>الحضور</b><span>حالة كل عضو بتتحدّث لحظيًا (محاكاة + الفيد الحقيقي)</span></div>'
      + '<div class="px-row"><b>الستايلات</b><span>ملكي · ليلي · زمردي · وردي · بكسل</span></div>'
      + '<div class="px-row"><b>الفيد</b><span>آخر التحديثات من مستودع الشركة على جيت هب</span></div>';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function paintCmd() {
    var body = document.getElementById('px-body');
    if (!body) return;
    var top = body.scrollTop;
    body.innerHTML = bodyHTML();
    body.scrollTop = top;
    var tabs = document.querySelectorAll('.px-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('is-on', tabs[i].getAttribute('data-px-tab') === tab);
    }
  }

  function paintStrip() {
    var strip = document.getElementById('px-strip');
    if (!strip) return;
    MEMBERS.forEach(function (m) {
      var el = strip.querySelector('.px-card[data-mid="' + m.id + '"]');
      if (!el) return;
      var p = presence(m.id);
      var chip = el.querySelector('.px-chip');
      if (chip) {
        chip.className = 'px-chip' + (p.working ? ' is-work' : '');
        chip.textContent = p.working ? 'شغال' : 'متاح';
      }
      var what = el.querySelector('.px-card-role');
      if (what) what.textContent = p.text;
      var el2 = el.querySelector('.px-time');
      if (el2) el2.textContent = elapsed(since[m.id] || nowMs());
    });
  }

  function stripHTML() {
    return MEMBERS.map(function (m) {
      return '<article class="px-card" data-mid="' + m.id + '">'
        + '<div class="px-card-top"><span class="px-av" style="--c:' + m.color + '">' + (m.init || m.name.charAt(0)) + '</span>'
        + '<span class="px-card-name">' + m.name + '</span><span class="px-chip">—</span></div>'
        + '<span class="px-card-role">—</span>'
        + '<div class="px-card-meta"><span>المحرك: <u>محلي</u></span><span class="px-time">00:00</span></div>'
        + '</article>';
    }).join('');
  }

  function shell() {
    return '<div class="px-room"><canvas class="px-canvas" id="px-canvas"></canvas>'
      + MEMBERS.map(function (m) {
        return '<div class="px-label" data-mid="' + m.id + '"><i></i><b>' + m.name + '</b></div>';
      }).join('')
      + '</div>'
      + '<div class="px-cmd">'
      + '<div class="px-cmd-head"><b>COMMAND CENTER</b><span>· شركة جوكر</span><span class="px-cmd-chip">محاكاة + فيد حقيقي</span></div>'
      + '<div class="px-tabs">' + TABS.map(function (t) {
        return '<button type="button" class="px-tab' + (t.id === tab ? ' is-on' : '') + '" data-px-tab="' + t.id + '">' + t.label + '</button>';
      }).join('') + '</div>'
      + '<div class="px-body" id="px-body"></div>'
      + '</div>'
      + '<div class="px-strip" id="px-strip">' + stripHTML() + '</div>';
  }

  function bind() {
    host.addEventListener('click', function (ev) {
      var b = ev.target.closest('.px-tab');
      if (!b) return;
      tab = b.getAttribute('data-px-tab');
      paintCmd();
    });
    window.addEventListener('resize', function () { draw(); });
  }

  /* ---------- مزامنة الحالة ---------- */
  function sync() {
    MEMBERS.forEach(function (m) {
      var p = presence(m.id);
      if (lastText[m.id] !== p.text) {
        lastText[m.id] = p.text;
        since[m.id] = nowMs();
        pushLog(m.name + ' · ' + p.text, false);
      }
    });
    if (host && host.offsetParent !== null) {
      draw();
      paintCmd();
      paintStrip();
    }
  }

  function boot() {
    host = document.getElementById('jv-pixel');
    if (!host) return;
    host.innerHTML = shell();
    canvas = document.getElementById('px-canvas');
    ctx = canvas.getContext('2d');
    var ls = host.querySelectorAll('.px-label');
    for (var i = 0; i < ls.length; i++) labels[ls[i].getAttribute('data-mid')] = ls[i];
    MEMBERS.forEach(function (m) { since[m.id] = nowMs(); });
    bind();
    pushLog('النظام جاهز — خمسة أعضاء في الأوضة', false);
    sync();
    setInterval(sync, 2000);

    /* أول ما الستايل يتحوّل لبكسل، نقيس ونرسم */
    new MutationObserver(function () {
      if (document.documentElement.getAttribute('data-theme') === 'pixel') {
        draw(); paintCmd(); paintStrip();
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return { redraw: draw, tab: function (t) { tab = t; paintCmd(); } };
})();
