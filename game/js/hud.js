// EMBERFALL — hud: the DOM face of the game.
// Bars, clock dial, inventory slots, toasts, craft menu and end screens.
// The canvas draws the world; this module tells the player what it means.
import { RECIPES, canAfford, costText, craft } from './forge.js';

const SLOTS = [
  { key: 'wood', icon: '🪵', name: 'Wood' },
  { key: 'stone', icon: '🪨', name: 'Stone' },
  { key: 'berry', icon: '🫐', name: 'Berry' },
  { key: 'fiber', icon: '🌿', name: 'Fiber' },
  { key: 'meat', icon: '🍖', name: 'Meat' },
  { key: 'cooked', icon: '🍗', name: 'Roast' },
  { key: 'torch', icon: '🕯️', name: 'Torch' },
  { key: 'spear', icon: '🗡️', name: 'Spear' },
];

export function makeHud(G) {
  const $ = (id) => document.getElementById(id);
  const hud = {
    root: $('hud'), title: $('title'), end: $('endscreen'), pause: $('pause'),
    craftMenu: $('craftmenu'), craftRows: $('craftrows'),
    barHp: $('bar-hp'), barHunger: $('bar-hunger'), barWarmth: $('bar-warmth'),
    numHp: $('num-hp'), numHunger: $('num-hunger'), numWarmth: $('num-warmth'),
    clockText: $('clock-text'), nightText: $('night-text'), dialHand: $('dial-hand'),
    score: $('score'), wolves: $('wolves'), toasts: $('toasts'), invbar: $('invbar'),
    endTitle: $('end-title'), endSub: $('end-sub'), endStats: $('end-stats'),
    craftOpen: false,
  };

  // Inventory slots, built once.
  hud.slotEls = SLOTS.map((s) => {
    const d = document.createElement('div');
    d.className = 'slot empty';
    d.innerHTML = `<div class="ico">${s.icon}</div><div class="nm">${s.name}</div><div class="ct">0</div>`;
    hud.invbar.appendChild(d);
    return { ...s, el: d, countEl: d.querySelector('.ct') };
  });

  // Craft rows, built once; affordability refreshes on open.
  hud.rowEls = RECIPES.map((r, i) => {
    const d = document.createElement('div');
    d.className = 'craft-row';
    d.innerHTML = `<div class="key">${r.key}</div><div class="cico">${r.icon}</div>` +
      `<div class="cname"><b>${r.name}</b><span>${r.desc}</span></div>` +
      `<div class="ccost">${costText(r)}</div>`;
    d.addEventListener('click', () => { craft(G, i); hud.refreshCraft(); });
    hud.craftRows.appendChild(d);
    return d;
  });

  hud.toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    hud.toasts.appendChild(t);
    while (hud.toasts.children.length > 3) hud.toasts.removeChild(hud.toasts.firstChild);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 3400);
  };

  hud.refreshCraft = () => {
    RECIPES.forEach((r, i) => {
      hud.rowEls[i].classList.toggle('cant', !canAfford(G, r));
    });
  };

  hud.setCraftOpen = (open) => {
    hud.craftOpen = open;
    hud.craftMenu.classList.toggle('hidden', !open);
    if (open) hud.refreshCraft();
  };

  hud.showTitle = () => {
    hud.title.classList.remove('hidden');
    hud.root.classList.add('hidden');
    hud.end.classList.add('hidden');
    hud.pause.classList.add('hidden');
    hud.setCraftOpen(false);
  };

  hud.showPlaying = () => {
    hud.title.classList.add('hidden');
    hud.end.classList.add('hidden');
    hud.pause.classList.add('hidden');
    hud.root.classList.remove('hidden');
  };

  hud.showPause = (on) => hud.pause.classList.toggle('hidden', !on);

  hud.showEnd = (won) => {
    hud.root.classList.add('hidden');
    hud.setCraftOpen(false);
    hud.end.classList.remove('hidden');
    if (won) {
      hud.endTitle.textContent = 'NIGHT 3 SURVIVED';
      hud.endSub.textContent = 'Dawn breaks over the Ashen Valley. Ember lives — and the fire never went out.';
    } else {
      hud.endTitle.textContent = 'THE VALLEY CLAIMS YOU';
      hud.endSub.textContent = `Night ${G.dayNum} took Ember. The fire burns on without its keeper.`;
    }
    const g = G.gathered;
    hud.endStats.innerHTML =
      `Score <b>${G.score}</b> · Nights survived <b>${G.nightsSurvived} / 3</b><br>` +
      `Wolves slain <b>${G.kills}</b> · Crafted <b>${G.craftedN}</b><br>` +
      `Gathered — Wood <b>${g.wood}</b> · Stone <b>${g.stone}</b> · Berries <b>${g.berry}</b> · Fiber <b>${g.fiber}</b>`;
  };

  hud.update = () => {
    const s = G.stats;
    hud.barHp.style.width = `${Math.max(0, s.hp)}%`;
    hud.barHunger.style.width = `${Math.max(0, s.hunger)}%`;
    hud.barWarmth.style.width = `${Math.max(0, s.warmth)}%`;
    hud.numHp.textContent = Math.round(s.hp);
    hud.numHunger.textContent = Math.round(s.hunger);
    hud.numWarmth.textContent = Math.round(s.warmth);
    const f = G.frac;
    const part = f < 0.5 ? 'Day' : f < 0.65 ? 'Dusk' : f < 0.95 ? 'Night' : 'Pre-dawn';
    hud.clockText.textContent = `Day ${G.dayNum} · ${part}`;
    hud.nightText.textContent = `Night ${Math.min(3, G.dayNum)} of 3 — ${G.nightsSurvived} survived`;
    hud.dialHand.style.transform = `rotate(${-90 + f * 180}deg)`;
    hud.score.textContent = `Score ${G.score}`;
    hud.wolves.textContent = `🐺 Wolves slain ${G.kills}`;
    for (const slot of hud.slotEls) {
      const v = G.inv[slot.key];
      slot.countEl.textContent = slot.key === 'spear' ? (v === 2 ? 'LONG' : v === 1 ? 'WORN' : '—') : v;
      slot.el.classList.toggle('empty', !v);
      slot.el.classList.toggle('equipped', slot.key === 'spear' && v === 2);
    }
  };

  return hud;
}
