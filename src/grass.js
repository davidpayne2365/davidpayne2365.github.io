// A high-density instanced prairie field. Handcrafted fuzzy prairie tufts
// blanket 100% of the grass block surface, featuring spreading carpet blades,
// graceful arching prairie grass, and feathery golden foxtail seed plumes.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS } from './blocks.js';

const HEIGHT = 64;
const GRASS = BLOCKS.find((b) => b.key === 'grass')?.id ?? 1;
const MAX_TUFTS = 18000;
const RADIUS = 20;

// 3x3 anchor grid covering the entire 1m x 1m block surface with generous overlap
const TUFT_OFFSETS = [
  [0.18, 0.18], [0.50, 0.18], [0.82, 0.18],
  [0.18, 0.50], [0.50, 0.50], [0.82, 0.50],
  [0.18, 0.82], [0.50, 0.82], [0.82, 0.82],
];

function hash(x, z, k) {
  const n = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

// Builds a multi-blade prairie tuft geometry spanning ~0.50m across:
// 9 spreading carpet & mid blades + 2 feathery foxtail plumes (4 cross wings).
function createPrairieTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const bladeInfo = []; // x = isPlume (0 or 1), y = t (0..1), z = bladeIndex
  const indices = [];

  const blades = [
    // Spreading carpet blades (fan out low and wide to completely blanket the ground)
    { angle: 0.15, height: 0.26, bend: 0.28, width: 0.080, plume: 0 },
    { angle: 0.78, height: 0.38, bend: 0.20, width: 0.065, plume: 0 },
    { angle: 1.45, height: 0.28, bend: 0.29, width: 0.085, plume: 0 },
    { angle: 2.10, height: 0.48, bend: 0.22, width: 0.060, plume: 0 },
    { angle: 2.80, height: 0.27, bend: 0.27, width: 0.080, plume: 0 },
    { angle: 3.50, height: 0.44, bend: 0.21, width: 0.065, plume: 0 },
    { angle: 4.20, height: 0.30, bend: 0.30, width: 0.085, plume: 0 },
    { angle: 4.90, height: 0.40, bend: 0.19, width: 0.065, plume: 0 },
    { angle: 5.65, height: 0.25, bend: 0.26, width: 0.080, plume: 0 },
  ];

  // 2 feathery seed plumes with 2 cross wings each for a fluffy 3D foxtail volume:
  const p1Angle = 1.15;
  const p1 = [
    { angle: p1Angle, height: 0.72, bend: 0.12, width: 0.085, plume: 1 },
    { angle: p1Angle + Math.PI * 0.5, height: 0.72, bend: 0.12, width: 0.085, plume: 1 },
  ];
  const p2Angle = 3.90;
  const p2 = [
    { angle: p2Angle, height: 0.60, bend: 0.14, width: 0.075, plume: 1 },
    { angle: p2Angle + Math.PI * 0.5, height: 0.60, bend: 0.14, width: 0.075, plume: 1 },
  ];

  const allBlades = [...blades, ...p1, ...p2];
  const SEG = 4;

  for (let b = 0; b < allBlades.length; b++) {
    const blade = allBlades[b];
    const baseIdx = positions.length / 3;
    const cosA = Math.cos(blade.angle);
    const sinA = Math.sin(blade.angle);
    const perpX = -sinA;
    const perpZ = cosA;

    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      let w = blade.width;
      if (blade.plume) {
        if (t < 0.50) {
          w = blade.width * 0.30; // slender stalk
        } else {
          // Feathery seed head swelling
          const pt = (t - 0.50) / 0.50;
          w = blade.width * (0.35 + Math.sin(pt * Math.PI) * 1.55);
        }
      } else {
        w = blade.width * Math.pow(1.0 - t, 0.65);
      }

      const r = blade.bend * Math.pow(t, 1.35);
      const cx = cosA * r;
      const cz = sinA * r;
      const cy = t * blade.height;

      // Left vertex
      positions.push(cx - perpX * (w * 0.5), cy, cz - perpZ * (w * 0.5));
      normals.push(-perpZ * 0.35, 0.45, perpX * 0.35);
      uvs.push(0, t);
      bladeInfo.push(blade.plume, t, b);

      // Right vertex
      positions.push(cx + perpX * (w * 0.5), cy, cz + perpZ * (w * 0.5));
      normals.push(perpZ * 0.35, 0.45, -perpX * 0.35);
      uvs.push(1, t);
      bladeInfo.push(blade.plume, t, b);
    }

    for (let s = 0; s < SEG; s++) {
      const i0 = baseIdx + s * 2;
      const i1 = i0 + 1;
      const i2 = baseIdx + (s + 1) * 2;
      const i3 = i2 + 1;
      indices.push(i0, i1, i2);
      indices.push(i1, i3, i2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('aBladeInfo', new THREE.Float32BufferAttribute(bladeInfo, 3));
  g.setIndex(indices);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export class GrassField {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.last = new THREE.Vector3(Infinity, Infinity, Infinity);
    this.matrix = new THREE.Matrix4();
    this.p = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.phase = new Float32Array(MAX_TUFTS);
    this.tints = new Float32Array(MAX_TUFTS * 3);

    const geometry = createPrairieTuftGeometry();
    const phaseAttr = new THREE.InstancedBufferAttribute(this.phase, 1);
    const tintAttr = new THREE.InstancedBufferAttribute(this.tints, 3);
    phaseAttr.setUsage(THREE.DynamicDrawUsage);
    tintAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPhase', phaseAttr);
    geometry.setAttribute('aTint', tintAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.9, 0.3) },
        uSunColor: { value: new THREE.Color(1, 0.96, 0.86) },
        uAmbColor: { value: new THREE.Color(0.34, 0.46, 0.58) },
        uFogColor: { value: new THREE.Color(0.62, 0.74, 0.86) },
        uFogNear: { value: 34 },
        uFogFar: { value: 96 },
      },
      vertexShader: /* glsl */`
attribute vec3 aBladeInfo;
attribute float aPhase;
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vH;
varying float vPlume;
varying float vFog;
uniform float uTime;
void main() {
  vec3 pos = position;
  float h = aBladeInfo.y;
  float isPlume = aBladeInfo.x;
  vec3 base = instanceMatrix[3].xyz;

  // Rolling prairie wind waves traveling across the world
  float wave1 = sin(uTime * 1.8 + base.x * 0.32 + base.z * 0.26);
  float wave2 = cos(uTime * 1.25 - base.x * 0.20 + base.z * 0.30);
  float gust = 0.55 + 0.45 * sin(uTime * 0.65 + base.x * 0.04 - base.z * 0.035);

  float flex = pow(h, isPlume > 0.5 ? 2.0 : 1.6);
  float flutter = sin(uTime * 5.8 + aPhase * 4.0 + base.x * 1.5) * 0.025 * h;

  float swayX = (wave1 * 0.085 + wave2 * 0.04 + flutter) * gust;
  float swayZ = (wave1 * 0.04 + wave2 * 0.085) * gust;

  pos.x += swayX * flex;
  pos.z += swayZ * flex;
  pos.y -= abs(swayX + swayZ) * 0.14 * flex;

  vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  vH = h;
  vPlume = isPlume;
  vTint = aTint;

  mat3 mRot = mat3(modelMatrix) * mat3(instanceMatrix);
  vNormal = normalize(mRot * normal);

  vec4 mv = viewMatrix * wp;
  vFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */`
uniform vec3 uSunDir, uSunColor, uAmbColor, uFogColor;
uniform float uFogNear, uFogFar;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vH;
varying float vPlume;
varying float vFog;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 rootCol = vTint * vec3(0.32, 0.42, 0.22);
  vec3 midCol = vTint * vec3(0.95, 1.05, 0.88);
  vec3 tipCol = vPlume > 0.5
    ? vec3(0.96, 0.84, 0.52)
    : mix(vTint * 1.25, vec3(0.96, 0.90, 0.44), 0.65);

  vec3 col = vH < 0.35
    ? mix(rootCol, midCol, vH / 0.35)
    : mix(midCol, tipCol, (vH - 0.35) / 0.65);

  // Fuzzy micro-grain texture simulating millions of tiny hairs catching light
  float grain = fract(sin(dot(vWorld.xyz * 45.0, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  col += (grain - 0.5) * 0.06 * (0.3 + 0.7 * vH);

  vec3 n = normalize(vNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 viewDir = normalize(cameraPosition - vWorld);

  // Subsurface transmission: sunlight glowing through fuzzy blades
  float sss = pow(clamp(dot(viewDir, -uSunDir), 0.0, 1.0), 2.8) * (vPlume > 0.5 ? 0.75 : 0.45);

  // Velvet rim lighting on blade edges
  float rim = pow(1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0), 3.0) * 0.30;

  vec3 direct = uSunColor * (ndl * 0.85 + sss * 0.65);
  vec3 ambient = uAmbColor * (0.70 + 0.30 * vH);

  col *= (direct + ambient + vec3(rim));

  float fog = smoothstep(uFogNear, uFogFar, vFog);
  col = mix(col, uFogColor, fog);
  col = aces(col * 1.12);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });

    this.mesh = new THREE.InstancedMesh(geometry, this.material, MAX_TUFTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    this.scene.add(this.mesh);
    this.phaseAttr = phaseAttr;
    this.tintAttr = tintAttr;
  }

  topAt(x, z, playerY) {
    const gen = this.world.generator;
    if (gen && typeof gen.heightAt === 'function') {
      const h = gen.heightAt(x, z);
      if (this.world.getBlock(x, h, z) === GRASS && this.world.getBlock(x, h + 1, z) === 0) {
        return h + 1;
      }
    }
    let h = Math.min(HEIGHT - 2, Math.floor(playerY) + 12);
    while (h >= 0 && this.world.getBlock(x, h, z) === 0) h--;
    if (h < 0) return -1;
    if (this.world.getBlock(x, h, z) !== GRASS) return -1;
    if (this.world.getBlock(x, h + 1, z) !== 0) return -1;
    return h + 1;
  }

  rebuild(pos) {
    const x0 = Math.floor(pos.x) - RADIUS, x1 = Math.floor(pos.x) + RADIUS;
    const z0 = Math.floor(pos.z) - RADIUS, z1 = Math.floor(pos.z) + RADIUS;
    let n = 0;
    const matrixArray = this.mesh.instanceMatrix.array;

    const palettes = [
      [0.25, 0.45, 0.15], [0.31, 0.52, 0.18], [0.38, 0.57, 0.20],
      [0.34, 0.48, 0.17], [0.48, 0.53, 0.22], [0.27, 0.41, 0.14],
      [0.42, 0.58, 0.22], [0.36, 0.50, 0.16],
    ];

    for (let x = x0; x <= x1 && n < MAX_TUFTS; x++) {
      for (let z = z0; z <= z1 && n < MAX_TUFTS; z++) {
        const dx = x - pos.x, dz = z - pos.z;
        if (dx * dx + dz * dz > RADIUS * RADIUS) continue;

        const top = this.topAt(x, z, pos.y);
        if (top < 0) continue;

        // 9 overlapping tufts distributed across a 3x3 jittered grid to cover the full block top
        for (let k = 0; k < TUFT_OFFSETS.length && n < MAX_TUFTS; k++) {
          const off = TUFT_OFFSETS[k];
          const h1 = hash(x, z, k * 5 + 1);
          const h2 = hash(x, z, k * 5 + 2);
          const jx = (h1 - 0.5) * 0.10;
          const jz = (h2 - 0.5) * 0.10;

          // Sink roots 2cm into soil to prevent any floating gap
          this.p.set(x + off[0] + jx, top - 0.02, z + off[1] + jz);

          const yaw = hash(x, z, k * 5 + 3) * Math.PI * 2;
          this.q.setFromAxisAngle(this.up, yaw);

          const rH = hash(x, z, k * 5 + 4);
          let hScale = 0.78 + rH * 0.42;
          if (rH > 0.88) hScale = 1.30; // Occasional taller prairie rise
          const wScale = 0.85 + hash(x, z, k * 5 + 5) * 0.30;
          this.s.set(wScale, hScale, wScale);

          this.matrix.compose(this.p, this.q, this.s);
          this.matrix.toArray(matrixArray, n * 16);

          this.phase[n] = h1 * Math.PI * 2;

          const tintIdx = Math.floor(hash(x, z, k * 5 + 6) * palettes.length);
          const tint = palettes[tintIdx];
          this.tints[n * 3] = tint[0];
          this.tints[n * 3 + 1] = tint[1];
          this.tints[n * 3 + 2] = tint[2];

          n++;
        }
      }
    }

    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.phaseAttr.needsUpdate = true;
    this.tintAttr.needsUpdate = true;
  }

  tick(dt) {
    this.material.uniforms.uTime.value += dt;
  }

  update(pos, dt = 0, force = false) {
    if (!force && Math.hypot(pos.x - this.last.x, pos.z - this.last.z) < 2.5) return;
    this.last.copy(pos);
    this.rebuild(pos);
  }
}
