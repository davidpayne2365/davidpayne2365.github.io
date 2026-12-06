// The living sky, ported from Skyforge Wilds' js/engine/sky.js: a sun, a big
// detailed moon, drifting clouds, dense twinkling stars, the Milky Way with
// coloured nebulae, and lightning flashes. The day/night lighting comes from
// the same shader so the flatlands match the successful voxel build.
import * as THREE from '../public/vendor/three.module.js';

// A tileable cloud noise texture (several octaves of smooth value noise).
function noiseTexture() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t);
  const octaves = [[4, 0.42], [8, 0.27], [16, 0.16], [32, 0.09], [64, 0.06]];
  const out = new Float32Array(N * N);
  for (const [cells, amp] of octaves) {
    const s = cells * 7 + 3;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
      const a = hash(ix % cells, iy % cells, s), b = hash((ix + 1) % cells, iy % cells, s), c = hash(ix % cells, (iy + 1) % cells, s), d = hash((ix + 1) % cells, (iy + 1) % cells, s);
      out[x + y * N] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
    }
  }
  for (let i = 0; i < N * N; i++) {
    const v = Math.max(0, Math.min(255, Math.round(out[i] * 255)));
    data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const FRAG = /* glsl */`
uniform vec3 sunDir, moonDir;
uniform vec3 nightZen, nightHor, galaxyDir, nebA, nebB, nebC, moonTint;
uniform float time, cover, brightness, storm, flash, snow;
uniform float starMul, moonSize, moonBright, aurora;
uniform vec2 cloudOff;
uniform sampler2D noise;
varying vec3 vDir;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float nz(vec2 uv) { return texture2D(noise, uv).r; }
float fbm(vec2 uv) { return nz(uv) * 0.55 + nz(uv * 2.13 + 0.17) * 0.27 + nz(uv * 4.37 + 0.41) * 0.13 + nz(uv * 9.1 + 0.73) * 0.05; }

void main() {
  vec3 d = normalize(vDir);
  float sh = sunDir.y, up = max(d.y, 0.0);
  float day = smoothstep(-0.14, 0.22, sh);
  float dq = (sh - 0.02) / 0.17, dusk = exp(-dq * dq);
  float night = 1.0 - smoothstep(-0.2, 0.02, sh);
  float sd = max(dot(d, sunDir), 0.0), md = max(dot(d, moonDir), 0.0);
  float hz = pow(1.0 - up, 3.5);
  vec3 zen = mix(nightZen, vec3(0.09, 0.25, 0.68), day);
  vec3 hor = mix(nightHor, vec3(0.52, 0.69, 0.9), day);
  vec3 col = mix(zen, hor, hz);
  col += vec3(1.0, 0.4, 0.13) * dusk * pow(1.0 - up, 5.0) * (0.25 + 1.3 * pow(sd, 4.0));
  col += vec3(0.75, 0.3, 0.42) * dusk * 0.14 * pow(1.0 - up, 2.0);
  col = mix(col, col * 0.55, smoothstep(0.0, -0.25, d.y));
  float above = smoothstep(-0.03, 0.03, d.y);

  // Stars (a bright layer and a dense faint one), twinkling; the Milky Way.
  float starVis = night * smoothstep(0.0, 0.2, d.y) * (1.0 - storm * 0.95);
  if (starVis > 0.005) {
    vec3 p = d * 170.0, cell = floor(p), f = fract(p) - 0.5;
    float r = h13(cell);
    if (r > 0.975) {
      vec3 off = vec3(h13(cell + 1.7), h13(cell + 3.1), h13(cell + 5.3)) - 0.5;
      float b = smoothstep(0.3, 0.0, length(f - off * 0.4)) * (0.45 + 5.0 * pow((r - 0.975) / 0.025, 4.0));
      b *= 0.7 + 0.3 * sin(time * (1.5 + r * 6.0) + r * 300.0);
      col += mix(vec3(0.66, 0.78, 1.0), vec3(1.0, 0.84, 0.66), h13(cell + 9.9)) * b * starVis * starMul;
    }
    vec3 p2 = d * 520.0, c2 = floor(p2); float r2 = h13(c2 + 0.37);
    if (r2 > 0.955) col += vec3(0.8, 0.85, 1.0) * smoothstep(0.42, 0.0, length(fract(p2) - 0.5)) * 0.55 * starVis * starMul;
    vec3 gN = normalize(galaxyDir);
    float mq = dot(d, gN) * 3.0, mw = exp(-mq * mq);
    vec2 guv = d.xz * 1.7 + d.y * 0.7;
    float g1 = fbm(guv), g2 = fbm(guv * 2.3 + 4.1), lane = smoothstep(0.42, 0.62, fbm(guv * 1.4 + 9.0));
    vec3 band = vec3(0.09, 0.09, 0.12) * smoothstep(0.3, 0.8, g1) * (1.0 - lane * 0.7);
    vec3 neb = mix(nebA, nebB, smoothstep(0.35, 0.65, g2)) * smoothstep(0.5, 0.85, g2) * 0.55;
    neb += nebC * smoothstep(0.62, 0.9, fbm(guv * 3.1 + 1.3)) * 0.3;
    col += (band * 2.2 + neb) * mw * starVis * starMul;
    if (h13(floor(d * 900.0)) > 0.93) col += vec3(0.6, 0.65, 0.8) * mw * 0.5 * starVis * starMul * smoothstep(0.3, 0.7, g1);
  }

  // Aurora curtains (one of the night styles).
  if (aurora > 0.01) {
    float ang = atan(d.z, d.x);
    float rib = sin(ang * 5.0 + time * 0.08) * 0.5 + sin(ang * 11.0 - time * 0.13) * 0.25;
    float y0 = 0.18 + 0.06 * sin(ang * 2.0 + time * 0.05) + 0.025 * sin(ang * 13.0 - time * 0.21);
    float curtain = exp(-pow((d.y - y0 - rib * 0.07) / 0.11, 2.0));
    float rays = 0.55 + 0.45 * sin(ang * 64.0 + rib * 8.0 + time * 0.6);
    vec3 aur = mix(vec3(0.08, 0.95, 0.55), vec3(0.35, 0.25, 1.0), smoothstep(0.05, 0.5, d.y));
    aur = mix(aur, vec3(0.1, 0.6, 0.9), smoothstep(0.4, 0.9, d.y));
    col += aur * curtain * rays * aurora * night * smoothstep(-0.02, 0.08, d.y) * (1.0 - storm * 0.8);
    float curtain2 = exp(-pow((d.y - y0 - 0.16 - rib * 0.1) / 0.08, 2.0));
    col += vec3(0.35, 0.2, 0.85) * curtain2 * rays * 0.35 * aurora * night * smoothstep(-0.02, 0.08, d.y) * (1.0 - storm * 0.8);
  }

  // The sun and the moon.
  vec3 sunC = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.95, 0.86), smoothstep(0.0, 0.35, sh));
  col += sunC * above * (smoothstep(0.99955, 0.9998, dot(d, sunDir)) * 30.0 + pow(sd, 400.0) * 1.5 + pow(sd, 14.0) * 0.22 * day);
  float MR = 0.1 * moonSize;
  float mcos = dot(d, moonDir);
  if (mcos > 0.99) {
    vec3 mu = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0))), mv = cross(mu, moonDir);
    vec2 q = vec2(dot(d, mu), dot(d, mv)) / MR; float r2 = dot(q, q);
    if (r2 < 1.0) {
      float z = sqrt(1.0 - r2); vec3 n = vec3(q, z);
      float seas = smoothstep(0.45, 0.62, nz(q * 0.35 + vec2(0.31, 0.77)) * 0.6 + nz(q * 0.8 + 0.2) * 0.4);
      float pits = smoothstep(0.58, 0.72, nz(q * 1.6 + 5.3)) + 0.6 * smoothstep(0.62, 0.74, nz(q * 3.7 + 2.1));
      float rims = smoothstep(0.52, 0.58, nz(q * 1.6 + 5.3)) - smoothstep(0.58, 0.64, nz(q * 1.6 + 5.3));
      float tex = 0.95 - 0.5 * seas - 0.2 * pits + 0.22 * rims + 0.18 * (fbm(q * 2.5) - 0.5);
      vec3 L = normalize(vec3(dot(sunDir, mu), dot(sunDir, mv), -dot(sunDir, moonDir) + 0.25));
      float shade = clamp(dot(n, L) * 1.2, 0.0, 1.0) + 0.035;
      vec3 mc = vec3(0.93, 0.94, 0.98) * moonTint * tex * shade * (0.78 + 0.22 * z) * (0.32 + 0.4 * night) * (1.0 - storm * 0.85) * moonBright;
      col = mix(col, mc, smoothstep(1.0, 0.94, r2) * above);
    }
  }
  col += vec3(0.25, 0.3, 0.45) * (pow(md, 40.0) * 0.35 + pow(md, 8.0) * 0.07) * night * above * (1.0 - storm);

  // Fluffy clouds: a drifting layer, brighter on the edges facing the sun.
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.1) * 0.16 + cloudOff;
    float n = fbm(uv);
    float big = nz(uv * 0.23 + 0.5);
    float cov = cover + (0.5 - big) * 0.22;
    float dens = smoothstep(cov, cov + 0.16, n);
    if (dens > 0.0) {
      vec3 L = sh > -0.1 ? sunDir : moonDir;
      float n2 = fbm(uv + normalize(L.xz + 1e-4) * 0.012);
      float lit = clamp(0.62 + (n - n2) * 9.0, 0.0, 1.0);
      float core = smoothstep(cov + 0.06, cov + 0.32, n);
      vec3 white = mix(vec3(1.02, 0.99, 0.95), vec3(1.05, 0.6, 0.38), dusk);
      vec3 shadow = mix(vec3(0.5, 0.55, 0.66), vec3(0.45, 0.32, 0.4), dusk);
      vec3 cDay = mix(shadow, white, lit) * (1.0 - core * 0.22) + sunC * pow(sd, 7.0) * (1.0 - core) * 0.7 * day;
      vec3 cNight = vec3(0.025, 0.03, 0.045) + vec3(0.07, 0.08, 0.1) * lit * smoothstep(0.0, 0.3, moonDir.y);
      vec3 cc = mix(cNight, cDay, smoothstep(-0.12, 0.12, sh));
      cc = mix(cc, mix(vec3(0.02, 0.024, 0.03), vec3(0.17, 0.18, 0.21), day) * (0.6 + 0.5 * lit) * (1.0 - core * 0.35), storm);
      cc += vec3(0.7, 0.75, 0.9) * flash * (0.6 + 0.6 * lit);
      col = mix(col, cc, dens * smoothstep(0.0, 0.16, d.y) * 0.96);
    }
  }

  col = mix(col, mix(mix(vec3(0.008, 0.01, 0.014), vec3(0.11, 0.12, 0.145), day), mix(vec3(0.03, 0.035, 0.045), vec3(0.5, 0.52, 0.56), day), snow), max(storm * 0.88, snow * 0.7));
  col += vec3(0.55, 0.6, 0.75) * flash * (0.25 + 0.75 * up);

  vec3 outc = aces(col * brightness);
  gl_FragColor = vec4(pow(outc, vec3(1.0 / 2.2)), 1.0);
}`;

// Selectable night styles. Each one changes the night palette, Milky Way
// direction/nebula colours, star brightness, moon and (for Aurora) the curtains.
const NIGHT_VARIANTS = [
  {
    name: 'Milky Way',
    zen: [0.0035, 0.0065, 0.02], hor: [0.016, 0.026, 0.055],
    galaxy: [0.35, 0.42, 0.84],
    nebA: [0.32, 0.09, 0.4], nebB: [0.06, 0.2, 0.42], nebC: [0.42, 0.12, 0.2],
    star: 1, moon: 1, moonBright: 1, moonTint: [1, 1, 1], aurora: 0,
    amb: [0.24, 0.29, 0.48], haze: [0.02, 0.03, 0.06],
  },
  {
    name: 'Aurora',
    zen: [0.002, 0.012, 0.018], hor: [0.008, 0.035, 0.045],
    galaxy: [0.25, 0.55, 0.65],
    nebA: [0.05, 0.35, 0.3], nebB: [0.12, 0.1, 0.42], nebC: [0.05, 0.4, 0.25],
    star: 0.9, moon: 0.55, moonBright: 0.7, moonTint: [0.9, 1, 0.95], aurora: 1,
    amb: [0.16, 0.34, 0.32], haze: [0.02, 0.08, 0.07],
  },
  {
    name: 'Moonrise',
    zen: [0.012, 0.018, 0.04], hor: [0.07, 0.08, 0.12],
    galaxy: [0.5, 0.35, 0.7],
    nebA: [0.4, 0.2, 0.3], nebB: [0.15, 0.25, 0.45], nebC: [0.5, 0.3, 0.2],
    star: 0.55, moon: 1.35, moonBright: 1.15, moonTint: [1, 0.85, 0.7], aurora: 0,
    amb: [0.32, 0.29, 0.32], haze: [0.08, 0.07, 0.08],
  },
  {
    name: 'Nebula',
    zen: [0.006, 0.003, 0.022], hor: [0.03, 0.012, 0.05],
    galaxy: [0.6, 0.3, 0.7],
    nebA: [0.55, 0.08, 0.35], nebB: [0.08, 0.4, 0.5], nebC: [0.6, 0.2, 0.3],
    star: 1.3, moon: 0.5, moonBright: 0.6, moonTint: [1, 0.9, 1], aurora: 0,
    amb: [0.36, 0.22, 0.36], haze: [0.06, 0.025, 0.08],
  },
  {
    name: 'Deep Space',
    zen: [0.001, 0.001, 0.004], hor: [0.003, 0.004, 0.009],
    galaxy: [0.6, 0.6, 0.9],
    nebA: [0.1, 0.1, 0.2], nebB: [0.1, 0.15, 0.3], nebC: [0.2, 0.1, 0.15],
    star: 1.8, moon: 0.35, moonBright: 0.5, moonTint: [0.8, 0.9, 1], aurora: 0,
    amb: [0.12, 0.15, 0.26], haze: [0.005, 0.007, 0.015],
  },
];

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Sky {
  constructor(scene) {
    this.uniforms = {
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      moonDir: { value: new THREE.Vector3(0, -1, 0) },
      time: { value: 0 },
      cover: { value: 0.5 },
      brightness: { value: 1 },
      noise: { value: noiseTexture() },
      storm: { value: 0 },
      flash: { value: 0 },
      snow: { value: 0 },
      cloudOff: { value: new THREE.Vector2() },
      nightZen: { value: new THREE.Vector3() },
      nightHor: { value: new THREE.Vector3() },
      galaxyDir: { value: new THREE.Vector3(0.35, 0.42, 0.84).normalize() },
      nebA: { value: new THREE.Color(0.32, 0.09, 0.4) },
      nebB: { value: new THREE.Color(0.06, 0.2, 0.42) },
      nebC: { value: new THREE.Color(0.42, 0.12, 0.2) },
      moonTint: { value: new THREE.Color(1, 1, 1) },
      starMul: { value: 1 },
      moonSize: { value: 1 },
      moonBright: { value: 1 },
      aurora: { value: 0 },
    };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    }));
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.variants = NIGHT_VARIANTS;
    this.variantIndex = 0;
    this.variant = NIGHT_VARIANTS[0];
    this.tint = new THREE.Color();
    this.setNightVariant(0);
    this.time = 0;
    this.night = 0;
    this.day = 1;
    this.ambient = new THREE.Color();
    this.direct = new THREE.Color();
    this.horizon = new THREE.Color();
    this.lightDir = new THREE.Vector3();
    this.env = {
      sunDir: new THREE.Vector3(),
      lightDir: new THREE.Vector3(),
      sunColor: new THREE.Color(),
      ambColor: new THREE.Color(),
      fogColor: new THREE.Color(),
      fogNear: 34,
      fogFar: 96,
      night: 0,
    };
  }

  load(onProgress = () => {}) {
    onProgress(1);
    return Promise.resolve();
  }

  setNightVariant(index) {
    const i = Math.max(0, Math.min(NIGHT_VARIANTS.length - 1, Number(index) || 0));
    const v = NIGHT_VARIANTS[i];
    this.variantIndex = i;
    this.variant = v;
    const u = this.uniforms;
    u.nightZen.value.set(v.zen[0], v.zen[1], v.zen[2]);
    u.nightHor.value.set(v.hor[0], v.hor[1], v.hor[2]);
    u.galaxyDir.value.set(v.galaxy[0], v.galaxy[1], v.galaxy[2]).normalize();
    u.nebA.value.setRGB(v.nebA[0], v.nebA[1], v.nebA[2]);
    u.nebB.value.setRGB(v.nebB[0], v.nebB[1], v.nebB[2]);
    u.nebC.value.setRGB(v.nebC[0], v.nebC[1], v.nebC[2]);
    u.moonTint.value.setRGB(v.moonTint[0], v.moonTint[1], v.moonTint[2]);
    u.starMul.value = v.star;
    u.moonSize.value = v.moon;
    u.moonBright.value = v.moonBright;
    u.aurora.value = v.aurora;
    return v.name;
  }

  // The sun rises in the east, passes high in the south, sets in the west.
  sunAt(tod) {
    const a = (tod - 0.25) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.93 + 0.08, -0.36).normalize();
  }

  update(dt, camera, opts = {}) {
    const { timeOfDay = 9, mode = 'auto', storm = 0, snow = 0, flash = 0, rain = 0 } = opts;
    const tod = mode === 'day' ? 0.42
      : mode === 'sunset' ? 0.75
        : mode === 'night' ? 0.02
          : ((timeOfDay % 24) + 24) % 24 / 24;

    const sun = this.sunAt(tod);
    const moon = sun.clone().negate();
    moon.y = Math.abs(moon.y) * 0.9 + 0.05 * (moon.y < 0 ? -1 : 1);
    moon.normalize();

    this.uniforms.sunDir.value.copy(sun);
    this.uniforms.moonDir.value.copy(moon);
    this.uniforms.time.value = this.time;
    this.uniforms.cover.value = Math.max(0.03, Math.min(0.75, 0.5 - storm * 0.42 - rain * 0.08 + snow * 0.03));
    this.uniforms.storm.value = storm;
    this.uniforms.flash.value = flash;
    this.uniforms.snow.value = snow;
    const wind = 1 + storm * 4 + snow * 0.5;
    this.uniforms.cloudOff.value.x += dt * 0.0016 * wind;
    this.uniforms.cloudOff.value.y += dt * 0.0007 * wind;
    this.time += dt;
    this.mesh.position.copy(camera.position);

    const h = sun.y;
    const day = smooth(-0.12, 0.25, h);
    const dusk = Math.exp(-(((h - 0.03) / 0.16) ** 2));
    const night = 1 - smooth(-0.2, 0.02, h);
    this.day = day;
    this.night = night;

    let amb = lerp3([0.24, 0.29, 0.48], [0.6, 0.65, 0.75], day);
    amb = lerp3(amb, [0.62, 0.5, 0.5], dusk * 0.55);
    this.ambient.setRGB(amb[0], amb[1], amb[2]);

    if (h > -0.06) {
      const k = smooth(-0.06, 0.2, h);
      const c = lerp3([1.0, 0.55, 0.3], [0.68, 0.62, 0.52], smooth(0.05, 0.4, h));
      this.direct.setRGB(c[0] * k, c[1] * k, c[2] * k);
      this.lightDir.copy(sun);
    } else {
      const k = smooth(-0.06, -0.25, h) * smooth(0.0, 0.25, moon.y);
      this.direct.setRGB(0.27 * k, 0.32 * k, 0.48 * k);
      this.lightDir.copy(moon);
    }

    const hz = lerp3([0.02, 0.03, 0.06], [0.62, 0.74, 0.88], day);
    const hzc = lerp3(hz, [0.85, 0.55, 0.42], dusk * 0.5);
    this.horizon.setRGB(hzc[0], hzc[1], hzc[2]);

    // Weather dims and greys the light and horizon; lightning flashes everything.
    const gloom = Math.min(1, storm + 0.45 * rain);
    this.direct.multiplyScalar(1 - 0.85 * gloom);
    this.ambient.lerp(new THREE.Color(0.3, 0.32, 0.38).multiplyScalar(0.35 + 0.65 * day), gloom * 0.6).multiplyScalar(1 - 0.45 * storm);
    this.horizon.lerp(new THREE.Color(0.12, 0.13, 0.155).multiplyScalar(0.15 + 0.85 * day), gloom * 0.85);
    if (snow > 0) this.horizon.lerp(new THREE.Color(0.55, 0.57, 0.62).multiplyScalar(0.2 + 0.8 * day), snow * 0.8);
    if (flash > 0) this.ambient.add(new THREE.Color(0.8, 0.85, 1.0).multiplyScalar(flash * 1.2));

    // Match the world light and haze to the selected night style.
    if (this.variant && night > 0.01) {
      this.tint.setRGB(this.variant.amb[0], this.variant.amb[1], this.variant.amb[2]);
      this.ambient.lerp(this.tint, night * 0.5);
      this.tint.setRGB(this.variant.haze[0], this.variant.haze[1], this.variant.haze[2]);
      this.horizon.lerp(this.tint, night * 0.7);
    }

    const env = this.env;
    env.sunDir.copy(sun);
    env.lightDir.copy(this.lightDir);
    env.sunColor.copy(this.direct);
    env.ambColor.copy(this.ambient);
    env.fogColor.copy(this.horizon);
    env.night = night;
    env.fogNear = Math.max(14, 30 - storm * 12 - snow * 10);
    env.fogFar = Math.max(env.fogNear + 18, 96 - storm * 44 - snow * 40);
    return env;
  }
}
