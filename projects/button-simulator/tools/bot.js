// Balance bot: plays the rules greedily and prints when each area opens. Needs only Node:
//   node tools/bot.js [hours] [traceFromHour]
// Reads the numbers straight out of src/shared/Config.luau; mirrors the rules in Economy.luau.
const fs = require('fs'), path = require('path');
const HOURS = +process.argv[2] || 100, TRACE = +process.argv[3] || 1e9;
let src = fs.readFileSync(path.join(__dirname, '../src/shared/Config.luau'), 'utf8');
if (process.env.PATCH) for (const [a, b] of JSON.parse(process.env.PATCH)) { if (!src.includes(a)) throw 'PATCH ' + a; src = src.replace(a, b); }
// Luau table literals -> JS
src = src.replace(/"[^"\n]*"|--[^\n]*/g, m => m[0] === '-' ? '' : m).replace(/^local function rgb.*$/m, '')
  .replace(/^local Config = \{\}/m, 'const Config = {}').replace(/^return Config/m, '').replace(/rgb\([^)]*\)/g, '0');
const strs = []; src = src.replace(/"[^"\n]*"/g, m => `\u0001${strs.push(m) - 1}\u0001`);
let out = '', stack = [];
for (let i = 0; i < src.length; i++) {
  const c = src[i];
  if (c === '{') { // array unless it holds key = value at this depth
    let d = 0, j = i, arr = true;
    for (; j < src.length; j++) { const e = src[j]; if (e === '{') d++; else if (e === '}') { if (--d === 0) break; } else if (e === '=' && d === 1) arr = false; }
    if (/^\{\s*\}/.test(src.slice(i))) arr = false;
    stack.push(arr); out += arr ? '[' : '{';
  } else if (c === '}') out += stack.pop() ? ']' : '}';
  else if (c === '=' && stack.length) out += ':'; else out += c;
}
out = out.replace(/\u0001(\d+)\u0001/g, (_, k) => strs[k]);
const Config = new Function(out + ';return Config')();

const ones = ['', 'U', 'D', 'T', 'Qd', 'Qn', 'Sx', 'Sp', 'Oc', 'No'], tens = ['', 'De', 'Vg', 'Tg', 'qg', 'Qg', 'sg', 'Sg', 'Og', 'Ng'], hund = ['', 'Ce', 'Du', 'Tr', 'Qa', 'Qi', 'Se', 'Si', 'Ot', 'Ni'];
const suf = n => n < 3 ? ['k', 'M', 'B'][n] : n < 1000 ? ones[n % 10] + tens[(n / 10 | 0) % 10] + hund[n / 100 | 0] : ((n / 1000 | 0) === 1 ? '' : suf(n / 1000 | 0)) + 'Mi' + ones[n % 10] + tens[(n / 10 | 0) % 10] + hund[(n % 1000) / 100 | 0];
const by = {}; for (let n = 0; n < 1000; n++) by[suf(n)] = n;
const Z = -9;
const parse = s => { const m = /^([\d.]+)([a-zA-Z]*)$/.exec(String(s)); if (!m || (m[2] && !(m[2] in by))) throw 'bad ' + s; return +m[1] <= 0 ? Z : Math.log10(+m[1]) + (m[2] ? by[m[2]] * 3 + 3 : 0); };
const num = l => { if (l <= Z + .01) return '0'; const e = l < 3 - 1e-9 ? 0 : Math.floor(l / 3 + 1e-9); return +(10 ** (l - e * 3)).toFixed(2) + (e ? suf(e - 1) : ''); };
const T = Config.Tiers, N = T.length, idx = {}; T.forEach((t, i) => idx[t.Key] = i);
const arr = o => { const a = new Array(N).fill(0); for (const k in o) { if (!(k in idx)) throw k; a[idx[k]] = parse(o[k]); } return a; };
const up = T.map(() => []); T.forEach((t, i) => { for (const k in t.Boosts) up[idx[k]].push([i, parse(t.Boosts[k])]); });
const ev = Config.Event.Enabled ? arr(Config.Event.Boosts) : arr({});
const ach = Config.Achievements.map(a => ({ ...a, b: arr(a.Boosts), got: false })), rea = Config.Reality.map(r => ({ ...r, b: arr(r.Boosts) }));
const CHEAT = Math.log10(Config.GainBoost) + (+process.env.CHEAT || 0); // CHEAT = extra powers of ten on every gain, for testing
const base = ev.map(x => x + CHEAT), v = new Array(N);
const wipe = () => { v.fill(Z); v[1] = 0; }; wipe();
const add = (a, b) => { const h = Math.max(a, b), l = Math.min(a, b); return l <= Z + .01 || h - l > 17 ? h : h + Math.log10(1 + 10 ** (l - h)); };
const mult = i => { let m = base[i]; for (const [j, b] of up[i]) if (v[j] > Z + .01) m += v[j] + b; return m; };
const level = () => { let s = 0; for (const x of v) s += x > 15 ? x * 2.302585093 : Math.log(1 + 10 ** x); return 1 + .11 * s; };
const gain = p => p.gain + mult(p.i);
const HOLD = 2 * Config.BuysPerSecond, worth = p => gain(p) + (p.free ? Math.log10(HOLD) : 0); // free pads: stand on them for 2 seconds
const ok = p => (p.old === undefined || v.some((x, i) => i >= p.old && x >= -1e-9)) && (!p.need || v[p.need[0]] >= p.need[1] - 1e-9) && !(p.cap !== undefined && v[p.cap] >= -1e-9);
function buy(p) {
  if (!ok(p) || (!p.free && v[p.i - 1] < p.cost - 1e-9)) return false;
  const g = gain(p);
  if (!p.free) { if (p.i === 1) v[0] = p.cost >= v[0] - 1e-9 ? Z : v[0] + Math.log10(1 - 10 ** (p.cost - v[0])); else { v.fill(Z, 0, p.i); v[1] = 0; } }
  v[p.i] = add(v[p.i], g); return true;
}
const pads = a => [...a.Pads.flatMap(([k, s]) => s.trim().split(/\s+/).map(x => { const [c, g] = x.split('>'); return { i: idx[k], cost: parse(c), gain: parse(g) }; })),
  ...(a.Extra || []).map(e => ({ i: idx[e.Tier], gain: parse(e.Gain), free: !e.Cost, cost: e.Cost ? parse(e.Cost) : Z, need: [idx[e.Need[0]], parse(e.Need[1])], cap: e.Below1 ? idx[e.Below1] : undefined }))];

