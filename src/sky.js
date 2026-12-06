// The living sky. Three CC0 Poly Haven pure-sky HDRIs (day, golden hour, night)
// are blended by time of day inside one shader; weather darkens and thickens it.
import * as THREE from '../public/vendor/three.module.js';
import { RGBELoader } from '../public/vendor/addons/loaders/RGBELoader.js';

const TAU = Math.PI * 2;
const SKY_FILES = [
  ['day', 'public/sky/kloofendal_48d_partly_cloudy_puresky.hdr'],
  ['sunset', 'public/sky/table_mountain_2_puresky.hdr'],
  ['night', 'public/sky/kloppenheim_02_puresky.hdr'],
];

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(mat3(modelMatrix) * position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const FRAG = /* glsl */`
precision highp float;
uniform sampler2D uDay;
uniform sampler2D uSunset;
uniform sampler2D uNight;
uniform vec3 uWeights;
uniform float uStorm;
uniform float uFlash;
uniform vec3 uFogColor;
varying vec3 vDir;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
vec2 equirect(vec3 d) {
  return vec2(
    atan(d.z, d.x) * 0.159154943 + 0.5,
    asin(clamp(d.y, -1.0, 1.0)) * 0.318309886 + 0.5
  );
}

void main() {
  vec3 d = normalize(vDir);
  vec2 uv = equirect(d);

  vec3 c = texture2D(uDay, uv).rgb * uWeights.x;
  c += texture2D(uSunset, uv).rgb * uWeights.y * 0.95;
  c += texture2D(uNight, uv).rgb * uWeights.z * 0.9;

  // Weather: desaturate and darken towards a cold overcast.
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 overcast = vec3(luma) * vec3(0.74, 0.83, 0.94);
  c = mix(c, overcast, uStorm * 0.52);
  c *= 1.0 - uStorm * 0.34;

  // A little horizon haze helps distant blocks melt into the sky.
  float hz = pow(1.0 - clamp(d.y, 0.0, 1.0), 9.0);
  c += uFogColor * hz * 0.14 * (1.0 - uStorm * 0.7);

  // Lightning.
  c += vec3(0.9, 0.94, 1.0) * uFlash * 2.2;

  c = aces(c * 1.02);
  c = pow(c, vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy) - 0.5) * 0.0025;
  gl_FragColor = vec4(c, 1.0);
}`;

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function fallbackSky(kind) {
  const W = 256, H = 128;
  const data = new Uint16Array(W * H * 4);
  const stops = {
    day: [[0.02, 0.03, 0.04], [0.32, 0.52, 0.82], [0.10, 0.24, 0.55]],
    sunset: [[0.06, 0.045, 0.03], [1.15, 0.5, 0.22], [0.08, 0.10, 0.24]],
    night: [[0.006, 0.008, 0.012], [0.035, 0.06, 0.11], [0.004, 0.008, 0.02]],
  }[kind];
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);           // v=0 nadir, v=1 zenith (RGBELoader order)
    let r, g, b;
    if (v < 0.5) {
      const t = v / 0.5;
      r = THREE.MathUtils.lerp(stops[0][0], stops[1][0], t);
      g = THREE.MathUtils.lerp(stops[0][1], stops[1][1], t);
      b = THREE.MathUtils.lerp(stops[0][2], stops[1][2], t);
    } else {
      const t = (v - 0.5) / 0.5;
      r = THREE.MathUtils.lerp(stops[1][0], stops[2][0], t);
      g = THREE.MathUtils.lerp(stops[1][1], stops[2][1], t);
      b = THREE.MathUtils.lerp(stops[1][2], stops[2][2], t);
    }
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      data[i] = THREE.DataUtils.toHalfFloat(r);
      data[i + 1] = THREE.DataUtils.toHalfFloat(g);
      data[i + 2] = THREE.DataUtils.toHalfFloat(b);
      data[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class Sky {
  constructor(scene) {
    this.spin = 0;
    this.time = 0;
    this.loaded = false;

    const blank = fallbackSky('day');
    this.uniforms = {
      uDay: { value: blank },
      uSunset: { value: fallbackSky('sunset') },
      uNight: { value: fallbackSky('night') },
      uWeights: { value: new THREE.Vector3(1, 0, 0) },
      uStorm: { value: 0 },
      uFlash: { value: 0 },
      uFogColor: { value: new THREE.Color(0.55, 0.65, 0.75) },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.matrixAutoUpdate = true;
    scene.add(this.mesh);

    this.env = {
      sunDir: new THREE.Vector3(0.3, 0.9, 0.3).normalize(),
      lightDir: new THREE.Vector3(0.3, 0.9, 0.3).normalize(),
      sunColor: new THREE.Color(1, 1, 1),
      ambColor: new THREE.Color(0.5, 0.6, 0.7),
      fogColor: new THREE.Color(0.63, 0.74, 0.86),
      fogNear: 34,
      fogFar: 94,
      weights: new THREE.Vector3(1, 0, 0),
      elevation: 0.8,
    };
  }

  load(onProgress = () => {}) {
    const loader = new RGBELoader();
    let done = 0;
    return Promise.all(SKY_FILES.map(([kind, url]) => new Promise((resolve) => {
      loader.load(url, (tex) => {
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        this.uniforms[kind === 'day' ? 'uDay' : kind === 'sunset' ? 'uSunset' : 'uNight'].value = tex;
        done++;
        onProgress(done / SKY_FILES.length);
        resolve();
      }, undefined, (err) => {
        console.warn('Sky HDRI failed, using fallback:', url, err);
        done++;
        onProgress(done / SKY_FILES.length);
        resolve();
      });
    }))).then(() => { this.loaded = true; });
  }

  sample(timeOfDay, mode) {
    const t = mode === 'day' ? 12 : mode === 'sunset' ? 18.15 : mode === 'night' ? 0.6 : timeOfDay;
    const theta = (t - 6) / 24 * TAU;
    const sunDir = new THREE.Vector3(Math.cos(theta), Math.sin(theta), 0.30).normalize();
    const e = sunDir.y;

    let day = smoothstep(0.005, 0.30, e);
    let sunset = Math.exp(-Math.pow((e - 0.02) / 0.085, 2));
    let night = 1 - smoothstep(-0.135, 0.015, e);

    // Fixed modes give the shader a single, clean look.
    if (mode === 'day') { day = 1; sunset = 0; night = 0; }
    else if (mode === 'sunset') { day = 0.06; sunset = 1; night = 0; }
    else if (mode === 'night') { day = 0; sunset = 0; night = 1; }

    const sum = Math.max(1e-4, day + sunset + night);
    day /= sum; sunset /= sum; night /= sum;

    const moonDir = sunDir.clone().negate();
    const lightDir = sunDir.clone().lerp(moonDir, night).normalize();
    if (lightDir.y < 0.16) { lightDir.y = 0.16; lightDir.normalize(); }
    const env = this.env;
    env.sunDir.copy(sunDir);
    env.lightDir.copy(lightDir);
    env.elevation = e;
    env.weights.set(day, sunset, night);

    env.sunColor.setRGB(
      day * 1.02 + sunset * 1.32 + night * 0.07,
      day * 0.98 + sunset * 0.58 + night * 0.09,
      day * 0.90 + sunset * 0.30 + night * 0.18
    );
    env.ambColor.setRGB(
      day * 0.42 + sunset * 0.46 + night * 0.055,
      day * 0.56 + sunset * 0.30 + night * 0.075,
      day * 0.76 + sunset * 0.36 + night * 0.15
    );

    const c = env.fogColor;
    c.setRGB(
      day * 0.63 + sunset * 0.74 + night * 0.085,
      day * 0.74 + sunset * 0.49 + night * 0.115,
      day * 0.87 + sunset * 0.39 + night * 0.19,
      THREE.SRGBColorSpace
    );
    return env;
  }

  update(dt, camera, opts) {
    const { timeOfDay = 9, mode = 'auto', storm = 0, snow = 0, flash = 0 } = opts;
    const env = this.sample(timeOfDay, mode);
    this.spin += dt * 0.00012;

    this.mesh.position.copy(camera.position);
    this.mesh.rotation.y = this.spin;

    const fogWarm = new THREE.Color();
    fogWarm.setRGB(0.42, 0.46, 0.5, THREE.SRGBColorSpace);
    env.fogColor.lerp(fogWarm, 0.62 * storm).lerp(new THREE.Color(0.82, 0.86, 0.9), 0.55 * snow);
    env.fogColor.multiplyScalar(1 - storm * 0.28);

    const fogNear = 30 - storm * 12 - snow * 10;
    const fogFar = 96 - storm * 44 - snow * 40;
    env.fogNear = Math.max(14, fogNear);
    env.fogFar = Math.max(env.fogNear + 18, fogFar);

    this.uniforms.uWeights.value.copy(env.weights);
    this.uniforms.uStorm.value = storm;
    this.uniforms.uFlash.value = flash;
    this.uniforms.uFogColor.value.copy(env.fogColor);
    return env;
  }
}
