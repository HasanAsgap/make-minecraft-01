// Skyfall Isles walker: a tall box that runs, jumps and falls through the block grid, stopped on each axis in
// turn, with the eye and the aim ray the renderer and the pick use.
import { PLAYER } from './config.js';

export function createPlayer(world) {
  const body = {
    x: world.state.spawn.x,
    y: world.state.spawn.y,
    z: world.state.spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.06,
    onGround: false,
    bob: 0,
  };

  function respawn(x, y, z, yaw) {
    body.x = x;
    body.y = y;
    body.z = z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    body.bob = 0;
    if (typeof yaw === 'number') body.yaw = yaw;
  }

  function hits(px, py, pz) {
    const x0 = Math.floor(px - PLAYER.half + 1e-6);
    const x1 = Math.floor(px + PLAYER.half - 1e-6);
    const y0 = Math.floor(py + 1e-6);
    const y1 = Math.floor(py + PLAYER.height - 1e-6);
    const z0 = Math.floor(pz - PLAYER.half + 1e-6);
    const z1 = Math.floor(pz + PLAYER.half - 1e-6);
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) if (world.solid(x, y, z)) return true;
      }
    }
    return false;
  }

  /** Whether a solid block fills the cell the player stands in (a block dropped on their head). */
  function stuck() {
    return hits(body.x, body.y, body.z);
  }

  /** Advance one step: `move` is {forward, strafe} in -1..1, `jump` a held key. */
  function update(dt, move, jump, sprint) {
    const length = Math.hypot(move.forward, move.strafe);
    const forward = length > 1e-4 ? move.forward / length : 0;
    const strafe = length > 1e-4 ? move.strafe / length : 0;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    const wishX = (strafe * cos - forward * sin) * (sprint ? PLAYER.sprint : PLAYER.speed);
    const wishZ = (-strafe * sin - forward * cos) * (sprint ? PLAYER.sprint : PLAYER.speed);
    const rate = body.onGround ? PLAYER.accel : PLAYER.airAccel;
    const blend = Math.min(1, rate * dt);

    body.vx += (wishX - body.vx) * blend;
    body.vz += (wishZ - body.vz) * blend;
    if (jump && body.onGround) {
      body.vy = PLAYER.jump;
      body.onGround = false;
    }
    body.vy = Math.max(body.vy - PLAYER.gravity * dt, -45);

    const nx = body.x + body.vx * dt;
    if (!hits(nx, body.y, body.z)) body.x = nx;
    else body.vx = 0;
    const nz = body.z + body.vz * dt;
    if (!hits(body.x, body.y, nz)) body.z = nz;
    else body.vz = 0;

    const ny = body.y + body.vy * dt;
    const wasFalling = body.vy < 0;
    if (!hits(body.x, ny, body.z)) {
      body.y = ny;
    } else if (body.vy <= 0) {
      body.y = Math.floor(ny + 1e-6) + 1;
      body.vy = 0;
      body.onGround = true;
    } else {
      body.y = Math.floor(ny + PLAYER.height - 1e-6) - PLAYER.height - 0.001;
      body.vy = 0;
    }
    if (wasFalling && body.onGround) body.bob = 0;
    if (body.onGround && !hits(body.x, body.y - 0.04, body.z)) body.onGround = false;
    if (stuck()) body.y += 0.08;
    if (body.onGround && length > 0.1) body.bob += dt * (sprint ? 13 : 9);
  }

  function eye() {
    const bob = body.onGround ? Math.sin(body.bob) * 0.035 : 0;
    return { x: body.x, y: body.y + PLAYER.eye + bob, z: body.z };
  }

  function look() {
    const cos = Math.cos(body.pitch);
    return { x: -Math.sin(body.yaw) * cos, y: Math.sin(body.pitch), z: -Math.cos(body.yaw) * cos };
  }

  /** The cell the pick points at, or null. */
  function aim() {
    const from = eye();
    const dir = look();
    return world.raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, PLAYER.reach);
  }

  /** True when the player's box would intersect this block cell (no placing inside yourself). */
  function blocksBody(x, y, z) {
    return (
      body.x + PLAYER.half > x &&
      body.x - PLAYER.half < x + 1 &&
      body.z + PLAYER.half > z &&
      body.z - PLAYER.half < z + 1 &&
      body.y + PLAYER.height > y &&
      body.y < y + 1
    );
  }

  return { body, respawn, update, eye, look, aim, hits, blocksBody, stuck };
}
