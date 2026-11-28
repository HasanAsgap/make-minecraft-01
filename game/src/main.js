// Boot and the one loop: the title drifts around the isle, play advances in fixed steps and paints
// first person, and the two endings hold the last frame behind their card. ?seed=N picks the island;
// ?shot=start|play|build|end|win paints a staged frame and sets window.__shotReady.
import { STEP } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createRenderer } from './render.js';
import { ACT_PAUSE, ACT_RESTART, ACT_START, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createUi } from './ui.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'skyfall-isles-best';
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('view');
const audio = createAudio();
const ui = createUi();
const game = createGame({ seed, audio, ui });
const renderer = createRenderer(canvas);
const { world, crumble, player, run } = game;
window.__skyfall = game;

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  const best = readBest();
  if (!best || seconds < best) {
    try {
      window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
    } catch {
      // Without storage the best time only lasts this visit.
    }
  }
}

let input = null;

function begin() {
  game.reset();
  run.mode = MODE_PLAY;
  ui.showPlay();
  audio.unlock();
  if (input) input.lock();
}

function pause() {
  if (run.mode !== MODE_PLAY) return;
  run.mode = MODE_PAUSED;
  ui.showPaused();
}

function resume() {
  if (run.mode !== MODE_PAUSED) return;
  run.mode = MODE_PLAY;
  ui.hidePaused();
  audio.unlock();
  if (input) input.lock();
}

function finish() {
  if (run.mode === MODE_WON) {
    writeBest(run.time);
    ui.toast('All six crystals — the isles hold');
  } else {
    ui.toast('The void took you');
  }
  if (input) input.unlock();
  ui.showEnd({ won: run.mode === MODE_WON, time: run.time, crystals: run.crystals, reason: run.reason });
}

function runGame() {
  input = createInput(canvas);
  input.onLock((locked) => {
    if (!locked && run.mode === MODE_PLAY) pause();
  });
  document.getElementById('start-button').addEventListener('click', begin);
  document.getElementById('restart-button').addEventListener('click', begin);
  document.getElementById('resume-button').addEventListener('click', resume);
  document.getElementById('title').addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    begin();
  });

  ui.showTitle();
  let last = performance.now();
  let clock = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.12);
    last = now;
    clock += dt;
    const actions = input.takeActions();

    if (run.mode === MODE_TITLE) {
      if (actions & ACT_START) begin();
      const angle = -0.72 + Math.sin(clock * 0.07) * 0.07;
      renderer.pose(48 + Math.cos(angle) * 54, 32 + Math.sin(clock * 0.21) * 0.6, 48 + Math.sin(angle) * 54);
      renderer.lookAt(48, 14.5, 48);
      renderer.setAim(null);
      renderer.draw(world, crumble, clock);
      return;
    }

    if (run.mode === MODE_PAUSED) {
      renderer.view(player);
      renderer.setAim(null);
      renderer.draw(world, crumble, clock);
      return;
    }

    if (run.mode === MODE_PLAY) {
      if (actions & ACT_RESTART) {
        begin();
        return;
      }
      if (actions & ACT_PAUSE) {
        pause();
        return;
      }
      let accumulator = dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 6 && run.mode === MODE_PLAY) {
        game.step(STEP, input.controls(STEP));
        accumulator -= STEP;
        steps += 1;
      }
      if (run.mode !== MODE_PLAY) {
        finish();
        return;
      }
      renderer.view(player);
      renderer.setAim(player.aim());
      renderer.draw(world, crumble, clock);
      return;
    }

    if (actions & (ACT_START | ACT_RESTART)) {
      begin();
      return;
    }
    renderer.setAim(null);
    renderer.draw(world, crumble, clock);
  }

  requestAnimationFrame(frame);
}

function runShot(name) {
  window.__shotReady = false;
  const mode = stageShot(name, game, renderer);
  if (mode === MODE_TITLE) ui.showTitle();
  else if (mode === MODE_WON || mode === MODE_LOST) {
    ui.showPlay();
    ui.showEnd({ won: mode === MODE_WON, time: run.time, crystals: run.crystals, reason: run.reason });
  } else {
    ui.showPlay();
    ui.updateHud({ time: run.time, crystals: run.crystals, integrity: crumble.state.integrity, slot: run.slot });
    ui.toast('The rim is giving way');
  }
  if (mode === MODE_PLAY) renderer.view(player);
  renderer.setAim(null);

  let painted = 0;
  function paint() {
    renderer.draw(world, crumble, mode === MODE_PLAY ? 12.5 : 8);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) runShot(shot);
else runGame();
