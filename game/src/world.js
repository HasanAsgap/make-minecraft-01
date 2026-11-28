// The sky grid and its one island: generation from a seed (a lens of turf, loam and stone with
// copper veins, a few trees, a handful of outlying islets and the six buried Sky Crystals), reading
// and writing cells, column heights for meshing, and the voxel ray that aims the pick.
import { AIR, BLOCKS, CRYSTAL, CRYSTALS, COPPER, ISLAND, ISLETS, LEAF, LOAM, STONE, TIMBER, TURF, WORLD } from './config.js';
import { pickInt, pickOne } from './random.js';

const { sx, sy, sz } = WORLD;

export function createWorld(random) {
  const cells = new Uint8Array(sx * sy * sz);
  const colLow = new Int16Array(sx * sz).fill(sy);
  const colHigh = new Int16Array(sx * sz).fill(-1);
  const state = { crystals: [], spawn: { x: ISLAND.cx + 0.5, y: ISLAND.surface + 2, z: ISLAND.cz + 0.5 }, solidCount: 0, version: 0 };

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  const get = (x, y, z) => (inside(x, y, z) ? cells[index(x, y, z)] : AIR);
  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  function refreshColumn(x, z) {
    const base = z * sx + x;
    let low = sy;
    let high = -1;
    for (let y = 0; y < sy; y += 1) {
      if (cells[index(x, y, z)] === AIR) continue;
      if (low === sy) low = y;
      high = y;
    }
    colLow[base] = low;
    colHigh[base] = high;
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const at = index(x, y, z);
    if (cells[at] === id) return;
    cells[at] = id;
    state.version += 1;
    refreshColumn(x, z);
  }

  function colTop(x, z) {
    return x >= 0 && z >= 0 && x < sx && z < sz ? colHigh[z * sx + x] : -1;
  }

  function colBottom(x, z) {
    return x >= 0 && z >= 0 && x < sx && z < sz ? colLow[z * sx + x] : sy;
  }

  function heightOf(x, z) {
    const top = colTop(x, z);
    return top < 0 ? 0 : top - colBottom(x, z) + 1;
  }

  /** A soft, seed-fixed coastline: the island's radius at this angle. */
  function rimRadius(theta, base, phases) {
    return base + 2.3 * Math.sin(3 * theta + phases[0]) + 1.3 * Math.sin(7 * theta + phases[1]) + 0.8 * Math.sin(11 * theta + phases[2]);
  }

  function plantTree(x, z, top, canopyBase) {
    const height = pickInt(random, 3, 5);
    for (let i = 1; i <= height; i += 1) set(x, top + i, z, TIMBER);
    const crown = top + height;
    for (let dy = -1; dy <= 2; dy += 1) {
      const reach = dy <= 0 ? 2 : 1;
      for (let dx = -reach; dx <= reach; dx += 1) {
        for (let dz = -reach; dz <= reach; dz += 1) {
          const nx = x + dx;
          const nz = z + dz;
          if (Math.abs(dx) === reach && Math.abs(dz) === reach && random() < 0.55) continue;
          if (get(nx, crown + dy, nz) === AIR) set(nx, crown + dy, nz, LEAF);
        }
      }
    }
    canopyBase.push({ x, z, top: crown + 2 });
  }

  function grow() {
    cells.fill(AIR);
    colLow.fill(sy);
    colHigh.fill(-1);
    state.solidCount = 0;
    state.crystals.length = 0;

    const phases = [random() * 6.283, random() * 6.283, random() * 6.283];
    const surfacePhases = [random() * 6.283, random() * 6.283];
    const rims = [];

    const allRims = [{ ...ISLAND, islet: false }, ...ISLETS.map((islet) => ({ ...islet, islet: true }))];
    for (const region of allRims) {
      const cx = region.islet ? ISLAND.cx + Math.cos(region.angle) * region.distance : region.cx;
      const cz = region.islet ? ISLAND.cz + Math.sin(region.angle) * region.distance : region.cz;
      const phasesFor = region.islet ? [region.angle, region.angle * 2.7, region.angle * 1.7] : phases;
      const maximum = Math.ceil(region.radius + 5);
      for (let x = Math.floor(cx - maximum); x <= Math.ceil(cx + maximum); x += 1) {
        for (let z = Math.floor(cz - maximum); z <= Math.ceil(cz + maximum); z += 1) {
          if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
          const dx = x - cx;
          const dz = z - cz;
          const dist = Math.hypot(dx, dz);
          const theta = Math.atan2(dz, dx);
          const radius = rimRadius(theta, region.radius, phasesFor);
          if (dist > radius) continue;
          const wobble = region.islet ? 0 : 1.4 * Math.sin(theta * 2 + surfacePhases[0]) + 0.7 * Math.sin(theta * 5 + surfacePhases[1]);
          const top = Math.round(region.surface + wobble);
          const inner = 1 - dist / radius;
          const depth = Math.max(2, Math.round((region.islet ? 1 : 0.6) + region.depth * Math.pow(inner, 0.8)));
          const bottom = top - depth + 1;
          for (let y = bottom; y <= top; y += 1) {
            const fromTop = top - y;
            let id = STONE;
            if (fromTop === 0) id = TURF;
            else if (fromTop <= ISLAND.topDepth) id = LOAM;
            else if (random() < 0.02) id = COPPER;
            set(x, y, z, id);
          }
          if (!region.islet) rims.push({ x, z, top, dist, radius });
        }
      }
    }

    // Copper veins buried in the stone, thick enough to read as ore when a wall is cut open.
    for (let vein = 0; vein < 26; vein += 1) {
      const spot = pickOne(random, rims);
      if (!spot) break;
      const cy = spot.top - pickInt(random, 3, 8);
      const cx = spot.x + pickInt(random, -1, 1);
      const cz = spot.z + pickInt(random, -1, 1);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            if (random() < 0.45) continue;
            if (get(cx + dx, cy + dy, cz + dz) === STONE) set(cx + dx, cy + dy, cz + dz, COPPER);
          }
        }
      }
    }

    // Trees: trunks on the turf, well inside the rim, spaced out.
    const taken = [];
    const canopyTops = [];
    for (let tree = 0; tree < 6; tree += 1) {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const spot = pickOne(random, rims);
        if (!spot) break;
        if (spot.dist > spot.radius - 6) continue;
        if (taken.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 6)) continue;
        const top = colTop(spot.x, spot.z);
        if (get(spot.x, top, spot.z) !== TURF) continue;
        taken.push(spot);
        plantTree(spot.x, spot.z, top, canopyTops);
        break;
      }
    }

    // Sky Crystals: five buried in the deep stone of the main island, one on the far islet.
    const deep = rims.filter((spot) => spot.dist < spot.radius - 4 && spot.top - 5 > 4);
    for (let crystal = 0; crystal < CRYSTALS - 1; crystal += 1) {
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt += 1) {
        const spot = pickOne(random, deep);
        if (!spot) break;
        const cx = spot.x + pickInt(random, -1, 1);
        const cz = spot.z + pickInt(random, -1, 1);
        const bottom = colBottom(cx, cz);
        const top = colTop(cx, cz);
        if (top < 0 || top - bottom < 6) continue;
        const cy = bottom + pickInt(random, 1, Math.max(1, Math.min(3, top - bottom - 4)));
        if (get(cx, cy, cz) !== STONE) continue;
        set(cx, cy, cz, CRYSTAL);
        state.crystals.push({ x: cx, y: cy, z: cz, taken: false });
        placed = true;
      }
    }
    const far = ISLETS.find((islet) => islet.crystal);
    if (far) {
      const cx = Math.round(ISLAND.cx + Math.cos(far.angle) * far.distance);
      const cz = Math.round(ISLAND.cz + Math.sin(far.angle) * far.distance);
      const cy = colTop(cx, cz) + 1;
      set(cx, cy, cz, CRYSTAL);
      state.crystals.push({ x: cx, y: cy, z: cz, taken: false });
    }

    // Spawn on the highest turf near the middle of the island, clear of tree trunks.
    let best = { x: ISLAND.cx, z: ISLAND.cz, top: -1 };
    for (let x = ISLAND.cx - 3; x <= ISLAND.cx + 3; x += 1) {
      for (let z = ISLAND.cz - 3; z <= ISLAND.cz + 3; z += 1) {
        const top = colTop(x, z);
        if (top > best.top && get(x, top, z) === TURF && get(x, top + 1, z) === AIR && get(x, top + 2, z) === AIR) best = { x, z, top };
      }
    }
    state.spawn = { x: best.x + 0.5, y: best.top + 1.02, z: best.z + 0.5 };
    countSolid();
    return state;
  }

  function countSolid() {
    let total = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] !== AIR) total += 1;
    state.solidCount = total;
    return total;
  }

  /**
   * The first solid cell along a ray (Amanatides and Woo), the cell and the face it was entered by.
   * Returns null when nothing solid lies within `maxDist`.
   */
  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const deltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let maxX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * deltaX;
    let maxY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * deltaY;
    let maxZ = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * deltaZ;
    let normal = { x: 0, y: 0, z: 0 };
    for (let guard = 0; guard < 512; guard += 1) {
      if (solid(x, y, z)) return { x, y, z, normal };
      if (maxX < maxY && maxX < maxZ) {
        if (maxX > maxDist) return null;
        x += stepX;
        maxX += deltaX;
        normal = { x: -stepX, y: 0, z: 0 };
      } else if (maxY < maxZ) {
        if (maxY > maxDist) return null;
        y += stepY;
        maxY += deltaY;
        normal = { x: 0, y: -stepY, z: 0 };
      } else {
        if (maxZ > maxDist) return null;
        z += stepZ;
        maxZ += deltaZ;
        normal = { x: 0, y: 0, z: -stepZ };
      }
    }
    return null;
  }

  /** Remove a block and hand back what it was (crystal collection and mining read this). */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR || !inside(x, y, z)) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** Solid neighbours touching a cell on its six sides. */
  function neighbours(x, y, z) {
    let count = 0;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (solid(x + dx, y + dy, z + dz)) count += 1;
    }
    return count;
  }

  grow();

  return {
    state,
    cells,
    get,
    set,
    solid,
    grow,
    dig,
    place,
    inside,
    raycast,
    colTop,
    colBottom,
    heightOf,
    neighbours,
    countSolid,
    width: sx,
    height: sy,
    depth: sz,
  };
}
