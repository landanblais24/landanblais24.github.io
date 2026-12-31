// Rough estimate of how long each rebirth takes for a decent player. Run: node tests/pacing.js
const D = require('../js/data.js');
const oreMiner = {}; for (const t in D.PARTS) if (D.PARTS[t].ore) oreMiner[D.PARTS[t].ore] = t;
function crafts(p, rate, bon, acc) { // machine-seconds needed (at speed 1) to make `rate` of p per second
  const r = D.RECIPES[p], m = r ? r.m : oreMiner[p], per = (r ? r.out[p] : 1) * bon(m), c = rate / per;
  acc[m] = (acc[m] || 0) + c * D.PARTS[m].time;
  if (r) for (const i in r.in) crafts(i, c * r.in[i], bon, acc);
  return acc;
}
const ACT = 8; // seconds of building per decision
for (let n = 0; n < 7; n++) {
  let up = {}, sell = 1, money = D.startCash(n) + (n ? 0 : 50), t = 0, lines = {}, log = [];
  const L = (m, w) => (up[m] || { s: 1, b: 1 })[w];
  const prods = [...Object.keys(oreMiner).filter(o => D.PARTS[oreMiner[o]].tier <= n), ...Object.keys(D.RECIPES).filter(p => D.RECIPES[p].tier <= n && D.PARTS[D.RECIPES[p].m].tier <= n)];
  // owned machine counts per product line; rate in items/s = min over machines
  const rate = (ln, U) => { const a = crafts(ln.p, 1, m => 1 + D.BONUS[U(m, 'b') - 1] / 100, {}); let r = Infinity; for (const m in a) r = Math.min(r, (ln.m[m] || 0) * (1 + D.SPEED[U(m, 's') - 1] / 100) / a[m]); return r; };
  const inc = (U = L, s = sell) => Object.values(lines).reduce((q, ln) => q + rate(ln, U) * D.ITEMS[ln.p].v, 0) * D.SELL[s - 1] / 100 * D.rebirthMult(n);
  const goal = D.rebirthCost(n); let cur = 0;
  while (money < goal && t < 1e6) {
    const base = inc(); let best = null;
    const consider = (cost, gain, act, name) => { if (gain <= 0) return; const pay = cost / gain + Math.max(0, cost - money) / Math.max(base, 0.01) ; if (!best || pay < best.pay) best = { cost, gain, act, pay, name }; };
    for (const p of prods) for (const mult of [1, 4]) {
      const a = crafts(p, 1, m => 1 + D.BONUS[L(m, 'b') - 1] / 100, {}), sp = m => 1 + D.SPEED[L(m, 's') - 1] / 100;
      const ln = lines[p] || { p, m: {} }, last = D.RECIPES[p] ? D.RECIPES[p].m : oreMiner[p];
      const want = (rate(ln, L) || 0) + mult * sp(last) / (D.PARTS[last].time) * (D.RECIPES[p] ? D.RECIPES[p].out[p] : 1) * (1 + D.BONUS[L(last, 'b') - 1] / 100) * 0.999;
      let cost = 30 * mult; const m2 = {}; let cnt = 0;
      for (const m in a) { m2[m] = Math.max(ln.m[m] || 0, Math.ceil(want * a[m] / sp(m) - 1e-6)); const d = m2[m] - (ln.m[m] || 0); cost += d * D.PARTS[m].cost; cnt += Object.values(m2).reduce((x, y) => x + y, 0); }
      const tot = Object.values(m2).reduce((x, y) => x + y, 0); if (tot > 120) continue;
      consider(cost, (want - (rate(ln, L) || 0)) * D.ITEMS[p].v * D.SELL[sell - 1] / 100 * D.rebirthMult(n), () => { lines[p] = { p, m: m2 }; t += ACT * Math.min(8, Object.keys(a).length) ; }, 'line ' + p);
    }
    for (const m in D.PARTS) if (D.PARTS[m].time && D.PARTS[m].tier <= n) for (const w of ['s', 'b']) {
      const l = L(m, w); if (l >= 10) continue; const cost = D.PARTS[m].cost * D.UP_COST[l - 1] * (w === 'b' ? 1.5 : 1);
      consider(cost, inc((x, y) => L(x, y) + (x === m && y === w ? 1 : 0)) - base, () => { up[m] = up[m] || { s: 1, b: 1 }; up[m][w]++; }, m + w + (l + 1));
    }
    if (sell < 10) consider(D.SELL_COST[sell - 1], inc(L, sell + 1) - base, () => sell++, 'sell' + (sell + 1));
    if (!best || best.cost + goal / base * 0 > goal && base > 0) { t += (goal - money) / base; money = goal; break; }
    // stop investing when waiting is quicker
    if (base > 0 && (goal - money) / base < (goal - money + best.cost) / (base + best.gain)) { t += (goal - money) / base; break; }
    if (best.cost > money) { const w = (best.cost - money) / Math.max(base, 0.01); t += w; money += w * base; }
    const t0 = t; money -= best.cost; best.act(); money += (t - t0) * base; log.push(Math.round(t / 60 * 10) / 10 + 'm ' + best.name);
  }
  console.log(`Rebirth ${n + 1}: ${(t / 60).toFixed(1)} min, sell Lv${sell}, income ${D.money(inc())}/s, max upgrade Lv${Math.max(1, ...Object.values(up).flatMap(u => [u.s, u.b]))}\n   first: ${log.slice(0, 9).join(' | ')}\n   last: ${log.slice(-4).join(' | ')}`);
}
