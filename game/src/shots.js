// The staged frames behind ?shot=start|play|build|end|win. Each one grows the world from the seed,
// plays the real rules forward, and leaves the scene at a fixed moment, so every run of the same
// URL paints the same frame. Staging only ever moves the camera, marks blocks for the crumble and
// hands out the crystals the HUD should show; the physics, meshing and rules are the game's own.
import { AIR, CRYSTAL, CRYSTALS, ISLAND, STEP } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const IDLE = { move: { forward: 0, strafe: 0 }, jump: false, sprint: false, slot: -1, mine: false, build: false };

function simulate(game, seconds, overrides = {}) {
  const yaw = overrides.yaw ?? game.player.body.yaw;
  const pitch = overrides.pitch ?? game.player.body.pitch;
  for (let t = 0; t < seconds; t += STEP) {
    game.step(STEP, { ...IDLE, yaw, pitch, ...overrides, move: overrides.move ?? IDLE.move });
    if (game.run.mode !== MODE_PLAY) break;
  }
}

function face(player, tx, ty, tz) {
  const eye = player.eye();
  const dx = tx - eye.x;
  const dy = ty - eye.y;
  const dz = tz - eye.z;
  player.body.yaw = Math.atan2(-dx, -dz);
  player.body.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function standAt(game, x, z, keepLook) {
  const top = game.world.colTop(Math.round(x), Math.round(z));
  if (top < 0) return false;
  game.player.respawn(x, top + 1.02, z, keepLook ? game.player.body.yaw : 0);
  return true;
}

function harvest(game, count) {
  let given = 0;
  for (const crystal of game.world.state.crystals) {
    if (given >= count) break;
    if (crystal.taken) continue;
    const { x, y, z } = crystal;
    if (game.world.get(x, y, z) !== CRYSTAL) continue;
    game.world.set(x, y, z, AIR);
    crystal.taken = true;
    game.run.crystals += 1;
    given += 1;
  }
  return given;
}

/** Columns whose top is open to the sky, on the edge of the isle, ahead of the camera. */
function rimAhead(world, px, pz, yaw, maxDist, limit) {
  const dirX = -Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  const found = [];
  for (let x = 16; x < 80; x += 1) {
    for (let z = 16; z < 80; z += 1) {
      const top = world.colTop(x, z);
      if (top < 0) continue;
      const dx = x + 0.5 - px;
      const dz = z + 0.5 - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 3 || dist > maxDist) continue;
      const aligned = (dx * dirX + dz * dirZ) / dist;
      if (aligned < 0.55) continue;
      const edge = world.colTop(x + 1, z) < top || world.colTop(x - 1, z) < top || world.colTop(x, z + 1) < top || world.colTop(x, z - 1) < top;
      if (!edge) continue;
      found.push({ x, z, top, score: aligned * 2.2 - dist / maxDist });
    }
  }
  found.sort((a, b) => b.score - a.score);
  return found.slice(0, limit);
}

/** Find the piece of rim closest to a compass angle so the camera can be put behind it. */
function rimToward(world, angle) {
  let best = null;
  for (let x = 20; x < 76; x += 1) {
    for (let z = 20; z < 76; z += 1) {
      const top = world.colTop(x, z);
      if (top < 0) continue;
      const dx = x - ISLAND.cx;
      const dz = z - ISLAND.cz;
      const dist = Math.hypot(dx, dz);
      const offset = Math.abs(Math.atan2(Math.sin(Math.atan2(dz, dx) - angle), Math.cos(Math.atan2(dz, dx) - angle)));
      if (offset > 0.14 || dist < 12) continue;
      const score = offset * 40 - dist;
      if (!best || score < best.score) best = { x, z, top, dist, score, angle: Math.atan2(dz, dx) };
    }
  }
  return best;
}

function bridgeToIslet(game) {
  const { world, crumble } = game;
  const far = world.state.crystals.reduce((pick, crystal) => {
    const d = Math.hypot(crystal.x - ISLAND.cx, crystal.z - ISLAND.cz);
    const best = Math.hypot(pick.x - ISLAND.cx, pick.z - ISLAND.cz);
    return d > best ? crystal : pick;
  });
  const ix = far.x;
  const iz = far.z;
  let start = null;
  let shortest = Infinity;
  for (let x = 20; x < 76; x += 1) {
    for (let z = 20; z < 76; z += 1) {
      const top = world.colTop(x, z);
      if (top < 0) continue;
      const dist = Math.hypot(x - ix, z - iz);
      if (dist < shortest) {
        shortest = dist;
        start = { x, z, top };
      }
    }
  }
  if (!start) return null;
  const deckHigh = start.top;
  const deckLow = far.y - 1;
  const steps = Math.max(3, Math.floor(shortest) - 4);
  let laid = 0;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(start.x + (ix - start.x) * t);
    const z = Math.round(start.z + (iz - start.z) * t);
    const y = Math.round(deckHigh + (deckLow - deckHigh) * t);
    if (world.get(x, y, z) !== AIR) continue;
    if (world.place(x, y, z, 2)) {
      crumble.markPlaced(x, y, z);
      laid += 1;
    }
  }
  return { start, far, laid, deckHigh, deckLow };
}

