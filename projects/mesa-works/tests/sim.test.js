// Run with: node --test tests/
const test = require('node:test'), A = require('node:assert');
const D = require('../js/data.js'), World = require('../js/sim.js');
const mk = () => { const w = new World(); w.money = 1e15; w.plate = 3; w.rebirths = 5; w.settings.autobuy = true; return w; };
const put = (w, t, x, y, z, d, r) => { const q = w.place(t, x, y, z, d, r); A.ok(q.e, t + ' ' + q.err); return q.e; };
const run = (w, s) => { for (let i = 0; i < s * 30; i++) w.step(1 / 30); };
const E = 1, S = 2, W = 3, N = 0;

test('level 8 matches the requested numbers', () => {
  A.equal(D.SPEED[7], 2500); A.equal(D.BONUS[7], 200); A.equal(D.SELL[7], 1500);
  for (const a of [D.SPEED, D.BONUS, D.SELL]) A.equal(a.length, 10);
});
test('miner to belt to seller earns money', () => {
  const w = mk(); w.rebirths = 0;
  put(w, 'miner_iron', 0, 0, 0, E); put(w, 'belt', 1, 0, 0, E); put(w, 'belt', 2, 0, 0, E); put(w, 'seller', 3, 0, 0, N);
  run(w, 60); A.ok(w.run >= 28 && w.run <= 30, 'earned ' + w.run);
});
test('max level production is not lost on belts', () => {
  const w = mk(); w.rebirths = 0; w.up.miner_iron = { s: 10, b: 10 };
  put(w, 'miner_iron', 0, 0, 0, E); for (let i = 1; i < 6; i++) put(w, 'belt', i, 0, 0, E); put(w, 'seller', 6, 0, 0, N);
  run(w, 60); const want = 60 / 2 * 61 * 5; A.ok(w.run > want * 0.9, w.run + ' of ' + want);
});
test('bonus gives exactly 3x at level 8 and speed 26x', () => {
  const w = mk(); w.rebirths = 0; w.up.miner_iron = { s: 8, b: 8 };
  put(w, 'miner_iron', 0, 0, 0, E); put(w, 'seller', 1, 0, 0, N); run(w, 100);
  A.ok(Math.abs(w.run - 100 / 2 * 26 * 3) < 10, w.run);
});
test('lift carries up, dropper brings down', () => {
  const w = mk(); w.rebirths = 0;
  put(w, 'miner_iron', 0, 0, 0, E);
  for (let y = 0; y < 4; y++) put(w, 'lift', 1, y, 0, E);
  put(w, 'belt', 2, 3, 0, E); put(w, 'dropper', 3, 3, 0, N);
  put(w, 'belt', 3, 0, 0, E); put(w, 'seller', 4, 0, 0, N);
  run(w, 60); A.ok(w.run >= 25, w.run);
});
test('full motor chain runs with splitters', () => {
  const w = mk(); w.rebirths = 0; for (const t of ['smelter', 'press', 'forge', 'assembler']) w.up[t] = { s: 4, b: 1 };
  // gear: iron -> smelt -> press -> assembler
  put(w, 'miner_iron', -5, 0, 0, E); put(w, 'smelter', -4, 0, 0, E); put(w, 'press', -3, 0, 0, E); put(w, 'assembler', -2, 0, 0, E, 'gear');
  put(w, 'assembler', -1, 0, 0, E, 'motor'); put(w, 'seller', 0, 0, 0, N);
  put(w, 'miner_copper', -1, 0, -3, S); put(w, 'smelter', -1, 0, -2, S); put(w, 'press', -1, 0, -1, S);
  put(w, 'miner_iron', -3, 0, 2, E); put(w, 'smelter', -2, 0, 2, E); put(w, 'forge', -1, 0, 2, N); put(w, 'miner_coal', 0, 0, 2, W); put(w, 'belt', -1, 0, 1, N);
  run(w, 120); A.ok(w.stats.sold.motor > 5, JSON.stringify(w.stats.sold));
});
test('sorter and splitter route items', () => {
  const w = mk();
  put(w, 'miner_iron', -2, 0, 0, E); put(w, 'miner_copper', -1, 0, 1, N); put(w, 'belt', -1, 0, 0, E);
  put(w, 'sorter', 0, 0, 0, E, 'iron_ore'); put(w, 'belt', 1, 0, 0, E); put(w, 'belt', 0, 0, 1, S);
  run(w, 10);
  A.ok(w.at(1, 0, 0).items.every(i => i.t === 'iron_ore') && w.at(1, 0, 0).items.length);
  A.ok(w.at(0, 0, 1).items.every(i => i.t === 'copper_ore') && w.at(0, 0, 1).items.length);
  const v = mk(); put(v, 'miner_iron', -1, 0, 0, E); put(v, 'splitter', 0, 0, 0, E); [[1, 0, E], [0, 1, S], [0, -1, N]].forEach(([x, z, d]) => put(v, 'belt', x, 0, z, d));
  run(v, 12); A.deepEqual([v.at(1, 0, 0).items.length, v.at(0, 0, 1).items.length, v.at(0, 0, -1).items.length].map(n => n > 0), [true, true, true]);
});
test('copy, rotate, paste, move, delete, undo', () => {
  const w = mk(); const a = put(w, 'belt', 0, 0, 0, E), b = put(w, 'belt', 1, 0, 0, E), c = put(w, 'seller', 2, 0, 0, N);
  const bp = World.blueprint([a, b, c]), r = World.rotate(bp, 1);
  A.deepEqual(r.map(q => [q.x, q.z, q.d]), [[0, 0, S], [0, 1, S], [0, 2, E]]);
  A.deepEqual(World.rotate(bp, 4), bp);
  A.ok(w.paste(r, 5, 0, 5).added); A.equal(w.map.size, 6);
  A.equal(w.paste(r, 5, 0, 5).err, 'blocked');
  A.ok(w.move([a, b, c], bp, 1, 0, 0, 0)); A.equal(w.at(0, 0, 0), undefined); A.equal(w.at(3, 0, 0), c);
  const inv = w.count('belt'); A.equal(w.remove([a, b, c]), 3); A.equal(w.count('belt'), inv + 2);
  w.undo(); A.equal(w.at(3, 0, 0), c); w.undo(); A.equal(w.at(2, 0, 0), c); w.undo(); A.equal(w.map.size, 3);
});
test('rebirth resets, boosts, unlocks', () => {
  const w = new World(); w.rebirths = 0; A.equal(w.buy('miner_gold', 1), false);
  w.money = 1e6; w.place('miner_iron', 0, 0, 0, 0); w.sellLevel = 5; w.plate = 2; A.ok(w.rebirth());
  A.equal(w.map.size, 0); A.equal(w.sellLevel, 1); A.equal(w.sellMult(), 2); A.equal(w.plate, 2); A.ok(w.unlocked('miner_gold'));
});
test('save and load round trip', () => {
  const w = mk(); put(w, 'belt', 0, 0, 0, E); put(w, 'assembler', 1, 0, 0, E, 'circuit');
  const v = new World(); A.ok(v.load(w.save())); A.equal(v.save(), w.save());
});
test('every recipe and part refers to real things', () => {
  for (const r of Object.values(D.RECIPES)) { A.ok(D.PARTS[r.m]); for (const t in { ...r.in, ...r.out }) A.ok(D.ITEMS[t], t); }
  for (const p of Object.values(D.PARTS)) if (p.ore) A.ok(D.ITEMS[p.ore]);
});
