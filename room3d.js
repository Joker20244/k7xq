/* =========================================================
   شركة جوكر — أوضة 3D حقيقية بـ Three.js
   ---------------------------------------------------------
   مقاسات المشهد من DESIGN_SPEC (بند 9) وحركة المشهد من
   MOTION_SPEC (بند 7): المشهد ثابت تماماً بعد التحميل،
   مفيش دوران ولا نبض ولا حركة مستمرة. بنرسم بس لما
   البيانات تتغير أو الشاشة تتغير حجمها، فمفيش أي تكلفة
   على المعالج وهو ساكت.

   v22: الكاميرا بتتحسب بالقياس على زوايا الغرفة (مش تقدير)،
   وشرائح الأسماء بتتفادى بعضها بمسار تفريز ثابت فمفيش
   أي تداخل بين الأسماء من 1 لـ 12 وكيل.
   ========================================================= */
window.JV3D = (function () {
  var COLORS = { working: 0xe6bd63, ready: 0x9aa3ad, done: 0x49d98a };

  var renderer, scene, camera, host, canvas, group;
  var deskLayer;
  var enabled = false;
  var lastKey = '';
  var lastL = null;
  var dbg = {};

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  /* ---------- المشهد الثابت ---------- */
  function buildStatic() {
    var g = new THREE.Group();

    /* الإضاءة: بند 9 */
    g.add(new THREE.AmbientLight(0xffffff, 0.85));
    var d = new THREE.DirectionalLight(0xfff2d0, 1.4);
    d.position.set(4, 8, 5);
    g.add(d);

    var floorMat = new THREE.MeshLambertMaterial({ color: 0x16264a });
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 12.0), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    g.add(floor);

    var grid = new THREE.GridHelper(14.0, 14, 0x31456f, 0x22345c);
    grid.position.y = 0.006;
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    g.add(grid);

    /* الجدار + التاج */
    var wall = new THREE.Mesh(
      new THREE.BoxGeometry(13.0, 1.5, 0.15),
      new THREE.MeshLambertMaterial({ color: 0x121f3d })
    );
    wall.position.set(0, 0.75, -5.2);
    g.add(wall);

    var goldMat = new THREE.MeshLambertMaterial({ color: 0xe3b95c, emissive: 0x2a1f05 });
    var crown = new THREE.Group();
    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), goldMat);
    band.position.y = 0.1;
    crown.add(band);
    for (var k = 0; k < 5; k++) {
      var spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 4), goldMat);
      var aa = (Math.PI * 2 * k) / 5;
      spike.position.set(Math.cos(aa) * 0.26, 0.36, Math.sin(aa) * 0.26);
      crown.add(spike);
    }
    crown.position.set(0, 1.62, -5.1);
    g.add(crown);

    /* نبتتان عند الزوايا */
    [[-6.4, 4.6], [6.4, 4.6]].forEach(function (p) {
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 10), goldMat);
      pot.position.set(p[0], 0.15, p[1]);
      g.add(pot);
      for (var i = 0; i < 3; i++) {
        var leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 4), goldMat);
        leaf.position.set(p[0] + (i - 1) * 0.11, 0.5, p[1] + (i - 1) * 0.05);
        leaf.rotation.z = (i - 1) * 0.25;
        g.add(leaf);
      }
    });

    deskLayer = new THREE.Group();
    g.add(deskLayer);
    return g;
  }

  /* ---------- توزيع المكاتب ---------- */
  function layout(n) {
    n = Math.max(1, n);
    var cols = n <= 4 ? n : (n <= 8 ? 4 : 4);
    var rows = Math.ceil(n / cols);
    var gapX = 3.3, gapZ = 5.0;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / cols);
      var c = i % cols;
      var x = (c - (cols - 1) / 2) * gapX;
      var z = (r - (rows - 1) / 2) * gapZ;
      pts.push([x, z, r === rows - 1]);
    }
    return {
      pts: pts,
      cols: cols,
      rows: rows,
      width: (cols - 1) * gapX + 2.6,
      depth: (rows - 1) * gapZ + 0.9
    };
  }

  function buildDesks(list) {
    while (deskLayer.children.length) deskLayer.remove(deskLayer.children[0]);

    var L = layout(list.length);
    var bodyMat = new THREE.MeshLambertMaterial({ color: 0x1b2a4e });
    var topMat = new THREE.MeshLambertMaterial({ color: 0x2a3d68 });
    var screenMat = new THREE.MeshLambertMaterial({ color: 0x0d1730 });
    var goldMat = new THREE.MeshLambertMaterial({ color: 0xe3b95c });
    var chairMat = new THREE.MeshLambertMaterial({ color: 0x22345c });

    L.pts.forEach(function (p, i) {
      var a = list[i] || {};
      var desk = new THREE.Group();
      desk.position.set(p[0], 0, p[1]);

      var body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.44, 0.9), bodyMat);
      body.position.y = 0.22;
      desk.add(body);

      var top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.9), topMat);
      top.position.y = 0.78;
      desk.add(top);

      var frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.53, 0.06), goldMat);
      frame.position.set(0, 1.12, -0.2);
      desk.add(frame);
      var screen = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.47, 0.04), screenMat);
      screen.position.set(0, 1.12, -0.16);
      desk.add(screen);

      var dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.07, 10),
        new THREE.MeshBasicMaterial({ color: COLORS[a.state] || COLORS.ready })
      );
      dot.position.set(0, 1.12, -0.12);
      desk.add(dot);

      if (p[2]) {
        var back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.12), chairMat);
        back.position.set(0, 0.5, 1.05);
        desk.add(back);
        var seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.7), chairMat);
        seat.position.set(0, 0.32, 0.95);
        desk.add(seat);
      }

      deskLayer.add(desk);
    });

    return L;
  }

  /* ---------- ضبط الكاميرا بالقياس على زوايا الغرفة ---------- */
  function size(L) {
    if (!host || !renderer || !L) return false;
    var rw = host.clientWidth, rh = host.clientHeight;
    if (!rw || !rh) return false;

    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(rw, rh, true);
    if (canvas) { canvas.style.width = '100%'; canvas.style.height = '100%'; }

    var hw = L.width / 2 + 0.15;
    var hd = L.depth / 2 + 0.15;

    camera.left = -1; camera.right = 1; camera.top = 1; camera.bottom = -1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    var corners = [];
    [-hw, hw].forEach(function (x) {
      [-hd, hd].forEach(function (z) { corners.push([x, 0, z], [x, 1.5, z]); });
    });

    var minX = 9e9, maxX = -9e9, minY = 9e9, maxY = -9e9;
    var v = new THREE.Vector3();
    corners.forEach(function (c) {
      v.set(c[0], c[1], c[2]).project(camera);
      if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
    });

    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var projW = (maxX - minX) || 1, projH = (maxY - minY) || 1;

    var reserve = Math.min(64, Math.round(rh * 0.26));
    var hScene = Math.max(60, rh - reserve);

    var s = Math.min((rw * 0.96) / projW, (hScene * 0.96) / projH);
    var vW = rw / s, vH = rh / s;

    var dx = 0;
    var dy = -(reserve / rh);

    camera.left = -vW / 2 + (cx - dx) * vW / 2;
    camera.right = vW / 2 + (cx - dx) * vW / 2;
    camera.top = vH / 2 + (cy - dy) * vH / 2;
    camera.bottom = -vH / 2 + (cy - dy) * vH / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    dbg.size = { w: rw, h: rh, dpr: dpr, s: +s.toFixed(2), vW: +vW.toFixed(2), vH: +vH.toFixed(2), reserve: reserve };
    return true;
  }

  function init(el) {
    if (enabled || !hasWebGL()) return false;
    host = el;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch (e) { return false; }
    renderer.domElement.className = 'jv-canvas';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);
    canvas = renderer.domElement;

    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 120);
    camera.position.set(7, 7, 7);
    camera.lookAt(0, 0.5, 0);
    camera.updateMatrixWorld();

    group = buildStatic();
    scene.add(group);

    enabled = true;
    dbg.engine = 'three';
    window.addEventListener('resize', function () {
      if (lastL && size(lastL)) { draw(); placeChips(); }
    });
    return true;
  }

  function draw() {
    if (!enabled || !renderer) return;
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  function drewSomething() {
    try {
      var gl = renderer.getContext();
      var W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      var pts = [[0.5, 0.5], [0.5, 0.62], [0.35, 0.55], [0.65, 0.55], [0.5, 0.75]];
      var px = new Uint8Array(4);
      for (var i = 0; i < pts.length; i++) {
        gl.readPixels(Math.floor(W * pts[i][0]), Math.floor(H * pts[i][1]), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[3] > 0) return true;
      }
      return false;
    } catch (e) { return false; }
  }

  /* ---------- شرائح الأسماء: إسقاط + تفريز ---------- */
  function placeChips() {
    var room = host;
    if (!room || !camera || !lastL) return;
    var rw = room.clientWidth, rh = room.clientHeight;
    if (!rw || !rh) return;

    var chips = [].slice.call(room.querySelectorAll('.jv-agent'));
    if (!chips.length) return;

    var cols = lastL.cols || chips.length, rows = lastL.rows || 1;
    var items = chips.map(function (b, i) {
      var p = lastL.pts[i] || [0, 0];
      var v = new THREE.Vector3(p[0], 1.42, p[1]).project(camera);
      return {
        el: b,
        tx: (v.x + 1) / 2 * rw,
        ty: (1 - v.y) / 2 * rh,
        w: b.offsetWidth || 62,
        h: b.offsetHeight || 52,
        row: Math.floor(i / cols)
      };
    });

    /* صفوف: كل صف شريط أفقي مستقل */
    var bands = [];
    for (var r = 0; r < rows; r++) {
      var band = items.filter(function (it) { return it.row === r; });
      if (!band.length) continue;
      band.sort(function (a, b) { return a.tx - b.tx; });
      var sum = 0, maxH = 0;
      band.forEach(function (it) { sum += it.ty; if (it.h > maxH) maxH = it.h; });
      bands.push({ items: band, ty: sum / band.length, h: maxH });
    }
    if (!bands.length) return;
    bands.sort(function (a, b) { return a.ty - b.ty; });

    /* توزيع رأسي: كل شريط على بعد كفاية من اللي جنبه */
    var GAPV = 6;
    for (var i = 0; i < bands.length; i++) {
      if (i === 0) {
        if (bands[0].ty < bands[0].h + 2) bands[0].ty = bands[0].h + 2;
      } else {
        var need = bands[i - 1].ty + (bands[i - 1].h + bands[i].h) / 2 + GAPV;
        if (bands[i].ty < need) bands[i].ty = need;
      }
    }
    var last = bands[bands.length - 1];
    var over = last.ty - (rh - 2);
    if (over > 0) {
      bands.forEach(function (b) { b.ty -= over; });
      if (bands[0].ty - bands[0].h < 0) {
        var up = bands[0].h - bands[0].ty;
        bands.forEach(function (b) { b.ty += up; });
      }
    }

    /* توزيع أفقي: كل شريط مفرّز على عرض الغرفة، ومرتّب زي المكاتب */
    bands.forEach(function (b) {
      var sumW = 0, lo = 9e9, hi = -9e9;
      b.items.forEach(function (it) {
        sumW += it.w;
        if (it.tx < lo) lo = it.tx;
        if (it.tx > hi) hi = it.tx;
      });
      var avail = Math.max(hi - lo + 90, sumW + 2 * (b.items.length - 1));
      avail = Math.min(avail, rw - 4);
      var gap = b.items.length > 1 ? Math.max(2, (avail - sumW) / (b.items.length - 1)) : 0;
      if (gap > 26) gap = 26;
      var total = sumW + gap * (b.items.length - 1);
      var x = Math.max(2, Math.min(rw - 2 - total, (lo + hi) / 2 - total / 2));
      b.items.forEach(function (it) {
        it.x = x + it.w / 2;
        x += it.w + gap;
        it.y = b.ty;
      });
    });

    items.forEach(function (it) {
      it.el.style.left = (it.x / rw * 100).toFixed(2) + '%';
      it.el.style.top = (it.y / rh * 100).toFixed(2) + '%';
    });

    var bad = 0;
    for (var a = 0; a < items.length; a++) {
      for (var c = a + 1; c < items.length; c++) {
        var A = items[a], B = items[c];
        if (Math.abs(A.x - B.x) < (A.w + B.w) / 2 - 1 &&
            Math.abs((A.y - A.h / 2) - (B.y - B.h / 2)) < (A.h + B.h) / 2 - 1) bad++;
      }
    }
    dbg.chips = items.length;
    dbg.overlaps = bad;
    dbg.bands = bands.length;
    dbg.rects = items.map(function (it) {
      return [Math.round(it.x - it.w / 2), Math.round(it.y - it.h), it.w, it.h];
    });
  }

  function sync() {
    var room = document.getElementById('jv-room');
    if (!room) return;
    if (!enabled && !init(room)) return;
    if (canvas && canvas.parentNode !== room) room.insertBefore(canvas, room.firstChild);

    var svg = room.querySelector('.jv-svg');
    var chips = [].slice.call(room.querySelectorAll('.jv-agent'));
    var list = chips.map(function (b) {
      var d = b.querySelector('.jv-disc');
      return { id: b.getAttribute('data-id'), state: (d && d.getAttribute('data-state')) || 'ready' };
    });
    if (!list.length) return;

    var key = list.map(function (a) { return a.id + ':' + a.state; }).join(',');
    var changed = key !== lastKey;

    if (changed || !lastL || lastL.pts.length !== list.length) {
      lastL = buildDesks(list);
      lastKey = key;
    }

    if (!size(lastL)) return;      /* الغرفة مخفية: بنستنى لحد ما تظهر */
    draw();
    placeChips();

    if (svg && !svg.dataset.hidden3d) {
      var drew = false;
      try { drew = renderer.info.render.calls > 0 && renderer.info.render.triangles > 0; } catch (e) {}
      if (!drew) drew = drewSomething();
      if (drew) { svg.style.display = 'none'; svg.dataset.hidden3d = '1'; }
      else {
        enabled = false;
        if (canvas) canvas.style.display = 'none';
        svg.style.display = '';
        dbg.engine = 'svg';
      }
    }
  }

  window.__jvdbg = dbg;

  return {
    init: init,
    sync: sync,
    isOn: function () { return enabled; }
  };
})();
