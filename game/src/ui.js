// The overlay: the clock, the crystal tally, the Island Integrity bar, the block hotbar, a toast for
// what just happened, and the three full screens (title, lost, won). This file only touches the DOM;
// the rules live in game.js.
import { BLOCKS, CRYSTALS, HOTBAR } from './config.js';

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}

export function createUi() {
  const el = {
    hud: document.getElementById('hud'),
    title: document.getElementById('title'),
    end: document.getElementById('end'),
    paused: document.getElementById('paused'),
    resume: document.getElementById('resume-button'),
    timer: document.getElementById('timer'),
    tally: document.getElementById('crystal-tally'),
    integrityValue: document.getElementById('integrity-value'),
    integrityFill: document.getElementById('integrity-fill'),
    hotbar: document.getElementById('hotbar'),
    toast: document.getElementById('toast'),
    start: document.getElementById('start-button'),
    restart: document.getElementById('restart-button'),
    endEyebrow: document.getElementById('end-eyebrow'),
    endTitle: document.getElementById('end-title'),
    endBody: document.getElementById('end-body'),
    endTime: document.getElementById('end-time'),
    endCrystals: document.getElementById('end-crystals'),
  };

  el.hotbar.innerHTML = '';
  const slots = HOTBAR.map((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<span class="key">${index + 1}</span><div class="chip" style="background:${BLOCKS[id].color}"></div><div class="label">${BLOCKS[id].name}</div>`;
    el.hotbar.appendChild(slot);
    return slot;
  });

  let toastTimer = 0;
  let shown = '';

  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    globalThis.clearTimeout(toastTimer);
    toastTimer = globalThis.setTimeout(() => el.toast.classList.remove('show'), 2400);
  }

  function showTitle() {
    shown = 'title';
    el.title.classList.remove('hidden');
    el.end.classList.add('hidden');
    el.paused.classList.add('hidden');
    el.hud.classList.add('hidden');
  }

  function showPlay() {
    if (shown !== 'play') {
      shown = 'play';
      el.title.classList.add('hidden');
      el.end.classList.add('hidden');
      el.paused.classList.add('hidden');
      el.hud.classList.remove('hidden');
    }
  }

  function showPaused() {
    shown = 'paused';
    el.paused.classList.remove('hidden');
  }

  function hidePaused() {
    el.paused.classList.add('hidden');
    shown = 'play';
  }

  function showEnd({ won, time, crystals, reason }) {
    shown = 'end';
    el.title.classList.add('hidden');
    el.paused.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.end.classList.remove('hidden');
    el.end.classList.toggle('crashed', !won);
    el.endEyebrow.textContent = won ? 'the sky is yours' : reason || 'the void took you';
    el.endTitle.textContent = won ? 'Isles secured' : 'You fell';
    el.endBody.textContent = won
      ? 'Every Sky Crystal is yours and the isle is still under your feet. That is a clean run.'
      : `The isle came apart around you. ${CRYSTALS - crystals} ${CRYSTALS - crystals === 1 ? 'crystal' : 'crystals'} still drift somewhere in the stone.`;
    el.endTime.textContent = formatTime(time);
    el.endCrystals.textContent = `${crystals} / ${CRYSTALS} crystals`;
  }

  function updateHud({ time, crystals, integrity, slot }) {
    el.timer.textContent = formatTime(time);
    el.tally.textContent = `Crystals ${crystals} / ${CRYSTALS}`;
    el.endCrystals.textContent = `${crystals} / ${CRYSTALS} crystals`;
    el.endTime.textContent = formatTime(time);
    const cut = Math.round(integrity);
    el.integrityValue.textContent = `${cut}%`;
    el.integrityFill.style.width = `${Math.max(0, Math.min(100, integrity))}%`;
    el.integrityFill.classList.toggle('low', integrity < 55 && integrity >= 25);
    el.integrityFill.classList.toggle('critical', integrity < 25);
    slots.forEach((node, index) => node.classList.toggle('chosen', index === slot));
  }

  return { el, toast, showTitle, showPlay, showPaused, hidePaused, showEnd, updateHud, isTitle: () => shown === 'title' };
}
