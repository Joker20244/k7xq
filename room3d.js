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

    g.add(new THREE.AmbientLight(0xffffff, 0.85));
    var d = new THREE.DirectionalLight(0xfff2d0, 1.5);
    d.position.set(4, 8, 5);
    g.add(d);
    var rim = new THREE.DirectionalLight(0xe6bd63, 0.85);
    rim.position.set(-5, 3.5, -6);
    g.add(rim);

    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(13.0, 13.0),
      new THREE.MeshLambertMaterial({ color: 0x171310 })
    );
    floor.rotation.x = -Math.PI / 2;
    g.add(floor);

    var grid = new THREE.GridHelper(13.0, 13, 0x8a6a26, 0x4a3a1c);
    grid.position.y = 0.006;
    grid.material.transparent = true;
    grid.material.opacity = 0.95;
    g.add(grid);

    var goldMat = new THREE.MeshLambertMaterial({ color: 0xe3b95c, emissive: 0x2a1f05 });
    var brightGold = new THREE.MeshBasicMaterial({ color: 0xf7dfa2 });

    var base = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 0.52, 30), new THREE.MeshLambertMaterial({ color: 0x6b5220 }));
    base.position.y = 0.26;
    g.add(base);
    var deck = new THREE.Mesh(new THREE.CylinderGeometry(2.06, 2.06, 0.06, 30), new THREE.MeshLambertMaterial({ color: 0x232833 }));
    deck.position.y = 0.55;
    g.add(deck);
    var wallTrim = new THREE.Mesh(new THREE.CylinderGeometry(2.13, 2.13, 0.06, 30), brightGold);
    wallTrim.position.y = 0.52;
    g.add(wallTrim);
    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.05, 8, 44), brightGold);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.58;
    g.add(ring2);
    var inner = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.02, 26), new THREE.MeshBasicMaterial({ color: 0x2b2618 }));
    inner.position.y = 0.59;
    g.add(inner);

    var crown = new THREE.Group();
    var band = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.3, 14), brightGold);
    band.position.y = 0.15;
    crown.add(band);
    for (var k = 0; k < 5; k++) {
      var spike = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.5, 4), brightGold);
      var aa = (Math.PI * 2 * k) / 5;
      spike.position.set(Math.cos(aa) * 0.34, 0.47, Math.sin(aa) * 0.34);
      crown.add(spike);
    }
    var glow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff3c9 }));
    glow.position.y = 0.0;
    crown.add(glow);
    crown.position.set(0, 0.6, 0);
    crown.scale.set(1.45, 1.45, 1.45);
    g.add(crown);

    deskLayer = new THREE.Group();
    agentLayer = new THREE.Group();
    g.add(deskLayer);
    g.add(agentLayer);
    return g;
  }

  function layout(n) {
    n = Math.max(1, n);
    var rx = n > 8 ? 5.9 : 5.5;
    var rz = n > 8 ? 3.6 : 3.4;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * (Math.PI * 2 / n);
      pts.push([Math.cos(a) * rx, Math.sin(a) * rz, a]);
    }
    return { pts: pts, width: rx * 2 + 2.8, depth: rz * 2 + 2.8, rx: rx, rz: rz };
  }

  function buildDesks(list) {
    while (deskLayer.children.length) deskLayer.remove(deskLayer.children[0]);

    var L = layout(list.length);
    var bodyMat = new THREE.MeshLambertMaterial({ color: 0x101826 });
    var topMat = new THREE.MeshLambertMaterial({ color: 0x54401d });
    var screenMat = new THREE.MeshLambertMaterial({ color: 0x0b1220 });
    var goldMat = new THREE.MeshLambertMaterial({ color: 0xe3b95c, emissive: 0x2a1f05 });
    var brightGold = new THREE.MeshBasicMaterial({ color: 0xf7dfa2 });
    var chairMat = new THREE.MeshLambertMaterial({ color: 0x222c42 });

    L.pts.forEach(function (p, i) {
      var a = list[i] || {};
      var desk = new THREE.Group();
      desk.position.set(p[0], 0, p[1]);
      desk.rotation.y = Math.atan2(-p[0], -p[1]);

      var body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.26, 0.9), bodyMat);
      body.position.y = 0.62;
      desk.add(body);

      /* رجلين ظاهرين عشان المكتب يبان مكتب */
      [[-1.05, 0.32], [1.05, 0.32], [-1.05, -0.32], [1.05, -0.32]].forEach(function (q) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), bodyMat);
        leg.position.set(q[0], 0.25, q[1]);
        desk.add(leg);
      });

      var top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.9), topMat);
      top.position.y = 0.81;
      desk.add(top);

      var lip = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.06, 0.08), brightGold);
      lip.position.set(0, 0.83, 0.44);
      desk.add(lip);
      var lip2 = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.06, 0.08), goldMat);
      lip2.position.set(0, 0.83, -0.44);
      desk.add(lip2);

      /* شاشة واقفة على المكتب */
      var stand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.09), bodyMat);
      stand.position.set(0, 0.97, -0.18);
      desk.add(stand);
      var frame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.54, 0.07), brightGold);
      frame.position.set(0, 1.36, -0.18);
      frame.rotation.x = -0.12;
      desk.add(frame);
      var screen = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.04), screenMat);
      screen.position.set(0, 1.36, -0.13);
      screen.rotation.x = -0.12;
      desk.add(screen);

      /* الوكيل: جسم + راس، فاتحين عشان يبانوا على الأرضية */
      var bodyCol = a.state === 'working' ? 0xf7e6b8 : (a.state === 'done' ? 0xd6f5de : 0xe8eef8);
      var person = new THREE.Group();
      var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.72, 12), new THREE.MeshLambertMaterial({ color: bodyCol, emissive: 0x2b2618 }));
      torso.position.y = 1.18;
      person.add(torso);
      var shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 8), new THREE.MeshLambertMaterial({ color: bodyCol, emissive: 0x2b2618 }));
      shoulders.position.y = 1.5;
      shoulders.scale.set(1, 0.55, 1);
      person.add(shoulders);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), new THREE.MeshLambertMaterial({ color: 0xfff4de, emissive: 0x4a3f26 }));
      head.position.y = 1.83;
      person.add(head);
      var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 12), brightGold);
      collar.position.y = 1.54;
      person.add(collar);
      person.position.set(0, 0, 0.55);
      desk.add(person);

      var halo = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 18),
        new THREE.MeshBasicMaterial({ color: COLORS[a.state] || COLORS.ready, transparent: true, opacity: 0.55 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(0, 0.885, 0.55);
      desk.add(halo);
      var halo2 = new THREE.Mesh(
        new THREE.CircleGeometry(0.62, 20),
        new THREE.MeshBasicMaterial({ color: COLORS[a.state] || COLORS.ready, transparent: true, opacity: 0.18 })
      );
      halo2.rotation.x = -Math.PI / 2;
      halo2.position.set(0, 0.882, 0.55);
      desk.add(halo2);

      var dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.07, 10),
        new THREE.MeshBasicMaterial({ color: COLORS[a.state] || COLORS.ready })
      );
      dot.position.set(0, 1.12, -0.12);
      desk.add(dot);

      if (p[1] > 0.4) {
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
    if (!host || !renderer || !L) return false;
    var w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return false;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, true);
    if (canvas) { canvas.style.width = '100%'; canvas.style.height = '100%'; }

    var aspect = w / h;

    camera.left = -1; camera.right = 1; camera.top = 1; camera.bottom = -1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    var minX = 9e9, maxX = -9e9, minY = 9e9, maxY = -9e9;
    var v = new THREE.Vector3();
    L.pts.forEach(function (p) {
      [0.0, 2.0].forEach(function (yy) {
        v.set(p[0], yy, p[1]).project(camera);
        if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
      });
    });
    var projW = (maxX - minX) || 1, projH = (maxY - minY) || 1;

    var vW = projW * 1.2;
    var vH = vW / aspect;
    if (vH < projH * 1.1) { vH = projH * 1.1; vW = vH * aspect; }

    camera.left = -vW / 2; camera.right = vW / 2;
    camera.top = vH / 2; camera.bottom = -vH / 2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    dbg.size = { w: w, h: h, vW: +vW.toFixed(2), vH: +vH.toFixed(2) };
    return true;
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
        var drew = false;
        try { drew = renderer.info.render.calls > 0 && renderer.info.render.triangles > 0; } catch (e) {}
        if (!drew) drew = frameDrawn();
        if (drew) { svg.style.display = 'none'; svg.dataset.hidden3d = '1'; }
        else {
          enabled = false;
          if (canvas) canvas.style.display = 'none';
          svg.style.display = '';
        }
      }
    }

    placeChips(list);
  }

  /* شرائح الأسماء: جنب مكتبها، ومن غير أي تداخل */
  function placeChips(list) {
    var room = host;
    if (!room || !lastL) return;
    var rw = room.clientWidth, rh = room.clientHeight;
    if (!rw || !rh) return;
    var chips = [].slice.call(room.querySelectorAll('.jv-agent'));
    if (!chips.length) return;

    var items = [];
    chips.forEach(function (b, i) {
      var p = lastL.pts[i];
      if (!p) return;
      var v = new THREE.Vector3(p[0], 1.55, p[1]);
      v.project(camera);
      var w = b.offsetWidth || 60, h = b.offsetHeight || 52;
      var tx = (v.x + 1) / 2 * rw;
      var ty = (1 - v.y) / 2 * rh;
      items.push({ el: b, tx: tx, ty: ty, x: tx, y: ty, w: w, h: h });
    });
    if (!items.length) return;

    var GAP = 5, MAXV = 34, MAXH = 34, pass, a, c, moved, A, B, ox, oy;

    /* فصل رأسي أولاً، بحد أقصى بسيط عشان الشريحة تفضل فوق مكتبها */
    for (pass = 0; pass < 60; pass++) {
      moved = false;
      for (a = 0; a < items.length; a++) {
        for (c = a + 1; c < items.length; c++) {
          A = items[a]; B = items[c];
          ox = (A.w + B.w) / 2 + GAP - Math.abs(A.x - B.x);
          if (ox <= 0) continue;
          oy = (A.h + B.h) / 2 + GAP - Math.abs((A.y - A.h / 2) - (B.y - B.h / 2));
          if (oy <= 0) continue;
          var dir = A.ty <= B.ty ? -1 : 1;
          A.y += dir * (oy / 2);
          B.y -= dir * (oy / 2);
          moved = true;
        }
      }
      items.forEach(function (it) {
        it.y = Math.max(it.h + 1, Math.min(rh - 1, it.y));
        it.y = Math.max(it.ty - MAXV, Math.min(it.ty + MAXV, it.y));
      });
      if (!moved) break;
    }

    /* أي تداخل فاضل: نفصل أفقي */
    for (pass = 0; pass < 60; pass++) {
      moved = false;
      for (a = 0; a < items.length; a++) {
        for (c = a + 1; c < items.length; c++) {
          A = items[a]; B = items[c];
          oy = (A.h + B.h) / 2 + GAP - Math.abs((A.y - A.h / 2) - (B.y - B.h / 2));
          if (oy <= 0) continue;
          ox = (A.w + B.w) / 2 + GAP - Math.abs(A.x - B.x);
          if (ox <= 0) continue;
          var dx = A.tx <= B.tx ? -1 : 1;
          A.x += dx * (ox / 2);
          B.x -= dx * (ox / 2);
          moved = true;
        }
      }
      items.forEach(function (it) {
        it.x = Math.max(it.w / 2 + 2, Math.min(rw - it.w / 2 - 2, it.x));
        it.x = Math.max(it.tx - MAXH, Math.min(it.tx + MAXH, it.x));
      });
      if (!moved) break;
    }

    for (var hard = 0; hard < 30; hard++) {
      var anyBad = false;
      for (a = 0; a < items.length; a++) {
        for (c = a + 1; c < items.length; c++) {
          A = items[a]; B = items[c];
          ox = (A.w + B.w) / 2 + GAP - Math.abs(A.x - B.x);
          if (ox <= 0) continue;
          oy = (A.h + B.h) / 2 + GAP - Math.abs((A.y - A.h / 2) - (B.y - B.h / 2));
          if (oy <= 0) continue;
          var d2 = A.y <= B.y ? -1 : 1;
          A.y += d2 * (oy / 2); B.y -= d2 * (oy / 2);
          anyBad = true;
        }
      }
      items.forEach(function (it) { it.y = Math.max(it.h + 1, Math.min(rh - 1, it.y)); });
      if (!anyBad) break;
    }

    items.forEach(function (it) {
      it.el.style.left = (it.x / rw * 100).toFixed(2) + '%';
      it.el.style.top = (it.y / rh * 100).toFixed(2) + '%';
    });

    var bad = 0;
    for (a = 0; a < items.length; a++) {
      for (c = a + 1; c < items.length; c++) {
        A = items[a]; B = items[c];
        if (Math.abs(A.x - B.x) < (A.w + B.w) / 2 - 1 &&
            Math.abs((A.y - A.h / 2) - (B.y - B.h / 2)) < (A.h + B.h) / 2 - 1) bad++;
      }
    }
    dbg.chips = items.length;
    dbg.overlaps = bad;
    dbg.shift = items.map(function (it) { return [Math.round(it.x - it.tx), Math.round(it.y - it.ty)]; });
  }

  window.__jvdbg = dbg;

  return {
    init: init,
    sync: sync,
    isOn: function () { return enabled; }
  };
})();
