// EMBERFALL v3 — HUD and craft menu (DOM over the canvas).
// One job: show health/hunger/warmth, inventory, clock, and the craft list.
import { G, isNight, isDusk } from './state.js';
import { RECIPES, craft, canAfford } from './crafting.js';

let hudEl, craftEl, craftOpen = false;
const COST_LABEL = { wood: 'Kayu', stone: 'Batu', berry: 'Berry', fiber: 'Serat', meat: 'Daging' };

export function initInterface() {
  hudEl = document.getElementById('hud');
  craftEl = document.getElementById('craft-menu');
  buildCraftMenu();
}

function bar(label, value, color) {
  const pct = Math.max(0, Math.min(100, value));
  return `<div class="meter"><span class="meter-label">${label}</span><div class="meter-bar"><div class="meter-fill" style="width:${pct}%;background:${color}"></div></div><span class="meter-num">${Math.round(pct)}</span></div>`;
}

function clockText() {
  const f = G.clockFrac;
  if (f < 0.45) return '☀ SIANG';
  if (f < 0.6) return '🌇 SENJA';
  if (f < 0.95) return '🌙 MALAM ' + G.night;
  return '🌅 FAJAR';
}

export function updateHUD() {
  const p = G.player;
  const inv = G.inv;
  const invSlots = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cooked', 'torch', 'spear', 'spikeTrap']
    .map((k) => `<div class="slot" title="${k}"><span class="slot-icon">${iconFor(k)}</span><span class="slot-count">${inv[k]}</span><span class="slot-name">${nameFor(k)}</span></div>`)
    .join('');
  hudEl.innerHTML = `
    <div class="hud-top">
      <div class="meters">
        ${bar('❤ Health', p.hp, '#e5484d')}
        ${bar('🍖 Hunger', p.hunger, '#f5a524')}
        ${bar('🔥 Warmth', p.warmth, '#ff7a1a')}
      </div>
      <div class="clock-box">
        <div class="clock">${clockText()}</div>
        <div class="night-line">Malam ${G.night} / 3 &nbsp;•&nbsp; Skor ${Math.round(G.score)}</div>
        <div class="night-line">🐺 Bunuh: ${G.kills} &nbsp;•&nbsp; 🎯 Lempar kena: ${G.throwHits} &nbsp;•&nbsp; 🪤 Jebakan: ${G.trapTriggers}</div>
      </div>
    </div>
    <div class="inventory">${invSlots}</div>
    <div class="hint">WASD gerak • Klik tebang/serang • E kumpul • Q makan • C craft • F api • R jebakan duri • T / klik kanan LEMPAR tombak • Spasi dodge</div>
    ${G.lastError ? `<div class="error">${G.lastError}</div>` : ''}
  `;
}

function iconFor(k) {
  return { wood: '🪵', stone: '🪨', berry: '🫐', fiber: '🌿', meat: '🍖', cooked: '🍗', torch: '🔦', spear: '🗡', spikeTrap: '🪤' }[k] || '•';
}
function nameFor(k) {
  return { wood: 'Kayu', stone: 'Batu', berry: 'Berry', fiber: 'Serat', meat: 'Daging', cooked: 'Masak', torch: 'Obor', spear: 'Tombak', spikeTrap: 'Jebakan' }[k] || k;
}

function buildCraftMenu() {
  craftEl.innerHTML = '<h2>CRAFT — pilih resep (klik)</h2>' +
    RECIPES.map((r, i) => {
      const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${COST_LABEL[k] || k}`).join(' + ');
      const afford = canAfford(r.cost);
      return `<div class="craft-row ${afford ? 'afford' : 'poor'}" data-row="${i}">
        <span class="craft-name">${i + 1}. ${r.name} ${r.key ? `<span class="craft-key">[${r.key}]</span>` : ''}</span>
        <span class="craft-desc">${r.desc}</span>
        <span class="craft-cost">${cost}</span>
      </div>`;
    }).join('') +
    '<div class="craft-close">Tekan C untuk tutup</div>';
  craftEl.querySelectorAll('.craft-row').forEach((row) => {
    row.addEventListener('click', () => {
      const i = Number(row.dataset.row);
      craft(i);
      buildCraftMenu();
      updateHUD();
    });
  });
}

export function toggleCraft() {
  craftOpen = !craftOpen;
  craftEl.classList.toggle('open', craftOpen);
  if (craftOpen) buildCraftMenu();
}
export function closeCraft() {
  craftOpen = false;
  craftEl.classList.remove('open');
}
export function isCraftOpen() { return craftOpen; }
