// Every number that shapes Skyfall Isles: the sky grid, the island's size and layers, the block
// palette, the body of the player, how often the rim gives way, and the colours of the sky.

/** Fixed simulation step for Skyfall Isles, in seconds. */
export const STEP = 1 / 60;

/** The block grid: x and z run flat, y runs up. */
export const WORLD = { sx: 96, sy: 48, sz: 96 };

/** The main island: a lens of blocks floating in the sky, roughly 48 blocks across. */
export const ISLAND = {
  cx: 48,
  cz: 48,
  radius: 21.5,
  surface: 18,
  topDepth: 2,
  depth: 12,
};

/** Small outlying islets: one far enough that a bridge is needed, plus two scenery rocks. */
export const ISLETS = [
  { angle: -0.55, distance: 33, radius: 4.6, surface: 16, depth: 4, crystal: true },
  { angle: 2.5, distance: 30, radius: 3.2, surface: 13, depth: 3, crystal: false },
  { angle: 3.9, distance: 27, radius: 2.4, surface: 20, depth: 2, crystal: false },
];

export const CRYSTALS = 6;

/** Block kinds. `glow` blocks light their own faces; `placeable` ones sit in the hotbar. */
export const AIR = 0;
export const TURF = 1;
export const LOAM = 2;
export const STONE = 3;
export const COPPER = 4;
export const TIMBER = 5;
export const LEAF = 6;
export const CRYSTAL = 7;

export const BLOCKS = [
  { name: 'sky', color: '#000000', solid: false, placeable: false },
  { name: 'Turf', color: '#6aa84f', solid: true, placeable: false },
  { name: 'Loam', color: '#8a5f3c', solid: true, placeable: true },
  { name: 'Stone', color: '#7d8590', solid: true, placeable: true },
  { name: 'Copper', color: '#b46a3c', solid: true, placeable: true },
  { name: 'Timber', color: '#9a7248', solid: true, placeable: true },
  { name: 'Frond', color: '#3f7f4a', solid: true, placeable: true },
  { name: 'Sky Crystal', color: '#5ff0e2', solid: true, placeable: false },
];

/** Keys 1 to 5 pick these, in this order. */
export const HOTBAR = [LOAM, STONE, TIMBER, COPPER, LEAF];

/** The player: a box that walks, jumps and falls; the eye sits near its top. */
export const PLAYER = {
  half: 0.3,
  height: 1.72,
  eye: 1.52,
  speed: 5.2,
  sprint: 8.2,
  jump: 8.7,
  gravity: 26,
  reach: 5.6,
  accel: 16,
  airAccel: 6,
};

/** The twist: the rim is marked, shakes, then falls into the void. */
export const CRUMBLE = {
  cycle: 4.4,
  ring: 62,
  fuse: 1.3,
  plateFuse: 0.85,
  integrityLoss: 4.0,
  gravity: 21,
  spin: 2.4,
  void: -26,
};

/** Below this height there is nothing left to stand on. */
export const VOID_Y = -18;

export const SKY = {
  fog: 0x274a63,
  fogNear: 55,
  fogFar: 205,
  cloud: 0xdfe9f2,
};
