/* =========================================================
   شركة جوكر — شات الفريق
   ---------------------------------------------------------
   شات لكل عضو + شات للفريق كله، تثبيت رسايل، ريأكشن إيموجي،
   منشن بيروّت الرد على اللي انت منشنته، ورد واحد كل مرة
   (مش كله بيرد مرة واحدة).

   مهم: الردود دي محرك شخصيات جوه التطبيق — مش وكلاء حقيقيين
   متصلين بالسيرفر. كل حاجة بتتحفظ على الجهاز في localStorage.
   ========================================================= */
(function () {
  'use strict';

  var MEMBERS = (window.JOKER_CHAT_MEMBERS || []).slice();
  var ME = 'joker';
  var LS = 'joker-company.chat.v2';
  var MAXMSG = 160;
  var RX = ['👍', '❤️', '😂', '😡', '😢', '🔥'];

  var BY = {};
  MEMBERS.forEach(function (m) { BY[m.id] = m; });

  /* السيرفر اللي بينادي الموديل الحقيقي (Groq عبر الـ Worker) */
  var MODEL_URL = 'https://joker-orders.17yh2h.workers.dev/chat';
  var MODEL_TIMEOUT = 14000;

  /* السيرفر المشترك: الشات واحد في التطبيق وفي أي مكان تاني */
  var SYNC_URL = 'https://joker-orders.17yh2h.workers.dev';
  var SYNC_TOKEN = 'wmrl9zop3q0lg95i03zn71fy';
  var SYNC_MS = 7000;

  var state = {
    thread: 'team',
    msgs: {},
    seen: {},
    reply: null,
    typing: null,
    rTyping: null,
    sheet: null,
    lastComposerKey: '__'
  };
  var host = null;
  var mounted = false;

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nowMs() { return Date.now(); }
  function clock(ts) {
    try { return new Date(ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }
  function mem(id) { return BY[id] || { id: id, name: id, tag: '', color: '#9aa3ad', init: '?' }; }
  function avatar(m) { return m.init || String(m.name || '?').charAt(0); }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pickFrom(list, key) {
    if (!list || !list.length) return '';
    var i = rnd(list.length);
    if (list.length > 1 && i === key) i = (i + 1) % list.length;
    return list[i];
  }

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/@/g, ' ')
      .toLowerCase();
  }

  /* ---------- المنشن ---------- */
  var MN_RE = null;
  function mentionNames() {
    var names = [];
    MEMBERS.forEach(function (m) {
      if (m.id === ME) return;
      names.push(m.name);
      (m.aliases || []).forEach(function (a) { if (names.indexOf(a) < 0) names.push(a); });
    });
    return names;
  }
  function mentionRe() {
    if (!MN_RE) MN_RE = new RegExp('@?(' + mentionNames().join('|') + ')', 'g');
    return MN_RE;
  }
  var BOUND = '[^\\u0621-\\u064A0-9A-Za-z]';
  function nameIndex(t, key) {
    var re = new RegExp('(^|' + BOUND + ')' + key + '(?=$|' + BOUND + ')');
    var m = re.exec(t);
    return m ? m.index : -1;
  }
  function findNamed(text) {
    var t = norm(text);
    var out = [];
    MEMBERS.forEach(function (m) {
      if (m.id === ME) return;
      var keys = [m.name].concat(m.aliases || []).map(norm);
      var best = -1;
      keys.forEach(function (k) {
        var idx = nameIndex(t, k);
        if (idx >= 0 && (best < 0 || idx < best)) best = idx;
      });
      if (best >= 0) out.push({ id: m.id, at: best });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  /* ---------- الموضوع من الكلام ---------- */
  var STOP = {};
  ('عايز عاوز عايزه عايزك جهزلي جهز اعملي اعمل حاجه قول قولي يبعت ابعت خد خلاص ممكن ازاي إزاي ايه اييه ليه ليش فين امتي امتى كام مين هل انا انت انتي يا من في على عن ان انه انها ده دي دا كده كدا كان كانت يكون تكون بقي بقى كمان تاني بس او و ثم مع لي ليك ليكي لينا لنا شكرا تسلم تمام طيب لا اه اوكي اوك ok the and for you are what how why when where who this that please now').split(/\s+/).forEach(function (w) { if (w) STOP[norm(w)] = 1; });

  function topicOf(text) {
    /* بنشيل أسماء الأعضاء (كلمة كاملة) وكلمات الحشو، وبنسيب الكتابة الأصلية */
    var raw = String(text || '').replace(/@/g, ' ');
    var words = raw.split(/[^0-9A-Za-z\\u0621-\\u064A\\u0660-\\u0669]+/).filter(function (w) {
      var n = norm(w);
      if (n.length < 3 || STOP[n]) return false;
      for (var i = 0; i < MEMBERS.length; i++) {
        var keys = [MEMBERS[i].name].concat(MEMBERS[i].aliases || []);
        for (var j = 0; j < keys.length; j++) if (norm(keys[j]) === n) return false;
      }
      return true;
    });
    return words.slice(0, 4).join(' ');
  }

  /* ---------- شخصيات الفريق ---------- */
  var VOICE = {
    koshary: {
      greet: ['أهلاً يا جوكر 👑', 'معاك يا ملك.', 'تحت أمرك يا جوكر.'],
      thanks: ['تسلم يا جوكر.', 'ده واجبنا.', 'أي وقت يا ملك.'],
      orderTop: ['تمام، {topic} — هقسّمها على الفريق وأرجعلك باللي يتم.', 'وصلني. {topic} بقت على الجدول من دلوقتي.', 'ماشي يا جوكر، {topic} أول حاجة عندي.'],
      order: ['تمام يا جوكر، بدأت فيها.', 'وصلني، هقسّمها وأرجعلك بالتفاصيل.', 'ماشي، على الجدول حالًا.'],
      qTop: ['بخصوص {topic}: محتاج أتأكد من حاجة واحدة قبل ما أقولك.', '{topic}؟ خليني أراجعها وأرجعلك بالظبط.'],
      q: ['سؤال في محله، هتأكد منه وأرجعلك.', 'خليني أشوف وأرد عليك بالظبط.'],
      ack: ['تمام يا جوكر.', 'ماشي، مستمرين.', 'وصلني كلامك.', 'تحت أمرك.'],
      to: ['خد {topic} وابدأ فيها وقولي أول ما تخلص.', 'أنا محتاج منك {topic} النهاردة.', 'شوف {topic} دي وقولي رأيك قبل ما نكمّل.']
    },
    barei: {
      greet: ['أهلاً يا جوكر، أنا هنا.', 'معاك.'],
      thanks: ['تسلم.', 'أي وقت يا جوكر.'],
      orderTop: ['{topic} — هظبطها على التليفون التاني وأرجعلك بنتيجة.', 'تمام، {topic} محتاجة تجربة الأول. هجرّبها وأقولك.'],
      order: ['ماشي، هبدأ فيها.', 'تمام، هجرّب نسخة وأرجعلك.'],
      qTop: ['{topic}؟ أنا شايفها من ناحية الكود كده: محتاجة تجربة.', 'بخصوص {topic}، خليني أختبرها وأرد عليك برقم.'],
      q: ['خليني أجرّب وأرد عليك.', 'سؤال محتاج تجربة، هعملها وأقولك.'],
      ack: ['تمام.', 'ماشي.', 'وصلني.', 'أنا عليها.'],
      to: ['{topic} دي أنا عليها، هبعتلك النسخة.', 'أنا هجرّب {topic} وأقولك النتيجة.', 'خد {topic} مني بعد شوية، بشتغل عليها.']
    },
    bool: {
      greet: ['أهلاً يا جوكر ✨', 'معاك من موس.'],
      thanks: ['تسلم يا جوكر.', 'نورت.'],
      orderTop: ['{topic} — دي فيها فكرة حلوة، هجهّزلك منها ٣ اتجاهات.', 'تمام، {topic} هبدأ فيها بالعنوان والفكرة.'],
      order: ['ماشي، هجهّز أول نسخة.', 'تمام، أفكار جاهزة عندي.'],
      qTop: ['{topic}؟ عندي فكرتين ليها، أحكيلك؟', 'بخصوص {topic}: الأسهل إننا نبدأ بالعنوان.'],
      q: ['سؤال حلو، عندي فكرة ليه.', 'خليني أجهّزلك فكرة وأعرضها.'],
      ack: ['تمام ✨', 'ماشي.', 'وصلني.', 'حاضر.'],
      to: ['{topic} دي أنا هكتبها، هبعتهالك على طول.', 'أنا هجهّز {topic} وأبعتلك ٣ نسخ.', 'سيبهالي، {topic} هتبقى جاهزة بعد شوية.']
    },
    moob: {
      greet: ['أهلاً يا جوكر، معاك من موس.', 'أنا هنا.'],
      thanks: ['تسلم.', 'أي وقت.'],
      orderTop: ['{topic} — هجرّبها على الموبايل وأراجع كل حاجة قبل ما تطلع.', 'تمام، {topic} هتاخد مراجعة كاملة مني.'],
      order: ['ماشي، هبدأ فيها.', 'تمام، هجرّبها وأراجعها.'],
      qTop: ['{topic}؟ محتاجة تجربة على الموبايل، هعملها وأقولك.', 'بخصوص {topic}: أراجعها وأرد عليك بالتفاصيل.'],
      q: ['خليني أراجع وأرد عليك.', 'سؤال محتاج مراجعة، هعملها.'],
      ack: ['تمام.', 'ماشي.', 'وصلني.', 'أنا عليها.'],
      to: ['{topic} دي هجرّبها على الموبايل وأقولك.', 'أنا همرّر {topic} على كل الأجهزة.', 'خد {topic} مني بعد المراجعة.']
    }
  };

  function detect(text) {
    var t = norm(text);
    if (/^(اهلا|هلا|هاي|هالو|ازيك|ازيكم|صباح|مساء|سلام|hi|hello|yo)/.test(t)) return 'greet';
    if (/(شكرا|تسلم|تسلملي|جامد|عاش|برافو|حبيبي)/.test(t)) return 'thanks';
    if (/[?؟]/.test(text) || /(ايه|ليه|ازاي|امتي|فين|مين|كام|هل)/.test(t)) return 'question';
    if (/(عايز|عاوز|اعمل|اعملي|جهز|جهزلي|ابعت|ظبط|راجع|نفذ|ابدأ|هات|حل)/.test(t)) return 'order';
    return 'ack';
  }

  function replyText(from, to, text, back) {
    var v = VOICE[from] || VOICE.koshary;
    var toName = to ? mem(to).name : '';
    var tp = topicOf(text);
    if (to && back) {
      return pickFrom([
        'تمام يا ' + toName + '، هبدأ فيها دلوقتي.',
        'ماشي يا ' + toName + '، هبعتهالك أول ما تخلص.',
        'أنا عليها يا ' + toName + '.',
        'خلاص يا ' + toName + '، خدها مني قريب.'
      ]);
    }
    if (to) {
      var line = pickFrom(v.to).replace('{topic}', tp || 'الموضوع ده');
      return 'يا ' + toName + '، ' + line;
    }
    var intent = detect(text);
    if (intent === 'greet') return pickFrom(v.greet);
    if (intent === 'thanks') return pickFrom(v.thanks);
    if (intent === 'question') {
      if (tp && v.qTop) return pickFrom(v.qTop).replace('{topic}', tp);
      return pickFrom(v.q);
    }
    if (intent === 'order') {
      if (tp && v.orderTop) return pickFrom(v.orderTop).replace('{topic}', tp);
      return pickFrom(v.order);
    }
    return pickFrom(v.ack);
  }

  /* ---------- ترويت الرد ---------- */
  var HINTS = {
    koshary: ['فريق', 'جدول', 'مهمه', 'خطه', 'تنظيم', 'شغل', 'فيديو', 'قناه', 'بوست', 'بحث', 'سعر', 'مراجعه', 'تقرير', 'شركه', 'خطه'],
    barei: ['كود', 'تطبيق', 'سيرفر', 'خطا', 'مشكله', 'نسخه', 'جيت', 'تليفون', 'برمجه', 'ملف', 'api', 'موقع', 'بناء'],
    bool: ['فكره', 'سكريبت', 'عنوان', 'كلام', 'كتابه', 'اسم', 'بوست', 'محتوي', 'سيناريو', 'شعار', 'جمله'],
    moob: ['موبايل', 'تصميم', 'واجهه', 'اخراج', 'تجربه', 'شكل', 'لون', 'خط', 'ايقونه', 'اندرويد', 'ابليكيشن']
  };

  function lastFrom(thread, id) {
    var list = state.msgs[thread] || [];
    for (var i = list.length - 1; i >= 0; i--) if (list[i].from === id) return list[i];
    return null;
  }
  function lastAtFrom(thread, id) {
    var m = lastFrom(thread, id);
    return m ? m.at : 0;
  }

  function pickResponder(text, thread) {
    var t = norm(text);
    var best = 'koshary', bestScore = -1;
    MEMBERS.forEach(function (m) {
      if (m.id === ME) return;
      var score = 0;
      (HINTS[m.id] || []).forEach(function (h) { if (t.indexOf(norm(h)) >= 0) score += 3; });
      var la = lastAtFrom(thread || state.thread, m.id);
      score += la ? Math.min(1.5, (nowMs() - la) / 900000) : 1.5;
      if (score > bestScore) { bestScore = score; best = m.id; }
    });
    return best;
  }

  function routePlan(text, thread) {
    var named = findNamed(text);
    var out = [];
    function add(o) { o.thread = thread; out.push(o); return o; }

    if (thread !== 'team') {
      var partner = thread;
      var extra = named.filter(function (n) { return n.id !== partner; }).map(function (n) { return n.id; });
      var who = [partner].concat(extra);
      who.forEach(function (id, i) { add({ from: id, to: null, at: 900 + i * 2400 }); });
      return out;
    }

    var list = named.length
      ? named.map(function (n) { return n.id; })
      : MEMBERS.filter(function (m) { return m.id !== ME; }).map(function (m) { return m.id; });

    var hint = named.length > 1
      ? ('بتكلم ' + named.map(function (n) { return mem(n.id).name; }).join(' و ') + ' في شات الفريق')
      : '';

    list.forEach(function (id, i) {
      add({ from: id, to: null, hint: hint, at: 900 + i * 2300 });
    });
    return out;
  }

  /* ---------- التخزين ---------- */
  function save() {
    try { localStorage.setItem(LS, JSON.stringify({ thread: state.thread, msgs: state.msgs, seen: state.seen })); } catch (e) {}
  }
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
    if (d && d.msgs && typeof d.msgs === 'object') {
      state.msgs = d.msgs;
      state.seen = d.seen || {};
      if (d.thread === 'team' || BY[d.thread]) state.thread = d.thread;
    }
    seedMissing();
  }
  function seedMissing() {
    var t = nowMs();
    if (!state.msgs.team) {
      state.msgs.team = [
        { id: uid(), from: 'koshary', text: 'أهلاً يا جوكر 👑 الشات ده ليك. هنا كلنا مع بعض، وكل واحد له شات لوحده كمان.', at: t - 900000, r: {} },
        { id: uid(), from: 'barei', text: 'أنا موجود. أي حاجة كود أو نسخ، ناديني.', at: t - 840000, r: {} }
      ];
    }
    MEMBERS.forEach(function (m) {
      if (m.id === ME || state.msgs[m.id]) return;
      state.msgs[m.id] = [{
        id: uid(),
        from: m.id,
        text: m.id === 'koshary' ? 'تحت أمرك يا جوكر، ابعت اللي عايزه.' : 'أنا هنا يا جوكر، قولي عايز إيه.',
        at: t - 600000,
        r: {}
      }];
    });
  }

  function push(m, thread) {
    var th = thread || state.thread;
    var list = state.msgs[th] || (state.msgs[th] = []);
    list.push(m);
    if (list.length > MAXMSG) state.msgs[th] = list.slice(-MAXMSG);
  }
  function findMsg(id, thread) {
    var list = state.msgs[thread || state.thread] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------- الرسم ---------- */
  function headHTML() {
    if (state.thread === 'team') {
      return '<div class="jc-head"><span class="jc-av jc-av-group">👥</span>'
        + '<div class="jc-head-txt"><b>الفريق</b><i>كلكم في أوضة واحدة — كل واحد بيشوف التاني</i></div>'
        + '<span class="jc-head-meta">' + MEMBERS.length + ' أعضاء</span></div>';
    }
    var m = mem(state.thread);
    var p = window.JVLIVE && window.JVLIVE.get ? window.JVLIVE.get(state.thread) : null;
    return '<div class="jc-head"><span class="jc-av" style="--c:' + esc(m.color) + '">' + esc(avatar(m)) + '</span>'
      + '<div class="jc-head-txt"><b>' + esc(m.name) + '</b><i>' + esc(p ? p.text : (m.tag || '')) + '</i></div>'
      + '<span class="jc-head-dot' + (p && p.working ? ' is-work' : '') + '"></span></div>';
  }

  function threadsHTML() {
    var html = '<button type="button" class="jc-thr' + (state.thread === 'team' ? ' is-on' : '') + '" data-thread="team">'
      + '<span class="jc-av jc-av-group">👥</span>'
      + '<span class="jc-thr-txt"><b>الفريق</b><i>كلنا مع بعض</i></span>'
      + (unread('team') ? '<span class="jc-badge"></span>' : '')
      + '</button>';
    MEMBERS.forEach(function (m) {
      if (m.id === ME) return;
      html += '<button type="button" class="jc-thr' + (state.thread === m.id ? ' is-on' : '') + '" data-thread="' + esc(m.id) + '">'
        + '<span class="jc-av" style="--c:' + esc(m.color) + '">' + esc(avatar(m)) + '</span>'
        + '<span class="jc-thr-txt"><b>' + esc(m.name) + '</b><i>' + esc(m.tag || '') + '</i></span>'
        + (unread(m.id) ? '<span class="jc-badge"></span>' : '')
        + '</button>';
    });
    return html;
  }

  function unread(thread) {
    if (thread === state.thread) return false;
    var list = state.msgs[thread] || [];
    var seen = state.seen[thread] || 0;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].from !== ME) return list[i].at > seen;
    }
    return false;
  }

  function pinsHTML() {
    var list = state.msgs[state.thread] || [];
    var pins = list.filter(function (m) { return m.pin; });
    if (!pins.length) return '';
    return '<div class="jc-pins"><div class="jc-pins-head"><span>📌 مثبّت</span><b>' + pins.length + '</b></div>'
      + pins.map(function (m) {
        return '<div class="jc-pin"><span class="jc-pin-who">' + esc(mem(m.from).name) + '</span>'
          + '<span class="jc-pin-txt">' + esc(m.text) + '</span>'
          + '<button type="button" class="jc-pin-x" data-unpin="' + esc(m.id) + '" aria-label="شيل التثبيت">✕</button></div>';
      }).join('')
      + '</div>';
  }

  function reactsHTML(m) {
    var keys = Object.keys(m.r || {});
    var chips = keys.map(function (e) {
      var ids = m.r[e] || [];
      var mine = ids.indexOf(ME) >= 0;
      return '<button type="button" class="jc-rx' + (mine ? ' is-mine' : '') + '" data-rx="' + esc(e) + '" data-id="' + esc(m.id) + '">'
        + e + (ids.length > 1 ? '<b>' + ids.length + '</b>' : '') + '</button>';
    }).join('');
    return '<div class="jc-reacts">' + chips
      + '<button type="button" class="jc-more" data-more="' + esc(m.id) + '" aria-label="خيارات الرسالة">⋯</button></div>';
  }

  function idCardHTML() {
    if (state.thread !== 'team') return '';
    return '<div class="jc-idcard">'
      + '<svg class="jc-idcrown" viewBox="0 0 48 44" aria-hidden="true">'
      + '<path d="M6 33 L6 13 L17 23 L24 7 L31 23 L42 13 L42 33 Z" fill="url(#jcIdGrad)"/>'
      + '<rect x="5" y="33" width="38" height="6" rx="2" fill="url(#jcIdGrad)"/>'
      + '<defs><linearGradient id="jcIdGrad" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0" stop-color="var(--gold-hi)"/><stop offset=".6" stop-color="var(--gold)"/>'
      + '<stop offset="1" stop-color="var(--gold-dim)"/></linearGradient></defs></svg>'
      + '<div class="jc-idtxt"><b>جوكر</b><span>المالك والأدمن — الشات ده بيشتغل بأمرك</span></div>'
      + '<div class="jc-idchips"><i>أدمن</i><i>' + MEMBERS.length + ' أعضاء</i><i>الملك جوكر</i></div>'
      + '</div>';
  }

  function streamHTML() {
    var list = state.msgs[state.thread] || [];
    if (!list.length) {
      return idCardHTML() + '<div class="jc-empty"><b>لسه مفيش كلام هنا</b>اكتب أول رسالة، أو ابدأ بمنشن: '
        + mentionNames().slice(0, 3).map(function (n) { return '@' + n; }).join(' · ') + '</div>';
    }
    var html = idCardHTML();
    var prevFrom = null, prevAt = 0;
    list.forEach(function (m) {
      var mine = m.from === ME;
      var who = mem(m.from);
      var same = prevFrom === m.from && (m.at - prevAt) < 180000;
      prevFrom = m.from; prevAt = m.at;
      var quote = m.replyTo ? findMsg(m.replyTo) : null;
      html += '<article class="jc-msg' + (mine ? ' is-me' : '') + (same ? ' is-cont' : '') + (m.pin ? ' is-pinned' : '') + '" data-id="' + esc(m.id) + '">'
        + (same ? '<span class="jc-av jc-av-ghost"></span>' : '<span class="jc-av" style="--c:' + esc(who.color) + '">' + esc(avatar(who)) + '</span>')
        + '<div class="jc-col">'
        + (same ? '' : '<div class="jc-meta"><b>' + esc(who.name) + '</b>'
          + (who.tag ? '<span class="jc-tag">' + esc(who.tag) + '</span>' : '')
          + '<time>' + esc(clock(m.at)) + '</time></div>')
        + '<div class="jc-bubble">'
        + (quote ? '<div class="jc-quote"><b>' + esc(mem(quote.from).name) + '</b><span>' + esc(quote.text.slice(0, 90)) + '</span></div>' : '')
        + '<p>' + linkify(esc(m.text)) + '</p>'
        + (m.pin ? '<span class="jc-pinmark" title="مثبّتة">📌</span>' : '')
        + '</div>'
        + (function () {
          var lb = msgLabel(m);
          return lb ? '<span class="jc-localtag" style="' + lb.style + '" title="' + esc(m.why || '') + '">' + esc(lb.txt) + '</span>' : '';
        })()
        + reactsHTML(m)
        + '</div></article>';
    });
    return html;
  }

  function msgLabel(m) {
    if (m.real) return { txt: 'رد حقيقي', style: 'color:#e6bd63;border-color:#e6bd63;border-style:solid' };
    if (m.wa) return { txt: 'من واتساب', style: 'color:#7fb3ff;border-color:#7fb3ff;border-style:solid' };
    if (m.local) return { txt: localLabel(m.why), style: '' };
    if (m.from !== ME) return { txt: 'موديل', style: '' };
    return null;
  }

  function linkify(html) {
    return html.replace(mentionRe(), function (x) { return '<mark>' + x + '</mark>'; });
  }

  function composerHTML() {
    var mentions = MEMBERS.filter(function (m) { return m.id !== ME; }).map(function (m) {
      return '<button type="button" class="jc-mn" data-mn="' + esc(m.name) + '" style="--c:' + esc(m.color) + '">@' + esc(m.name) + '</button>';
    }).join('');
    var replying = '';
    if (state.reply) {
      var q = findMsg(state.reply);
      if (q) {
        replying = '<div class="jc-replying"><span>بترد على <b>' + esc(mem(q.from).name) + '</b></span>'
          + '<button type="button" data-cancelreply="1" aria-label="إلغاء الرد">✕</button></div>';
      }
    }
    return replying
      + '<div class="jc-mnrow">' + mentions + '</div>'
      + '<div class="jc-inputrow">'
      + '<input id="jc-input" type="text" autocomplete="off" enterkeyhint="send" placeholder="اكتب رسالة… أو @اسم">'
      + '<button type="button" class="jc-send" id="jc-send" aria-label="إرسال">↑</button>'
      + '</div>';
  }

  function atBottom() {
    var s = document.getElementById('jc-stream');
    if (!s) return true;
    return s.scrollHeight - s.scrollTop - s.clientHeight < 60;
  }
  function scrollBottom() {
    var s = document.getElementById('jc-stream');
    if (s) s.scrollTop = s.scrollHeight;
  }

  function paintHead() {
    var el = document.getElementById('jc-head');
    if (el) el.innerHTML = headHTML();
  }
  function paintThreads() {
    var el = document.getElementById('jc-threads');
    if (el) el.innerHTML = threadsHTML();
  }
  function paintPins() {
    var el = document.getElementById('jc-pins');
    if (el) el.innerHTML = pinsHTML();
  }
  function paintStream() {
    var el = document.getElementById('jc-stream');
    if (!el) return;
    var bottom = atBottom();
    el.innerHTML = streamHTML();
    if (bottom) scrollBottom();
  }
  function paintComposer(force) {
    var el = document.getElementById('jc-composer');
    if (!el) return;
    var key = String(state.reply || '');
    if (!force && key === state.lastComposerKey) return;
    state.lastComposerKey = key;
    var input = document.getElementById('jc-input');
    var val = input ? input.value : '';
    var focused = input && document.activeElement === input;
    el.innerHTML = composerHTML();
    var ni = document.getElementById('jc-input');
    if (ni && val) ni.value = val;
    if (ni && focused) { ni.focus(); try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (e) {} }
  }
  function paintTyping() {
    var el = document.getElementById('jc-typing');
    if (!el) return;
    var who = state.typing || (state.rTyping ? state.rTyping.member : null);
    if (!who) { el.className = 'jc-typing'; el.innerHTML = ''; return; }
    var m = mem(who);
    var verb = (!state.typing && state.rTyping && state.rTyping.mode === 'read') ? 'بيقرا' : 'بيكتب';
    el.className = 'jc-typing is-on';
    el.innerHTML = '<span class="jc-av" style="--c:' + esc(m.color) + '">' + esc(avatar(m)) + '</span>'
      + '<span>' + esc(m.name) + ' ' + verb + '</span><span class="jc-dots"><i></i><i></i><i></i></span>';
  }

  function paintAll() {
    paintHead();
    paintThreads();
    paintPins();
    paintStream();
    paintComposer(true);
    paintTyping();
  }

  /* ---------- المزامنة مع السيرفر ---------- */
  function syncPost(rec) {
    try {
      fetch(SYNC_URL + '/group/post', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-k7-group': SYNC_TOKEN },
        body: JSON.stringify(rec)
      }).catch(function () {});
    } catch (e) {}
  }

  function syncMerge(list) {
    var msgs = state.msgs.team || (state.msgs.team = []);
    var added = 0;
    (list || []).forEach(function (sm) {
      if (!sm || !sm.id) return;
      for (var i = 0; i < msgs.length; i++) if (msgs[i].id === sm.id) return;
      var m = { id: sm.id, from: sm.from || 'koshary', text: String(sm.text || ''), at: Number(sm.at) || Date.now(), r: {} };
      if (sm.kind === 'real') m.real = true;
      if (sm.kind === 'wa') m.wa = true;
      msgs.push(m);
      added++;
    });
    if (added) {
      msgs.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      save();
      if (state.thread === 'team') { paintStream(); paintThreads(); paintPins(); }
    }
    return added;
  }

  function syncPull() {
    fetch(SYNC_URL + '/group/thread?k=' + encodeURIComponent(SYNC_TOKEN) + '&limit=80&t=' + nowMs(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) return;
        syncMerge(j.msgs);
        var t = (j.typing && j.typing.length) ? j.typing[0] : null;
        state.rTyping = t;
        paintTyping();
      }).catch(function () {});
  }

  /* ---------- إرسال ---------- */
  function send(text) {
    var clean = String(text || '').trim();
    if (!clean) return;
    var box = document.getElementById('jc-input');
    if (box) box.value = '';
    var m = { id: uid(), from: ME, text: clean, at: nowMs(), r: {} };
    if (state.reply) m.replyTo = state.reply;
    push(m);
    if (state.thread === 'team') syncPost({ id: m.id, from: ME, kind: 'user', text: clean, at: m.at, needsMain: true });
    state.reply = null;
    state.seen[state.thread] = nowMs();
    save();
    paintPins();
    paintStream();
    paintComposer(true);
    paintThreads();
    scrollBottom();
    route(clean);
  }

  function askModel(memberId, thread, hint) {
    var hist = (state.msgs[thread] || []).slice(-10).map(function (m) {
      return { from: m.from, text: m.text };
    });
    var ctrl = null, timer = null;
    try { if (window.AbortController) { ctrl = new AbortController(); timer = setTimeout(function () { ctrl.abort(); }, MODEL_TIMEOUT); } } catch (e) {}
    return fetch(MODEL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ member: memberId, messages: hist, hint: hint || '' }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; });
    }).then(function (x) {
      if (timer) clearTimeout(timer);
      if (x.status === 200 && x.body && x.body.ok && x.body.reply) {
        return { ok: true, text: String(x.body.reply).trim(), model: x.body.model || '' };
      }
      return { ok: false, error: (x.body && x.body.error) || ('http_' + x.status) };
    }).catch(function () {
      if (timer) clearTimeout(timer);
      return { ok: false, error: 'network' };
    });
  }

  function cleanReply(t) {
    var lines = String(t || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`+/g, '')
      .replace(/^#{1,6}\s*/gm, '')
      .split(/\r?\n/)
      .filter(function (line) {
        var l = line.trim();
        if (!l) return false;
        if (/^[\-=_*~•·.\s]{3,}$/.test(l)) return false;
        if (!/[\u0600-\u06FFA-Za-z0-9]/.test(l)) return false;
        if (/^\|?[\s:|\-]+\|?$/.test(l) && l.indexOf('|') > -1) return false;
        return true;
      })
      .join('\n');
    var s = lines
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/^\s*\d+[.)]\s+/gm, '')
      .replace(/\|/g, ' ')
      .replace(/[\-_=*~]{2,}/g, ' ')
      .replace(/(^|\s)[\-_=*~]{1,2}(?=\s|$)/g, ' ')
      .replace(/\s*\n+\s*/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([،,.!؟])/g, '$1')
      .trim();
    if (s.length > 240) {
      var cut = s.slice(0, 240);
      var d = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('؟'), cut.lastIndexOf('!'), cut.lastIndexOf('،'));
      s = (d > 120 ? cut.slice(0, d + 1) : cut) + '…';
    }
    return s;
  }

  function replyOk(s) {
    var ar = (s.match(/[\u0621-\u064A]/g) || []).length;
    var lat = (s.match(/[A-Za-z]/g) || []).length;
    if (ar < 4) return false;
    if (lat > ar) return false;
    if (/[\u067E\u0686\u0698\u06AF\u06CC\u06A9]/.test(s)) return false;
    if (/(i'?m sorry|i can ?not|can'?t help|unable to (help|assist)|as an ai|i am an ai|apolog)/i.test(s)) return false;
    return true;
  }

  function localLabel(why) {
    if (why === 'rate_limited' || why === 'daily_cap') return 'الموديل مشغول — رد محلي';
    if (why === 'no_model_key') return 'الموديل مش مفعّل — رد محلي';
    return 'رد محلي';
  }

  function route(text) {
    var steps = routePlan(text, state.thread);
    steps.forEach(function (p) {
      var at = p.at + rnd(450);
      setTimeout(function () {
        if (state.thread === p.thread) { state.typing = p.from; paintTyping(); }
        if (window.JVLIVE) { try { window.JVLIVE.touch(p.from, 'typing'); } catch (e) {} }
      }, Math.max(250, at - 620));
      setTimeout(function () { post(p, text); }, at);
    });
  }

  function post(p, userText) {
    var hint = (p.hint || (p.to ? ('بتكلم ' + mem(p.to).name + ' دلوقتي') : ''))
      + ' | جاوب على آخر رسالة بس، متكملش كلامك اللي قبله، جملتين على الأكثر، كلام عادي من غير مارك داون ولا قوائم ولا شرط.';
    askModel(p.from, p.thread, hint).then(function (res) {
      var txt, local = false, why = '';
      var cleaned = res.ok ? cleanReply(res.text) : '';
      if (res.ok && cleaned && replyOk(cleaned)) {
        txt = cleaned;
      } else {
        txt = replyText(p.from, p.to, userText, p.back);
        local = true;
        why = res.ok ? 'not_arabic' : res.error;
      }
      finishPost(p, txt, local, why);
    });
  }

  function finishPost(p, txt, local, why) {
    if (state.thread === p.thread) state.typing = null;
    var m = { id: uid(), from: p.from, text: txt, at: nowMs(), r: {} };
    if (local) { m.local = true; m.why = why; }
    if (p.to) {
      var q = lastFrom(p.thread, p.to);
      if (q) m.replyTo = q.id;
    }
    push(m, p.thread);
    if (p.thread === 'team') syncPost({ id: m.id, from: p.from, kind: 'model', text: txt, at: m.at });
    if (Math.random() < 0.4) {
      var target = lastFrom(p.thread, ME);
      if (target) {
        var emo = pickFrom(['👍', '❤️', '😂', '🔥']);
        target.r = target.r || {};
        (target.r[emo] = target.r[emo] || []).push(p.from);
      }
    }
    if (window.JVLIVE) { try { window.JVLIVE.touch(p.from, 'chat'); } catch (e) {} }
    save();
    if (state.thread !== p.thread) { paintThreads(); return; }
    paintStream();
    paintThreads();
    paintTyping();
    paintPins();
  }

  /* ---------- الريأكشن والتثبيت ---------- */
  function toggleRx(id, emoji) {
    var m = findMsg(id);
    if (!m) return;
    m.r = m.r || {};
    var ids = m.r[emoji] || [];
    var i = ids.indexOf(ME);
    if (i >= 0) ids.splice(i, 1); else ids.push(ME);
    if (ids.length) m.r[emoji] = ids; else delete m.r[emoji];
    save();
    paintStream();
    paintPins();
  }

  function deleteMsg(id) {
    var list = state.msgs[state.thread] || [];
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) idx = i;
    if (idx < 0) { closeSheet(); return; }
    list.splice(idx, 1);
    save();
    closeSheet();
    paintStream();
    paintPins();
    paintThreads();
  }

  function togglePin(id) {
    var m = findMsg(id);
    if (!m) return;
    m.pin = !m.pin;
    save();
    paintStream();
    paintPins();
    closeSheet();
  }

  /* ---------- شيت الخيارات ---------- */
  function openSheet(id) {
    var m = findMsg(id);
    if (!m) return;
    closeSheet();
    state.sheet = id;
    var el = document.createElement('div');
    el.className = 'jc-sheet';
    el.id = 'jc-sheet';
    el.innerHTML = '<div class="jc-sheet-card" role="dialog" aria-label="خيارات الرسالة">'
      + '<div class="jc-rxrow">' + RX.map(function (e) {
        return '<button type="button" data-sheet-rx="' + esc(e) + '">' + e + '</button>';
      }).join('') + '</div>'
      + '<button type="button" class="jc-sheet-btn" data-sheet-act="pin">' + (m.pin ? 'شيل التثبيت' : 'ثبّت الرسالة') + '</button>'
      + '<button type="button" class="jc-sheet-btn" data-sheet-act="reply">رد على الرسالة</button>'
      + '<button type="button" class="jc-sheet-btn" data-sheet-act="copy">انسخ الكلام</button>'
      + '<button type="button" class="jc-sheet-btn is-danger" data-sheet-act="del">حذف الرسالة</button>'
      + '<button type="button" class="jc-sheet-btn is-close" data-sheet-act="close">إلغاء</button>'
      + '</div>';
    el.addEventListener('click', function (ev) {
      if (ev.target === el) { closeSheet(); return; }
      var rx = ev.target.closest('[data-sheet-rx]');
      if (rx) { toggleRx(id, rx.getAttribute('data-sheet-rx')); closeSheet(); return; }
      var act = ev.target.closest('[data-sheet-act]');
      if (!act) return;
      var a = act.getAttribute('data-sheet-act');
      if (a === 'pin') { togglePin(id); return; }
      if (a === 'reply') {
        state.reply = id;
        closeSheet();
        paintComposer(true);
        var input = document.getElementById('jc-input');
        if (input) input.focus();
        return;
      }
      if (a === 'del') {
        if (act.getAttribute('data-armed') !== '1') {
          act.setAttribute('data-armed', '1');
          act.textContent = 'متأكد؟ اضغط تاني وهتتحذف';
          return;
        }
        deleteMsg(id);
        return;
      }
      if (a === 'copy') {
        var mm = findMsg(id);
        if (mm && navigator.clipboard) { navigator.clipboard.writeText(mm.text).catch(function () {}); }
        closeSheet();
        return;
      }
      closeSheet();
    });
    document.body.appendChild(el);
  }
  function closeSheet() {
    var el = document.getElementById('jc-sheet');
    if (el) el.parentNode.removeChild(el);
    state.sheet = null;
  }

  /* ---------- الأحداث ---------- */
  function bindHost() {
    if (!host || host.dataset.bound) return;
    host.dataset.bound = '1';

    host.addEventListener('click', function (ev) {
      var th = ev.target.closest('.jc-thr');
      if (th) {
        state.thread = th.getAttribute('data-thread');
        state.reply = null;
        state.typing = null;
        state.seen[state.thread] = nowMs();
        save();
        paintAll();
        scrollBottom();
        return;
      }
      var unpin = ev.target.closest('[data-unpin]');
      if (unpin) { togglePin(unpin.getAttribute('data-unpin')); return; }

      var rx = ev.target.closest('.jc-rx');
      if (rx) { toggleRx(rx.getAttribute('data-id'), rx.getAttribute('data-rx')); return; }

      var more = ev.target.closest('[data-more]');
      if (more) { openSheet(more.getAttribute('data-more')); return; }

      var mn = ev.target.closest('.jc-mn');
      if (mn) {
        var input = document.getElementById('jc-input');
        if (!input) return;
        var name = mn.getAttribute('data-mn');
        var pos = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
        var before = input.value.slice(0, pos);
        var after = input.value.slice(pos);
        var ins = (before && !/\s$/.test(before) ? ' ' : '') + '@' + name + ' ';
        input.value = before + ins + after;
        input.focus();
        try { input.setSelectionRange((before + ins).length, (before + ins).length); } catch (e) {}
        return;
      }

      if (ev.target.closest('#jc-send')) {
        var inp = document.getElementById('jc-input');
        if (inp) { send(inp.value); inp.value = ''; }
        return;
      }

      if (ev.target.closest('[data-cancelreply]')) {
        state.reply = null;
        paintComposer(true);
      }
    });

    host.addEventListener('keydown', function (ev) {
      if (ev.target && ev.target.id === 'jc-input' && ev.key === 'Enter') {
        ev.preventDefault();
        var v = ev.target.value;
        ev.target.value = '';
        send(v);
      }
    });

    /* ضغط مطوّل على الرسالة = خيارات */
    var pressTimer = null, pressId = null;
    host.addEventListener('pointerdown', function (ev) {
      var msg = ev.target.closest('.jc-msg');
      if (!msg) return;
      pressId = msg.getAttribute('data-id');
      clearTimeout(pressTimer);
      pressTimer = setTimeout(function () { openSheet(pressId); }, 520);
    });
    ['pointerup', 'pointercancel', 'pointermove', 'scroll'].forEach(function (evt) {
      host.addEventListener(evt, function () { clearTimeout(pressTimer); }, true);
    });
    host.addEventListener('contextmenu', function (ev) {
      var msg = ev.target.closest('.jc-msg');
      if (!msg) return;
      ev.preventDefault();
      openSheet(msg.getAttribute('data-id'));
    });
  }

  function skeleton() {
    host.innerHTML = '<div class="jc">'
      + '<div id="jc-head"></div>'
      + '<div class="jc-threads" id="jc-threads"></div>'
      + '<div id="jc-pins"></div>'
      + '<div class="jc-stream" id="jc-stream"></div>'
      + '<div class="jc-typing" id="jc-typing"></div>'
      + '<div class="jc-composer" id="jc-composer"></div>'
      + '<p class="jc-note">الردود بتيجي من موديل حقيقي على السيرفر (Groq). لو الموديل مش متاح، بيرد محليًا ويظهر على الرسالة «رد محلي». كل حاجة هنا بتتحفظ على جهازك.</p>'
      + '</div>';
  }

  /* ---------- دمج التاب في التطبيق ---------- */
  function injectTab() {
    var tabs = document.getElementById('jv-tabs');
    if (!tabs) return;
    if (tabs.querySelector('.jv-tab[data-tab="chat"]')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'jv-tab';
    btn.setAttribute('data-tab', 'chat');
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.textContent = 'الشات';
    var kids = tabs.children;
    if (kids.length > 1) tabs.insertBefore(btn, kids[1]); else tabs.appendChild(btn);
    markTab();
  }
  function markTab() {
    var on = document.body.classList.contains('is-chat');
    var tabs = document.getElementById('jv-tabs');
    if (!tabs) return;
    var all = tabs.querySelectorAll('.jv-tab');
    for (var i = 0; i < all.length; i++) {
      var isChat = all[i].getAttribute('data-tab') === 'chat';
      if (isChat) {
        all[i].classList.toggle('is-on', on);
        all[i].setAttribute('aria-selected', on ? 'true' : 'false');
      } else if (on) {
        all[i].classList.remove('is-on');
        all[i].setAttribute('aria-selected', 'false');
      }
    }
  }

  var HIDE = ['.jv-room-wrap', '.jv-feed', '.jv-cards-head', '.jv-cards', '#jv-office', '#jv-live', '#jv-pixel', '#jv-admin'];

  function show(on) {
    document.body.classList.toggle('is-chat', !!on);
    if (host) host.hidden = !on;
    HIDE.forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      if (on) {
        el.dataset.jcHidden = el.hidden ? '1' : '0';
        el.hidden = true;
      } else if (el.dataset.jcHidden != null) {
        el.hidden = el.dataset.jcHidden === '1';
        delete el.dataset.jcHidden;
      }
    });
    markTab();
    if (on) {
      paintAll();
      scrollBottom();
      try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
      try { history.replaceState(null, '', '#chat'); } catch (e) {}
    }
  }

  function bindTabs() {
    var tabs = document.getElementById('jv-tabs');
    if (!tabs) return;
    tabs.addEventListener('click', function (ev) {
      var b = ev.target.closest('.jv-tab');
      if (!b) return;
      if (b.getAttribute('data-tab') === 'chat') {
        ev.stopPropagation();
        ev.preventDefault();
        show(true);
        return;
      }
      if (document.body.classList.contains('is-chat')) show(false);
    }, true);
  }

  function adminCard() {
    if (document.getElementById('jv-admin')) return;
    var live = document.getElementById('jv-live');
    if (!live || !live.parentNode) return;
    var el = document.createElement('section');
    el.id = 'jv-admin';
    el.className = 'jv-admin';
    el.innerHTML = '<div class="ja-glow" aria-hidden="true"></div>'
      + '<svg class="ja-crown" viewBox="0 0 48 44" aria-hidden="true">'
      + '<path d="M6 33 L6 13 L17 23 L24 7 L31 23 L42 13 L42 33 Z" fill="url(#jaGrad)"/>'
      + '<rect x="5" y="33" width="38" height="6" rx="2" fill="url(#jaGrad)"/>'
      + '<circle cx="6" cy="11" r="2.4" fill="currentColor" opacity=".85"/>'
      + '<circle cx="24" cy="5" r="2.8" fill="currentColor" opacity=".85"/>'
      + '<circle cx="42" cy="11" r="2.4" fill="currentColor" opacity=".85"/>'
      + '<defs><linearGradient id="jaGrad" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0" stop-color="var(--gold-hi)"/><stop offset=".6" stop-color="var(--gold)"/>'
      + '<stop offset="1" stop-color="var(--gold-dim)"/></linearGradient></defs></svg>'
      + '<div class="ja-txt">'
      + '<div class="ja-top"><h2 class="ja-name">جوكر</h2><span class="ja-badge">أدمن</span></div>'
      + '<p class="ja-title">المالك والمدير العام — كل حاجة هنا بتمشي بأمرك</p>'
      + '</div>'
      + '<div class="ja-meta"><span>شركة جوكر</span><i></i><span>' + MEMBERS.length + ' أعضاء</span><i></i><span>الأدمن الوحيد</span></div>';
    live.parentNode.insertBefore(el, live);
  }

  function boot() {
    host = document.getElementById('jv-chat');
    if (!host) return;
    load();
    skeleton();
    bindHost();
    injectTab();
    bindTabs();
    adminCard();
    paintAll();
    host.hidden = !document.body.classList.contains('is-chat');

    var tabs = document.getElementById('jv-tabs');
    if (tabs) {
      new MutationObserver(function () { injectTab(); }).observe(tabs, { childList: true });
    }
    if ((location.hash || '') === '#chat') show(true);

    try {
      syncPull();
      setInterval(syncPull, SYNC_MS);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) syncPull(); });
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.JVChat = {
    show: show,
    open: function () { show(true); },
    presence: function () { paintHead(); },
    state: state
  };
})();
