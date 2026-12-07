// A high-density instanced prairie field. Handcrafted fuzzy prairie tufts
// blanket 100% of the grass block surface, featuring spreading carpet blades,
// graceful arching prairie grass, and feathery golden foxtail seed plumes.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS } from './blocks.js';

const HEIGHT = 64;
const GRASS = BLOCKS.find((b) => b.key === 'grass')?.id ?? 1;
const MAX_TUFTS = 90000;
const RADIUS = 54;

// 3x3 anchor grid covering the entire 1m x 1m block surface with generous overlap
function gridOffsets(n) {
  const out = [];
  for (let x = 0; x < n; x++) {
    for (let z = 0; z < n; z++) {
      out.push([(x + 0.5) / n, (z + 0.5) / n]);
    }
  }
  return out;
}
const OFFSETS_NEAR = gridOffsets(10);
const OFFSETS_MID = gridOffsets(6);
const OFFSETS_WIDE = gridOffsets(4);
const OFFSETS_FAR = gridOffsets(2);
const OFFSETS_EDGE = gridOffsets(1);

function hash(x, z, k) {
  const n = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

// Builds a dense short turf tuft: 8 thin green blades. The field layers these
// at three LOD densities so the ground reads as continuous grass, not clumps.
function createPrairieTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const blades = [];
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI * 2 / 8);
    const h = 0.035 + hash(i, 7, 1) * 0.16;
    blades.push({
      angle: a + (hash(i, 7, 2) - 0.5) * 0.30,
      height: h,
      bend: 0.04 + hash(i, 7, 3) * 0.10,
      width: 0.006 + hash(i, 7, 4) * 0.008,
    });
  }
  const SEG = 3;
  for (let b = 0; b < blades.length; b++) {
    const blade = blades[b];
    const baseIdx = positions.length / 3;
    const cosA = Math.cos(blade.angle);
    const sinA = Math.sin(blade.angle);
    const perpX = -sinA;
    const perpZ = cosA;
    for (let s2 = 0; s2 <= SEG; s2++) {
      const t = s2 / SEG;
      const w = blade.width * Math.pow(1.0 - t, 0.7);
      const r = blade.bend * Math.pow(t, 1.35);
      const cx = cosA * r;
      const cz = sinA * r;
      const cy = t * blade.height;
      positions.push(cx - perpX * (w * 0.5), cy, cz - perpZ * (w * 0.5));
      normals.push(-perpZ * 0.35, 0.6, perpX * 0.35);
      uvs.push(0, t);
      positions.push(cx + perpX * (w * 0.5), cy, cz + perpZ * (w * 0.5));
      normals.push(perpZ * 0.35, 0.6, -perpX * 0.35);
      uvs.push(1, t);
    }
    for (let s2 = 0; s2 < SEG; s2++) {
      const i0 = baseIdx + s2 * 2;
      const i1 = i0 + 1;
      const i2 = baseIdx + (s2 + 1) * 2;
      const i3 = i2 + 1;
      indices.push(i0, i1, i2, i1, i3, i2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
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
attribute float aPhase;
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vH;
varying float vFog;
uniform float uTime;
void main() {
  vec3 pos = position;
  float h = uv.y;
  vec3 base = instanceMatrix[3].xyz;

  // Rolling prairie wind waves traveling across the world
  float wave1 = sin(uTime * 1.8 + base.x * 0.32 + base.z * 0.26);
  float wave2 = cos(uTime * 1.25 - base.x * 0.20 + base.z * 0.30);
  float gust = 0.55 + 0.45 * sin(uTime * 0.65 + base.x * 0.04 - base.z * 0.035);

  float flex = pow(h, 1.5);
  float flutter = sin(uTime * 5.8 + aPhase * 4.0 + base.x * 1.5) * 0.020 * h;

  float swayX = (wave1 * 0.065 + wave2 * 0.030 + flutter) * gust;
  float swayZ = (wave1 * 0.030 + wave2 * 0.065) * gust;

  pos.x += swayX * flex;
  pos.z += swayZ * flex;
  pos.y -= abs(swayX + swayZ) * 0.12 * flex;

  vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  vH = h;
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
varying float vFog;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 rootCol = vTint * vec3(0.26, 0.38, 0.18);
  vec3 midCol = vTint * vec3(0.92, 1.00, 0.84);
  vec3 tipCol = vTint * (1.08 + 0.14 * vH);

  vec3 col = vH < 0.30
    ? mix(rootCol, midCol, vH / 0.30)
    : mix(midCol, tipCol, (vH - 0.30) / 0.70);

  // Fuzzy micro-grain texture simulating millions of tiny hairs catching light
  float grain = fract(sin(dot(vWorld.xyz * 45.0, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  col += (grain - 0.5) * 0.06 * (0.3 + 0.7 * vH);

  vec3 n = normalize(vNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 viewDir = normalize(cameraPosition - vWorld);

  // Subsurface transmission: sunlight glowing through fuzzy blades
  float sss = pow(clamp(dot(viewDir, -uSunDir), 0.0, 1.0), 2.8) * 0.32;

  // Velvet rim lighting on blade edges
  float rim = pow(1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0), 3.0) * 0.16;

  vec3 direct = uSunColor * (ndl * 0.85 + sss * 0.65);
  vec3 ambient = uAmbColor * (0.70 + 0.30 * vH);

  col *= (direct + ambient) + vTint * rim;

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
      [0.20, 0.39, 0.12], [0.24, 0.45, 0.14], [0.28, 0.49, 0.16],
      [0.22, 0.42, 0.13], [0.32, 0.51, 0.18], [0.26, 0.46, 0.15],
      [0.35, 0.53, 0.19], [0.29, 0.48, 0.16],
    ];

    for (let x = x0; x <= x1 && n < MAX_TUFTS; x++) {
      for (let z = z0; z <= z1 && n < MAX_TUFTS; z++) {
        const dx = x - pos.x, dz = z - pos.z;
        if (dx * dx + dz * dz > RADIUS * RADIUS) continue;

        const top = this.topAt(x, z, pos.y);
        if (top < 0) continue;

        const ddx = x + 0.5 - pos.x;
        const ddz = z + 0.5 - pos.z;
        const d2 = ddx * ddx + ddz * ddz;
        const offsets = d2 < 49 ? OFFSETS_NEAR
          : d2 < 225 ? OFFSETS_MID
          : d2 < 784 ? OFFSETS_WIDE
          : d2 < 1600 ? OFFSETS_FAR
          : OFFSETS_EDGE;
        for (let k = 0; k < offsets.length && n < MAX_TUFTS; k++) {
          const off = offsets[k];
          const h1 = hash(x, z, k * 5 + 1);
          const h2 = hash(x, z, k * 5 + 2);
          const jx = (h1 - 0.5) * 0.08;
          const jz = (h2 - 0.5) * 0.08;

          this.p.set(x + off[0] + jx, top - 0.025, z + off[1] + jz);

          const yaw = hash(x, z, k * 5 + 3) * Math.PI * 2;
          this.q.setFromAxisAngle(this.up, yaw);

          const rH = hash(x, z, k * 5 + 4);
          let hScale = 0.75 + rH * 0.45;
          if (rH > 0.93) hScale = 1.15;
          const wScale = 0.8 + hash(x, z, k * 5 + 5) * 0.35;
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
    if (!force && Math.hypot(pos.x - this.last.x, pos.z - this.last.z) < 3.5) return;
    this.last.copy(pos);
    this.rebuild(pos);
  }
}
