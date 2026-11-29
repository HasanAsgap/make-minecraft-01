// Skyfall Isles run: one island, one walker, the crystals still buried in it, the clock, and the
// three ways a run ends (all six crystals, a fall into the void, or the isle coming apart). A step
// advances the body, the rim, and whatever the pointer asked for.
import { AIR, BLOCKS, CRYSTALS, CRYSTAL, HOTBAR, VOID_Y } from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCrumble } from './crumble.js';
import { createRandom } from './random.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export function createGame({ seed, audio, ui }) {
  const world = createWorld(createRandom(seed));
  const player = createPlayer(world);
  const crumble = createCrumble(world, createRandom(seed ^ 0x51f15e), {
    onRing: () => audio.crumble(),
    onCrumble: () => {},
  });
  const run = {
    mode: MODE_TITLE,
    time: 0,
    crystals: 0,
    slot: 0,
    mined: 0,
    placed: 0,
    best: 0,
    reason: '',
    lowWarned: false,
  };

  function reset() {
    world.grow();
    crumble.reset();
    player.respawn(world.state.spawn.x, world.state.spawn.y, world.state.spawn.z, seed % 2 === 0 ? 0.6 : -0.5);
    run.time = 0;
    run.crystals = 0;
    run.slot = 0;
    run.mined = 0;
    run.placed = 0;
    run.reason = '';
    run.lowWarned = false;
    run.footTimer = 0;
  }

  function takeCrystal(hit) {
    for (const crystal of world.state.crystals) {
      if (crystal.x === hit.x && crystal.y === hit.y && crystal.z === hit.z && !crystal.taken) {
        crystal.taken = true;
        run.crystals += 1;
        audio.crystal();
        if (run.crystals >= CRYSTALS) {
          run.mode = MODE_WON;
          audio.won();
        } else if (ui) {
          ui.toast(`Sky Crystal ${run.crystals} of ${CRYSTALS}`);
        }
        return;
      }
    }
  }

  function mine() {
    const hit = player.aim();
    if (!hit) return false;
    const id = world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return false;
    if (id === CRYSTAL) takeCrystal(hit);
    world.dig(hit.x, hit.y, hit.z);
    crumble.forgetPlaced(hit.x, hit.y, hit.z);
    run.mined += 1;
    if (id !== CRYSTAL) audio.mine(BLOCKS[id].name);
    return true;
  }

  function build() {
    const hit = player.aim();
    if (!hit) return false;
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    if (!world.inside(x, y, z) || world.get(x, y, z) !== AIR) return false;
    if (player.blocksBody(x, y, z)) return false;
    const id = HOTBAR[run.slot];
    if (!world.place(x, y, z, id)) return false;
    crumble.markPlaced(x, y, z);
    run.placed += 1;
    audio.place();
    return true;
  }

  /** One fixed step of play; `controls` is the input snapshot for this step. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    player.body.yaw = controls.yaw;
    player.body.pitch = controls.pitch;
    player.update(dt, controls.move, controls.jump, controls.sprint);
    const moving = Math.hypot(controls.move.forward, controls.move.strafe) > 0.1;
    if (player.body.onGround && moving) {
      run.footTimer -= dt;
      if (run.footTimer <= 0) {
        run.footTimer = controls.sprint ? 0.26 : 0.34;
        audio.step();
      }
    } else {
      run.footTimer = 0;
    }
    if (controls.slot >= 0 && controls.slot < HOTBAR.length) run.slot = controls.slot;
    if (controls.mine) mine();
    if (controls.build) build();
    crumble.update(dt);

    if (ui) {
      if (crumble.state.integrity <= 50 && !run.lowWarned) {
        run.lowWarned = true;
        ui.toast('The isle is giving way — move inward');
      }
      ui.updateHud({ time: run.time, crystals: run.crystals, integrity: crumble.state.integrity, slot: run.slot });
    }

    if (run.mode === MODE_PLAY && player.body.y < VOID_Y) {
      run.mode = MODE_LOST;
      run.reason = 'the void took you';
      audio.lost();
    }
    if (run.mode === MODE_PLAY && world.state.crystals.every((crystal) => crystal.taken)) {
      run.mode = MODE_WON;
      audio.won();
    }
  }

  const crystalTotal = () => world.state.crystals.length;

  return { world, player, crumble, run, reset, step, mine, build, seed, crystalTotal, ui };
}
