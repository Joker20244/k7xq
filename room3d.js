/* =========================================================
   شركة جوكر — أوضة 3D حقيقية بـ Three.js
   ---------------------------------------------------------
   مقاسات المشهد من DESIGN_SPEC (بند 9) وحركة المشهد من
   MOTION_SPEC (بند 7): المشهد ثابت تماماً بعد التحميل،
   مفيش دوران ولا نبض ولا حركة مستمرة. بنرسم بس لما
   البيانات تتغير أو الشاشة تتغير حجمها، فمفيش أي تكلفة
   على المعالج وهو ساكت.
   ========================================================= */
window.JV3D = (function () {
  var COLORS = { working: 0xe6bd63, ready: 0x9aa3ad, done: 0x49d98a };

  var renderer, scene, camera, host, canvas, group;
  var deskLayer, agentLayer;
  var enabled = false;
  var lastKey = '';
  var builtFor = 0;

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

    /* الأرضية معيّن + شبكة */
    var floorMat = new THREE.MeshLambertMaterial({ color: 0x16264a });
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 4.4), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    g.add(floor);

    var grid = new THREE.GridHelper(10.0, 10, 0x31456f, 0x22345c);
    grid.position.y = 0.006;
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    g.add(grid);

    /* الجدار + التاج */
    var wall = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 1.5, 0.15),
      new THREE.MeshLambertMaterial({ color: 0x121f3d })
    );
    wall.position.set(0, 0.75, -2.3);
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
    crown.position.set(0, 1.62, -2.22);
    g.add(crown);

    /* نبتتان عند الزوايا */
    [[-4.6, 1.9], [4.6, 1.9]].forEach(function (p) {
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
    agentLayer = new THREE.Group();
    g.add(deskLayer);
    g.add(agentLayer);
    return g;
  }

  function layout(n) {
    var cols = Math.min(4, Math.max(1, n));
    var rows = Math.ceil(n / cols);
    var gapX = 3.0, gapZ = 1.95;
    var width = cols * gapX, depth = rows * gapZ;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / cols);
      var c = i % cols;
      var x = (c - (cols - 1) / 2) * gapX;
      var z = (r - (rows - 1) / 2) * gapZ;
      pts.push([x, z, r === rows - 1]);
    }
    return { pts: pts, width: Math.max(10.0, width + 2.4), depth: Math.max(4.4, depth + 1.6) };
  }

  function buildDesks(list) {
    while (deskLayer.children.length) deskLayer.remove(deskLayer.children[0]);
    while (agentLayer.children.length) agentLayer.remove(agentLayer.children[0]);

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

    builtFor = list.length;
    return L;
  }

  function size(L) {
    if (!host || !renderer) return;
    var w = host.clientWidth || 320;
    var h = host.clientHeight || 220;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    var aspect = w / h;
    var fitW = Math.max(L.width, L.depth * 1.9);
    var vH = Math.max(7.5, fitW / Math.max(aspect, 0.4) * 0.42);
    var vW = vH * aspect;
    camera.left = -vW / 2; camera.right = vW / 2;
    camera.top = vH / 2; camera.bottom = -vH / 2;
    camera.updateProjectionMatrix();
  }

  function init(el) {
    if (enabled || !hasWebGL()) return false;
    host = el;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch (e) { return false; }
    renderer.domElement.className = 'jv-canvas';
    el.appendChild(renderer.domElement);
    canvas = renderer.domElement;

    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 100);
    camera.position.set(7, 7, 7);
    camera.lookAt(0, 0.5, 0);

    group = buildStatic();
    scene.add(group);

    enabled = true;
    window.addEventListener('resize', function () { if (lastL) { size(lastL); draw(); } });
    return true;
  }

  var lastL = null;

  function draw() {
    if (enabled && renderer) renderer.render(scene, camera);
  }

  function frameDrawn() {
    try {
      var gl = renderer.getContext();
      var px = new Uint8Array(4);
      gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px[3] > 0;
    } catch (e) { return false; }
  }

  function sync() {
    var room = document.getElementById('jv-room');
    if (!room) return;
    if (!enabled && !init(room)) return;
    if (canvas && canvas.parentNode !== room) { room.insertBefore(canvas, room.firstChild); }

    var svg = room.querySelector('.jv-svg');
    var chips = [].slice.call(room.querySelectorAll('.jv-agent'));
    var list = chips.map(function (b) {
      var d = b.querySelector('.jv-disc');
      return { id: b.getAttribute('data-id'), state: (d && d.getAttribute('data-state')) || 'ready' };
    });

    var key = list.map(function (a) { return a.id + ':' + a.state; }).join(',');
    if (key !== lastKey || builtFor !== list.length) {
      lastL = buildDesks(list);
      size(lastL);
      lastKey = key;
      draw();
      if (svg && !svg.dataset.hidden3d) {
        /* منخفيش الرسمة غير لما نتأكد إن الـ 3D بيرسم فعلاً */
        setTimeout(function () {
          if (frameDrawn()) { svg.style.display = 'none'; svg.dataset.hidden3d = '1'; }
          else {
            enabled = false;
            if (canvas) canvas.style.display = 'none';
            svg.style.display = '';
          }
        }, 500);
      }
    }

    /* شرائح الأسماء تتوضع من إسقاط الكاميرا */
    var out = [];
    lastL.pts.forEach(function (p, i) {
      var v = new THREE.Vector3(p[0], 1.55, p[1]);
      v.project(camera);
      out.push({ id: list[i] && list[i].id, left: Math.max(8, Math.min(92, (v.x + 1) / 2 * 100)), top: Math.max(6, Math.min(94, (1 - v.y) / 2 * 100)) });
    });
    var byId = {};
    out.forEach(function (o) { if (o.id) byId[o.id] = o; });
    chips.forEach(function (b) {
      var o = byId[b.getAttribute('data-id')];
      if (!o) return;
      b.style.left = o.left + '%';
      b.style.top = o.top + '%';
    });
  }

  return {
    init: init,
    sync: sync,
    isOn: function () { return enabled; }
  };
})();
