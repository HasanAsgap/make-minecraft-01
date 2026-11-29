// Skyfall Isles twist: the isle gives way at its rim. Every few seconds a ring of outermost blocks is marked,
// shakes, and then drops into the sky, throwing dust after it; blocks the player hangs past the edge
// let go the moment nothing holds them. Island Integrity falls with every ring, and at zero the whole
// isle comes apart. This file owns the crack fuses, the tumbling debris and the dust.
import { AIR, BLOCKS, CRUMBLE } from './config.js';
import { shuffle } from './random.js';

const key = (x, y, z) => `${x},${y},${z}`;

export function createCrumble(world, random, hooks = {}) {
  const state = {
    integrity: 100,
    timer: CRUMBLE.cycle * 0.65,
    cracked: [],
    falling: [],
    dust: [],
    placed: new Set(),
    collapsed: false,
    collapseTimer: 0,
    supportTimer: 0,
    rings: 0,
  };
  const crackedKeys = new Set();

  /** Back to a whole isle: used when the world is grown again for a new run. */
  function reset() {
    state.integrity = 100;
    state.timer = CRUMBLE.cycle * 0.65;
    state.cracked.length = 0;
    state.falling.length = 0;
    state.dust.length = 0;
    state.placed.clear();
    state.collapsed = false;
    state.collapseTimer = 0;
    state.supportTimer = 0;
    state.rings = 0;
    crackedKeys.clear();
  }

  function shakeUp(x, y, z, fuse) {
    const id = world.get(x, y, z);
    if (id === AIR) return false;
    const id_ = key(x, y, z);
    if (crackedKeys.has(id_)) return false;
    crackedKeys.add(id_);
    state.cracked.push({ x, y, z, t: 0, fuse, block: id });
    return true;
  }

  function dustAt(x, y, z, count, spread) {
    for (let i = 0; i < count; i += 1) {
      state.dust.push({
        x: x + 0.5 + (random() - 0.5) * spread,
        y: y + 0.5 + (random() - 0.5) * spread,
        z: z + 0.5 + (random() - 0.5) * spread,
        vx: (random() - 0.5) * 2.2,
        vy: -0.4 - random() * 1.6,
        vz: (random() - 0.5) * 2.2,
        life: 0.7 + random() * 1.5,
        age: 0,
        size: 0.5 + random() * 1.4,
      });
    }
  }

  /** Drop a block into the void and leave a puff where it stood. */
  function detach(entry, push) {
    if (world.get(entry.x, entry.y, entry.z) === AIR) return;
    world.set(entry.x, entry.y, entry.z, AIR);
    state.falling.push({
      x: entry.x,
      y: entry.y,
      z: entry.z,
      block: entry.block,
      vy: push ? -0.8 - random() : -0.4 - random() * 0.6,
      vx: (random() - 0.5) * (push ? 1.6 : 0.5),
      vz: (random() - 0.5) * (push ? 1.6 : 0.5),
      spin: (random() - 0.5) * CRUMBLE.spin,
      tilt: random() * 0.6,
      age: 0,
      dustTimer: 0,
    });
    dustAt(entry.x, entry.y, entry.z, 8, 1.1);
    if (hooks.onCrumble) hooks.onCrumble(entry);
  }

  /**
   * The outermost ring: the top blocks of columns that stand taller than a neighbour, plus the two
   * blocks under them, so the rim comes away in steps instead of just shaving the grass off.
   */
  function markRing() {
    const candidates = [];
    for (let x = 16; x < world.width - 16; x += 1) {
      for (let z = 16; z < world.depth - 16; z += 1) {
        const top = world.colTop(x, z);
        if (top < 0) continue;
        const exposed =
          world.colTop(x + 1, z) < top ||
          world.colTop(x - 1, z) < top ||
          world.colTop(x, z + 1) < top ||
          world.colTop(x, z - 1) < top;
        if (!exposed) continue;
        for (let depth = 0; depth < 3; depth += 1) {
          const y = top - depth;
          if (world.solid(x, y, z)) candidates.push({ x, y, z });
        }
      }
    }
    shuffle(random, candidates);
    let marked = 0;
    for (const cell of candidates) {
      if (marked >= CRUMBLE.ring) break;
      if (shakeUp(cell.x, cell.y, cell.z, CRUMBLE.fuse + random() * 0.4)) marked += 1;
    }
    state.rings += 1;
    state.integrity = Math.max(0, state.integrity - CRUMBLE.integrityLoss);
    if (state.integrity <= 0) state.collapsed = true;
    return marked;
  }

  /** Remember a block the player placed, so the support test can let go of anything hanging free. */
  function markPlaced(x, y, z) {
    state.placed.add(key(x, y, z));
  }

  function forgetPlaced(x, y, z) {
    state.placed.delete(key(x, y, z));
  }

  const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  /**
   * A block the player placed is held only while it is joined, block by block, to the isle itself.
   * Walk out from every placed block that touches natural rock; whatever the walk cannot reach is
   * hanging past the edge and starts to crack. When the rim under a bridge falls, the bridge goes too.
   */
  function checkSupport() {
    const island = new Map();
    for (const entry of state.placed) {
      const [x, y, z] = entry.split(',').map(Number);
      if (!world.solid(x, y, z)) {
        state.placed.delete(entry);
        continue;
      }
      island.set(entry, [x, y, z]);
    }
    const anchored = new Set();
    const queue = [];
    for (const [entry, [x, y, z]] of island) {
      const touchesRock = AROUND.some(([dx, dy, dz]) => {
        const cell = key(x + dx, y + dy, z + dz);
        return world.solid(x + dx, y + dy, z + dz) && !island.has(cell);
      });
      if (touchesRock) {
        anchored.add(entry);
        queue.push(entry);
      }
    }
    while (queue.length > 0) {
      const entry = queue.pop();
      const [x, y, z] = island.get(entry);
      for (const [dx, dy, dz] of AROUND) {
        const next = key(x + dx, y + dy, z + dz);
        if (!island.has(next) || anchored.has(next)) continue;
        anchored.add(next);
        queue.push(next);
      }
    }
    for (const [entry, [x, y, z]] of island) {
      if (!anchored.has(entry)) shakeUp(x, y, z, CRUMBLE.plateFuse);
    }
  }

  function fallApart() {
    const columns = [];
    for (let x = 16; x < world.width - 16; x += 1) {
      for (let z = 16; z < world.depth - 16; z += 1) {
        const top = world.colTop(x, z);
        if (top >= 0) columns.push([x, z, top]);
      }
    }
    shuffle(random, columns);
    let dropped = 0;
    for (const [x, z, top] of columns) {
      for (let y = top; y >= world.colBottom(x, z) && dropped < 10; y -= 1) {
        if (!world.solid(x, y, z)) continue;
        const entry = { x, y, z, block: world.get(x, y, z) };
        world.set(x, y, z, AIR);
        state.falling.push({
          x, y, z, block: entry.block,
          vy: -1 - random() * 2, vx: (random() - 0.5) * 2, vz: (random() - 0.5) * 2,
          spin: (random() - 0.5) * CRUMBLE.spin, tilt: random(), age: 0, dustTimer: 0,
        });
        dustAt(x, y, z, 2, 1);
        dropped += 1;
      }
      if (dropped >= 10) break;
    }
    return dropped;
  }

  function update(dt) {
    if (!state.collapsed) {
      state.timer -= dt;
      if (state.timer <= 0) {
        state.timer += CRUMBLE.cycle;
        markRing();
        if (hooks.onRing) hooks.onRing(state.rings);
      }
    } else {
      state.collapseTimer += dt;
      if (state.collapseTimer > 0.11) {
        state.collapseTimer = 0;
        fallApart();
      }
    }

    for (let i = state.cracked.length - 1; i >= 0; i -= 1) {
      const entry = state.cracked[i];
      entry.t += dt;
      if (world.get(entry.x, entry.y, entry.z) === AIR) {
        crackedKeys.delete(key(entry.x, entry.y, entry.z));
        state.cracked.splice(i, 1);
        continue;
      }
      if (entry.t >= entry.fuse) {
        if (world.solid(entry.x, entry.y - 1, entry.z)) state.integrity = Math.max(0, state.integrity - 0.25);
        detach(entry, true);
        crackedKeys.delete(key(entry.x, entry.y, entry.z));
        state.cracked.splice(i, 1);
      }
    }

    state.supportTimer += dt;
    if (state.supportTimer >= 0.4) {
      state.supportTimer = 0;
      checkSupport();
    }

    for (let i = state.falling.length - 1; i >= 0; i -= 1) {
      const piece = state.falling[i];
      piece.age += dt;
      piece.vy -= CRUMBLE.gravity * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.z += piece.vz * dt;
      piece.tilt += piece.spin * dt;
      piece.dustTimer += dt;
      if (piece.dustTimer > 0.16 && piece.age < 2.4) {
        piece.dustTimer = 0;
        state.dust.push({
          x: piece.x + 0.5 + (random() - 0.5) * 0.7,
          y: piece.y + 0.5,
          z: piece.z + 0.5 + (random() - 0.5) * 0.7,
          vx: (random() - 0.5) * 0.8,
          vy: 0.4 + random() * 0.8,
          vz: (random() - 0.5) * 0.8,
          life: 0.9 + random(),
          age: 0,
          size: 0.6 + random() * 1.2,
        });
      }
      if (piece.y < CRUMBLE.void || piece.age > 7) state.falling.splice(i, 1);
    }

    for (let i = state.dust.length - 1; i >= 0; i -= 1) {
      const mote = state.dust[i];
      mote.age += dt;
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      mote.z += mote.vz * dt;
      mote.vy -= 1.4 * dt;
      mote.vx *= 0.985;
      mote.vz *= 0.985;
      if (mote.age > mote.life) state.dust.splice(i, 1);
    }
    return state;
  }

  return { state, reset, update, markRing, markPlaced, forgetPlaced, detach, dustAt, shakeUp };
}

/** The visible tint of a block that is about to go: turf and loam turn to embers, stone to chalk. */
export function crackTint(block) {
  const name = BLOCKS[block]?.name ?? '';
  return name === 'Stone' ? '#ffd9a0' : '#ff7a3c';
}
