// Living weather: rain, thunderstorms with lightning and rolling thunder, and
// snow. Particle systems run almost entirely on the GPU and follow the camera.
import * as THREE from '../public/vendor/three.module.js';

const RAIN_COUNT = 3400;
const SNOW_COUNT = 2400;
const LABELS = { clear: 'Clear', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow' };

const TARGETS = {
  clear: { rain: 0, storm: 0, snow: 0 },
  rain: { rain: 0.68, storm: 0.14, snow: 0 },
  storm: { rain: 1, storm: 1, snow: 0 },
  snow: { rain: 0, storm: 0.2, snow: 1 },
};

const RAIN_VERT = /* glsl */`
uniform float uTime;
uniform vec3 uCenter;
uniform vec2 uWind;
uniform float uAmount;
attribute vec3 seed;
attribute float tail;
varying float vA;
void main() {
  const float S = 46.0, H = 38.0, F = 30.0;
  float y = H * 0.5 - mod(seed.y * H + uTime * F * (0.8 + 0.4 * seed.z), H);
  vec2 xz = (fract((seed.xz * S - uCenter.xz) / S) - 0.5) * S + uCenter.xz;
  vec3 p = vec3(xz.x, uCenter.y + 4.0 + y, xz.y) - vec3(uWind.x, -F, uWind.y) * 0.028 * tail;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vA = uAmount * (0.14 + 0.3 * seed.z);
}`;

const RAIN_FRAG = /* glsl */`
varying float vA;
void main() { gl_FragColor = vec4(0.70, 0.78, 0.92, vA); }`;

const SNOW_VERT = /* glsl */`
uniform float uTime;
uniform vec3 uCenter;
uniform vec2 uWind;
uniform float uAmount;
uniform float uPixelRatio;
attribute vec3 seed;
varying float vA;
void main() {
  const float S = 42.0, H = 30.0;
  float t = uTime * (0.8 + 0.4 * seed.z);
  float y = H * 0.5 - mod(seed.y * H + t * 2.4, H);
  vec2 drift = uWind * t + vec2(sin(t * 1.3 + seed.x * 40.0), cos(t * 1.1 + seed.z * 40.0)) * 0.6;
  vec2 xz = (fract((seed.xz * S + drift - uCenter.xz) / S) - 0.5) * S + uCenter.xz;
  vec4 mv = viewMatrix * vec4(xz.x, uCenter.y + 2.0 + y, xz.y, 1.0);
  gl_PointSize = clamp(180.0 / max(0.2, -mv.z), 1.5, 11.0) * uPixelRatio;
  gl_Position = projectionMatrix * mv;
  vA = uAmount * (0.45 + 0.45 * seed.z);
}`;

const SNOW_FRAG = /* glsl */`
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d);
  if (r > 0.25) discard;
  float soft = smoothstep(0.25, 0.02, r);
  gl_FragColor = vec4(0.96, 0.98, 1.0, vA * soft);
}`;

export class Weather {
  constructor(scene, audio, pixelRatio = 1) {
    this.scene = scene;
    this.audio = audio;
    this.mode = 'auto';
    this.state = 'clear';
    this.timer = 24;
    this.rain = 0;
    this.storm = 0;
    this.snow = 0;
    this.flash = 0;
    this.boltLife = 0;
    this.strikeIn = 2.5;
    this.wind = new THREE.Vector2(1.6, 0.4);
    this.time = 0;
    this._audioClock = 0;

    /* rain streaks */
    const rainGeo = new THREE.BufferGeometry();
    const seeds = new Float32Array(RAIN_COUNT * 2 * 3);
    const tails = new Float32Array(RAIN_COUNT * 2);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const a = Math.random(), b = Math.random(), c = Math.random();
      for (let k = 0; k < 2; k++) {
        seeds.set([a, b, c], (i * 2 + k) * 3);
        tails[i * 2 + k] = k;
      }
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_COUNT * 2 * 3), 3));
    rainGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
    rainGeo.setAttribute('tail', new THREE.BufferAttribute(tails, 1));
    this.rainUniforms = {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uWind: { value: new THREE.Vector2() },
      uAmount: { value: 0 },
    };
    const rainMat = new THREE.ShaderMaterial({
      uniforms: this.rainUniforms,
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    this.rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.renderOrder = 6;
    this.rainMesh.visible = false;
    scene.add(this.rainMesh);

    /* snow */
    const snowGeo = new THREE.BufferGeometry();
    const snowSeeds = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < snowSeeds.length; i++) snowSeeds[i] = Math.random();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW_COUNT * 3), 3));
    snowGeo.setAttribute('seed', new THREE.BufferAttribute(snowSeeds, 3));
    this.snowUniforms = {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uWind: { value: new THREE.Vector2() },
      uAmount: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
    const snowMat = new THREE.ShaderMaterial({
      uniforms: this.snowUniforms,
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    this.snowMesh = new THREE.Points(snowGeo, snowMat);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.renderOrder = 7;
    this.snowMesh.visible = false;
    scene.add(this.snowMesh);

    /* lightning bolt */
    this.boltPoints = 12;
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.boltPoints * 3), 3));
    this.boltMat = new THREE.LineBasicMaterial({
      color: 0xdbeaff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    });
    this.bolt = new THREE.Line(boltGeo, this.boltMat);
    this.bolt.frustumCulled = false;
    this.bolt.renderOrder = 30;
    this.bolt.visible = false;
    scene.add(this.bolt);

    /* full-screen flash */
    this.flashEl = document.createElement('div');
    Object.assign(this.flashEl.style, {
      position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '18',
      background: 'radial-gradient(80% 60% at 50% 20%, rgba(225,238,255,.95), rgba(180,205,255,.35) 45%, rgba(160,190,255,0) 80%)',
      opacity: '0', mixBlendMode: 'screen',
    });
    document.body.appendChild(this.flashEl);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'auto') this.setState(mode);
    else { this.timer = 40 + Math.random() * 40; }
  }

  setState(state) {
    this.state = state;
    this.timer = 45 + Math.random() * 45;
    this.strikeIn = 1.5 + Math.random() * 3;
  }

  nextAutoState() {
    const r = Math.random();
    if (r < 0.44) return 'clear';
    if (r < 0.7) return 'rain';
    if (r < 0.86) return 'storm';
    return 'snow';
  }

  strike(camera) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 20 + Math.random() * 38;
    const bx = camera.position.x + Math.cos(angle) * dist;
    const bz = camera.position.z + Math.sin(angle) * dist;
    const top = 46 + Math.random() * 8;
    const base = 9;
    const pos = this.bolt.geometry.attributes.position.array;
    for (let i = 0; i < this.boltPoints; i++) {
      const t = i / (this.boltPoints - 1);
      const jitter = (1 - Math.abs(t - 0.5) * 2) * 4.2;
      pos[i * 3] = bx + (Math.random() - 0.5) * jitter;
      pos[i * 3 + 1] = top + (base - top) * t;
      pos[i * 3 + 2] = bz + (Math.random() - 0.5) * jitter;
    }
    this.bolt.geometry.attributes.position.needsUpdate = true;
    this.bolt.geometry.computeBoundingSphere();
    this.bolt.visible = true;
    this.boltLife = 0.16;
    this.flash = 1;
    if (this.audio) this.audio.thunder(0.18 + dist / 260, 0.55 + Math.random() * 0.45);
  }

  update(dt, camera) {
    this.time += dt;
    const k = 1 - Math.exp(-dt * (this.state === 'storm' ? 0.35 : 0.5));

    if (this.mode === 'auto') {
      this.timer -= dt;
      if (this.timer <= 0) {
        let next = this.nextAutoState();
        if (next === this.state) next = next === 'clear' ? 'rain' : 'clear';
        this.setState(next);
      }
    }

    const target = TARGETS[this.state] || TARGETS.clear;
    this.rain += (target.rain - this.rain) * k;
    this.storm += (target.storm - this.storm) * k;
    this.snow += (target.snow - this.snow) * k;

    // Wind direction wanders; stronger in a storm.
    const wt = this.time;
    this.wind.set(
      Math.sin(wt * 0.13) * 1.2 + Math.sin(wt * 0.41) * 0.4,
      Math.cos(wt * 0.11) * 1.0 + Math.cos(wt * 0.37) * 0.3
    ).multiplyScalar(0.6 + this.storm * 4.5 + this.snow * 1.6);

    this.rainUniforms.uTime.value = this.time;
    this.rainUniforms.uCenter.value.copy(camera.position);
    this.rainUniforms.uWind.value.copy(this.wind);
    this.rainUniforms.uAmount.value = this.rain * 0.95;
    this.rainMesh.visible = this.rain > 0.015;

    this.snowUniforms.uTime.value = this.time;
    this.snowUniforms.uCenter.value.copy(camera.position);
    this.snowUniforms.uWind.value.copy(this.wind);
    this.snowUniforms.uAmount.value = this.snow;
    this.snowMesh.visible = this.snow > 0.015;

    // Lightning.
    if (this.storm > 0.55) {
      this.strikeIn -= dt;
      if (this.strikeIn <= 0) {
        this.strike(camera);
        this.strikeIn = 2.8 + Math.random() * 5.5;
      }
    }
    if (this.boltLife > 0) {
      this.boltLife -= dt;
      this.boltMat.opacity = Math.max(0, this.boltLife / 0.16) * 0.95;
      if (this.boltLife <= 0) this.bolt.visible = false;
    }
    if (this.flash > 0.002) {
      this.flash *= Math.exp(-dt * 13);
      if (Math.random() < dt * 9) this.flash = Math.min(1, this.flash + 0.35);
    } else this.flash = 0;
    this.flashEl.style.opacity = String(Math.min(0.72, this.flash * 0.7));

    // Ambience, throttled so we don't spam audio automation.
    this._audioClock += dt;
    if (this._audioClock > 0.4 && this.audio) {
      this._audioClock = 0;
      this.audio.setWeather(this.rain, this.storm, this.snow);
    }

    return {
      rain: this.rain,
      storm: this.storm,
      snow: this.snow,
      flash: this.flash,
      label: LABELS[this.state],
    };
  }

  setPixelRatio(ratio) {
    this.snowUniforms.uPixelRatio.value = ratio;
  }
}
