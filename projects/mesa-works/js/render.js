// Draws the world. Everything of one kind is drawn in a single batch, so big factories stay fast.
(function () {
  const D = FD, DIR = World.DIR;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _e = new THREE.Euler();
  const Yaw = [0, -Math.PI / 2, Math.PI, Math.PI / 2];

  class Pool { // an InstancedMesh that grows when it needs to
    constructor(scene, geo, mat, opt) { Object.assign(this, { scene, geo, mat, opt: opt || {}, cap: 0, n: 0, mesh: null }); }
    begin(n) {
      if (n > this.cap) {
        if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
        this.cap = Math.max(32, Math.ceil(n * 1.6));
        this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.cap);
        this.mesh.frustumCulled = false; this.mesh.castShadow = !!this.opt.cast; this.mesh.receiveShadow = !!this.opt.receive;
        if (this.opt.order) this.mesh.renderOrder = this.opt.order;
        if (this.opt.color) this.mesh.setColorAt(0, _c.set('#ffffff'));
        this.scene.add(this.mesh);
      }
      this.n = 0;
    }
    add(m, color) { this.mesh.setMatrixAt(this.n, m); if (color) this.mesh.setColorAt(this.n, _c.set(color)); this.n++; }
    end() { if (!this.mesh) return; this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }

  class Renderer {
    constructor(canvas, world) {
      this.w = world; this.canvas = canvas;
      const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      const s = this.scene = new THREE.Scene();
      s.background = this.sky(); s.fog = new THREE.Fog('#efdcbb', 70, 320);
      this.cam = new THREE.PerspectiveCamera(50, 1, 0.08, 900);
      s.add(new THREE.HemisphereLight('#dff1f5', '#b98f66', 1.7));
      const sun = this.sun = new THREE.DirectionalLight('#fff0d2', 2.5); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; s.add(sun, sun.target);

      this.mats = {
        lit: new THREE.MeshLambertMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
        glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }),
        ghost: new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.62, depthWrite: false, emissive: '#444444' }),
        belt: this.beltMat(),
      };
      this.parts = {};
      for (const t in D.PARTS) {
        const m = Models.model(t), k = D.PARTS[t].k, P = { m };
        const bodyMat = t === 'glass' ? this.mats.glass : t === 'light' ? this.mats.glow : this.mats.lit;
        P.body = new Pool(s, m.body, bodyMat, { cast: t !== 'glass', receive: true, color: k === 'deco', order: t === 'glass' ? 2 : 0 });
        if (m.glow) P.glow = new Pool(s, m.glow, this.mats.glow);
        if (m.spin) P.spin = new Pool(s, m.spin, this.mats.lit, { cast: true });
        P.ghost = new Pool(s, m.body, this.mats.ghost, { color: true, order: 3 });
        this.parts[t] = P;
      }
      const top = new THREE.PlaneGeometry(0.8, 1); top.rotateX(-Math.PI / 2); top.translate(0, 0.19, 0);
      this.beltTop = new Pool(s, top, this.mats.belt, { receive: true });
      const arrow = new Models.Builder().box(0.08, 0.02, 0.4, 0, 0, -0.75, '#ffffff').box(0.08, 0.02, 0.26, -0.07, 0, -0.9, '#ffffff', 0, -0.8).box(0.08, 0.02, 0.26, 0.07, 0, -0.9, '#ffffff', 0, 0.8).done();
      this.arrows = new Pool(s, arrow, new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.95 }), { order: 4 });
      this.shapes = {};
      for (const i in D.ITEMS) { const sh = D.ITEMS[i].shape; if (!this.shapes[sh]) this.shapes[sh] = new Pool(s, Models.shape(sh), this.mats.lit, { cast: true, color: true }); }
      const cube = new THREE.BoxGeometry(1.06, 1.06, 1.06); cube.translate(0, 0.5, 0);
      this.sel = new Pool(s, cube, new THREE.MeshBasicMaterial({ color: '#2fb4ff', transparent: true, opacity: 0.34, depthWrite: false }), { order: 5 });
      this.box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#0d6fd0' })); this.box.visible = false; s.add(this.box);
      this.boxFill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#2fb4ff', transparent: true, opacity: 0.16, depthWrite: false })); this.boxFill.visible = false; s.add(this.boxFill);
      this.level = new THREE.GridHelper(1, 1); this.levelKey = '';
      this.ghosts = []; this.selected = new Set(); this.time = 0; this.ver = -1; this.plateSize = 0;
      this.desert(); this.resize();
    }
    canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
    sky() {
      return this.canvasTex(4, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#6fb7c4'); q.addColorStop(0.45, '#b9dcd4'); q.addColorStop(0.7, '#efdcbb'); q.addColorStop(1, '#e6c795'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    }
    beltMat() {
      const t = this.beltTex = this.canvasTex(64, 64, g => {
        g.fillStyle = '#4a5559'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#758287'; g.lineWidth = 7;
        g.beginPath(); g.moveTo(14, 44); g.lineTo(32, 24); g.lineTo(50, 44); g.stroke();
        g.fillStyle = '#414b4f'; g.fillRect(0, 0, 64, 3);
      });
      t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2); return new THREE.MeshLambertMaterial({ map: t });
    }
    desert() {
      const g = new THREE.Mesh(new THREE.CircleGeometry(600, 48), new THREE.MeshLambertMaterial({ color: '#d8a871' })); g.rotation.x = -Math.PI / 2; g.position.y = -5; this.scene.add(g);
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const b = new Models.Builder(), cols = ['#c58a5a', '#b87a50', '#cf9966', '#a96f4a'];
      for (let i = 0; i < 70; i++) {
        const a = rnd() * 6.283, d = 95 + rnd() * 190, h = 4 + rnd() * rnd() * 46, r = 5 + rnd() * 17, x = Math.cos(a) * d, z = Math.sin(a) * d;
        b.cyl(r * 0.72, r, h, 7, x, h / 2 - 5, z, cols[i % 4], 0, rnd() * 3); if (h > 16) b.cyl(r * 0.5, r * 0.62, h * 0.35, 6, x, h * 1.17 - 5, z, cols[(i + 1) % 4], 0, rnd() * 3);
      }
      // small rocks, dunes and scrub close to the plate
      for (let i = 0; i < 420; i++) {
        const a = rnd() * 6.283, d = 14 + rnd() * rnd() * 170, x = Math.cos(a) * d, z = Math.sin(a) * d, k = rnd();
        if (k < 0.4) b.geo(new THREE.DodecahedronGeometry(0.4 + rnd() * 1.3), x, -4.8, z, cols[i % 4], rnd() * 3, rnd() * 3, 0);
        else if (k < 0.72) b.geo(new THREE.CircleGeometry(3 + rnd() * 9, 9), x, -4.97 + i * 0.0001, z, i % 2 ? '#d09f69' : '#dfb27e', -Math.PI / 2);
        else for (let j = 0; j < 4; j++) b.cyl(0.02, 0.16, 0.9 + rnd() * 0.9, 4, x + rnd() - 0.5, -4.6, z + rnd() - 0.5, j % 2 ? '#7f8f55' : '#93a062', rnd() * 0.9 - 0.45, 0, rnd() * 0.9 - 0.45);
      }
      const m = new THREE.Mesh(b.done(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); this.scene.add(m);
    }
    buildPlate() {
      const n = this.plateSize = this.w.half * 2;
      if (this.plateGrp) this.scene.remove(this.plateGrp);
      const g = this.plateGrp = new THREE.Group();
      const t = this.canvasTex(128, 128, c => {
        for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#c8c4b8' : '#cfcbc0'; c.fillRect(x * 64, y * 64, 64, 64); c.strokeStyle = '#aeab9f'; c.lineWidth = 2; c.strokeRect(x * 64, y * 64, 64, 64); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n / 2, n / 2); t.anisotropy = 8;
      const top = new THREE.Mesh(new THREE.PlaneGeometry(n, n), new THREE.MeshLambertMaterial({ map: t })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; g.add(top);
      const hz = this.canvasTex(64, 64, c => { c.fillStyle = '#f2b632'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#2b3336'; c.beginPath(); c.moveTo(0, 64); c.lineTo(32, 64); c.lineTo(64, 0); c.lineTo(32, 0); c.fill(); });
      hz.wrapS = THREE.RepeatWrapping; hz.repeat.set(n, 1);
      const edge = new THREE.MeshLambertMaterial({ map: hz }), under = new THREE.MeshLambertMaterial({ color: '#59656a' });
      const rim = new THREE.Mesh(new THREE.BoxGeometry(n + 0.6, 0.5, n + 0.6), [edge, edge, under, under, edge, edge]); rim.position.y = -0.27; g.add(rim);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(n - 1, 1.2, n - 1), under); slab.position.y = -1.1; g.add(slab);
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 5, 8), under); leg.position.set(x * (n / 2 - 2), -3, z * (n / 2 - 2)); g.add(leg); }
      this.scene.add(g);
      const S = Math.min(n * 0.75, 60) + 3, c = this.sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.near = 1; c.far = 260; c.updateProjectionMatrix();
      this.sun.position.set(45, 85, 30);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    mat(x, y, z, d) { return _m.compose(_p.set(x + 0.5, y, z + 0.5), _q.setFromEuler(_e.set(0, Yaw[d], 0)), _s.set(1, 1, 1)); }
    rebuild() {
      const by = {}; for (const e of this.w.map.values()) (by[e.t] = by[e.t] || []).push(e);
      this.by = by;
      for (const t in this.parts) {
        const P = this.parts[t], L = by[t] || [];
        P.body.begin(L.length); if (P.glow) P.glow.begin(L.length);
        for (const e of L) { this.mat(e.x, e.y, e.z, e.d); P.body.add(_m, D.PARTS[t].paint ? e.r || '#ffffff' : null); if (P.glow) P.glow.add(_m); }
        P.body.end(); if (P.glow) P.glow.end();
      }
      const B = by.belt || []; this.beltTop.begin(B.length); for (const e of B) this.beltTop.add(this.mat(e.x, e.y, e.z, e.d)); this.beltTop.end();
    }
    itemPos(e, it, out) {
      let x = e.x + 0.5, y = e.y + 0.2, z = e.z + 0.5;
      if (it.p < 0.5) { if (it.f < 4) { const k = 0.5 - it.p; x -= DIR[it.f][0] * k; z -= DIR[it.f][1] * k; } }
      else {
        const k = it.p - 0.5;
        if (e.k === 'lift' && !e.top) y += k;
        else if (e.k === 'drop') y -= k;
        else { const o = it.o != null ? it.o : e.d; if (!(e.k === 'split' || e.k === 'sort') || it.o != null) { x += DIR[o][0] * k; z += DIR[o][1] * k; } }
      }
      return out.set(x, y, z);
    }
    draw(dt) {
      const w = this.w; this.time += dt;
      if (this.plateSize !== w.half * 2) this.buildPlate();
      if (this.ver !== w.version) { this.ver = w.version; this.rebuild(); }
      this.beltTex.offset.y = -((this.time * D.BELT_SPEED * 2) % 1);
      // moving machine parts
      for (const t in this.parts) {
        const P = this.parts[t]; if (!P.spin) continue;
        const L = this.by[t] || [], rate = t === 'seller' ? 1.6 : 3 + Math.min(16, Math.sqrt(w.speed(t)) * 2.2), a = P.m.anim;
        P.spin.begin(L.length);
        for (const e of L) {
          if (e.busy || t === 'seller') e.ang = (e.ang || 0) + dt * rate;
          const g = e.ang || 0; let y = P.m.pivot;
          _q.setFromEuler(_e.set(0, Yaw[e.d], 0));
          if (a === 'spinY') _q.multiply(Pool.q.setFromEuler(_e.set(0, g, 0))); else if (a === 'spinX') _q.multiply(Pool.q.setFromEuler(_e.set(g, 0, 0)));
          else if (a === 'bob') y += Math.sin(g * 1.4) * 0.14 - 0.06;
          P.spin.add(_m.compose(_p.set(e.x + 0.5, e.y + y, e.z + 0.5), _q, _s.set(1, 1, 1)));
        }
        P.spin.end();
      }
      // items
      const num = {}; for (const e of w.list) if (e.items) for (const it of e.items) { const s = D.ITEMS[it.t].shape; num[s] = (num[s] || 0) + 1; }
      for (const s in this.shapes) this.shapes[s].begin(num[s] || 0);
      for (const e of w.list) if (e.items) for (const it of e.items) {
        const I = D.ITEMS[it.t], k = 1.5 + Math.min(0.75, Math.log10(it.n) * 0.3);
        this.itemPos(e, it, _p); _q.setFromEuler(_e.set(0, (e.x * 7 + e.z * 3) % 2 ? 0.2 : -0.1, 0));
        this.shapes[I.shape].add(_m.compose(_p, _q, _s.set(k, k, k)), I.color);
      }
      for (const s in this.shapes) this.shapes[s].end();
      // ghosts of what you are about to place
      const gn = {}; for (const g of this.ghosts) gn[g.t] = (gn[g.t] || 0) + 1;
      for (const t in this.parts) if (gn[t] || this.parts[t].ghost.n) this.parts[t].ghost.begin(gn[t] || 0);
      this.arrows.begin(this.ghosts.length);
      for (const g of this.ghosts) {
        this.mat(g.x, g.y, g.z, g.d); this.parts[g.t].ghost.add(_m, g.ok ? '#6fe08a' : '#ff5a4a');
        if (!D.PARTS[g.t].paint && g.t !== 'seller' && g.t !== 'dropper' && this.ghosts.length < 40) { _m.elements[13] += 0.3; this.arrows.add(_m); }
      }
      this.arrows.end(); for (const t in this.parts) this.parts[t].ghost.end();
      this.sel.begin(this.selected.size); for (const e of this.selected) { const h = D.PARTS[e.t].h; this.sel.add(_m.compose(_p.set(e.x + 0.5, e.y, e.z + 0.5), _q.identity(), _s.set(1, h + 0.02, 1))); } this.sel.end();
      this.r.render(this.scene, this.cam);
    }
    showBox(a, b) { // selection box from cell a to cell b
      this.box.visible = this.boxFill.visible = !!a; if (!a) return;
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x) + 1, z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z) + 1, h = b.y1 - b.y0;
      for (const m of [this.box, this.boxFill]) { m.position.set((x0 + x1) / 2, b.y0 + h / 2 + 0.02, (z0 + z1) / 2); m.scale.set(x1 - x0, h, z1 - z0); }
    }
    showLevel(y) { // grid you build on when the build height is above 0
      const k = y + '|' + this.plateSize; if (k === this.levelKey) return; this.levelKey = k;
      this.scene.remove(this.level); if (!y) return;
      const n = this.plateSize; this.level = new THREE.GridHelper(n, n, '#e8672a', '#e8672a'); this.level.material.transparent = true; this.level.material.opacity = 0.35; this.level.position.y = y; this.scene.add(this.level);
    }
    // March a ray through the grid and find the first part it touches
    pick(ndc, skip) {
      const o = this.cam.position.clone(), d = new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(this.cam).sub(o).normalize();
      const res = { o, d, e: null, n: null, t: Infinity };
      const h = this.w.half, lo = [-h, 0, -h], hi = [h, D.MAX_Y, h], O = [o.x, o.y, o.z], V = [d.x || 1e-9, d.y || 1e-9, d.z || 1e-9];
      let t0 = 0, t1 = 900; for (let i = 0; i < 3; i++) { let a = (lo[i] - O[i]) / V[i], b = (hi[i] - O[i]) / V[i]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (t0 >= t1) return res;
      const P = O.map((v, i) => v + V[i] * (t0 + 1e-5)), c = P.map(Math.floor), st = V.map(Math.sign), dt = V.map(v => Math.abs(1 / v));
      const tm = c.map((v, i) => ((st[i] > 0 ? v + 1 : v) - O[i]) / V[i]);
      for (let g = 0; g < 400; g++) {
        const e = this.w.at(c[0], c[1], c[2]);
        if (e && !(skip && skip.has(e))) {
          const H = D.PARTS[e.t].h, a = [c[0], c[1], c[2]], b = [c[0] + 1, c[1] + H, c[2] + 1]; let n0 = -Infinity, n1 = Infinity, ax = 1;
          for (let i = 0; i < 3; i++) { let q = (a[i] - O[i]) / V[i], r = (b[i] - O[i]) / V[i]; if (q > r) [q, r] = [r, q]; if (q > n0) { n0 = q; ax = i; } n1 = Math.min(n1, r); }
          if (n0 <= n1 && n1 > 0) { const n = [0, 0, 0]; n[ax] = -st[ax]; res.e = e; res.n = n; res.t = Math.max(0, n0); return res; }
        }
        const i = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : (tm[1] < tm[2] ? 1 : 2);
        if (tm[i] > t1) break; c[i] += st[i]; tm[i] += dt[i];
      }
      return res;
    }
    planeHit(ray, y) { const t = (y - ray.o.y) / ray.d.y; if (!(t > 0) || t > 600) return null; return { x: Math.floor(ray.o.x + ray.d.x * t), y, z: Math.floor(ray.o.z + ray.d.z * t), t }; }
    toScreen(x, y, z) { _p.set(x, y, z).project(this.cam); return { x: (_p.x + 1) / 2 * innerWidth, y: (1 - _p.y) / 2 * innerHeight, ok: _p.z < 1 }; }

    static icons() { // little pictures for the shop and hotbar
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(112, 112);
      const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20), out = { parts: {}, items: {} };
      s.add(new THREE.HemisphereLight('#ffffff', '#c0a080', 2.2)); const l = new THREE.DirectionalLight('#fff4e0', 2.6); l.position.set(-2, 5, -3); s.add(l);
      const lit = new THREE.MeshLambertMaterial({ vertexColors: true }), glow = new THREE.MeshBasicMaterial({ vertexColors: true });
      const shot = (grp, h, dist) => { s.add(grp); cam.position.set(-0.62 * dist, h + 0.62 * dist, -0.85 * dist); cam.lookAt(0, h, 0); r.render(s, cam); s.remove(grp); return r.domElement.toDataURL(); };
      for (const t in D.PARTS) {
        const m = Models.model(t), g = new THREE.Group(), pt = D.PARTS[t].paint;
        const mat = pt ? new THREE.MeshLambertMaterial({ vertexColors: true, color: t === 'block' ? '#d8d3c6' : t === 'glass' ? '#7cc4dc' : '#ffcf5c', transparent: t === 'glass', opacity: t === 'glass' ? 0.6 : 1, emissive: t === 'light' ? '#a87410' : '#000000' }) : lit;
        g.add(new THREE.Mesh(m.body, mat)); if (m.glow) g.add(new THREE.Mesh(m.glow, glow)); if (m.spin) { const q = new THREE.Mesh(m.spin, lit); q.position.y = m.pivot; if (t === 'seller') q.rotation.y = 0.6; g.add(q); }
        if (t === 'belt') { const q = new THREE.Mesh(new Models.Builder().box(0.08, 0.02, 0.4, 0, 0.2, 0.05, '#ffd24a').box(0.08, 0.02, 0.3, -0.09, 0.2, -0.16, '#ffd24a', 0, -0.8).box(0.08, 0.02, 0.3, 0.09, 0.2, -0.16, '#ffd24a', 0, 0.8).done(), glow); g.add(q); }
        out.parts[t] = shot(g, t === 'belt' ? 0.12 : 0.47, 2.75);
      }
      for (const i in D.ITEMS) { const I = D.ITEMS[i], g = new THREE.Group(); g.add(new THREE.Mesh(Models.shape(I.shape), new THREE.MeshLambertMaterial({ vertexColors: true, color: I.color }))); out.items[i] = shot(g, 0.1, I.shape === 'bot' ? 1.05 : 0.85); }
      r.dispose(); r.forceContextLoss(); return out;
    }
  }
  Pool.q = new THREE.Quaternion();
  window.Renderer = Renderer;
})();
