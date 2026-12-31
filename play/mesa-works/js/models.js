// Builds every machine and item shape out of simple boxes and cylinders.
(function () {
  const D = FD;
  const C = { steel: '#3b464b', dark: '#262e31', cream: '#efe5cf', orange: '#e8672a', yellow: '#f2b632', grey: '#8b979b', light: '#c9d1d2', red: '#c4483f', green: '#4f9a5b', teal: '#3e8fb0' };

  class Builder {
    constructor() { this.p = []; this.n = []; this.c = []; }
    geo(g, x, y, z, color, rx, ry, rz) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
      g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m);
      const col = new THREE.Color(color), P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(col.r, col.g, col.b); }
      g.dispose(); return this;
    }
    box(w, h, d, x, y, z, color, rx, ry, rz) { return this.geo(new THREE.BoxGeometry(w, h, d), x, y, z, color, rx, ry, rz); }
    cyl(a, b, h, seg, x, y, z, color, rx, ry, rz) { return this.geo(new THREE.CylinderGeometry(a, b, h, seg), x, y, z, color, rx, ry, rz); }
    done() {
      if (!this.p.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      return g;
    }
  }

  // Each model: body (lit), glow (always bright), spin (moving part), anim (how it moves), pivot (its height)
  // The front of every machine faces -z and has a yellow spout.
  function model(t) {
    const part = D.PARTS[t], b = new Builder(), g = new Builder(), s = new Builder(); let anim = null, pivot = 0;
    const spout = () => {
      b.box(0.44, 0.08, 0.2, 0, 0.16, -0.4, C.yellow).box(0.06, 0.2, 0.2, -0.22, 0.24, -0.4, C.yellow).box(0.06, 0.2, 0.2, 0.22, 0.24, -0.4, C.yellow);
      b.box(0.38, 0.26, 0.02, 0, 0.3, -0.36, C.dark);
    };
    const base = (color) => b.box(0.94, 0.12, 0.94, 0, 0.06, 0, color || C.steel);
    if (part.k === 'miner') {
      const ore = D.ITEMS[part.ore].color;
      base(); spout();
      for (const x of [-0.36, 0.36]) for (const z of [-0.3, 0.36]) b.box(0.1, 0.72, 0.1, x, 0.46, z, C.orange);
      b.box(0.84, 0.12, 0.8, 0, 0.84, 0.03, C.orange).box(0.5, 0.1, 0.5, 0, 0.94, 0.03, C.steel);
      b.box(0.62, 0.2, 0.1, 0, 0.6, 0.38, ore).box(0.1, 0.2, 0.5, -0.36, 0.6, 0.03, ore).box(0.1, 0.2, 0.5, 0.36, 0.6, 0.03, ore);
      b.geo(new THREE.DodecahedronGeometry(0.17), 0.18, 0.2, 0.2, ore).geo(new THREE.DodecahedronGeometry(0.13), -0.2, 0.17, 0.16, ore).geo(new THREE.DodecahedronGeometry(0.1), 0.02, 0.16, 0.32, ore);
      s.cyl(0.07, 0.07, 0.4, 8, 0, 0.2, 0, C.light).cyl(0.2, 0.02, 0.34, 6, 0, -0.08, 0, C.grey).box(0.44, 0.06, 0.1, 0, 0.1, 0, C.yellow).box(0.1, 0.06, 0.44, 0, 0.1, 0, C.yellow);
      anim = 'spinY'; pivot = 0.42;
    } else if (t === 'smelter') {
      base(); spout();
      b.box(0.82, 0.56, 0.68, 0, 0.4, 0.06, C.cream).box(0.86, 0.06, 0.72, 0, 0.7, 0.06, C.orange).cyl(0.16, 0.22, 0.24, 10, 0.18, 0.84, 0.16, C.steel).cyl(0.18, 0.18, 0.05, 10, 0.18, 0.96, 0.16, C.orange);
      b.box(0.24, 0.14, 0.24, -0.22, 0.78, 0.12, C.steel);
      for (const x of [-0.42, 0.42]) { b.box(0.03, 0.3, 0.4, x, 0.42, 0.06, C.steel); g.box(0.03, 0.06, 0.3, x * 1.02, 0.36, 0.06, '#ff9a2e').box(0.03, 0.06, 0.3, x * 1.02, 0.47, 0.06, '#ffc04a'); }
      g.box(0.34, 0.05, 0.02, 0, 0.52, -0.29, '#ff9a2e').cyl(0.13, 0.13, 0.02, 10, 0.18, 0.985, 0.16, '#ff7a1e');
    } else if (t === 'press') {
      base(); spout();
      b.box(0.14, 0.84, 0.6, -0.37, 0.5, 0.06, C.teal).box(0.14, 0.84, 0.6, 0.37, 0.5, 0.06, C.teal).box(0.88, 0.14, 0.64, 0, 0.91, 0.06, C.teal).box(0.56, 0.12, 0.5, 0, 0.18, 0.06, C.grey);
      b.box(0.9, 0.04, 0.66, 0, 0.82, 0.06, C.yellow);
      s.box(0.54, 0.14, 0.48, 0, 0, 0.06, C.light).cyl(0.08, 0.08, 0.4, 8, 0, 0.24, 0.06, C.cream).box(0.56, 0.03, 0.5, 0, -0.03, 0.06, C.orange);
      anim = 'bob'; pivot = 0.52;
    } else if (t === 'forge') {
      base(C.dark); spout();
      b.box(0.86, 0.44, 0.7, 0, 0.34, 0.08, C.steel).box(0.7, 0.2, 0.56, 0, 0.64, 0.08, C.red).box(0.74, 0.04, 0.6, 0, 0.76, 0.08, C.cream);
      for (const x of [-0.22, 0.22]) { b.cyl(0.1, 0.12, 0.26, 8, x, 0.86, 0.14, C.steel); g.cyl(0.08, 0.08, 0.02, 8, x, 0.99, 0.14, '#ff6a1e'); }
      for (const x of [-0.435, 0.435]) g.box(0.02, 0.16, 0.44, x, 0.36, 0.08, '#ff6a1e'); g.box(0.5, 0.12, 0.02, 0, 0.36, 0.435, '#ff6a1e');
    } else if (t === 'assembler') {
      base(); spout();
      b.box(0.86, 0.34, 0.74, 0, 0.29, 0.07, C.cream).box(0.9, 0.05, 0.78, 0, 0.48, 0.07, C.green);
      for (const x of [-0.38, 0.38]) for (const z of [-0.24, 0.38]) b.box(0.07, 0.4, 0.07, x, 0.7, z, C.steel);
      b.box(0.86, 0.06, 0.74, 0, 0.93, 0.07, C.green); g.box(0.6, 0.02, 0.06, 0, 0.89, 0.07, '#dffcff');
      s.cyl(0.13, 0.15, 0.1, 10, 0, 0, 0, C.steel).box(0.09, 0.26, 0.09, 0, 0.12, 0, C.orange).box(0.38, 0.08, 0.09, 0.12, 0.25, 0, C.orange).box(0.05, 0.16, 0.05, 0.28, 0.16, 0, C.light);
      anim = 'spinY'; pivot = 0.55;
    } else if (t === 'cutter') {
      base(); spout();
      b.box(0.86, 0.26, 0.74, 0, 0.25, 0.07, C.light).box(0.86, 0.6, 0.14, 0, 0.62, 0.38, C.teal).box(0.3, 0.16, 0.5, 0, 0.86, 0.14, C.teal);
      g.cyl(0.02, 0.02, 0.38, 6, 0, 0.6, 0, '#7ffcff').box(0.7, 0.03, 0.02, 0, 0.7, 0.3, '#7ffcff');
      s.geo(new THREE.OctahedronGeometry(0.15), 0, 0, 0, '#8ff0f5'); anim = 'spinY'; pivot = 0.5;
    } else if (t === 'enricher') {
      base(); spout();
      b.box(0.14, 0.5, 0.7, -0.38, 0.36, 0.07, C.steel).box(0.14, 0.5, 0.7, 0.38, 0.36, 0.07, C.steel).box(0.88, 0.06, 0.72, 0, 0.16, 0.07, C.yellow);
      s.cyl(0.32, 0.32, 0.62, 12, 0, 0, 0, C.light, 0, 0, Math.PI / 2);
      for (let i = 0; i < 4; i++) s.box(0.5, 0.05, 0.1, 0, Math.cos(i * Math.PI / 2) * 0.32, Math.sin(i * Math.PI / 2) * 0.32, C.green, i * Math.PI / 2);
      g.box(0.02, 0.2, 0.3, -0.46, 0.4, 0.07, '#a6f25a').box(0.02, 0.2, 0.3, 0.46, 0.4, 0.07, '#a6f25a'); anim = 'spinX'; pivot = 0.6;
    } else if (t === 'fabricator') {
      base(C.dark); spout();
      b.box(0.8, 0.24, 0.7, 0, 0.24, 0.07, '#574a78').box(0.84, 0.05, 0.74, 0, 0.38, 0.07, C.cream);
      for (const x of [-0.36, 0.36]) b.box(0.08, 0.5, 0.2, x, 0.64, 0.05, '#574a78');
      g.geo(new THREE.IcosahedronGeometry(0.13), 0, 0.68, 0.03, '#c79bff');
      s.geo(new THREE.TorusGeometry(0.27, 0.035, 6, 18), 0, 0, 0.03, C.cream).geo(new THREE.TorusGeometry(0.2, 0.03, 6, 16), 0, 0, 0.03, C.orange, Math.PI / 2); anim = 'spinY'; pivot = 0.68;
    } else if (t === 'seller') {
      base(C.dark);
      b.box(0.88, 0.5, 0.88, 0, 0.35, 0, C.green).box(0.94, 0.08, 0.94, 0, 0.62, 0, C.cream).box(0.7, 0.03, 0.7, 0, 0.665, 0, C.dark);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; b.box(0.5, 0.3, 0.03, Math.sin(a) * 0.44, 0.32, Math.cos(a) * 0.44, C.dark, 0, a); g.box(0.5, 0.04, 0.02, Math.sin(a) * 0.455, 0.5, Math.cos(a) * 0.455, '#ffd24a', 0, a); }
      s.cyl(0.2, 0.2, 0.06, 18, 0, 0, 0, '#ffd24a', Math.PI / 2).box(0.05, 0.2, 0.08, 0, 0, 0, '#b97a10').box(0.13, 0.04, 0.08, 0, 0.055, 0, '#b97a10').box(0.13, 0.04, 0.08, 0, -0.055, 0, '#b97a10');
      anim = 'spinY'; pivot = 0.88;
    } else if (t === 'belt') {
      b.box(0.8, 0.12, 1, 0, 0.12, 0, C.dark).box(0.08, 0.2, 1, -0.44, 0.14, 0, C.light).box(0.08, 0.2, 1, 0.44, 0.14, 0, C.light);
    } else if (t === 'lift') {
      for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) b.box(0.1, 1, 0.1, x, 0.5, z, C.steel);
      b.box(0.94, 0.07, 0.94, 0, 0.035, 0, C.steel);
      for (const x of [-0.45, 0.45]) { b.box(0.04, 0.07, 0.8, x, 0.96, 0, C.yellow); g.box(0.03, 0.14, 0.14, x, 0.55, 0, '#7be08a', Math.PI / 4); }
      b.box(0.5, 0.05, 0.12, 0, 0.965, -0.43, C.orange);
    } else if (t === 'dropper') {
      for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) b.box(0.1, 0.96, 0.1, x, 0.5, z, C.steel);
      b.box(0.94, 0.12, 0.12, 0, 0.1, 0.4, C.orange).box(0.94, 0.12, 0.12, 0, 0.1, -0.4, C.orange).box(0.12, 0.12, 0.7, 0.4, 0.1, 0, C.orange).box(0.12, 0.12, 0.7, -0.4, 0.1, 0, C.orange);
      b.box(0.94, 0.08, 0.94, 0, 0.95, 0, C.orange).box(0.5, 0.05, 0.5, 0, 1.0, 0, C.steel);
      for (const x of [-0.45, 0.45]) g.box(0.03, 0.14, 0.14, x, 0.6, 0, '#ff8a4a', Math.PI / 4);
    } else if (t === 'splitter' || t === 'sorter') {
      const col = t === 'splitter' ? C.teal : '#8a62b5';
      b.box(1, 0.16, 1, 0, 0.08, 0, C.dark);
      for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) b.box(0.16, 0.5, 0.16, x, 0.35, z, col);
      b.box(1, 0.12, 1, 0, 0.65, 0, col).box(0.1, 0.02, 0.62, 0, 0.72, 0.03, C.cream).box(0.56, 0.02, 0.1, 0, 0.72, 0.03, C.cream);
      for (const [x, z, r] of [[0, -0.33, Math.PI], [0.33, 0.03, Math.PI / 2], [-0.33, 0.03, -Math.PI / 2]]) b.cyl(0.15, 0.15, 0.02, 3, x, 0.72, z, t === 'sorter' && z < 0 ? C.yellow : C.cream, 0, r);
    } else if (t === 'block') {
      b.box(1, 1, 1, 0, 0.5, 0, '#ffffff');
    } else if (t === 'glass' || t === 'light') {
      b.box(t === 'glass' ? 0.98 : 1, 1, t === 'glass' ? 0.98 : 1, 0, 0.5, 0, '#ffffff');
    }
    return { body: b.done(), glow: g.done(), spin: s.done(), anim, pivot };
  }

  // Item shapes, sitting on y = 0. White so each item can be tinted.
  function shape(s) {
    const b = new Builder(), w = '#ffffff', g = '#b8b8b8';
    if (s === 'ore') b.geo(new THREE.DodecahedronGeometry(0.13), 0, 0.11, 0, w, 0.4, 0.3, 0).geo(new THREE.DodecahedronGeometry(0.07), 0.11, 0.06, 0.05, g);
    else if (s === 'ingot') b.geo(new THREE.CylinderGeometry(0.1, 0.15, 0.1, 4), 0, 0.05, 0, w, 0, Math.PI / 4, 0).box(0.1, 0.012, 0.05, 0, 0.105, 0, g);
    else if (s === 'plate') b.box(0.28, 0.05, 0.28, 0, 0.03, 0, w).box(0.18, 0.02, 0.18, 0, 0.06, 0, g);
    else if (s === 'ring') b.geo(new THREE.TorusGeometry(0.1, 0.045, 6, 12), 0, 0.05, 0, w, Math.PI / 2).geo(new THREE.TorusGeometry(0.1, 0.03, 6, 12), 0, 0.1, 0, g, Math.PI / 2);
    else if (s === 'gear') { b.cyl(0.11, 0.11, 0.08, 12, 0, 0.05, 0, w).cyl(0.045, 0.045, 0.09, 8, 0, 0.055, 0, '#555555'); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.box(0.05, 0.07, 0.06, Math.cos(a) * 0.13, 0.05, Math.sin(a) * 0.13, w, 0, -a); } }
    else if (s === 'chip') { b.box(0.28, 0.04, 0.22, 0, 0.03, 0, w).box(0.1, 0.04, 0.1, 0.03, 0.07, 0, '#333333').box(0.04, 0.05, 0.12, -0.09, 0.07, 0, '#ffe08a'); }
    else if (s === 'drum') b.cyl(0.1, 0.1, 0.2, 12, 0, 0.11, 0, w, 0, 0, Math.PI / 2).cyl(0.105, 0.105, 0.04, 12, 0, 0.11, 0, g, 0, 0, Math.PI / 2).cyl(0.03, 0.03, 0.3, 6, 0, 0.11, 0, '#777777', 0, 0, Math.PI / 2);
    else if (s === 'gem') b.geo(new THREE.OctahedronGeometry(0.14), 0, 0.14, 0, w).geo(new THREE.OctahedronGeometry(0.08), 0.1, 0.07, 0.05, g);
    else if (s === 'bot') b.box(0.18, 0.14, 0.13, 0, 0.12, 0, w).box(0.13, 0.1, 0.11, 0, 0.25, 0, g).box(0.09, 0.03, 0.02, 0, 0.26, -0.055, '#222222').box(0.05, 0.06, 0.08, -0.05, 0.03, 0, '#555555').box(0.05, 0.06, 0.08, 0.05, 0.03, 0, '#555555').box(0.04, 0.12, 0.06, -0.12, 0.13, 0, g).box(0.04, 0.12, 0.06, 0.12, 0.13, 0, g);
    return b.done();
  }

  window.Models = { model, shape, Builder };
})();