const PATIENCE = +process.env.PATIENCE || 200, DT = .2, open = T.map(() => []), special = []; let t = 0, best = 0, area = 0, busy = 0, resets = 0, peak = 0, peakAt = 0, run = 0, runAt = 0, reality = 0, lastR = 0; const first = {};
const log = m => console.log((t / 3600).toFixed(2).padStart(7) + 'h ' + m);
const STAY = process.env.STAY; // STAY=1: never walk back to an earlier world. STAY=off: the same without the best old buttons
function unlock() { while (Config.Areas[area] && best >= Config.Areas[area].Level) {
  if (STAY && area && !Config.Areas[area].Side) { // earlier buttons are now only reachable through the "best old buttons"
    if (STAY === 'off') { special.length = 0; open.forEach(l => l.length = 0); }
    const top = Math.max(...Config.Areas.slice(0, area).flatMap(a => a.Pads.map(x => idx[x[0]]))); for (const l of [...open, special]) for (const p of l) p.old = top;
  }
  log('area ' + (area + 1) + ' ' + Config.Areas[area].Name); for (const p of pads(Config.Areas[area])) (p.need ? special : open[p.i]).push(p); area++; } open.forEach(l => l.sort((a, b) => a.cost - b.cost)); }
unlock();
const pickIn = i => { let r; for (const p of open[i]) if (p.cost <= v[i - 1]) { if (ok(p)) r = p; } else break; return r; };
const LI = Math.log10(Config.BaseIncome * Config.PayoutsPerSecond * DT), started = Date.now();
for (let step = 1; step <= HOURS * 3600 / DT; step++) {
  t = step * DT; v[0] = add(v[0], LI + mult(0));
  if (step % 10 === 0) {
    const l = level(); best = Math.max(best, l); if (l > peak * 1.003) { peak = l; peakAt = t; } if (l > run * 1.002) { run = l; runAt = t; } unlock();
    for (const a of ach) if (!a.got && (a.Kind === 'Level' ? best >= a.Goal : v[idx[a.Stat]] >= 0 && (a.Kind === 'Stat' || t >= a.Goal))) { a.got = true; a.b.forEach((x, i) => base[i] += x); log('achievement ' + a.Id); }
    const r = rea[reality]; if (r && l >= r.Level) { reality++; wipe(); r.b.forEach((x, i) => base[i] += x); log('REALITY'); }
  }
  if (t < busy) continue;
  // stuck = lower stats only go in circles, so take the highest one
  const stalled = t - peakAt > 15, stuck = t - runAt > PATIENCE; let c, ratio = Math.log10(.02);
  for (let i = N - 1; i >= 1; i--) {
    let p = i > 1 ? pickIn(i) : undefined; // normal pad, or a special pad if it gives more
    for (const q of special) if (q.i === i && (q.free || (i > 1 && v[i - 1] >= q.cost)) && ok(q) && (!p || worth(q) > worth(p))) p = q;
    if (!p) continue; const r = worth(p) - v[i]; if (p.free && r < .3) continue; if (r >= 0) { c = p; break; } if (stuck && r > ratio) { c = p; run = 0; runAt = t; break; } if (stalled && r > ratio) { c = p; ratio = r; } }
  if (c) {
    if (t > TRACE * 3600 && t < TRACE * 3600 + 900) log(`+${(t - lastR).toFixed(0)}s L${level().toFixed(0)} ${T[c.i].Key} ${num(c.cost)} +${num(gain(c))} | ${v.filter(x => x > -1).map(num).join(' ')}`); lastR = t;
    for (let k = c.free ? HOLD : 1; k > 0; k--) buy(c); if (!c.free) { peak = 0; peakAt = t; } busy = t + 2; resets++; if (!first[c.i]) { first[c.i] = 1; log('  first ' + T[c.i].Key); }
  } else { const p = pickIn(1); if (p) for (let k = 0; k < Config.BuysPerSecond * DT; k++) buy(p); }
  if (step % 5000 === 0 && Date.now() - started > 14000) break;
}
log(`END level ${level().toFixed(1)} best ${best.toFixed(1)} resets ${resets}`);
console.log(T.map((x, i) => x.Key + '=' + num(v[i])).join(' '));