function crouchOverEdge(game, x, z, top) {
  game.player.respawn(x + 0.5, top + 1.02, z + 0.5, 0);
}

export function stageShot(name, game, renderer) {
  game.reset();
  const { world, crumble, player, run } = game;

  if (name === 'start' || name === 'title') {
    run.mode = MODE_TITLE;
    renderer.pose(ISLAND.cx + 34, 34, ISLAND.cz - 44);
    renderer.lookAt(ISLAND.cx, 15, ISLAND.cz);
    return run.mode;
  }

  if (name === 'win') {
    run.mode = MODE_PLAY;
    simulate(game, 12);
    harvest(game, CRYSTALS);
    run.time = 118;
    run.mode = MODE_WON;
    renderer.pose(ISLAND.cx + 26, 30, ISLAND.cz + 30);
    renderer.lookAt(ISLAND.cx, 16, ISLAND.cz);
    return run.mode;
  }

  if (name === 'build') {
    run.mode = MODE_PLAY;
    simulate(game, 10);
    harvest(game, 3);
    const bridge = bridgeToIslet(game);
    if (bridge) {
      crouchOverEdge(game, bridge.start.x, bridge.start.z, bridge.start.top);
      face(player, bridge.far.x + 0.5, bridge.far.y + 0.6, bridge.far.z + 0.5);
      // The rim under the new bridge gives way: mark the near deck, then let two blocks drop.
      const near = rimAhead(world, player.body.x, player.body.z, player.body.yaw, 18, 40);
      near.forEach((cell) => {
        for (let d = 0; d < 3; d += 1) if (world.solid(cell.x, cell.top - d, cell.z)) crumble.shakeUp(cell.x, cell.top - d, cell.z, 30);
      });
      for (let i = 0; i < 6; i += 1) {
        const cell = near[i];
        if (cell && world.solid(cell.x, cell.top, cell.z)) {
          crumble.detach({ x: cell.x, y: cell.top, z: cell.z, block: world.get(cell.x, cell.top, cell.z) }, true);
        }
      }
      simulate(game, 0.5);
      face(player, bridge.far.x + 0.5, bridge.far.y + 1.2, bridge.far.z + 0.5);
      run.time = 74;
    }
    return run.mode;
  }

  if (name === 'end' || name === 'lose') {
    run.mode = MODE_PLAY;
    simulate(game, 16);
    harvest(game, 3);
    const rim = rimToward(world, -2.3);
    if (rim) {
      // Walk straight off the crumbling edge and fall; the frame is held once the void is claimed.
      crouchOverEdge(game, rim.x + 3, rim.z + 3, world.colTop(rim.x + 3, rim.z + 3));
      face(player, rim.x - 10, rim.top, rim.z);
      simulate(game, 1.2, { move: { forward: 1, strafe: 0 }, sprint: true });
      for (let i = 0; i < 400 && run.mode === MODE_PLAY; i += 1) simulate(game, STEP, { move: { forward: 1, strafe: 0 }, sprint: true });
      run.time = Math.max(run.time, 96);
    }
    if (run.mode !== MODE_LOST) {
      // Fallback: set the walker just off the rim so the fall is guaranteed to stage.
      player.respawn(ISLAND.cx + 30, 12, ISLAND.cz + 30, 0);
      for (let i = 0; i < 400 && run.mode === MODE_PLAY; i += 1) simulate(game, STEP);
    }
    renderer.pose(ISLAND.cx + 6, 6, ISLAND.cz - 30);
    renderer.lookAt(ISLAND.cx, 18, ISLAND.cz);
    return run.mode;
  }

  // 'play' (and anything unknown): stand in from the rim, look out at a rim that is going.
  run.mode = MODE_PLAY;
  simulate(game, 40);
  harvest(game, 2);
  const rim = rimToward(world, -2.3);
  if (rim) {
    const inward = 9;
    const dx = (rim.x - ISLAND.cx) / Math.max(1e-6, Math.hypot(rim.x - ISLAND.cx, rim.z - ISLAND.cz));
    const dz = (rim.z - ISLAND.cz) / Math.max(1e-6, Math.hypot(rim.x - ISLAND.cx, rim.z - ISLAND.cz));
    const px = rim.x - dx * inward;
    const pz = rim.z - dz * inward;
    if (standAt(game, px, pz, false)) face(player, rim.x + dx * 6, rim.top - 1.5, rim.z + dz * 6);
    const ahead = rimAhead(world, player.body.x, player.body.z, player.body.yaw, 26, 46);
    ahead.forEach((cell) => {
      for (let d = 0; d < 3; d += 1) if (world.solid(cell.x, cell.top - d, cell.z)) crumble.shakeUp(cell.x, cell.top - d, cell.z, 14);
    });
    for (let i = 0; i < 10; i += 1) {
      const cell = ahead[i];
      if (!cell) break;
      const y = cell.top - (i % 2);
      if (world.solid(cell.x, y, cell.z)) crumble.detach({ x: cell.x, y, z: cell.z, block: world.get(cell.x, y, cell.z) }, true);
    }
    simulate(game, 0.42);
    face(player, rim.x + dx * 6, rim.top - 2.4, rim.z + dz * 6);
    run.time = 88;
  }
  return run.mode;
}
