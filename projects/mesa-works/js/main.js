// Mouse, keyboard, camera and the main loop.
window.startGame = function () {
  const D = FD, DIR = World.DIR, SAVE = 'mesa-works-save', $ = s => document.querySelector(s);
  const w = new World(); let canSave = true;
  try { const s = localStorage.getItem(SAVE); if (s) w.load(s); } catch (e) { console.warn('Could not read the save', e); try { localStorage.setItem(SAVE + '-broken', localStorage.getItem(SAVE)); } catch (_) {} }
  const canvas = $('#view'), R = new Renderer(canvas, w), ui = new UI(w, Renderer.icons());
  const cam = { x: 0, y: 0, z: 0, yaw: 0.6, pitch: 0.6, dist: 19 };
  const me = { on: false, x: 0, y: 0, z: 4, vy: 0, yaw: 0, pitch: -0.2, ground: true };
  const keys = {}; const mouse = { x: innerWidth / 2, y: innerHeight / 2, over: false };
  let tool = { k: 'none' }, rot = 1, level = 0, oneLevel = false, drag = null, hover = null, hintMsg = '', hintBad = false;
  const save = () => { if (canSave) try { localStorage.setItem(SAVE, w.save()); } catch (e) { console.warn(e); } };

  // ---- Sound ----
  let ac = null;
  function beep(f, len, type, vol) {
    if (!w.settings.sound) return;
    try { ac = ac || new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + len); g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ac.destination); o.start(); o.stop(t + len); } catch (e) {}
  }
  const snd = { place: () => beep(320, 0.07), take: () => beep(190, 0.09), buy: () => { beep(660, 0.08); setTimeout(() => beep(990, 0.1), 60); }, up: () => [520, 660, 880].forEach((f, i) => setTimeout(() => beep(f, 0.12), i * 70)), no: () => beep(130, 0.14, 'square', 0.03) };
  const bad = m => { ui.toast(m, 'bad'); snd.no(); };
  const ERR = { blocked: 'Something is in the way', locked: 'You need more rebirths for that', empty: 'You have none left. Buy more in the shop (B)', money: 'Not enough money' };

  // ---- Tools ----
  function setTool(t) {
    tool = t; drag = null; R.showBox(null); R.ghosts = [];
    if (t.k !== 'place') ui.slot = null;
    if (!['select', 'paste', 'move'].includes(t.k)) R.selected.clear();
    if (t.k !== 'none') ui.inspect(null);
    $('#bSelect').classList.toggle('on', ['select', 'paste', 'move'].includes(t.k)); selbar(); ui.refresh();
  }
  function hold(t, slot) {
    if (tool.k === 'place' && tool.t === t && slot === ui.slot) { setTool({ k: 'none' }); return; }
    setTool({ k: 'place', t }); ui.slot = slot === undefined ? null : slot; ui.refresh();
  }
  function selbar() {
    const b = $('#selbar'), n = R.selected.size; b.hidden = tool.k !== 'select';
    b.innerHTML = `<b>${n ? n + ' selected' : 'Drag to select'}</b>` + (n ? '<button data-act="copy">Copy <kbd>C</kbd></button><button data-act="move">Move <kbd>M</kbd></button><button data-act="del">Delete <kbd>Del</kbd></button><button data-act="savebp">Save blueprint</button>' : '') + `<button data-act="onelevel">${oneLevel ? 'One level only' : 'All heights'} <kbd>L</kbd></button>`;
  }
  const selection = () => [...R.selected].filter(e => w.at(e.x, e.y, e.z) === e);
  function copy() { const s = selection(); if (!s.length) return bad('Select something first'); clip = World.blueprint(s); startPaste(clip); }
  let clip = null;
  function startPaste(bp) { R.selected.clear(); setTool({ k: 'paste', src: bp, bp, rot: 0 }); }
  function startMove() { const s = selection(); if (!s.length) return bad('Select something first'); const bp = World.blueprint(s); setTool({ k: 'move', ents: s, src: bp, bp, rot: 0 }); }
  function del() { const n = w.remove(selection()); R.selected.clear(); selbar(); if (n) { snd.take(); ui.toast(`${n} parts went to your inventory. Ctrl Z brings them back`); } }

  // ---- Aiming ----
  const ndc = () => me.on ? { x: 0, y: 0 } : { x: mouse.x / innerWidth * 2 - 1, y: 1 - mouse.y / innerHeight * 2 };
  function aim(lockY, skip) {
    const ray = R.pick(ndc(), skip); let c = null;
    if (lockY != null) { c = R.planeHit(ray, lockY); }
    else if (level > 0) c = R.planeHit(ray, level);
    else if (ray.e && ray.e.k === 'belt' && tool.k === 'place' && tool.t === 'belt') c = { x: ray.e.x, y: ray.e.y, z: ray.e.z, belt: ray.e };
    else if (ray.e) c = { x: ray.e.x + ray.n[0], y: ray.e.y + ray.n[1], z: ray.e.z + ray.n[2] };
    else c = R.planeHit(ray, 0);
    return { ray, c };
  }
  const inPlate = c => c && w.inBounds(c.x, Math.max(0, c.y), c.z);
  function pasteAt(c) { const mx = Math.max(...tool.bp.map(b => b.x)), mz = Math.max(...tool.bp.map(b => b.z)); return [c.x - Math.floor(mx / 2), c.y, c.z - Math.floor(mz / 2)]; }

  function updateHover() {
    R.ghosts = []; hintMsg = ''; hintBad = false;
    const free = me.on || mouse.over; R.showLevel(tool.k !== 'none' ? level : 0);
    if (!free) { hover = null; return; }
    if (tool.k === 'place') {
      const { c, ray } = aim(drag && drag.k === 'paint' ? drag.y : null); hover = { c, ray }; const p = D.PARTS[tool.t];
      if (inPlate(c)) R.ghosts = [{ t: tool.t, x: c.x, y: c.y, z: c.z, d: rot, ok: c.belt ? true : w.free(c.x, c.y, c.z) && (w.count(tool.t) > 0 || (w.settings.autobuy && w.money >= p.cost)) }];
      if (!w.count(tool.t) && !w.settings.autobuy) { hintMsg = `${p.name}: none left. Buy more in the shop (B)`; hintBad = true; }
      else hintMsg = `${p.name}. ${p.paint ? '' : 'R turns it. '}${level ? 'Building at height ' + level : 'E builds higher'}`;
    } else if (tool.k === 'paste' || tool.k === 'move') {
      const { c, ray } = aim(null, tool.k === 'move' ? new Set(tool.ents) : null); hover = { c, ray };
      const mv = tool.k === 'move', q = mv ? null : w.quote(tool.bp);
      if (inPlate(c)) {
        const [ox, oy, oz] = pasteAt(c), own = mv ? new Set(tool.ents) : null; let ok = true;
        R.ghosts = tool.bp.map(b => { const x = b.x + ox, y = b.y + oy, z = b.z + oz, e = w.at(x, y, z), f = w.inBounds(x, y, z) && (!e || (own && own.has(e))); ok = ok && f; return { t: b.t, x, y, z, d: b.d, ok: f && (mv || q.cost <= w.money) }; });
        hintBad = !ok || (!mv && q.cost > w.money);
      }
      hintMsg = mv ? `Move ${tool.bp.length} parts. Click to put them down, R turns them, Esc cancels` : `Paste ${tool.bp.length} parts. ${q.cost ? `Missing parts cost ${D.money(q.cost)}` : 'You have all the parts'}. R turns them, Esc cancels`;
    } else if (tool.k === 'select') {
      const ray = R.pick(ndc()); hover = { ray };
      if (drag && drag.k === 'box') { const c = R.planeHit(ray, drag.a.y); if (c) { const h = w.half; drag.b = { x: Math.max(-h, Math.min(h - 1, c.x)), z: Math.max(-h, Math.min(h - 1, c.z)) }; if (drag.b.x !== drag.a.x || drag.b.z !== drag.a.z) drag.moved = true; } const ys = levels(); R.showBox(drag.a, { ...drag.b, ...ys }); }
      else if (!R.selected.size) hintMsg = 'Drag over machines to select them';
    } else {
      const ray = R.pick(ndc()); hover = { ray };
      if (ray.e) hintMsg = `${D.PARTS[ray.e.t].name}. ${ui.status(ray.e)}`;
      else if (me.on) hintMsg = document.pointerLockElement ? 'Walking. F goes back to the normal camera' : 'Click to look around. F goes back to the normal camera';
    }
  }
  function levels() {
    if (oneLevel) return { y0: drag.a.y, y1: drag.a.y + 1 };
    let top = 1; for (const e of w.map.values()) top = Math.max(top, e.y + 1); return { y0: 0, y1: top };
  }

  // ---- Placing by click and drag ----
  function put(c, d) {
    const r = w.place(tool.t, c.x, c.y, c.z, d);
    if (r.err) return r; drag.n++; snd.place(); return r;
  }
  function paintTo(c) {
    let guard = 0;
    while ((drag.last.x !== c.x || drag.last.z !== c.z) && guard++ < 200) {
      const dx = c.x - drag.last.x, dz = c.z - drag.last.z, keep = drag.d != null && dx * DIR[drag.d][0] + dz * DIR[drag.d][1] > 0,
        d = drag.d = keep ? drag.d : Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
      const nx = { x: drag.last.x + DIR[d][0], y: drag.y, z: drag.last.z + DIR[d][1] }, belt = tool.t === 'belt';
      const prev = w.at(drag.last.x, drag.y, drag.last.z);
      if (belt && prev && drag.mine.has(prev) && prev.d !== d) { prev.d = d; w.touch(); }
      if (belt) rot = d;
      const ex = w.at(nx.x, nx.y, nx.z);
      if (ex) { if (belt && ex.k !== 'belt') { drag.stop = true; return; } }
      else { const r = put(nx, belt ? d : rot); if (r.err) { drag.stop = true; bad(ERR[r.err]); return; } drag.mine.add(r.e); }
      drag.last = nx;
    }
  }
  function leftDown(shift, alt) {
    updateHover(); const c = hover && hover.c;
    if (tool.k === 'place') {
      if (!inPlate(c)) return;
      drag = { k: 'paint', y: c.y, last: c, n: 0, mine: new Set(), stop: !['Transport', 'Building'].includes(D.PARTS[tool.t].cat) };
      const ex = w.at(c.x, c.y, c.z); if (ex && tool.t === 'belt' && ex.k === 'belt') { drag.mine.add(ex); drag.tap = ex; return; }
      const r = put(c, rot); if (r.err) { drag = null; bad(ERR[r.err]); } else drag.mine.add(r.e);
    } else if (tool.k === 'paste') {
      if (!inPlate(c)) return; const [x, y, z] = pasteAt(c), r = w.paste(tool.bp, x, y, z);
      if (r.err) bad(r.err === 'money' ? `You need ${D.money(r.cost)} for the missing parts` : ERR[r.err]); else { snd.up(); ui.toast(r.cost ? `Placed. Bought missing parts for ${D.money(r.cost)}` : 'Placed', 'good'); }
    } else if (tool.k === 'move') {
      if (!inPlate(c)) return; const [x, y, z] = pasteAt(c);
      if (w.move(tool.ents, tool.bp, x, y, z, tool.rot)) { snd.place(); const s = tool.ents; setTool({ k: 'select' }); s.forEach(e => R.selected.add(e)); selbar(); } else bad(ERR.blocked);
    } else if (tool.k === 'select') {
      const ray = hover.ray, a = ray.e ? { x: ray.e.x, y: ray.e.y, z: ray.e.z } : R.planeHit(ray, level); if (!a) return;
      const h = w.half; a.x = Math.max(-h, Math.min(h - 1, a.x)); a.z = Math.max(-h, Math.min(h - 1, a.z));
      drag = { k: 'box', a, b: { x: a.x, z: a.z }, hit: ray.e, moved: false, shift, alt };
    } else if (hover && hover.ray) drag = { k: 'maybe', e: hover.ray.e, px: 0 };
  }
  function leftUp() {
    if (drag && drag.k === 'paint' && !drag.stop) { updateHover(); if (hover && inPlate(hover.c)) paintTo(hover.c); }
    const g = drag; drag = null; if (!g) return;
    if (g.k === 'paint' && g.tap && g.last.x === g.tap.x && g.last.z === g.tap.z) { g.tap.d = rot; w.touch(); snd.place(); }
    if (g.k === 'paint' && g.n > 1) { const u = w.undoStack.splice(-g.n); w.pushUndo({ added: u.flatMap(a => a.added) }); }
    if (g.k === 'box') {
      R.showBox(null); if (!g.shift && !g.alt) R.selected.clear();
      let L = []; if (!g.moved) { if (g.hit) L = [g.hit]; }
      else { const x0 = Math.min(g.a.x, g.b.x), x1 = Math.max(g.a.x, g.b.x), z0 = Math.min(g.a.z, g.b.z), z1 = Math.max(g.a.z, g.b.z); for (const e of w.map.values()) if (e.x >= x0 && e.x <= x1 && e.z >= z0 && e.z <= z1 && (!oneLevel || e.y === g.a.y)) L.push(e); }
      L.forEach(e => g.alt ? R.selected.delete(e) : R.selected.add(e)); selbar();
    }
    if (g.k === 'maybe' && g.px < 6) { ui.inspect(g.e || null); if (g.e) snd.place(); }
  }
  function pickup(e) { if (!e) return; w.remove([e]); snd.take(); }
  function turn(back) {
    const k = back ? 3 : 1;
    if (tool.k === 'place') rot = (rot + k) % 4;
    else if (tool.k === 'paste' || tool.k === 'move') { tool.rot = (tool.rot + k) % 4; tool.bp = World.rotate(tool.src, tool.rot); }
    else { const e = (hover && hover.ray && hover.ray.e) || ui.ins; if (e && !D.PARTS[e.t].paint) { e.d = (e.d + k) % 4; w.touch(); snd.place(); } }
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', e => {
    e.preventDefault(); if (document.activeElement) document.activeElement.blur();
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true;
    if (me.on && !document.pointerLockElement && e.button === 0 && !me.noLock) { lock(); return; }
    if (e.button === 0) leftDown(e.shiftKey, e.altKey);
    else drag = { k: e.button === 2 ? 'orbit' : 'pan', px: 0 };
  });
  addEventListener('mouseup', e => {
    const g = drag;
    if (g && g.k === 'orbit') { drag = null; if (g.px < 5 && e.button === 2) { updateHover(); if (tool.k === 'paste' || tool.k === 'move') setTool({ k: 'select' }); else if (hover && hover.ray && hover.ray.e) pickup(hover.ray.e); } }
    else if (g && g.k === 'pan') drag = null; else if (e.button === 0) leftUp();
  });
  addEventListener('mousemove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = e.target === canvas;
    const dx = e.movementX || 0, dy = e.movementY || 0, locked = !!document.pointerLockElement;
    if (drag && drag.px !== undefined) drag.px += Math.abs(dx) + Math.abs(dy);
    if (me.on) { if (locked || (drag && drag.k === 'orbit')) { me.yaw -= dx * 0.0025; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * 0.0025)); } }
    else if (drag && drag.k === 'orbit') { cam.yaw -= dx * 0.006; cam.pitch = Math.max(0.08, Math.min(1.54, cam.pitch + dy * 0.006)); }
    else if (drag && (drag.k === 'pan' || (drag.k === 'maybe' && drag.px > 6))) pan(-dx * cam.dist * 0.0013, dy * cam.dist * 0.0013 / Math.max(0.4, Math.sin(cam.pitch)));
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); if (me.on) { const f = w.hotbar.map((t, i) => t ? i : -1).filter(i => i >= 0); if (f.length) { const i = f[(f.indexOf(ui.slot) + (e.deltaY > 0 ? 1 : f.length - 1) + (ui.slot == null && e.deltaY < 0 ? 1 : 0)) % f.length]; if (i !== ui.slot) hold(w.hotbar[i], i); } return; }
    cam.dist = Math.max(3, Math.min(150, cam.dist * Math.exp(Math.sign(e.deltaY) * Math.min(100, Math.abs(e.deltaY)) * 0.0013)));
  }, { passive: false });
  function pan(r, f) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), h = w.half + 4; cam.x = Math.max(-h, Math.min(h, cam.x + r * c - f * s)); cam.z = Math.max(-h, Math.min(h, cam.z - r * s - f * c)); }

  // ---- Walking ----
  function lock() { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { me.noLock = true; ui.toast('Hold the right mouse button to look around'); }); } catch (e) { me.noLock = true; } }
  function walk() {
    me.on = !me.on; $('#cross').hidden = !me.on; $('#bWalk').classList.toggle('on', me.on); drag = null;
    if (me.on) { me.x = cam.x; me.z = cam.z; me.y = 0; me.yaw = cam.yaw; me.pitch = -0.25; me.vy = 0; clampMe(); while (hits(me.x, me.y, me.z) && me.y < 30) me.y += 0.5; lock(); }
    else { if (document.pointerLockElement) document.exitPointerLock(); cam.x = me.x; cam.z = me.z; cam.yaw = me.yaw; }
  }
  function clampMe() { const h = w.half - 0.3; me.x = Math.max(-h, Math.min(h, me.x)); me.z = Math.max(-h, Math.min(h, me.z)); }
  function hits(px, py, pz) {
    const r = 0.25; if (py < 0) return true;
    for (let x = Math.floor(px - r); x <= Math.floor(px + r); x++) for (let z = Math.floor(pz - r); z <= Math.floor(pz + r); z++) for (let y = Math.floor(py); y <= Math.floor(py + 1.55); y++) { const e = w.at(x, y, z); if (e && py < y + D.PARTS[e.t].h - 1e-4 && py + 1.55 > y) return true; }
    return false;
  }
  function stepWalk(dt) {
    let f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const n = Math.hypot(f, r) || 1, sp = keys.ShiftLeft ? 9 : 5.2; f *= sp / n; r *= sp / n;
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw); let vx = r * c - f * s, vz = -r * s - f * c;
    if (me.ground) { const e = w.at(Math.floor(me.x), Math.floor(me.y + 0.01), Math.floor(me.z)); if (e && e.k === 'belt') { vx += DIR[e.d][0] * D.BELT_SPEED; vz += DIR[e.d][1] * D.BELT_SPEED; } }
    const go = (x, z) => { if (!hits(x, me.y, z)) { me.x = x; me.z = z; } else if (me.ground && !hits(x, me.y + 0.32, z)) { me.y += 0.32; me.x = x; me.z = z; } };
    go(me.x + vx * dt, me.z); go(me.x, me.z + vz * dt); clampMe();
    if (keys.Space && me.ground) { me.vy = 7.2; me.ground = false; }
    me.vy -= 20 * dt; const ny = me.y + me.vy * dt;
    if (hits(me.x, ny, me.z)) { if (me.vy < 0) { me.ground = true; let lo = me.y, hi = ny; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (hits(me.x, m, me.z)) hi = m; else lo = m; } me.y = lo; } me.vy = 0; }
    else { me.y = ny; me.ground = false; }
    while (hits(me.x, me.y, me.z) && me.y < 30) me.y += 0.1;
  }
  function camera(dt) {
    if (me.on) {
      stepWalk(dt); const C = Math.cos(me.pitch); R.cam.position.set(me.x, me.y + 1.42, me.z);
      R.cam.lookAt(me.x - Math.sin(me.yaw) * C, me.y + 1.42 + Math.sin(me.pitch), me.z - Math.cos(me.yaw) * C); return;
    }
    const v = cam.dist * dt * (keys.ShiftLeft ? 1.8 : 0.9);
    pan(((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0)) * v, ((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0)) * v);
    cam.y += (level - cam.y) * Math.min(1, dt * 8);
    const C = Math.cos(cam.pitch); R.cam.position.set(cam.x + Math.sin(cam.yaw) * C * cam.dist, cam.y + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * C * cam.dist); R.cam.lookAt(cam.x, cam.y, cam.z);
  }

  // ---- Keyboard ----
  const TAB = { KeyB: 'shop', KeyI: 'inv', KeyU: 'up', KeyP: 'bp', KeyN: 're', KeyH: 'help' };
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' && e.target.type === 'text') return;
    const c = e.code;
    if (e.ctrlKey || e.metaKey) { if (c === 'KeyZ') { e.preventDefault(); const r = w.undo(); if (r === 'ok') { snd.take(); ui.toast('Undone'); } else bad(r === 'none' ? 'Nothing to undo' : 'You no longer have those parts'); } else if (c === 'KeyC' && tool.k === 'select') { e.preventDefault(); copy(); } else if (c === 'KeyV' && clip) { e.preventDefault(); startPaste(clip); } return; }
    if (c === 'Space' || c === 'Tab') e.preventDefault();
    keys[c] = true; if (e.repeat) return;
    if (/^Digit[1-9]$/.test(c)) { const i = +c[5] - 1, over = document.querySelector('.cell:hover'); if (over) { w.hotbar[i] = over.dataset.part; ui.refresh(); snd.place(); } else if (w.hotbar[i]) hold(w.hotbar[i], i); else setTool({ k: 'none' }); }
    else if (TAB[c] || c === 'Tab') openTab(TAB[c] || 'inv');
    else if (c === 'KeyR') turn(e.shiftKey);
    else if (c === 'KeyE') level = Math.min(D.MAX_Y - 1, level + 1);
    else if (c === 'KeyQ') level = Math.max(0, level - 1);
    else if (c === 'KeyX') act('select'); else if (c === 'KeyF') walk(); else if (c === 'KeyL') act('onelevel');
    else if (c === 'KeyC' && tool.k === 'select') copy(); else if (c === 'KeyM' && tool.k === 'select') startMove(); else if (c === 'KeyV' && clip) startPaste(clip);
    else if (c === 'Delete' || c === 'Backspace') { if (tool.k === 'select') del(); else if (ui.ins) pickup(ui.ins); }
    else if (c === 'Escape') { if (tool.k === 'paste' || tool.k === 'move') setTool({ k: 'select' }); else if (tool.k !== 'none') setTool({ k: 'none' }); else if (ui.ins) ui.inspect(null); else if (ui.tab) ui.show(ui.tab); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  function openTab(t) { ui.show(t); if (ui.tab && document.pointerLockElement) document.exitPointerLock(); }

  // ---- Buttons ----
  function act(a, el) {
    const [k, x, y] = a.split(':');
    const spend = (ok, s) => { if (ok) { (s || snd.up)(); ui.refresh(); } else bad('Not enough money'); };
    switch (k) {
      case 'tab': openTab(x); break; case 'close': ui.show(ui.tab); break; case 'closeins': ui.inspect(null); break;
      case 'buy': { const ok = w.buy(x, +y); if (ok && !w.hotbar.includes(x)) { const i = w.hotbar.indexOf(null); if (i >= 0) w.hotbar[i] = x; } spend(ok, snd.buy); break; }
      case 'hold': { const i = w.hotbar.indexOf(x); hold(x, i >= 0 ? i : undefined); break; }
      case 'slot': if (w.hotbar[+x]) hold(w.hotbar[+x], +x); else openTab('inv'); break;
      case 'sellback': { const v = w.sellBack(x, 1e9); snd.buy(); ui.toast(`Sold for ${D.money(v)}`); ui.refresh(); break; }
      case 'up': spend(w.upgrade(x, y)); break; case 'upsell': spend(w.upgradeSell()); break; case 'plate': spend(w.upgradePlate()); break;
      case 'autobuy': w.settings.autobuy = el.checked; break; case 'sound': w.settings.sound = el.checked; break;
      case 'select': setTool({ k: ['select', 'paste', 'move'].includes(tool.k) ? 'none' : 'select' }); break; case 'walk': walk(); break;
      case 'onelevel': oneLevel = !oneLevel; selbar(); break; case 'copy': copy(); break; case 'move': startMove(); break; case 'del': del(); break;
      case 'savebp': w.bps.push({ name: 'Blueprint ' + (w.bps.reduce((m, b) => Math.max(m, +(/^Blueprint (\d+)$/.exec(b.name) || [0, 0])[1]), 0) + 1), parts: World.blueprint(selection()) }); snd.up(); ui.toast('Blueprint saved. Press P to see it', 'good'); ui.refresh(); save(); break;
      case 'usebp': startPaste(w.bps[+x].parts); break; case 'delbp': w.bps.splice(+x, 1); ui.sig = ''; ui.refresh(); break;
      case 'recipe': if (ui.ins) { w.setRecipe(ui.ins, x); snd.place(); ui.refresh(); } break;
      case 'turn': if (ui.ins) { ui.ins.d = (ui.ins.d + 1) % 4; w.touch(); snd.place(); } break; case 'pickup': pickup(ui.ins); ui.refresh(); break;
      case 'goalskip': w.goal++; break;
      case 'rebirth': if (!w.canRebirth()) return bad('Not enough money'); if (!ui.arm) { ui.arm = 1; ui.refresh(); return; } setTool({ k: 'none' }); ui.inspect(null); w.rebirth(); level = 0; snd.up(); ui.show('re'); ui.toast(`Rebirth ${w.rebirths}! Everything now sells for ×${D.fmt(D.rebirthMult(w.rebirths))}`, 'good'); save(); break;
      case 'wipe': if (!ui.arm) { ui.arm = 1; ui.refresh(); return; } canSave = false; localStorage.removeItem(SAVE); location.reload(); break;
    }
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; act(b.dataset.act, b); if (b.blur && b.type !== 'checkbox') b.blur(); });
  document.addEventListener('dragstart', e => { const s = e.target.closest('[data-part],[data-slot]'); if (!s) return; e.dataTransfer.setData('text/plain', s.dataset.part ? 'p:' + s.dataset.part : 's:' + s.dataset.slot); });
  document.addEventListener('dragover', e => { const s = e.target.closest && e.target.closest('.slot'); document.querySelectorAll('.slot.drop').forEach(x => x !== s && x.classList.remove('drop')); if (s) { e.preventDefault(); s.classList.add('drop'); } });
  document.addEventListener('drop', e => { const s = e.target.closest('.slot'); if (!s) return; e.preventDefault(); const [k, v] = e.dataTransfer.getData('text/plain').split(':'), i = +s.dataset.slot; if (k === 'p' && D.PARTS[v]) w.hotbar[i] = v; else if (k === 's') { const t = w.hotbar[i]; w.hotbar[i] = w.hotbar[+v]; w.hotbar[+v] = t; } ui.hsig = ''; ui.refresh(); });

  // ---- First goals ----
  const has = (t, n) => { let c = 0; for (const e of w.map.values()) if (e.t === t && ++c >= n) return true; return false; };
  const GOALS = [
    ['Press 1 and click the plate to place an Iron Miner. Press R to turn it.', () => has('miner_iron', 1)],
    ['Press 3 and place your Seller a few squares from the miner.', () => has('seller', 1)],
    ['Press 2 and drag a belt from the miner\'s yellow spout to the Seller.', () => w.run > 0],
    ['Open the shop (B) and buy a Smelter. Put it between the miner and the Seller to sell ingots for 4 times as much.', () => w.stats.sold.iron_ingot],
    ['Open Upgrades (U) and level something up.', () => w.sellLevel > 1 || Object.keys(w.up).length],
    ['Press X, drag over your factory, then press C to copy it. Click to paste.', () => w.stats.pasted],
    ['Make your base plate bigger in Upgrades (U).', () => w.plate > 0],
    ['Make steel: send iron ingots and coal into a Steel Forge.', () => w.stats.sold.steel],
    ['Go up a floor: stack two Lifts, then bring items back down with a Dropper.', () => has('lift', 2) && has('dropper', 1)],
    ['Build an Assembler and sell a Circuit or a Motor.', () => w.stats.sold.circuit || w.stats.sold.motor],
    ['Save up for your first rebirth (N) to unlock gold.', () => w.rebirths > 0],
  ];
  function goals() { while (GOALS[w.goal] && GOALS[w.goal][1]()) { w.goal++; if (w.goal > 1) snd.buy(); } const g = GOALS[w.goal]; $('#goal').hidden = !g; if (g && $('#goalText').textContent !== g[0]) $('#goalText').textContent = g[0]; }

  // ---- Main loop ----
  let last = performance.now(), slow = 0, saveT = 0, popT = 0;
  function simulate(dt) { let n = Math.ceil(dt / 0.034); const s = dt / n; while (n--) w.step(s); }
  function frame(now) {
    requestAnimationFrame(frame); const gap = Math.min(120, (now - last) / 1000); last = now; if (gap <= 0) return; const dt = Math.min(gap, 0.05);
    simulate(gap); camera(dt); R.cam.updateMatrixWorld(); updateHover();
    if (drag && drag.k === 'paint' && !drag.stop && hover && inPlate(hover.c)) paintTo(hover.c);
    R.draw(dt);
    const h = $('#hint'); if (h.textContent !== hintMsg) h.textContent = hintMsg; h.classList.toggle('bad', hintBad);
    $('#money').textContent = D.money(w.money);
    slow += gap; if (slow > 0.2) { slow = 0; ui.refresh(); goals(); $('#rate').textContent = `${D.money(w.income())} a second` + (w.rebirths ? `, ×${D.fmt(D.rebirthMult(w.rebirths))} rebirth` : ''); }
    popT += gap; if (popT > 0.7) { popT = 0; for (const e of w.list) if (e.pop) { const p = R.toScreen(e.x + 0.5, e.y + 1.2, e.z + 0.5); if (p.ok) ui.float(p.x - 14, p.y - 12, '+' + D.money(e.pop)); e.pop = 0; } }
    saveT += gap; if (saveT > 10) { saveT = 0; save(); }
  }
  // Keep earning while the tab is in the background
  setInterval(() => { if (!document.hidden) return; const n = performance.now(), g = Math.min(120, (n - last) / 1000); last = n; if (g > 0) simulate(g); }, 1000);
  addEventListener('beforeunload', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('resize', () => R.resize());
  setTool({ k: 'none' }); goals(); requestAnimationFrame(frame);
  window.game = { w, R, ui, cam, me, setTool, act }; // handy for the browser console
};
