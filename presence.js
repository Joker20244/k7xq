/* =========================================================
   شركة جوكر — حالة الفريق دلوقتي (حضور حي)
   ---------------------------------------------------------
   الحضور هنا محاكاة محلية جوه التطبيق (دورة نشاط لكل عضو)،
   وبيتحوّل لحقيقة في حالتين بس:
     • كشري: لما الفيد بتاع السيرفر يبعت حالته (من .jv-card)
     • أي عضو: لما يبعت رسالة في الشات (آخر 45 ثانية)
   عشان كده في بادج «محاكاة» ظاهر في الشريط، واللي جاي من
   السيرفر بيتكتب عليه «من السيرفر».
   ========================================================= */
window.JVLIVE = (function () {
  'use strict';

  var MEMBERS = (window.JOKER_CHAT_MEMBERS || []).filter(function (m) { return m.id !== 'joker'; });

  /* خريطة: عضو الشات ← كارت الأوضة */
  var ROSTER = { koshary: 'manager', barei: 'barei', bool: 'bool', moob: 'moob' };

  var POOL = {
    koshary: ['بيراجع شغل الفريق', 'بيقسّم مهام بكرة', 'بيتابع الفيد', 'بيكلّم برعي على الشغل', 'بيجهّز تقرير قصير', 'فاضي — مستني كلمتك'],
    barei: ['بيراجع كود الفيديو', 'بيجرّب نسخة على التليفون التاني', 'بيصلّح حاجة في الأداة', 'بيقرأ ملاحظاتك', 'بيختبر النسخة الجديدة', 'فاضي'],
    bool: ['بيكتب سكريبت جديد', 'بيجهّز عناوين', 'بيراجع بوست قديم', 'بيلمّ أفكار لفيديو', 'بيقرأ عن فكرة جديدة', 'فاضي'],
    moob: ['بيجرّب نسخة على الموبايل', 'بيظبط الواجهة', 'بيراجع الإخراج', 'بيشوف الأخطاء', 'بيجهّز نسخة للمراجعة', 'فاضي']
  };

  var state = {};
  var host = null;
  var timer = null;

  function nowMs() { return Date.now(); }

  function idleText(t) { return t.indexOf('فاضي') === 0; }

  function seed() {
    MEMBERS.forEach(function (m, i) {
      var pool = POOL[m.id] || ['شغال'];
      state[m.id] = {
        text: pool[i % pool.length],
        working: !idleText(pool[i % pool.length]),
        real: false,
        nextAt: nowMs() + 6000 + i * 5000 + Math.random() * 9000
      };
    });
  }

  function set(id, text, real) {
    var p = state[id];
    if (!p) return;
    if (p.text === text && p.real === !!real) return;
    p.text = text;
    p.working = !idleText(text);
    p.real = !!real;
    paintStrip();
    paintRoom();
    paintCards();
    if (window.JVChat && window.JVChat.presence) { try { window.JVChat.presence(); } catch (e) {} }
  }

  /* ---------- إشارات حقيقية ---------- */
  function touch(id, kind) {
    if (!state[id]) return;
    var txt = kind === 'typing' ? 'بيكتب في الشات' : 'بيرد في الشات';
    set(id, txt, true);
    state[id].nextAt = nowMs() + 45000;
  }

  function fromFeed() {
    var card = document.querySelector('.jv-card[data-id="manager"] .jv-card-note');
    if (!card) return;
    var txt = (card.textContent || '').replace(/^\s*دلوقتي:\s*/, '').replace(/\s+/g, ' ').trim();
    if (!txt) return;
    var p = state.koshary;
    if (p && !p.real) set('koshary', txt, true);
  }

  /* ---------- الشريط ---------- */
  function stripHTML() {
    return '<div class="jv-live-head">'
      + '<h2 class="jv-live-title">دلوقتي في الشركة</h2>'
      + '<span class="jv-live-badge" title="الحالة دي محاكاة جوه التطبيق، ومش حالة حقيقية من الوكلاء — إلا اللي مكتوب عليه «من السيرفر».">محاكاة</span>'
      + '</div>'
      + '<div class="jv-live-row">'
      + MEMBERS.map(function (m) {
        return '<article class="jv-live-card" data-mid="' + m.id + '">'
          + '<span class="jv-live-av" style="--c:' + m.color + '">' + (m.init || m.name.charAt(0)) + '</span>'
          + '<div class="jv-live-txt"><b>' + m.name + '</b><span class="jv-live-what">—</span></div>'
          + '<i class="jv-live-dot"></i>'
          + '</article>';
      }).join('')
      + '</div>'
      + '<p class="jv-live-note">الحالة دي محاكاة محلية جوه التطبيق. اللي مكتوب عليه «من السيرفر» جاي من الفيد الحقيقي.</p>';
  }

  function paintStrip() {
    if (!host) return;
    MEMBERS.forEach(function (m) {
      var el = host.querySelector('.jv-live-card[data-mid="' + m.id + '"]');
      if (!el) return;
      var p = state[m.id];
      var what = el.querySelector('.jv-live-what');
      var dot = el.querySelector('.jv-live-dot');
      if (what) {
        what.textContent = p.text + (p.real ? ' · من السيرفر' : '');
        what.classList.toggle('is-real', !!p.real);
      }
      if (dot) dot.classList.toggle('is-work', !!p.working);
      el.classList.toggle('is-idle', !p.working);
    });
  }

  /* ---------- كروت وأوضة الشركة ---------- */
  function paintRoom() {
    Object.keys(ROSTER).forEach(function (chatId) {
      var rid = ROSTER[chatId];
      var p = state[chatId];
      if (!p) return;
      var el = document.querySelector('.jv-agent[data-id="' + rid + '"]');
      if (!el) return;
      var disc = el.querySelector('.jv-disc');
      if (disc) disc.setAttribute('data-state', p.working ? 'working' : 'ready');
      var tag = el.querySelector('.jv-live-tag');
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'jv-live-tag';
        el.appendChild(tag);
      }
      if (tag.textContent !== p.text) tag.textContent = p.text;
      tag.classList.toggle('is-real', !!p.real);
    });
  }

  function paintCards() {
    Object.keys(ROSTER).forEach(function (chatId) {
      var rid = ROSTER[chatId];
      var p = state[chatId];
      if (!p) return;
      var card = document.querySelector('.jv-card[data-id="' + rid + '"]');
      if (!card) return;
      var st = card.querySelector('.jv-card-state');
      if (st) {
        var c = p.working ? 'var(--gold)' : 'var(--ink-3)';
        var want2 = (p.working ? 'شغال' : 'فاضي');
        if (st.dataset.paint !== want2) {
          st.dataset.paint = want2;
          st.style.setProperty('--c', c);
          st.innerHTML = '<i></i>' + want2;
        }
      }
      var note = card.querySelector('.jv-card-note');
      if (!note) {
        note = document.createElement('span');
        note.className = 'jv-card-note';
        card.appendChild(note);
      }
      var want = '<i class="jv-dot-live"></i><b>دلوقتي:</b> ' + p.text
        + (p.real ? ' <span class="jv-live-src">من السيرفر</span>' : '');
      if (note.dataset.paint !== want) {
        note.dataset.paint = want;
        note.innerHTML = want;
      }
    });
  }

  /* ---------- دورة المحاكاة ---------- */
  function tick() {
    var t = nowMs();
    MEMBERS.forEach(function (m) {
      var p = state[m.id];
      if (!p) return;
      if (t < p.nextAt) return;
      if (p.real) {
        /* الحقيقة بتقعد شوية وبعدها ترجع المحاكاة */
        p.real = false;
      }
      var pool = POOL[m.id] || ['شغال'];
      var next = pool[Math.floor(Math.random() * pool.length)];
      if (next === p.text && pool.length > 1) next = pool[(pool.indexOf(next) + 1) % pool.length];
      set(m.id, next, false);
      p.nextAt = t + 16000 + Math.random() * 22000;
    });
  }

  function mount() {
    var tabs = document.getElementById('jv-tabs');
    if (!tabs || !tabs.parentNode) return;
    host = document.getElementById('jv-live');
    if (!host) {
      host = document.createElement('section');
      host.id = 'jv-live';
      host.className = 'jv-live-wrap';
      tabs.parentNode.insertBefore(host, tabs.nextSibling);
      /* شريط الستايل يبقى بعد التابات، وشريط الحضور بعده */
      var tb = document.getElementById('jv-themebar');
      if (tb && tb.parentNode === host.parentNode) host.parentNode.insertBefore(host, tb.nextSibling);
    }
    host.innerHTML = stripHTML();
    paintStrip();
    paintRoom();
    paintCards();
    fromFeed();
  }

  function boot() {
    seed();
    mount();
    if (timer) clearInterval(timer);
    timer = setInterval(function () { tick(); fromFeed(); }, 1500);

    /* أي إعادة رسم من التطبيق (فيد جديد، تغيير تاب) → نعيد لصق الحالة */
    var painting = false;
    var obs = new MutationObserver(function () {
      if (painting) return;
      painting = true;
      try { paintRoom(); paintCards(); fromFeed(); } finally {
        setTimeout(function () { painting = false; }, 0);
      }
    });
    ['jv-room', 'jv-cards'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, subtree: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    touch: touch,
    get: function (id) { return state[id]; },
    members: MEMBERS,
    remount: mount
  };
})();
