// The factory itself: placing parts, moving items, money. No graphics in here.
(function (root) {
  const D = root.FD || require('./data.js');
  const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 0 north, 1 east, 2 south, 3 west
  const key = (x, y, z) => (x + 128) + (z + 128) * 256 + y * 65536;
  const opp = d => (d + 2) % 4;
  const UP = 4, DOWN = 5;

  class World {
    constructor() {
      this.map = new Map(); this.version = 0; this.dirty = true; this.list = [];
      this.rebirths = 0; this.plate = 0; this.bps = []; this.undoStack = [];
      this.hotbar = ['miner_iron', 'belt', 'seller', null, null, null, null, null, null];
      this.cfg = { assembler: 'gear', block: D.COLORS[0], glass: D.COLORS[6], light: D.COLORS[4] };
      this.settings = { autobuy: false, sound: true };
      this.stats = { total: 0, sold: {}, pasted: 0 };
      this.goal = 0; this.time = 0; this.onSell = null;
      this.freshRun();
    }
    freshRun() {
      this.map.clear(); this.undoStack.length = 0; this.touch();
      this.money = D.startCash(this.rebirths);
      this.inv = Object.assign({}, D.STARTER);
      this.up = {}; this.sellLevel = 1; this.run = 0;
      this.ring = new Array(10).fill(0); this.ringT = 0;
    }
    touch() { this.dirty = true; this.version++; }

    // ---- Upgrades ----
    lvl(t, w) { const u = this.up[t]; return u ? u[w] : 1; }
    speed(t) { return 1 + D.SPEED[this.lvl(t, 's') - 1] / 100; }
    bonus(t) { return 1 + D.BONUS[this.lvl(t, 'b') - 1] / 100; }
    sellMult() { return D.SELL[this.sellLevel - 1] / 100 * D.rebirthMult(this.rebirths); }
    upCost(t, w) {
      const l = this.lvl(t, w);
      if (l >= D.MAX_LEVEL) return Infinity;
      return Math.round(D.PARTS[t].cost * D.UP_COST[l - 1] * (w === 'b' ? D.BONUS_COST_MULT : 1));
    }
    upgrade(t, w) {
      const c = this.upCost(t, w);
      if (!this.unlocked(t) || !(c <= this.money)) return false;
      this.money -= c;
      (this.up[t] = this.up[t] || { s: 1, b: 1 })[w]++;
      return true;
    }
    sellCost() { return this.sellLevel >= D.MAX_LEVEL ? Infinity : D.SELL_COST[this.sellLevel - 1]; }
    upgradeSell() {
      const c = this.sellCost(); if (!(c <= this.money)) return false;
      this.money -= c; this.sellLevel++; return true;
    }
    plateCost() { const p = D.PLATES[this.plate + 1]; return p ? p.cost : Infinity; }
    upgradePlate() {
      const c = this.plateCost(); if (!(c <= this.money)) return false;
      this.money -= c; this.plate++; this.version++; return true;
    }
    get half() { return D.PLATES[this.plate].size / 2; }
    unlocked(t) { return D.PARTS[t].tier <= this.rebirths; }

    // ---- Shop and inventory ----
    count(t) { return this.inv[t] || 0; }
    buy(t, n) {
      const c = D.PARTS[t].cost * n;
      if (!this.unlocked(t) || c > this.money) return false;
      this.money -= c; this.give(t, n); return true;
    }
    give(t, n) { this.inv[t] = this.count(t) + n; }
    sellBack(t, n) {
      n = Math.min(n, this.count(t)); if (!n) return 0;
      this.inv[t] -= n; const v = D.PARTS[t].cost * n * 0.5; this.money += v; return v;
    }

    // ---- Placing ----
    at(x, y, z) { return this.map.get(key(x, y, z)); }
    inBounds(x, y, z) { const h = this.half; return x >= -h && x < h && z >= -h && z < h && y >= 0 && y < D.MAX_Y; }
    free(x, y, z) { return this.inBounds(x, y, z) && !this.at(x, y, z); }
    add(e) {
      const p = D.PARTS[e.t];
      e.k = p.k;
      if (e.k === 'miner' || e.k === 'machine') { e.in = e.in || {}; e.out = e.out || {}; e.prog = e.prog || 0; e.frac = e.frac || 0; }
      else if (e.k !== 'deco' && e.k !== 'seller') { e.items = e.items || []; e.rr = e.rr || 0; e.L = 1; }
      this.map.set(key(e.x, e.y, e.z), e); this.touch(); return e;
    }
    make(t, x, y, z, d, r) {
      if (r === undefined || r === null) r = this.cfg[t] || null;
      return { t, x, y, z, d: d || 0, r };
    }
    place(t, x, y, z, d, r) {
      if (!this.unlocked(t)) return { err: 'locked' };
      if (!this.free(x, y, z)) return { err: 'blocked' };
      if (!this.count(t)) {
        if (!this.settings.autobuy) return { err: 'empty' };
        if (!this.buy(t, 1)) return { err: 'money' };
      }
      this.inv[t]--;
      const e = this.add(this.make(t, x, y, z, d, r));
      this.pushUndo({ added: [e] });
      return { e };
    }
    remove(ents) {
      ents = ents.filter(e => this.at(e.x, e.y, e.z) === e);
      if (!ents.length) return 0;
      for (const e of ents) { this.map.delete(key(e.x, e.y, e.z)); this.give(e.t, 1); if (e.items) e.items.length = 0; }
      this.touch(); this.pushUndo({ removed: ents });
      return ents.length;
    }
    // Copy: a list of parts measured from the corner of the selection
    static blueprint(ents) {
      const mx = Math.min(...ents.map(e => e.x)), my = Math.min(...ents.map(e => e.y)), mz = Math.min(...ents.map(e => e.z));
      return ents.map(e => ({ t: e.t, x: e.x - mx, y: e.y - my, z: e.z - mz, d: e.d, r: e.r }));
    }
    static rotate(bp, k) {
      k = ((k % 4) + 4) % 4;
      let out = bp.map(b => Object.assign({}, b));
      for (let i = 0; i < k; i++) out.forEach(b => { const x = b.x; b.x = -b.z; b.z = x; b.d = (b.d + 1) % 4; });
      if (!out.length) return out;
      const mx = Math.min(...out.map(b => b.x)), mz = Math.min(...out.map(b => b.z));
      out.forEach(b => { b.x -= mx; b.z -= mz; });
      return out;
    }
    quote(bp) {
      const need = {}, buy = {}; let cost = 0, locked = false;
      for (const b of bp) { need[b.t] = (need[b.t] || 0) + 1; if (!this.unlocked(b.t)) locked = true; }
      for (const t in need) { const m = Math.max(0, need[t] - this.count(t)); if (m) { buy[t] = m; cost += m * D.PARTS[t].cost; } }
      return { need, buy, cost, locked };
    }
    canPaste(bp, ox, oy, oz) { return bp.every(b => this.free(b.x + ox, b.y + oy, b.z + oz)); }
    paste(bp, ox, oy, oz) {
      const q = this.quote(bp);
      if (q.locked) return { err: 'locked' };
      if (!this.canPaste(bp, ox, oy, oz)) return { err: 'blocked' };
      if (q.cost > this.money) return { err: 'money', cost: q.cost };
      this.money -= q.cost;
      for (const t in q.buy) this.give(t, q.buy[t]);
      const added = bp.map(b => { this.inv[b.t]--; return this.add(this.make(b.t, b.x + ox, b.y + oy, b.z + oz, b.d, b.r)); });
      this.pushUndo({ added }); this.stats.pasted++;
      return { added, cost: q.cost };
    }
    // Move: ents[i] goes to spot bp[i] (same order as blueprint(ents))
    canMove(ents, bp, ox, oy, oz) {
      const own = new Set(ents);
      return bp.every(b => {
        const x = b.x + ox, y = b.y + oy, z = b.z + oz;
        if (!this.inBounds(x, y, z)) return false;
        const e = this.at(x, y, z); return !e || own.has(e);
      });
    }
    move(ents, bp, ox, oy, oz, k) {
      if (!this.canMove(ents, bp, ox, oy, oz)) return false;
      const old = ents.map(e => ({ e, x: e.x, y: e.y, z: e.z, d: e.d }));
      this.relocate(ents.map((e, i) => ({ e, x: bp[i].x + ox, y: bp[i].y + oy, z: bp[i].z + oz, d: bp[i].d })), k || 0);
      this.pushUndo({ moved: old, k: -(k || 0) });
      return true;
    }
    relocate(spots, k) {
      k = ((k % 4) + 4) % 4;
      for (const s of spots) this.map.delete(key(s.e.x, s.e.y, s.e.z));
      for (const s of spots) {
        const e = s.e; e.x = s.x; e.y = s.y; e.z = s.z; e.d = s.d;
        if (e.items) for (const it of e.items) { if (it.f < 4) it.f = (it.f + k) % 4; if (it.o != null) it.o = (it.o + k) % 4; }
        this.map.set(key(e.x, e.y, e.z), e);
      }
      this.touch();
    }
    pushUndo(a) { this.undoStack.push(a); if (this.undoStack.length > 100) this.undoStack.shift(); }
    undo() {
      const a = this.undoStack.pop(); if (!a) return 'none';
      if (a.added) {
        for (const e of a.added) if (this.at(e.x, e.y, e.z) === e) { this.map.delete(key(e.x, e.y, e.z)); this.give(e.t, 1); if (e.items) e.items.length = 0; }
        this.touch(); return 'ok';
      }
      if (a.removed) {
        const q = this.quote(a.removed);
        if (Object.keys(q.buy).length) { this.undoStack.push(a); return 'missing'; }
        for (const e of a.removed) { this.inv[e.t]--; this.add(e); }
        return 'ok';
      }
      this.relocate(a.moved, a.k); return 'ok';
    }

    // ---- Rebirth ----
    canRebirth() { return this.money >= D.rebirthCost(this.rebirths); }
    rebirth() { if (!this.canRebirth()) return false; this.rebirths++; this.freshRun(); return true; }

    // ---- Simulation ----
    topology() {
      this.dirty = false; this.list = [...this.map.values()];
      for (const e of this.list) {
        if (e.k === 'lift') {
          const a = this.at(e.x, e.y + 1, e.z);
          e.top = !(a && a.k === 'lift'); e.L = e.top ? 1 : 1.5;
        } else if (e.k === 'drop') {
          let y = e.y - 1, t = null;
          while (y >= 0 && !(t = this.at(e.x, y, e.z))) y--;
          e.tgt = t || null;
          const dist = e.y - (t ? y : 0);
          e.L = 0.5 + Math.max(0, t && !t.items ? dist - 0.7 : dist);
        }
        if (e.items) for (const it of e.items) if (it.p > e.L) it.p = e.L;
      }
    }
    recipes(e) {
      if (!D.PARTS[e.t].auto) return e.r && D.RECIPES[e.r] ? [D.RECIPES[e.r]] : [];
      return Object.values(D.RECIPES).filter(r => r.m === e.t && r.tier <= this.rebirths);
    }
    wants(e, t) { let q = 0; for (const r of this.recipes(e)) if (r.in[t]) q = Math.max(q, r.in[t]); return q; }
    canEnter(t, it, d) {
      if (!t) return false;
      switch (t.k) {
        case 'seller': return true;
        case 'miner': case 'deco': return false;
        case 'machine': {
          if (d === opp(t.d)) return false;
          const q = this.wants(t, it.t); return q > 0 && (t.in[it.t] || 0) < q * 60;
        }
        case 'belt': if (d === UP || d === opp(t.d)) return false; break;
        case 'lift': if (d === opp(t.d) && t.top) return false; break;
        case 'drop': if (d === UP) return false; break;
        case 'split': case 'sort': if (d !== t.d && d !== DOWN) return false; break;
      }
      const e0 = d < 4 ? 0 : 0.5;
      for (const o of t.items) if (Math.abs(o.p - e0) < D.GAP) return false;
      return true;
    }
    push(t, it, d, carry) {
      if (!this.canEnter(t, it, d)) return false;
      if (t.k === 'seller') { this.sell(t, it); return true; }
      if (t.k === 'machine') { t.in[it.t] = (t.in[it.t] || 0) + it.n; return true; }
      it.p = (d < 4 ? 0 : 0.5) + Math.min(carry || 0, 0.1); it.f = d; it.o = null;
      let i = t.items.length; while (i > 0 && t.items[i - 1].p < it.p) i--;
      t.items.splice(i, 0, it);
      return true;
    }
    sell(e, it) {
      const v = D.ITEMS[it.t].v * it.n * this.sellMult();
      this.money += v; this.run += v; this.stats.total += v; this.ring[0] += v;
      this.stats.sold[it.t] = (this.stats.sold[it.t] || 0) + it.n;
      e.pop = (e.pop || 0) + v;
    }
    income() { const f = this.ring.slice(1); return f.reduce((a, b) => a + b, 0) / f.length; }
    next(e, d) { return this.at(e.x + DIR[d][0], e.y, e.z + DIR[d][1]); }
    choose(e, it) {
      let outs;
      if (e.k === 'sort') outs = !e.r || e.r === it.t ? [e.d] : [(e.d + 1) % 4, (e.d + 3) % 4];
      else outs = [e.d, (e.d + 1) % 4, (e.d + 3) % 4];
      for (let i = 0; i < outs.length; i++) {
        const o = outs[(e.rr + i) % outs.length];
        if (this.canEnter(this.next(e, o), it, o)) { e.rr = (e.rr + i + 1) % outs.length; return o; }
      }
      return null;
    }
    handOver(e, it, carry) {
      if (e.k === 'drop') return this.push(e.tgt, it, DOWN, 0);
      if (e.k === 'lift' && !e.top) return this.push(this.at(e.x, e.y + 1, e.z), it, UP, carry);
      if (e.k === 'split' || e.k === 'sort') {
        if (this.push(this.next(e, it.o), it, it.o, carry)) return true;
        const alt = this.choose(e, it); if (alt != null) it.o = alt;
        return false;
      }
      return this.push(this.next(e, e.d), it, e.d, carry);
    }
    stepConveyor(e, dt) {
      const its = e.items, v = D.BELT_SPEED * dt, gate = e.k === 'split' || e.k === 'sort';
      for (let i = 0; i < its.length; i++) {
        const it = its[i]; let p = it.p + v;
        if (i > 0) p = Math.max(it.p, Math.min(p, its[i - 1].p - D.GAP));
        if (gate && it.o == null && p >= 0.5) { it.o = this.choose(e, it); if (it.o == null) p = Math.max(it.p, 0.5); }
        it.p = p;
        if (i === 0 && p >= e.L) {
          if (this.handOver(e, it, p - e.L)) { its.shift(); i--; }
          else it.p = e.L;
        }
      }
    }
    stepMaker(e, dt) {
      const part = D.PARTS[e.t], spd = this.speed(e.t), bon = this.bonus(e.t), miner = e.k === 'miner';
      let held = 0; for (const t in e.out) held += e.out[t];
      const cap = 40 * bon * Math.max(1, spd / 4);
      e.prog += dt * spd / part.time;
      e.busy = false;
      for (let guard = 0; guard < 400; guard++) {
        if (!e.cur) {
          if (held >= cap) { e.prog = 0; e.why = 'full'; break; }
          if (miner) e.cur = { out: { [part.ore]: 1 } };
          else {
            const rs = this.recipes(e);
            e.cur = rs.find(r => { for (const t in r.in) if ((e.in[t] || 0) < r.in[t]) return false; return true; }) || null;
            if (!e.cur) { e.prog = 0; e.why = rs.length ? 'wait' : 'recipe'; break; }
            for (const t in e.cur.in) e.in[t] -= e.cur.in[t];
          }
        }
        e.busy = true; e.why = 'run';
        if (e.prog < 1) break;
        e.prog -= 1;
        for (const t in e.cur.out) {
          // Part items add up: +15% bonus means an extra item every few crafts
          e.frac += e.cur.out[t] * bon + 1e-9; const n = Math.floor(e.frac); e.frac -= n;
          e.out[t] = (e.out[t] || 0) + n; held += n;
        }
        e.cur = null;
      }
      for (const t in e.out) {
        const n = e.out[t]; if (!n) { delete e.out[t]; continue; }
        if (this.push(this.next(e, e.d), { t, n }, e.d, 0)) { delete e.out[t]; break; }
      }
    }
    setRecipe(e, r) { e.r = r; if (e.in) { e.in = {}; e.cur = null; e.prog = 0; } this.cfg[e.t] = r; this.version++; }
    step(dt) {
      if (this.dirty) this.topology();
      this.time += dt; this.ringT += dt;
      while (this.ringT >= 1) { this.ringT -= 1; this.ring.pop(); this.ring.unshift(0); }
      for (const e of this.list) {
        if (e.items) { if (e.items.length) this.stepConveyor(e, dt); }
        else if (e.prog !== undefined) this.stepMaker(e, dt);
      }
    }

    // ---- Saving ----
    save() {
      return JSON.stringify({
        v: 1, money: this.money, inv: this.inv, up: this.up, sellLevel: this.sellLevel, plate: this.plate, run: this.run,
        rebirths: this.rebirths, bps: this.bps, hotbar: this.hotbar, cfg: this.cfg, settings: this.settings, stats: this.stats, goal: this.goal,
        ents: [...this.map.values()].map(e => [e.t, e.x, e.y, e.z, e.d, e.r]),
      });
    }
    load(json) {
      const s = JSON.parse(json); if (!s || s.v !== 1) return false;
      this.map.clear();
      for (const k of ['money', 'inv', 'up', 'sellLevel', 'plate', 'run', 'rebirths', 'bps', 'hotbar', 'goal']) if (s[k] !== undefined && s[k] !== null) this[k] = s[k];
      Object.assign(this.cfg, s.cfg); Object.assign(this.settings, s.settings); Object.assign(this.stats, s.stats);
      for (const a of s.ents) if (D.PARTS[a[0]]) this.add({ t: a[0], x: a[1], y: a[2], z: a[3], d: a[4], r: a[5] });
      this.touch(); return true;
    }
  }
  World.DIR = DIR;
  root.World = World;
  if (typeof module !== 'undefined') module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);
