// A high-density instanced prairie field. Lush, multi-blade tufts grow densely
// across every grass block with natural height variation, wind sway and soft shading.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS } from './blocks.js';

const HEIGHT = 64;
const GRASS = BLOCKS.find((b) => b.key === 'grass')?.id ?? 1;
const MAX_BLADES = 75000;
const RADIUS = 28;

function hash(x, z, k) {
  const n = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function bladeGeometry() {
  const SEG = 4;
  const positions = [], normals = [], uvs = [], indices = [];
  const wing = (rotate) => {
    const base = positions.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const half = 0.5 * Math.pow(1 - t, 0.65);
      const curve = Math.sin(t * Math.PI * 0.5) * 0.08;
      for (const side of [-1, 1]) {
        const x = side * half;
        const z = curve;
        const px = rotate ? z : x;
        const pz = rotate ? -x : z;
        positions.push(px, t, pz);
        normals.push(rotate ? 1 : 0, 0.2, rotate ? 0 : 1);
        uvs.push(side > 0 ? 1 : 0, t);
      }
    }
    for (let i = 0; i < SEG; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  };
  wing(false);
  wing(true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

export class GrassField {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.timer = 0;
    this.last = new THREE.Vector3(Infinity, Infinity, Infinity);
    this.dummy = new THREE.Object3D();
    this.matrix = new THREE.Matrix4();
    this.phase = new Float32Array(MAX_BLADES);
    this.tints = new Float32Array(MAX_BLADES * 3);

    const geometry = bladeGeometry();
    const phase = new THREE.InstancedBufferAttribute(this.phase, 1);
    const tint = new THREE.InstancedBufferAttribute(this.tints, 3);
    phase.setUsage(THREE.DynamicDrawUsage);
    tint.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPhase', phase);
    geometry.setAttribute('aTint', tint);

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
precision highp float;
uniform float uTime;
attribute float aPhase;
attribute vec3 aTint;
out vec3 vTint;
out vec3 vWorld;
out vec3 vNormal;
out float vH;
out float vFog;
void main() {
  vec3 pos = position;
  float h = uv.y;
  vec3 base = instanceMatrix[3].xyz;
  float gust = 0.55 + 0.45 * sin(uTime * 0.72 + base.x * 0.045 + base.z * 0.037);
  float sway = sin(uTime * 1.85 + aPhase + base.x * 0.35 + base.z * 0.29) * 0.09
            + sin(uTime * 3.8 + aPhase * 1.7) * 0.032;
  pos.x += sway * (0.5 + gust * 0.5) * h * h;
  pos.z += cos(uTime * 1.35 + aPhase * 0.8) * 0.045 * h * h * (0.6 + gust * 0.4);
  vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
  vH = h;
  vTint = aTint;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 mv = viewMatrix * wp;
  vFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */`
precision highp float;
uniform vec3 uSunDir, uSunColor, uAmbColor, uFogColor;
uniform float uFogNear, uFogFar;
in vec3 vTint;
in vec3 vWorld;
in vec3 vNormal;
in float vH;
in float vFog;
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec3 n = normalize(vNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  float back = pow(max(dot(-n, uSunDir), 0.0), 2.0) * 0.42;
  vec3 base = vTint * (0.35 + 0.28 * vH);
  vec3 tip = vTint * (1.10 + 0.32 * vH);
  vec3 col = mix(base, tip, smoothstep(0.04, 0.95, vH));
  col *= uAmbColor * 0.82 + uSunColor * (ndl * 0.90 + back);
  float fog = smoothstep(uFogNear, uFogFar, vFog);
  col = mix(col, uFogColor, fog);
  col = aces(col * 1.15);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });

    this.mesh = new THREE.InstancedMesh(geometry, this.material, MAX_BLADES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    this.scene.add(this.mesh);
    this.phaseAttr = phase;
    this.tintAttr = tint;
  }

  topAt(x, z, playerY) {
    const gen = this.world.generator;
    if (gen && typeof gen.heightAt === 'function') {
      const h = gen.heightAt(x, z);
      if (this.world.getBlock(x, h, z) !== GRASS) return -1;
      if (this.world.getBlock(x, h + 1, z) !== 0) return -1;
      return h + 1;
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
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const palettes = [
      [0.26, 0.46, 0.14], [0.32, 0.54, 0.18], [0.38, 0.59, 0.20],
      [0.24, 0.42, 0.12], [0.45, 0.53, 0.21], [0.29, 0.49, 0.16],
      [0.48, 0.56, 0.23], [0.35, 0.50, 0.15],
    ];
    for (let x = x0; x <= x1 && n < MAX_BLADES; x++) {
      for (let z = z0; z <= z1 && n < MAX_BLADES; z++) {
        const top = this.topAt(x, z, pos.y);
        if (top < 0) continue;
        const count = 18 + Math.floor(hash(x, z, 1) * 12);
        const clumpAngle = hash(x, z, 2) * Math.PI * 2;
        const clumpR = 0.04 + hash(x, z, 3) * 0.32;
        for (let k = 0; k < count && n < MAX_BLADES; k++) {
          const r1 = hash(x, z, 10 + k);
          const r2 = hash(x, z, 30 + k);
          const r3 = hash(x, z, 50 + k);
          const clump = k % 3;
          const angle = clumpAngle + clump * (Math.PI * 0.66) + (r1 - 0.5) * 1.1;
          const radius = clumpR + r2 * 0.18;
          let height = 0.12 + r3 * 0.28;
          if (r1 > 0.88) height = 0.35 + r2 * 0.25;
          if (r1 > 0.97) height = 0.62 + r2 * 0.22;
          const width = 0.015 + r2 * 0.030;
          p.set(
            x + 0.5 + Math.cos(angle) * radius,
            top,
            z + 0.5 + Math.sin(angle) * radius,
          );
          q.setFromAxisAngle(up, hash(x, z, 70 + k) * Math.PI * 2);
          s.set(width, height, width);
          this.dummy.position.copy(p);
          this.dummy.quaternion.copy(q);
          this.dummy.scale.copy(s);
          this.dummy.updateMatrix();
          this.mesh.setMatrixAt(n, this.dummy.matrix);
          this.phase[n] = hash(x, z, 90 + k) * Math.PI * 2;
          const tint = palettes[Math.floor(hash(x, z, 110 + k) * palettes.length)];
          const dry = hash(x, z, 130 + k) > 0.92;
          const tr = dry ? [0.55, 0.48, 0.25] : tint;
          this.tints[n * 3] = tr[0];
          this.tints[n * 3 + 1] = tr[1];
          this.tints[n * 3 + 2] = tr[2];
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
