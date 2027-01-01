// All game numbers live here. Change these to rebalance the game.
(function (root) {
  const D = {};

  // ---- Upgrades: the same 10-level table is used by every machine ----
  D.MAX_LEVEL = 10;
  //            Lv1  2   3    4    5    6    7     8     9     10
  D.SPEED =    [0,  50, 125, 250, 500, 900, 1500, 2500, 4000, 6000];  // % faster
  D.BONUS =    [0,  15, 30,  50,  75,  100, 150,  200,  300,  400];   // % more items
  D.SELL =     [100, 150, 225, 350, 500, 750, 1100, 1500, 2200, 3000]; // % sell price
  // Upgrade price = the machine's shop price x this (from level 1->2, 2->3, ...)
  D.UP_COST =  [15, 50, 175, 650, 2500, 10000, 45000, 200000, 1e6];
  D.BONUS_COST_MULT = 1.5;
  D.SELL_COST = [1500, 12000, 90000, 700000, 6e6, 6e7, 8e8, 1.2e10, 2e11];

  // ---- Items ----
  const I = (name, v, color, shape) => ({ name, v, color, shape });
  D.ITEMS = {
    iron_ore:     I('Iron Ore', 1, '#a8705a', 'ore'),
    coal:         I('Coal', 2, '#2f3336', 'ore'),
    copper_ore:   I('Copper Ore', 3, '#e08a4a', 'ore'),
    iron_ingot:   I('Iron Ingot', 4, '#b9c2c7', 'ingot'),
    copper_ingot: I('Copper Ingot', 10, '#e07b3c', 'ingot'),
    iron_plate:   I('Iron Plate', 12, '#cfd8dc', 'plate'),
    copper_wire:  I('Copper Wire', 14, '#f0934e', 'ring'),
    steel:        I('Steel', 34, '#6f8594', 'ingot'),
    gear:         I('Gear', 50, '#9fb0b8', 'gear'),
    circuit:      I('Circuit', 120, '#3fa45b', 'chip'),
    motor:        I('Motor', 420, '#3e78b8', 'drum'),
    gold_ore:     I('Gold Ore', 60, '#f2c033', 'ore'),
    gold_bar:     I('Gold Bar', 200, '#ffd24a', 'ingot'),
    processor:    I('Processor', 1800, '#7a4fb0', 'chip'),
    crystal:      I('Raw Crystal', 500, '#6fe0e8', 'gem'),
    lens:         I('Lens', 1800, '#b5f3f5', 'plate'),
    laser:        I('Laser', 14000, '#e8405f', 'drum'),
    titanium_ore: I('Titanium Ore', 4000, '#8e9bb5', 'ore'),
    titanium_bar: I('Titanium Bar', 14000, '#c4d0ea', 'ingot'),
    robot:        I('Robot', 160000, '#f29b38', 'bot'),
    uranium_ore:  I('Uranium Ore', 35000, '#7ccf3e', 'gem'),
    fuel_rod:     I('Fuel Rod', 130000, '#a6f25a', 'drum'),
    reactor:      I('Reactor', 1.2e6, '#4fc97a', 'gear'),
    void_ore:     I('Voidstone', 400000, '#6a3fd0', 'gem'),
    quantum_core: I('Quantum Core', 1.6e6, '#b07cff', 'gem'),
    android:      I('Android', 2.2e7, '#ff6fae', 'bot'),
  };

  // ---- Recipes. tier = how many rebirths you need ----
  const R = (m, tier, inp, out) => ({ m, tier, in: inp, out });
  D.RECIPES = {
    iron_ingot:   R('smelter', 0, { iron_ore: 1 }, { iron_ingot: 1 }),
    copper_ingot: R('smelter', 0, { copper_ore: 1 }, { copper_ingot: 1 }),
    gold_bar:     R('smelter', 1, { gold_ore: 1 }, { gold_bar: 1 }),
    titanium_bar: R('smelter', 3, { titanium_ore: 1 }, { titanium_bar: 1 }),
    iron_plate:   R('press', 0, { iron_ingot: 1 }, { iron_plate: 1 }),
    copper_wire:  R('press', 0, { copper_ingot: 1 }, { copper_wire: 2 }),
    steel:        R('forge', 0, { iron_ingot: 1, coal: 1 }, { steel: 1 }),
    gear:         R('assembler', 0, { iron_plate: 2 }, { gear: 1 }),
    circuit:      R('assembler', 0, { iron_plate: 1, copper_wire: 2 }, { circuit: 1 }),
    motor:        R('assembler', 0, { gear: 1, copper_wire: 2, steel: 1 }, { motor: 1 }),
    processor:    R('assembler', 1, { circuit: 2, gold_bar: 1 }, { processor: 1 }),
    lens:         R('cutter', 2, { crystal: 1 }, { lens: 1 }),
    laser:        R('assembler', 2, { lens: 1, processor: 1 }, { laser: 1 }),
    robot:        R('assembler', 3, { titanium_bar: 2, laser: 1, motor: 2 }, { robot: 1 }),
    fuel_rod:     R('enricher', 4, { uranium_ore: 1 }, { fuel_rod: 1 }),
    reactor:      R('assembler', 4, { fuel_rod: 2, titanium_bar: 2, processor: 2 }, { reactor: 1 }),
    quantum_core: R('fabricator', 5, { void_ore: 1 }, { quantum_core: 1 }),
    android:      R('assembler', 5, { quantum_core: 1, robot: 1, reactor: 1 }, { android: 1 }),
  };

  // ---- Things you can buy. k = how it behaves, h = height used for clicking and walking ----
  D.PARTS = {
    miner_iron:     { name: 'Iron Miner', cat: 'Miners', cost: 25, tier: 0, k: 'miner', ore: 'iron_ore', time: 2, h: 1, desc: 'Digs up iron ore.' },
    miner_copper:   { name: 'Copper Miner', cat: 'Miners', cost: 150, tier: 0, k: 'miner', ore: 'copper_ore', time: 2, h: 1, desc: 'Digs up copper ore.' },
    miner_coal:     { name: 'Coal Miner', cat: 'Miners', cost: 400, tier: 0, k: 'miner', ore: 'coal', time: 2, h: 1, desc: 'Digs up coal. You need it for steel.' },
    miner_gold:     { name: 'Gold Miner', cat: 'Miners', cost: 40000, tier: 1, k: 'miner', ore: 'gold_ore', time: 2, h: 1, desc: 'Digs up gold ore.' },
    miner_crystal:  { name: 'Crystal Miner', cat: 'Miners', cost: 1.5e6, tier: 2, k: 'miner', ore: 'crystal', time: 2, h: 1, desc: 'Digs up raw crystal.' },
    miner_titanium: { name: 'Titanium Miner', cat: 'Miners', cost: 5e7, tier: 3, k: 'miner', ore: 'titanium_ore', time: 2, h: 1, desc: 'Digs up titanium ore.' },
    miner_uranium:  { name: 'Uranium Miner', cat: 'Miners', cost: 1.5e9, tier: 4, k: 'miner', ore: 'uranium_ore', time: 2, h: 1, desc: 'Digs up uranium ore.' },
    miner_void:     { name: 'Void Miner', cat: 'Miners', cost: 5e10, tier: 5, k: 'miner', ore: 'void_ore', time: 2, h: 1, desc: 'Digs up voidstone.' },

    smelter:    { name: 'Smelter', cat: 'Machines', cost: 100, tier: 0, k: 'machine', auto: true, time: 2, h: 1, desc: 'Melts any ore into ingots.' },
    press:      { name: 'Press', cat: 'Machines', cost: 600, tier: 0, k: 'machine', auto: true, time: 2, h: 1, desc: 'Iron ingots become plates. Copper ingots become 2 wire.' },
    forge:      { name: 'Steel Forge', cat: 'Machines', cost: 2500, tier: 0, k: 'machine', auto: true, time: 3, h: 1, desc: 'Iron ingot + coal makes steel.' },
    assembler:  { name: 'Assembler', cat: 'Machines', cost: 6000, tier: 0, k: 'machine', time: 4, h: 1, desc: 'Builds the best items. Click it to pick a recipe.' },
    cutter:     { name: 'Crystal Cutter', cat: 'Machines', cost: 4e6, tier: 2, k: 'machine', auto: true, time: 2, h: 1, desc: 'Cuts raw crystal into lenses.' },
    enricher:   { name: 'Enricher', cat: 'Machines', cost: 4e9, tier: 4, k: 'machine', auto: true, time: 3, h: 1, desc: 'Turns uranium ore into fuel rods.' },
    fabricator: { name: 'Quantum Fabricator', cat: 'Machines', cost: 1.5e11, tier: 5, k: 'machine', auto: true, time: 3, h: 1, desc: 'Turns voidstone into quantum cores.' },
    seller:     { name: 'Seller', cat: 'Machines', cost: 200, tier: 0, k: 'seller', h: 1, desc: 'Sells anything you send into it, from any side.' },

    belt:     { name: 'Belt', cat: 'Transport', cost: 2, tier: 0, k: 'belt', h: 0.3, desc: 'Moves items. Drag to lay a line.' },
    lift:     { name: 'Lift', cat: 'Transport', cost: 25, tier: 0, k: 'lift', h: 1, desc: 'Stack 2 or more. Items ride up and leave the front of the top one.' },
    dropper:  { name: 'Dropper', cat: 'Transport', cost: 25, tier: 0, k: 'drop', h: 1, desc: 'Drops items straight down onto whatever is below it.' },
    splitter: { name: 'Splitter', cat: 'Transport', cost: 60, tier: 0, k: 'split', h: 0.75, desc: 'Takes items from the back, shares them front, left and right.' },
    sorter:   { name: 'Sorter', cat: 'Transport', cost: 150, tier: 0, k: 'sort', h: 0.75, desc: 'Your chosen item goes forward, the rest go left and right.' },

    block: { name: 'Building Block', cat: 'Building', cost: 3, tier: 0, k: 'deco', paint: true, h: 1, desc: 'A solid block for floors, walls and towers. Click it to paint.' },
    glass: { name: 'Glass Block', cat: 'Building', cost: 5, tier: 0, k: 'deco', paint: true, h: 1, desc: 'See-through block. Click it to tint.' },
    light: { name: 'Light Block', cat: 'Building', cost: 10, tier: 0, k: 'deco', paint: true, h: 1, desc: 'Glows. Click it to pick a color.' },
  };
  D.COLORS = ['#d8d3c6', '#8d979b', '#39444a', '#e8672a', '#f2b632', '#5fa35a', '#3e8fb0', '#c4483f', '#8a62b5', '#f4f1ea'];

  // ---- Base plate ----
  D.PLATES = [
    { size: 14, cost: 0 }, { size: 20, cost: 500 }, { size: 28, cost: 6000 }, { size: 36, cost: 80000 },
    { size: 48, cost: 2e6 }, { size: 60, cost: 1e8 }, { size: 80, cost: 1e10 }, { size: 100, cost: 1e12 },
  ];
  D.MAX_Y = 24;

  // ---- Rebirth ----
  D.REBIRTH_COST = [1e6, 4e7, 1.5e9, 5e10, 2.5e12];
  D.rebirthCost = n => n < 5 ? D.REBIRTH_COST[n] : 2.5e12 * Math.pow(40, n - 4);
  D.rebirthMult = n => Math.pow(2, n);
  D.startCash = n => n === 0 ? 60 : Math.round(D.rebirthCost(n - 1) * 0.02);
  D.STARTER = { miner_iron: 2, seller: 1, belt: 12 };

  D.BELT_SPEED = 2.6;  // cells per second
  D.GAP = 0.34;        // space between items on a belt

  const U = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  D.fmt = n => {
    if (!isFinite(n)) return '∞';
    if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
    let i = Math.min(U.length - 1, Math.floor(Math.log10(n) / 3));
    let v = n / Math.pow(1000, i);
    if (v >= 1000 && i === U.length - 1) return n.toExponential(2);
    return (v < 10 ? (Math.floor(v * 100) / 100).toFixed(2) : v < 100 ? (Math.floor(v * 10) / 10).toFixed(1) : Math.floor(v)) + U[i];
  };
  D.money = n => '$' + D.fmt(n);

  root.FD = D;
  if (typeof module !== 'undefined') module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
