// Skyfall Isles look: one mesh of exposed block faces with baked face light, a glowing crystal for each Sky
// Crystal still in the isle, orange shells over cracking blocks, tumbling debris, dust, clouds and
// the fog that makes the sky read as depth. Everything is drawn from colours, never an image.
import { AIR, BLOCKS, CRYSTAL, SKY } from './config.js';

const THREE = globalThis.THREE;

const FACES = [
  { dir: [1, 0, 0], shade: 0.76, quad: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { dir: [-1, 0, 0], shade: 0.76, quad: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { dir: [0, 1, 0], shade: 1.0, quad: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.46, quad: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.64, quad: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { dir: [0, 0, -1], shade: 0.64, quad: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const DUST_CAP = 520;
const DEBRIS_CAP = 260;
const CRACK_CAP = 200;

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.fog, SKY.fogNear, SKY.fogFar);
  const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.08, 460);

  const blockMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const geometry = new THREE.BufferGeometry();
  const blockMesh = new THREE.Mesh(geometry, blockMaterial);
  blockMesh.frustumCulled = false;
  scene.add(blockMesh);

  const palette = BLOCKS.map((block) => new THREE.Color(block.color));

  // Clouds: a scatter of pale slabs under and around the isle, drifting slowly.
  const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: SKY.cloud, transparent: true, opacity: 0.16, depthWrite: false });
  const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, 26);
  clouds.frustumCulled = false;
  const cloudSeeds = [];
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2 + hash3(i, 3, 7) * 0.4;
    const radius = 44 + hash3(i, 1, 2) * 70;
    cloudSeeds.push({
      x: 48 + Math.cos(angle) * radius,
      y: -6 + hash3(i, 4, 5) * 34,
      z: 48 + Math.sin(angle) * radius,
      sx: 16 + hash3(i, 6, 1) * 26,
      sy: 1.4 + hash3(i, 2, 9) * 2.2,
      sz: 10 + hash3(i, 8, 3) * 18,
    });
  }
  scene.add(clouds);

  // Stars: a scatter of tiny points high above the isle, so the dusk sky reads as depth.
  const starGeometry = new THREE.BufferGeometry();
  const starPositions = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 60 + Math.random() * 180;
    starPositions[i * 3] = 48 + Math.cos(angle) * radius;
    starPositions[i * 3 + 1] = 40 + Math.random() * 120;
    starPositions[i * 3 + 2] = 48 + Math.sin(angle) * radius;
  }
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({ color: 0xfff4e0, size: 0.9, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  scene.add(stars);

  const crystalGeometry = new THREE.OctahedronGeometry(0.58, 0);
  const crystalMaterial = new THREE.MeshBasicMaterial({ color: 0xa8fff5 });
  const crystalHaloMaterial = new THREE.MeshBasicMaterial({ color: 0x5ff0e2, transparent: true, opacity: 0.22, depthWrite: false });
  const crystals = new THREE.InstancedMesh(crystalGeometry, crystalMaterial, 8);
  const halos = new THREE.InstancedMesh(crystalGeometry, crystalHaloMaterial, 8);
  crystals.frustumCulled = false;
  halos.frustumCulled = false;
  scene.add(crystals, halos);

  const crackGeometry = new THREE.BoxGeometry(1, 1, 1);
  const crackMaterial = new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0.55, depthWrite: false });
  const crackWireMaterial = new THREE.MeshBasicMaterial({ color: 0x3b1608, wireframe: true, transparent: true, opacity: 0.85 });
  const cracks = new THREE.InstancedMesh(crackGeometry, crackMaterial, CRACK_CAP);
  const crackWires = new THREE.InstancedMesh(crackGeometry, crackWireMaterial, CRACK_CAP);
  cracks.frustumCulled = false;
  crackWires.frustumCulled = false;
  scene.add(cracks, crackWires);

  const debris = new THREE.InstancedMesh(crackGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }), DEBRIS_CAP);
  debris.frustumCulled = false;
  debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(debris);

  const dustGeometry = new THREE.BufferGeometry();
  const dustPositions = new Float32Array(DUST_CAP * 3);
  const dustScale = new Float32Array(DUST_CAP);
  const dustAlpha = new Float32Array(DUST_CAP);
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeometry.setAttribute('aScale', new THREE.BufferAttribute(dustScale, 1).setUsage(THREE.DynamicDrawUsage));
  dustGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(dustAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const dustMaterial = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xe6d3b4) }, uPixels: { value: renderer.getPixelRatio() } },
    vertexShader: `
      uniform float uPixels;
      attribute float aScale;
      attribute float aAlpha;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aScale * uPixels * 120.0 / max(0.2, -view.z);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 offset = gl_PointCoord - vec2(0.5);
        float d = length(offset);
        if (d > 0.5) discard;
        gl_FragColor = vec4(uColor, vAlpha * smoothstep(0.5, 0.05, d));
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  const aimBox = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)),
    new THREE.LineBasicMaterial({ color: 0xf4ffff, transparent: true, opacity: 0.9 }),
  );
  aimBox.visible = false;
  scene.add(aimBox);

  let lastVersion = -1;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let meshStats = { faces: 0 };

  function rebuild(world) {
    const positions = [];
    const colors = [];
    for (let z = 0; z < world.depth; z += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const top = world.colTop(x, z);
        const bottom = world.colBottom(x, z);
        if (top < 0) continue;
        for (let y = bottom; y <= top; y += 1) {
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const base = palette[id];
          const glow = id === CRYSTAL ? 1.35 : 1;
          const jitter = 0.93 + hash3(x, y, z) * 0.12;
          const under = world.solid(x, y + 1, z) ? 0.86 : 1;
          for (const face of FACES) {
            if (world.solid(x + face.dir[0], y + face.dir[1], z + face.dir[2])) continue;
            const shade = face.shade * jitter * under * glow;
            for (const corner of face.quad) {
              positions.push(x + corner[0], y + corner[1], z + corner[2]);
              colors.push(base.r * shade, base.g * shade, base.b * shade);
            }
            meshStats.faces += 1;
          }
        }
      }
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    return positions.length / 3;
  }

  /** Point the camera from a player's eye. */
  function view(player) {
    const eye = player.eye();
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.set(player.body.pitch, player.body.yaw, 0, 'YXZ');
  }

  function pose(x, y, z, yaw, pitch) {
    camera.position.set(x, y, z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  function lookAt(x, y, z) {
    camera.lookAt(x, y, z);
  }

  /** Ring the block the pick would hit, or hide the ring when it would hit nothing. */
  function setAim(hit) {
    aimBox.visible = Boolean(hit);
    if (hit) aimBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  function resize(width, height) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dustMaterial.uniforms.uPixels.value = renderer.getPixelRatio();
  }

  function draw(world, crumble, time) {
    if (world.state.version !== lastVersion) {
      lastVersion = world.state.version;
      meshStats.faces = 0;
      rebuild(world);
    }

    let count = 0;
    for (const crystal of world.state.crystals) {
      if (crystal.taken) continue;
      if (world.get(crystal.x, crystal.y, crystal.z) !== CRYSTAL) continue;
      const bob = Math.sin(time * 2.1 + crystal.x) * 0.12;
      dummy.position.set(crystal.x + 0.5, crystal.y + 0.5 + bob, crystal.z + 0.5);
      dummy.rotation.set(0.5, time * 1.4 + crystal.z, 0.35);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      crystals.setMatrixAt(count, dummy.matrix);
      dummy.scale.setScalar(2.1);
      dummy.updateMatrix();
      halos.setMatrixAt(count, dummy.matrix);
      count += 1;
    }
    crystals.count = count;
    halos.count = count;
    crystals.instanceMatrix.needsUpdate = true;
    halos.instanceMatrix.needsUpdate = true;

    let cracked = 0;
    for (const entry of crumble.state.cracked) {
      if (cracked >= CRACK_CAP) break;
      const wobble = 0.055 + (entry.t / entry.fuse) * 0.02;
      const phase = entry.t * 38 + entry.x * 3.1 + entry.y * 1.7;
      dummy.position.set(entry.x + 0.5 + Math.sin(phase) * wobble, entry.y + 0.5 + Math.cos(phase * 1.3) * wobble, entry.z + 0.5 + Math.sin(phase * 0.7) * wobble);
      dummy.rotation.set(Math.sin(phase * 0.5) * 0.03, phase * 0.05, Math.cos(phase * 0.6) * 0.03);
      dummy.scale.setScalar(1.035 + Math.sin(phase * 1.7) * 0.012);
      dummy.updateMatrix();
      cracks.setMatrixAt(cracked, dummy.matrix);
      dummy.scale.setScalar(1.075);
      dummy.updateMatrix();
      crackWires.setMatrixAt(cracked, dummy.matrix);
      cracked += 1;
    }
    cracks.count = cracked;
    crackWires.count = cracked;
    cracks.instanceMatrix.needsUpdate = true;
    crackWires.instanceMatrix.needsUpdate = true;

    let pieces = 0;
    for (const piece of crumble.state.falling) {
      if (pieces >= DEBRIS_CAP) break;
      dummy.position.set(piece.x + 0.5, piece.y + 0.5, piece.z + 0.5);
      dummy.rotation.set(piece.tilt * 1.7, piece.tilt * 2.3, piece.tilt);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      debris.setMatrixAt(pieces, dummy.matrix);
      tint.copy(palette[piece.block]).multiplyScalar(0.92);
      debris.setColorAt(pieces, tint);
      pieces += 1;
    }
    debris.count = pieces;
    debris.instanceMatrix.needsUpdate = true;
    if (debris.instanceColor) debris.instanceColor.needsUpdate = true;

    let motes = 0;
    for (const mote of crumble.state.dust) {
      if (motes >= DUST_CAP) break;
      dustPositions[motes * 3] = mote.x;
      dustPositions[motes * 3 + 1] = mote.y;
      dustPositions[motes * 3 + 2] = mote.z;
      const fade = mote.age / mote.life;
      dustAlpha[motes] = Math.max(0, 1 - fade) * 0.85;
      dustScale[motes] = mote.size * (0.6 + fade * 1.8);
      motes += 1;
    }
    dustGeometry.setDrawRange(0, motes);
    dustGeometry.attributes.position.needsUpdate = true;
    dustGeometry.attributes.aScale.needsUpdate = true;
    dustGeometry.attributes.aAlpha.needsUpdate = true;

    for (let i = 0; i < cloudSeeds.length; i += 1) {
      const cloud = cloudSeeds[i];
      const drift = Math.sin(time * 0.05 + i) * 2.2;
      dummy.position.set(cloud.x + drift, cloud.y + Math.sin(time * 0.08 + i * 1.7) * 0.6, cloud.z);
      dummy.rotation.set(0, time * 0.01 + i * 0.3, 0);
      dummy.scale.set(cloud.sx, cloud.sy, cloud.sz);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
  }

  return { renderer, scene, camera, view, pose, lookAt, setAim, resize, draw, stats: meshStats };
}
