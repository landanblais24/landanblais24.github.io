// All the panels and buttons around the 3D view.
(function () {
  const D = FD, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TITLES = { shop: 'Shop', inv: 'Inventory', up: 'Upgrades', bp: 'Blueprints', re: 'Rebirth', help: 'How to play' };

  class UI {
    constructor(w, icons) { this.w = w; this.ic = icons; this.tab = null; this.ins = null; this.sig = ''; this.isig = ''; this.hsig = ''; this.arm = 0; }
    pic(t) { return `<img src="${this.ic.parts[t]}" alt="" draggable="false">`; }
    ipic(t) { return `<img src="${this.ic.items[t]}" alt="" draggable="false">`; }
    price(act, cost, label) { return `<button class="buy" data-act="${act}" ${cost === Infinity ? 'disabled' : `data-cost="${cost}"`}>${label}</button>`; }
    pips(l) { let s = ''; for (let i = 1; i <= D.MAX_LEVEL; i++) s += `<s class="${i <= l ? 'f' : ''}"></s>`; return `<div class="pips">${s}</div>`; }
    levelRow(label, table, l, cost, act, unit) {
      const now = table[l - 1].toLocaleString('en-US'), nx = table[l], max = l >= D.MAX_LEVEL;
      return `<div class="lv"><div class="w">${label} Lv ${l}: ${unit[0]}${now}%${unit[1]}${max ? '' : ` <em>→ ${unit[0]}${nx.toLocaleString('en-US')}%</em>`}</div>${this.price(act, max ? Infinity : cost, max ? 'Max' : D.money(cost))}${this.pips(l)}</div>`;
    }
    upRows(t) {
      const w = this.w;
      return this.levelRow('Speed', D.SPEED, w.lvl(t, 's'), w.upCost(t, 's'), `up:${t}:s`, ['+', '']) + this.levelRow('Bonus items', D.BONUS, w.lvl(t, 'b'), w.upCost(t, 'b'), `up:${t}:b`, ['+', '']);
    }
    sellRow() { return this.levelRow('Sell price', D.SELL, this.w.sellLevel, this.w.sellCost(), 'upsell', ['', '']); }

    shop() {
      const w = this.w; let h = `<label class="check"><input type="checkbox" data-act="autobuy" ${w.settings.autobuy ? 'checked' : ''}>Buy one automatically when I place my last</label>`;
      for (const cat of ['Miners', 'Machines', 'Transport', 'Building']) {
        h += `<h3>${cat}</h3>`;
        for (const t in D.PARTS) {
          const p = D.PARTS[t]; if (p.cat !== cat) continue;
          if (!w.unlocked(t)) { if (p.tier <= w.rebirths + 1) h += `<div class="card lock">${this.pic(t)}<div class="t"><b>${p.name}</b><span>${D.money(p.cost)}</span></div><div class="d">Unlocks at rebirth ${p.tier}</div></div>`; continue; }
          h += `<div class="card">${this.pic(t)}<div class="t"><b>${p.name}</b><span>have ${w.count(t)}</span></div><div class="d">${p.desc}</div><div class="b">${[1, 10, 50].map(n => this.price(`buy:${t}:${n}`, p.cost * n, `${n} for ${D.money(p.cost * n)}`)).join('')}</div></div>`;
        }
      }
      return h;
    }
    inv() {
      const w = this.w, own = Object.keys(D.PARTS).filter(t => w.count(t) > 0);
      if (!own.length) return '<p>Your inventory is empty. Everything you buy or pick up lands here.</p>';
      return `<p>Click something to hold it. Drag it onto the hotbar, or hover it and press 1 to 9, to keep it there.</p><div class="grid">${own.map(t => `<div class="cell" draggable="true" data-part="${t}" data-act="hold:${t}" title="${D.PARTS[t].name}">${this.pic(t)}<i>${D.fmt(w.count(t))}</i>${D.PARTS[t].name}</div>`).join('')}</div>
      <h3>Sell spares for half price</h3><div class="grid">${own.map(t => `<button data-act="sellback:${t}" title="Sell all ${D.PARTS[t].name}">${D.PARTS[t].name}<br>${D.money(D.PARTS[t].cost * w.count(t) / 2)}</button>`).join('')}</div>`;
    }
    ups() {
      const w = this.w, pc = w.plateCost(), pn = D.PLATES[w.plate + 1], s = D.PLATES[w.plate].size;
      let h = `<p>An upgrade counts for every machine of that kind, including ones you buy later.</p>
      <div class="card">${this.pic('seller')}<div class="t"><b>Seller</b></div>${this.sellRow()}</div>
      <div class="card">${this.pic('block')}<div class="t"><b>Base plate</b><span>${s} × ${s}</span></div><div class="b">${this.price('plate', pc, pn ? `Grow to ${pn.size} × ${pn.size} for ${D.money(pc)}` : 'Biggest size')}</div></div><h3>Machines</h3>`;
      for (const t in D.PARTS) if (D.PARTS[t].time && w.unlocked(t)) h += `<div class="card">${this.pic(t)}<div class="t"><b>${D.PARTS[t].name}</b></div>${this.upRows(t)}</div>`;
      return h;
    }
    bp() {
      const w = this.w; let h = '<p>Press X, drag over part of your factory, then choose Save blueprint. Blueprints survive a rebirth, so you can rebuild in one click.</p>';
      if (!w.bps.length) return h + '<p>No blueprints saved yet.</p>';
      w.bps.forEach((b, i) => { const q = w.quote(b.parts); h += `<div class="card">${this.pic(b.parts[0].t)}<div class="t"><b>${esc(b.name)}</b><span>${b.parts.length} parts</span></div><div class="d">${q.locked ? 'Has parts you have not unlocked yet' : q.cost ? `Missing parts cost ${D.money(q.cost)}` : 'You have all the parts'}</div><div class="b"><button data-act="usebp:${i}" ${q.locked ? 'disabled' : ''}>Place it</button><button data-act="delbp:${i}">Delete</button></div></div>`; });
      return h;
    }
    re() {
      const w = this.w, n = w.rebirths, c = D.rebirthCost(n), parts = Object.keys(D.PARTS).filter(t => D.PARTS[t].tier === n + 1), items = Object.keys(D.RECIPES).filter(r => D.RECIPES[r].tier === n + 1);
      return `<p>Start again from an empty plate, but everything you sell is worth twice as much, forever.</p>
      <div class="stat"><span>Rebirths so far</span><b>${n}</b></div><div class="stat"><span>Your boost now</span><b>×${D.fmt(D.rebirthMult(n))}</b></div><div class="stat"><span>Boost after this rebirth</span><b>×${D.fmt(D.rebirthMult(n + 1))}</b></div><div class="stat"><span>Starting cash next time</span><b>${D.money(D.startCash(n + 1))}</b></div>
      ${parts.length ? `<h3>Unlocks</h3><div class="chips">${parts.map(t => `<div>${this.pic(t)}${D.PARTS[t].name}</div>`).join('')}${items.map(t => `<div>${this.ipic(t)}${D.ITEMS[t].name}</div>`).join('')}</div>` : ''}
      <h3>You lose</h3><p>Money, machines, inventory and upgrade levels.</p><h3>You keep</h3><p>Base plate size, blueprints, hotbar and everything you have unlocked.</p>
      <button class="buy big" data-act="rebirth" data-cost="${c}">${this.arm ? 'Click again to reset and rebirth' : `Rebirth for ${D.money(c)}`}</button>`;
    }
    help() {
      const k = a => `<div class="keys">${a.map(([x, y]) => `<kbd>${x}</kbd><span>${y}</span>`).join('')}</div>`;
      return `<p>Miners dig up ore. Belts carry it. Machines turn it into something worth more. Sellers turn it into money. Items leave a machine from its yellow spout and can go in from any other side.</p>
      <h3>Building</h3>${k([['1 – 9', 'Hold a hotbar item'], ['Left click', 'Place. Drag to lay belts and blocks'], ['R', 'Turn it, or turn the machine you point at'], ['Right click', 'Pick up a machine'], ['E / Q', 'Build higher / lower'], ['Ctrl Z', 'Undo'], ['Esc', 'Put it away']])}
      <h3>Select mode</h3>${k([['X', 'Turn select mode on or off'], ['Drag', 'Select an area. Shift adds, Alt removes'], ['C', 'Copy, then click to paste'], ['M', 'Move'], ['Delete', 'Pick up everything selected'], ['L', 'Select all heights, or just one level']])}
      <h3>Camera</h3>${k([['W A S D', 'Move'], ['Right drag', 'Look around'], ['Wheel', 'Zoom'], ['F', 'Walk around your factory. Space jumps']])}
      <h3>Going up and down</h3><p>Stack two or more lifts. Items ride up and leave the front of the top lift. A dropper lets items fall straight down onto the belt or machine below it.</p>
      <h3>What things are worth</h3><div class="chips">${Object.keys(D.ITEMS).filter(i => { const r = D.RECIPES[i]; return r ? r.tier <= this.w.rebirths : Object.values(D.PARTS).some(p => p.ore === i && p.tier <= this.w.rebirths); }).map(i => `<div>${this.ipic(i)}${D.ITEMS[i].name} ${D.money(D.ITEMS[i].v)}</div>`).join('')}</div>
      <h3>Settings</h3><label class="check"><input type="checkbox" data-act="sound" ${this.w.settings.sound ? 'checked' : ''}>Sound</label><p>The game saves by itself in this browser.</p><button data-act="wipe">${this.arm ? 'Click again to delete your save' : 'Start over from zero'}</button>`;
    }

    show(tab) { this.tab = this.tab === tab ? null : tab; this.arm = 0; this.sig = ''; this.refresh(); $('#drawerBody').scrollTop = 0; }
    inspect(e) { this.ins = e; this.isig = null; this.refresh(); }
    // Panels are only redrawn when something in them really changed
    refresh() {
      const w = this.w, core = JSON.stringify([w.rebirths, w.up, w.sellLevel, w.plate]);
      const sig = this.tab + this.arm + core + JSON.stringify([w.inv, w.bps.length, w.settings]);
      if (sig !== this.sig) {
        this.sig = sig; $('#drawer').hidden = !this.tab;
        document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.act === 'tab:' + this.tab));
        if (this.tab) { $('#drawerHead h2').textContent = TITLES[this.tab]; $('#drawerBody').innerHTML = this[{ up: 'ups' }[this.tab] || this.tab](); }
      }
      const e = this.ins; if (e && w.at(e.x, e.y, e.z) !== e) this.ins = null;
      const isig = this.ins ? [e.t, e.x, e.y, e.z, e.r, core].join() : '';
      if (isig !== this.isig) { this.isig = isig; $('#inspect').hidden = !this.ins; if (this.ins) $('#inspect').innerHTML = this.inspector(e); }
      if (this.ins) $('#status').textContent = this.status(e);
      this.afford(); this.hotbar();
    }
    afford() { const m = this.w.money; document.querySelectorAll('[data-cost]').forEach(b => { const p = +b.dataset.cost > m; b.classList.toggle('poor', p); b.setAttribute('aria-disabled', p); }); }
    inspector(e) {
      const p = D.PARTS[e.t], w = this.w; let h = `<div class="top">${this.pic(e.t)}<div><b>${p.name}</b><span id="status"></span></div><button data-act="closeins" aria-label="Close">✕</button></div>`;
      if (e.t === 'assembler') h += `<div class="pick">${Object.keys(D.RECIPES).filter(r => D.RECIPES[r].m === e.t && D.RECIPES[r].tier <= w.rebirths).map(r => `<button data-act="recipe:${r}" class="${e.r === r ? 'on' : ''}">${this.ipic(r)}${D.ITEMS[r].name} ${D.money(D.ITEMS[r].v)}<span>${Object.entries(D.RECIPES[r].in).map(([i, n]) => n + ' ' + D.ITEMS[i].name).join('<br>')}</span></button>`).join('')}</div>`;
      if (e.t === 'sorter') h += `<p>Send this one forward:</p><div class="pick items">${Object.keys(D.ITEMS).filter(i => D.RECIPES[i] ? D.RECIPES[i].tier <= w.rebirths : Object.values(D.PARTS).some(q => q.ore === i && q.tier <= w.rebirths)).map(i => `<button data-act="recipe:${i}" class="${e.r === i ? 'on' : ''}">${this.ipic(i)}${D.ITEMS[i].name}</button>`).join('')}</div>`;
      if (p.paint) h += `<div class="sw">${D.COLORS.map(c => `<button data-act="recipe:${c}" class="${e.r === c ? 'on' : ''}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div><p>New ${p.name.toLowerCase()}s use this color too.</p>`;
      if (p.time) h += this.upRows(e.t);
      if (e.t === 'seller') h += this.sellRow();
      if (e.k === 'lift' || e.k === 'drop' || e.k === 'split') h += `<p>${p.desc}</p>`;
      return h + `<div class="b" style="margin-top:12px;display:flex;gap:6px">${p.paint ? '' : '<button data-act="turn">Turn <kbd>R</kbd></button>'}<button data-act="pickup">Pick up</button></div>`;
    }
    status(e) {
      const w = this.w, p = D.PARTS[e.t], nm = t => D.ITEMS[t].name.toLowerCase();
      if (e.k === 'seller') return `Selling at ${D.fmt(w.sellMult() * 100)}% of normal price`;
      if (e.k === 'deco') return 'Building part';
      if (e.items) {
        if (e.k === 'drop' && !e.tgt) return 'Nothing below it to drop onto';
        if (e.k === 'lift' && e.top && (!w.at(e.x, e.y - 1, e.z) || w.at(e.x, e.y - 1, e.z).k !== 'lift')) return 'Put another lift on top to go up';
        const i = e.items[0]; return i ? `Carrying ${D.fmt(i.n)} ${nm(i.t)}` : 'Empty';
      }
      if (e.why === 'full') return 'Stopped: nowhere to send its items';
      if (e.why === 'recipe') return 'Pick a recipe';
      if (e.why === 'wait') {
        const rs = w.recipes(e); if (rs.length === 1) { const miss = Object.keys(rs[0].in).filter(t => (e.in[t] || 0) < rs[0].in[t]); return 'Waiting for ' + miss.map(nm).join(' and '); }
        return 'Waiting for items';
      }
      return `Working, ${D.fmt(w.speed(e.t) / p.time)} jobs a second`;
    }
    hotbar() {
      const w = this.w, sig = JSON.stringify([w.hotbar, w.hotbar.map(t => t && w.count(t)), this.slot]); if (sig === this.hsig) return; this.hsig = sig;
      $('#hotbar').innerHTML = w.hotbar.map((t, i) => `<button class="slot ${this.slot === i ? 'on' : ''} ${t && !w.count(t) ? 'none' : ''}" data-slot="${i}" data-act="slot:${i}" ${t ? `draggable="true" title="${D.PARTS[t].name}"` : 'title="Empty slot"'}><u>${i + 1}</u>${t ? this.pic(t) + `<i>${D.fmt(w.count(t))}</i>` : ''}</button>`).join('');
    }
    toast(msg, kind) {
      const box = $('#toasts'), last = box.lastChild; if (last && last.textContent === msg) { clearTimeout(last._t); last._t = setTimeout(() => last.remove(), 2200); return; }
      const d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = msg; box.append(d); d._t = setTimeout(() => d.remove(), 2600); while (box.children.length > 3) box.firstChild.remove();
    }
    float(x, y, txt) { const f = $('#floats'); if (f.children.length > 14) return; const d = document.createElement('div'); d.className = 'float'; d.textContent = txt; d.style.left = x + 'px'; d.style.top = y + 'px'; f.append(d); setTimeout(() => d.remove(), 1100); }
  }
  window.UI = UI;
})();
