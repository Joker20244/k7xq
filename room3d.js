/* =========================================================
   شركة جوكر — أوضة 3D حقيقية بـ Three.js
   خفيفة على الموبايل: مفيش ظلال، عدد مضلعات قليل،
   سقف لـ devicePixelRatio، وتتوقف لما التاب يختفي.
   ========================================================= */
window.JV3D = (function () {
  var COLORS = { working: 0xe6bd63, ready: 0x9aa3ad, done: 0x49d98a };
  var renderer, scene, camera, host, canvas;
  var nodes = {};       // id -> {group, body, ring, dim}
  var order = [];
  var raf = null;
  var t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  var frames = 0, acc = 0, fps = 0;
  var enabled = false;

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function size() {
    if (!host || !renderer) return;
    var w = host.clientWidth || 320;
    var h = host.clientHeight || 240;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    var aspect = w / h;
    var grow = Math.max(0, (order.length || 8) - 8);
    var vH = 11.0 + grow * 0.75, vW = vH * aspect;
    camera.left = -vW / 2; camera.right = vW / 2;
    camera.top = vH / 2; camera.bottom = -vH / 2;
    camera.updateProjectionMatrix();
  }

  function init(el) {
    if (enabled || !hasWebGL()) return false;
    host = el;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
    } catch (e) { return false; }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.className = 'jv-canvas';
    el.appendChild(renderer.domElement);
    canvas = renderer.domElement;

    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 100);
    camera.position.set(11, 10.5, 11);
    camera.lookAt(0, 0.2, 0);

    scene.add(new THREE.AmbientLight(0x5a6478, 0.55));
    var warm = new THREE.PointLight(0xffd28a, 26, 16, 2);
    warm.position.set(0, 4.6, 0);
    scene.add(warm);
    var cool = new THREE.DirectionalLight(0x8fb6ff, 0.75);
    cool.position.set(-8, 7, -7);
    scene.add(cool);
    var key = new THREE.DirectionalLight(0xfff0d0, 0.5);
    key.position.set(6, 12, 4);
    scene.add(key);

    // الأرضية
    var floor = new THREE.Mesh(
      new THREE.BoxGeometry(13, 0.5, 10),
      new THREE.MeshLambertMaterial({ color: 0x141a22 })
    );
    floor.position.y = -0.25;
    scene.add(floor);

    var grid = new THREE.GridHelper(13, 13, 0x2b3441, 0x1d2530);
    grid.position.y = 0.011;
    grid.material.transparent = true;
    grid.material.opacity = 0.7;
    scene.add(grid);

    // منصة المدير في النص
    var plat = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.75, 0.34, 24),
      new THREE.MeshLambertMaterial({ color: 0x232b35 })
    );
    plat.position.set(0, 0.17, 0);
    scene.add(plat);

    var goldMat = new THREE.MeshLambertMaterial({ color: 0xe3b95c, emissive: 0x4a3406 });
    addShadow(scene, 4.4, 4.4, 0.014).position.set(0, 0.014, 0);
    var crown = new THREE.Group();
    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.26, 14), goldMat);
    band.position.y = 0.13;
    crown.add(band);
    for (var k = 0; k < 5; k++) {
      var spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 4), goldMat);
      var aa = (Math.PI * 2 * k) / 5;
      spike.position.set(Math.cos(aa) * 0.34, 0.46, Math.sin(aa) * 0.34);
      crown.add(spike);
    }
    crown.position.set(0, 1.75, 0);
    scene.add(crown);
    nodes.__crown = crown;

    enabled = true;
    size();
    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    start();
    return true;
  }

  var shadowTex = null;
  function getShadowTex() {
    if (shadowTex) return shadowTex;
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)');
    grd.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
    return shadowTex;
  }

  function addShadow(parent, w, d, y) {
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false, opacity: 0.9 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, y || 0.012, 0);
    parent.add(m);
    return m;
  }

  function makeAgent(a, i, total) {
    var g = new THREE.Group();
    var ang = (Math.PI * 2 * i) / total - Math.PI / 2;
    var grow = Math.max(0, total - 8);
    var rx = 5.0 + grow * 0.46;
    var rz = 3.6 + grow * 0.34;
    /* كسر التزاحم: الصفوف الفردية تطلع شوية لبرّه في العمق */
    var stagger = (i % 2 === 0) ? 1 : 1.1;
    g.position.set(Math.cos(ang) * rx * stagger, 0, Math.sin(ang) * rz * stagger);
    g.rotation.y = -ang;

    var sideMat = new THREE.MeshLambertMaterial({ color: 0x232b35 });
    var topMat = new THREE.MeshLambertMaterial({ color: 0x3c4655 });
    addShadow(g, 2.5, 1.9, 0.012);
    var desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.14, 0.85),
      [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
    );
    desk.position.set(0, 0.72, 0);
    g.add(desk);

    var legMat = new THREE.MeshLambertMaterial({ color: 0x0b0e12 });
    [-0.68, 0.68].forEach(function (x) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), legMat);
      leg.position.set(x, 0.36, 0);
      g.add(leg);
    });

    var body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.4, 0.7, 10),
      new THREE.MeshLambertMaterial({ color: COLORS[a.state] || COLORS.ready })
    );
    body.position.set(0, 1.15, 0.02);
    g.add(body);

    var head = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0x1b2028 })
    );
    head.position.set(0, 1.6, 0.02);
    g.add(head);

    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.055, 6, 22),
      new THREE.MeshBasicMaterial({ color: COLORS[a.state] || COLORS.ready, transparent: true, opacity: 0.95 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.02, 0.02);
    g.add(ring);

    scene.add(g);
    return { group: g, body: body, ring: ring, head: head, id: a.id, phase: i * 0.9 };
  }

  function update(list, tab, selected) {
    if (!enabled) return null;
    var ids = list.map(function (a) { return a.id; }).join(',');
    if (ids !== order.join(',')) {
      Object.keys(nodes).forEach(function (k) {
        if (k !== '__crown' && nodes[k]) { scene.remove(nodes[k].group); }
      });
      nodes = { __crown: nodes.__crown };
      order = [];
      list.forEach(function (a, i) {
        nodes[a.id] = makeAgent(a, i, list.length);
        order.push(a.id);
      });
    }

    var out = [];
    list.forEach(function (a) {
      var n = nodes[a.id];
      if (!n) return;
      var c = COLORS[a.state] || COLORS.ready;
      n.body.material.color.setHex(c);
      if (n.body.material.emissive) { n.body.material.emissive.setHex(a.state === 'working' ? 0x3a2a06 : 0x000000); }
      n.ring.material.color.setHex(c);
      var dimmed = (a.dimmed !== undefined) ? a.dimmed : (tab !== 'overview' && a.team !== tab);
      n.body.material.opacity = dimmed ? 0.32 : 1;
      n.body.material.transparent = dimmed;
      n.ring.material.opacity = dimmed ? 0.2 : 0.95;
      n.sel = (a.sel !== undefined) ? a.sel : (selected === a.id);
      n.working = (a.state === 'working');

      var v = n.group.position.clone();
      v.y += 1.75;
      v.project(camera);
      var lx = (v.x + 1) / 2 * 100;
      var ly = (1 - v.y) / 2 * 100;
      out.push({ id: a.id, left: Math.max(9, Math.min(91, lx)), top: Math.max(10, Math.min(92, ly)) });
    });
    return out;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    var t = (now - t0) / 1000;
    order.forEach(function (id) {
      var n = nodes[id];
      if (!n) return;
      var bob = Math.sin(t * (n.working ? 2.6 : 1.1) + n.phase) * (n.working ? 0.075 : 0.02);
      n.body.position.y = 1.15 + bob;
      n.head.position.y = 1.6 + bob;
      var pulse = n.working ? 1 + Math.sin(t * 3.2 + n.phase) * 0.11 : 1;
      var sel = n.sel ? 1.22 : 1;
      n.ring.scale.setScalar(pulse * sel);
      n.ring.rotation.z = t * 0.6;
    });
    if (nodes.__crown) {
      nodes.__crown.rotation.y = t * 0.5;
      nodes.__crown.position.y = 1.75 + Math.sin(t * 1.4) * 0.04;
    }
    renderer.render(scene, camera);

    acc += 16.7;
    frames++;
    if (frames % 30 === 0) { window.__jvFrames = frames; window.__jvFps = fps; }
  }

  function start() {
    if (!enabled || raf) return;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = null; }
  }

  /* ت sync: تتنادى بعد كل رسم للأوضة من app.js */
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
    if (svg && !svg.dataset.hidden3d) {
      /* منخفيش الرسمة غير لما نتأكد إن الـ 3D بيرسم فعلاً */
      setTimeout(function () {
        if (frameDrawn()) { svg.style.display = 'none'; svg.dataset.hidden3d = '1'; }
        else { stop(); enabled = false; if (canvas) canvas.style.display = 'none'; svg.style.display = ''; }
      }, 700);
    }
    var chips = [].slice.call(room.querySelectorAll('.jv-agent'));
    if (!chips.length) return;
    var list = chips.map(function (b) {
      var d = b.querySelector('.jv-disc');
      return {
        id: b.getAttribute('data-id'),
        state: (d && d.getAttribute('data-state')) || 'ready',
        dimmed: b.classList.contains('is-dim'),
        sel: b.classList.contains('is-sel')
      };
    });
    var pos = update(list, 'overview', null);
    if (!pos) return;
    var byId = {};
    pos.forEach(function (p) { byId[p.id] = p; });
    chips.forEach(function (b) {
      var p = byId[b.getAttribute('data-id')];
      if (!p) return;
      b.style.left = p.left + '%';
      b.style.top = p.top + '%';
    });
  }

  return { init: init, sync: sync, update: update, resize: size, isOn: function () { return enabled; }, stop: stop, start: start };
})();
