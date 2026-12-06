// Skyforge · Flatlands — game bootstrap, input, interactions and main loop.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS, PALETTE } from './blocks.js';
import { buildBlockTextures } from './textures.js';
import { World, HEIGHT } from './world.js';
import { emitShape } from './shapes.js';
import { Player } from './player.js';
import { Sky } from './sky.js';
import { Weather } from './weather.js';
import { HUD } from './hud.js';
import { AudioEngine } from './audio.js';
import { getWorld, hasWorld } from './worlds.js';
import { createWaterMaterial } from './water.js';
import { GrassField } from './grass.js';

const DAY_LENGTH = 600;
let fpsFrames = 0, fpsClock = 0;
const TORCH_ID = BLOCKS.find((b) => b.key === 'torch')?.id ?? -1;
let heldTorch = null, heldTorchFlame = null, heldTorchGlow = null;
const heldLightPos = new THREE.Vector3();
const OCC_N = 32;
const RT_ENABLED = true;
let occTexture = null;
const occOrigin = new THREE.Vector3();
const occLast = new THREE.Vector3(Infinity, Infinity, Infinity);
let occTimer = 0;
let occDirty = true;
let lightClock = 0;

// Which world are we loading? A URL override wins, then the saved choice.
function chooseWorld() {
  let id = null;
  try { id = new URLSearchParams(location.search).get('world'); } catch { /* ignore */ }
  if (!hasWorld(id)) {
    try { id = localStorage.getItem('skyforge.world'); } catch { /* ignore */ }
  }
  if (!hasWorld(id)) id = 'flat';
  return id;
}
const worldId = chooseWorld();
const worldDef = getWorld(worldId);
const saveKey = worldDef.saveKey;
let autoStepSetting = true;
try { autoStepSetting = localStorage.getItem('skyforge.autostep') !== 'off'; } catch { /* ignore */ }
let rayTraceSetting = true;
try { rayTraceSetting = localStorage.getItem('skyforge.raytrace') !== 'off'; } catch { /* ignore */ }
let grassSetting = true;
try { grassSetting = localStorage.getItem('skyforge.grass') !== 'off'; } catch { /* ignore */ }
let ghostPreviewSetting = true;
try { ghostPreviewSetting = localStorage.getItem('skyforge.ghostpreview') !== 'off'; } catch { /* ignore */ }
let fogDistanceSetting = 120;
try {
  const raw = localStorage.getItem('skyforge.fogdistance');
  if (raw !== null) {
    const d = Number(raw);
    if (Number.isFinite(d)) fogDistanceSetting = Math.max(20, Math.min(120, d));
  }
} catch { /* ignore */ }
let fovSetting = 74;
try {
  const raw = localStorage.getItem('skyforge.fov');
  if (raw !== null) {
    const f = Number(raw);
    if (Number.isFinite(f)) fovSetting = Math.max(50, Math.min(110, f));
  }
} catch { /* ignore */ }
try { if (hasWorld(worldId)) localStorage.setItem('skyforge.world', worldId); } catch { /* ignore */ }              // seconds for a full 24h cycle
const MAX_PARTICLES = 220;
const REACH = 10;                    // blocks (was 7) — place and mine a little further
const PLACE_HOLD_INTERVAL = 0.28;    // seconds between repeated placements while held

const canvas = document.getElementById('view');
const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

let renderer, scene, camera, world, player, sky, weather, hud, audio, worldMat, waterMat, waterMats = null, grass = null;
let particles, highlight, glowField;
let glowTime = 0;
let entered = false, inputLocked = false;
let skyMode = 'auto', timeOfDay = 8.6, nightVariant = 0;
let soundOn = true;
let inv = {};
let dirtySave = false, saveClock = 0, ignoreSave = false;
let miningHeld = false, mineProgress = 0, mineKey = '', placeCooldown = 0, bedrockToastAt = 0;
let target = null;
let ghostGroup = null, ghostMesh = null, ghostLine = null, ghostMat = null;
const ghostCache = new Map();
let ghostWorld = null;
const GHOST_WHITE = new THREE.Color(0xffffff);
let lookPointer = null;
let mouseFallback = null;
let lastJumpTap = 0;
let wakeLock = null;
let padIndex = null, padPrev = [], padMining = false, prevLt = 0, padAnnounced = false;
const padDebugOn = /(?:\?|&)paddebug(?:=|&|$)/.test(location.search);
const padDebugEl = padDebugOn ? document.getElementById('padDebug') : null;
if (padDebugEl) padDebugEl.classList.remove('hidden');
let placeHeldTouch = false, placeHeldMouse = false, placeHeldPad = false;
let emptyPlaceToastAt = 0;
let placeRepeatCooldown = 0;
let lastWheel = 0, menuFocus = -1;
const padInput = { forward: 0, strafe: 0, jump: false, sprint: false, sneak: false };

const keys = new Set();
const dir = new THREE.Vector3();
const ZERO_INPUT = { forward: 0, strafe: 0, jump: false, sprint: false, sneak: false };
const WHITE = new THREE.Color(1, 1, 1);
let lastWeather = null, lastEnv = null;

/* ───────────────────────── particles ───────────────────────── */
const pData = [];
const pTmp = {
  matrix: new THREE.Matrix4(),
  quat: new THREE.Quaternion(),
  scale: new THREE.Vector3(),
  euler: new THREE.Euler(),
};
let pCursor = 0;

/* ───────────────────────── boot ───────────────────────── */
hud = new HUD({
  onSelect: selectSlot,
  onPlace: placeBlock,
  onHotbarChange: () => { dirtySave = true; },
  onPlaceStart: () => { placeHeldTouch = true; },
  onPlaceEnd: () => { placeHeldTouch = false; },
  onMineStart: () => { miningHeld = true; },
  onMineEnd: () => { miningHeld = false; },
  onJump: onJumpPress,
  onMenu: (open) => {
    inputLocked = open;
    if (open) {
      miningHeld = false;
      padMining = false;
      placeHeldTouch = false;
      placeHeldMouse = false;
      placeHeldPad = false;
      mineProgress = 0;
      menuFocus = -1;
      try { document.exitPointerLock?.(); } catch { /* ignore */ }
      hud.setStatus({ ...statusData(), force: true });
    } else {
      clearMenuFocus();
    }
  },
  onNight: (variant) => {
    nightVariant = Math.max(0, Math.min(4, Number(variant) || 0));
    sky.setNightVariant(nightVariant);
    dirtySave = true;
    hud.toast('Night sky: ' + sky.variant.name, 1500);
  },
  onWorld: (id) => {
    if (!hasWorld(id) || id === worldId) return;
    saveNow();
    try { localStorage.setItem('skyforge.world', id); } catch { /* ignore */ }
    const url = new URL(location.href);
    url.searchParams.set('world', id);
    location.replace(url.toString());
  },
  onSky: (mode) => {
    skyMode = mode;
    if (mode === 'day') timeOfDay = 12;
    else if (mode === 'sunset') timeOfDay = 18.05;
    else if (mode === 'night') timeOfDay = 0.5;
    dirtySave = true;
    hud.toast(mode === 'auto' ? 'Sky: day & night cycle' : `Sky: ${mode === 'sunset' ? 'golden hour' : mode}`, 1500);
  },
  onWeather: (mode) => {
    weather.setMode(mode);
    dirtySave = true;
    hud.toast(mode === 'auto' ? 'Weather: automatic' : `Weather: ${mode}`, 1500);
  },
  onSound: toggleSound,
  onFov: (v) => {
    fovSetting = Math.max(50, Math.min(110, Number(v) || 74));
    player.baseFov = fovSetting;
    player.fov = fovSetting;
    try { localStorage.setItem('skyforge.fov', String(fovSetting)); } catch { /* ignore */ }
  },
  onAutoStep: (on) => {
    autoStepSetting = on;
    player.autoStep = on;
    try { localStorage.setItem('skyforge.autostep', on ? 'on' : 'off'); } catch { /* ignore */ }
    dirtySave = true;
    hud.toast(on ? 'Auto step on' : 'Auto step off', 1200);
  },
  onRayTrace: (on) => {
    rayTraceSetting = on;
    try { localStorage.setItem('skyforge.raytrace', on ? 'on' : 'off'); } catch { /* ignore */ }
    worldMat.uniforms.uRayTracing.value = on && worldDef.id === 'valley' ? 1 : 0;
    hud.toast(on ? (worldDef.id === 'valley' ? 'Ray-traced sun on' : 'Ray tracing is Valley-only') : 'Ray-traced sun off', 1300);
  },
  onGrass: (on) => {
    grassSetting = on;
    try { localStorage.setItem('skyforge.grass', on ? 'on' : 'off'); } catch { /* ignore */ }
    if (grass) {
      grass.mesh.visible = on;
      if (on) grass.update(player.pos, 0, true);
    }
    hud.toast(on ? 'Prairie grass on' : 'Prairie grass off', 1200);
  },
  onGhostPreview: (on) => {
    ghostPreviewSetting = on;
    try { localStorage.setItem('skyforge.ghostpreview', on ? 'on' : 'off'); } catch { /* ignore */ }
    if (!on) hideGhost();
    hud.toast(on ? 'Ghost preview on' : 'Ghost preview off', 1200);
  },
  onFogDistance: (v) => {
    fogDistanceSetting = Math.max(20, Math.min(120, Number(v) || 120));
    try { localStorage.setItem('skyforge.fogdistance', String(fogDistanceSetting)); } catch { /* ignore */ }
    dirtySave = true;
  },
  onFly: setFly,
  onRespawn: () => { player.respawn(); dirtySave = true; hud.toast('Back at spawn'); },
  onReset: resetWorld,
  onEnter: enterWorld,
});

boot();

async function boot() {
  try {
    const brand = document.querySelector('.brand p');
    if (brand) brand.textContent = worldDef.name.toUpperCase();
    const subtitle = document.querySelector('.panel-head p');
    if (subtitle) subtitle.textContent = worldDef.name + ' · your world';
    if (!window.WebGL2RenderingContext) {
      hud.showError('This world needs WebGL 2. Try a newer browser.');
      return;
    }

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.6 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x0a1420, 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 600);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    buildHeldTorch();

    audio = new AudioEngine();

    hud.setProgress(0.015, 'Loading HD photo blocks…');
    const { texture, colors } = await buildBlockTextures(renderer, (p) => {
      hud.setProgress(0.015 + p * 0.3, 'Loading HD photo blocks…');
    });
    window.__blockColors = colors;
    worldMat = makeWorldMaterial(texture);
    hud.setBlockIcons(buildShapeIcons());

    hud.setProgress(0.33, 'Bringing in the sky…');
    sky = new Sky(scene);
    await sky.load((p) => {
      hud.setProgress(0.33 + p * 0.5, 'Bringing in the sky…');
    });

    waterMats = {};
    for (const id of [12, 155, 156, 157]) {
      const def = BLOCKS[id];
      if (def) waterMats[id] = createWaterMaterial(def.waterTint);
    }
    waterMat = waterMats[12];
    world = new World(scene, worldMat, 6, worldDef, waterMats);
    initOccupancy();
    buildGlowField(worldDef.glowPoints || []);
    player = new Player(world);
    player.spawn.set(worldDef.spawn[0], worldDef.spawn[1], worldDef.spawn[2]);
    player.pos.copy(player.spawn);
    player.autoStep = autoStepSetting;
    player.baseFov = fovSetting;
    player.fov = fovSetting;
    camera.fov = fovSetting;
    camera.updateProjectionMatrix();
    hud.setAutoStep(autoStepSetting);
    hud.setFogDistance(fogDistanceSetting);
    hud.setGhostPreview(ghostPreviewSetting);
    worldMat.uniforms.uRayTracing.value = rayTraceSetting && worldDef.id === 'valley' ? 1 : 0;
    hud.setRayTrace(rayTraceSetting);
    hud.setGrass(grassSetting);
    hud.setFov(fovSetting);
    if (typeof worldDef.spawnYaw === 'number') player.yaw = worldDef.spawnYaw;
    grass = new GrassField(scene, world);
    grass.mesh.visible = grassSetting;
    if (grassSetting) grass.update(player.pos, 0, true);
    readSave();
    hud.setInventory(inv);
    hud.setSelected(hud.selected);
    hud.setSkyMode(skyMode);
    hud.setWeatherMode('auto');
    hud.setWorld(worldId);
    sky.setNightVariant(nightVariant);
    hud.setNightVariant(nightVariant);

    hud.setProgress(0.84, worldDef.id === 'valley' ? 'Growing forests and lakes…' : 'Planting the flatlands…');
    buildParticles();
    buildHighlight();

    weather = new Weather(scene, audio, renderer.getPixelRatio());
    const pendingWeather = window.__pendingWeather || 'auto';
    delete window.__pendingWeather;
    weather.setMode(pendingWeather);
    hud.setWeatherMode(pendingWeather);

    world.refreshAround(player.pos, true);
    let guard = 0;
    while (world.queue.length && guard++ < 50) world.update(player.pos, 40);
    if (player.collides(player.pos.x, player.pos.y, player.pos.z)) player.respawn();
    player.applyCamera(camera);

    hud.setProgress(1, 'Ready');
    hud.setInventory(inv);
    hud.setSelected(hud.selected);
    bindInput();
    onResize();
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('pagehide', () => saveNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveNow();
      else if (entered) { audio.resume(); requestWakeLock(); }
    });

    hud.setReady();
    last = performance.now();
    requestAnimationFrame(loop);
  } catch (err) {
    console.error(err);
    hud?.showError('Could not start the world. ' + (err?.message || ''));
  }
}

/* ───────────────────────── palette thumbnails ───────────────────────── */
// Draw an isometric preview of each shaped object for the palette. The
// silhouette and colours come from the same boxes the world mesher uses.
function buildShapeIcons() {
  const shapeBlocks = PALETTE.filter((b) => b.shape);
  if (!shapeBlocks.length) return {};
  const icons = {};
  const colors = window.__blockColors || [];
  const SIZE = 160;
  const PAD = 16;

  const project = (x, y, z, cx, cy, scale) => {
    const sx = (x - z) * 0.88;
    const sy = (x + z) * 0.46 - y;
    return [cx + sx * scale, cy + sy * scale];
  };

  const boxesFor = (block, yOff = 0) => {
    const boxes = [];
    emitShape(block, (x0, y0, z0, x1, y1, z1, layer, glow = 0) => {
      boxes.push({ x0, y0: y0 + yOff, z0, x1, y1: y1 + yOff, z1, layer, glow });
    });
    return boxes;
  };

  for (const block of shapeBlocks) {
    const boxes = [];
    if (block.stack) {
      for (let i = 0; i < block.stack.length; i++) {
        boxes.push(...boxesFor(BLOCKS[block.stack[i]], i));
      }
    } else {
      boxes.push(...boxesFor(block));
      if (block.upperVariant) boxes.push(...boxesFor(BLOCKS[block.upperVariant], 1));
    }
    if (!boxes.length) continue;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of boxes) {
      for (const x of [b.x0, b.x1]) {
        for (const y of [b.y0, b.y1]) {
          for (const z of [b.z0, b.z1]) {
            const [px, py] = project(x, y, z, 0, 0, 1);
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
    }
    const w = maxX - minX;
    const h = maxY - minY;
    const scale = Math.min((SIZE - PAD * 2) / Math.max(w, 0.01), (SIZE - PAD * 2) / Math.max(h, 0.01));
    const cx = SIZE / 2 - ((minX + maxX) / 2) * scale;
    const cy = SIZE / 2 - ((minY + maxY) / 2) * scale;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(5, 10, 14, 0.22)';

    boxes.sort((a, b) => (a.x0 + a.x1 + a.z0 + a.z1 + (a.y0 + a.y1) * 0.7)
      - (b.x0 + b.x1 + b.z0 + b.z1 + (b.y0 + b.y1) * 0.7));

    for (const b of boxes) {
      const base = colors[b.layer] || [0.58, 0.58, 0.55];
      const lit = b.glow ? Math.min(0.7, b.glow * 0.22) : 0;
      const face = (pts, shade) => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [sx, sy] = project(pts[i][0], pts[i][1], pts[i][2], cx, cy, scale);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        const r = Math.min(255, Math.round((base[0] * shade + lit + 0.06) * 255));
        const g = Math.min(255, Math.round((base[1] * shade + lit + 0.06) * 255));
        const bl = Math.min(255, Math.round((base[2] * shade + lit + 0.06) * 255));
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + bl + ')';
        ctx.fill();
        ctx.stroke();
      };
      face([[b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]], 0.74);
      face([[b.x1, b.y0, b.z1], [b.x1, b.y0, b.z0], [b.x1, b.y1, b.z0], [b.x1, b.y1, b.z1]], 0.6);
      face([[b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1], [b.x1, b.y1, b.z0], [b.x0, b.y1, b.z0]], 1.12);
    }
    icons[block.id] = canvas.toDataURL('image/png');
  }

  // Water swatches use the same colour that the shader applies to the surface.
  for (const block of PALETTE.filter((b) => b.water)) {
    const tint = block.waterTint || [0.08, 0.38, 0.58];
    const r = Math.round(tint[0] * 255);
    const g = Math.round(tint[1] * 255);
    const b = Math.round(tint[2] * 255);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const grad = ctx.createLinearGradient(0, 0, 0, SIZE);
    grad.addColorStop(0, 'rgba(' + Math.round(r * 0.65) + ',' + Math.round(g * 0.65) + ',' + Math.round(b * 0.65) + ',1)');
    grad.addColorStop(1, 'rgba(' + Math.min(255, Math.round(r * 1.15)) + ',' + Math.min(255, Math.round(g * 1.15)) + ',' + Math.min(255, Math.round(b * 1.15)) + ',1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const y = 24 + i * 18;
      const amp = 5 + (i % 3) * 2;
      ctx.beginPath();
      ctx.moveTo(-8, y);
      for (let x = -8; x <= SIZE + 8; x += 12) {
        const yy = y + Math.sin(x * 0.045 + i * 1.7) * amp;
        if (x === -8) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = 'rgba(225, 250, 255, ' + (0.10 + (i % 2) * 0.06) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const x = 18 + (i * 47) % (SIZE - 36);
      const y = 16 + (i * 83) % (SIZE - 32);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.08 + (i % 3) * 0.035) + ')';
      ctx.beginPath();
      ctx.ellipse(x, y, 7 + (i % 4) * 2, 2.5, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    icons[block.id] = canvas.toDataURL('image/png');
  }
  return icons;
}

/* ───────────────────────── world material ───────────────────────── */
function makeWorldMaterial(atlas) {
  const uniforms = {
    uAtlas: { value: atlas },
    uSunDir: { value: new THREE.Vector3(0.4, 0.9, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.97, 0.9) },
    uAmbColor: { value: new THREE.Color(0.42, 0.56, 0.76) },
    uFogColor: { value: new THREE.Color(0.62, 0.74, 0.86) },
    uFogNear: { value: 34 },
    uFogFar: { value: 96 },
    uTime: { value: 0 },
    uGlowColor: { value: new THREE.Color(0.10, 0.60, 1.0) },
    uLightCount: { value: 0 },
    uLightPos: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    uLightColor: { value: Array.from({ length: 4 }, () => new THREE.Color()) },
    uLightRange: { value: new Float32Array(4) },
    uLightStrength: { value: new Float32Array(4) },
    uOcc: { value: null },
    uOccOn: { value: 0 },
    uOccOrigin: { value: new THREE.Vector3() },
    uOccSize: { value: OCC_N },
    uRayTracing: { value: 0 },
  };

  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: /* glsl */`
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
in vec3 normal;
in vec2 uv;
in float layer;
in float ao;
in float glow;
in vec3 glowColor;
in float blockLight;
out vec2 vUv;
out float vLayer;
out vec3 vNormal;
out vec3 vWorld;
out float vAo;
out float vGlow;
out vec3 vGlowColor;
out float vBlockLight;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vUv = uv;
  vLayer = layer;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vAo = ao;
  vGlow = glow;
  vGlowColor = glowColor;
  vBlockLight = blockLight;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */`
precision highp float;
precision highp sampler2DArray;
precision highp sampler3D;
uniform sampler2DArray uAtlas;
uniform sampler3D uOcc;
uniform vec3 uOccOrigin;
uniform float uOccSize;
uniform int uOccOn;
uniform int uRayTracing;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbColor;
uniform vec3 uFogColor;
uniform vec3 cameraPosition;
uniform vec3 uGlowColor;
uniform float uTime;
uniform float uFogNear;
uniform float uFogFar;
uniform int uLightCount;
uniform vec3 uLightPos[4];
uniform vec3 uLightColor[4];
uniform float uLightRange[4];
uniform float uLightStrength[4];
in vec2 vUv;
in float vLayer;
in vec3 vNormal;
in vec3 vWorld;
in float vAo;
in float vGlow;
in vec3 vGlowColor;
in float vBlockLight;
out vec4 fragColor;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float traceShadow(vec3 from, vec3 toLight) {
  if (uOccOn != 1) return 1.0;
  vec3 dir = toLight;
  float len = length(dir);
  if (len < 0.001) return 1.0;
  dir /= len;
  for (int s = 1; s <= 12; s++) {
    float t = len * (float(s) / 12.0);
    vec3 sp = from + dir * t;
    vec3 uv = (sp - uOccOrigin) / uOccSize;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || uv.z < 0.0 || uv.z > 1.0) break;
    if (texture(uOcc, uv).r > 0.5) return 0.0;
  }
  return 1.0;
}

float traceSunShadow(vec3 from) {
  if (uOccOn != 1 || uRayTracing != 1 || uSunDir.y <= 0.0) return 1.0;
  vec3 dir = normalize(uSunDir);
  for (int s = 1; s <= 12; s++) {
    vec3 sp = from + dir * (float(s) * 1.35);
    vec3 uv = (sp - uOccOrigin) / uOccSize;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || uv.z < 0.0 || uv.z > 1.0) break;
    if (texture(uOcc, uv).r > 0.5) return 0.0;
  }
  return 1.0;
}

void main() {
  vec3 tex = texture(uAtlas, vec3(vUv, vLayer)).rgb;
  tex = pow(tex, vec3(2.2));

  vec3 n = normalize(vNormal);
  float ndl = max(dot(n, uSunDir), 0.0);
  float skyUp = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  float sunShadow = traceSunShadow(vWorld + n * 0.04);
  vec3 light = uAmbColor * (0.58 + 0.42 * skyUp) + uSunColor * ndl * sunShadow;

  vec3 col = tex * light * vAo;
  float pulse = 0.82 + 0.18 * sin(uTime * 2.0 + vWorld.x * 0.45 + vWorld.z * 0.55);
  col += vGlowColor * vGlow * pulse;

  float blockFlicker = 0.92 + 0.08 * sin(uTime * 10.0 + vWorld.x * 0.75 + vWorld.z * 0.95);
  col += vec3(1.0, 0.57, 0.28) * pow(vBlockLight, 1.7) * 1.25 * blockFlicker;

  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) break;
    vec3 toLight = uLightPos[i] - vWorld;
    float d = length(toLight);
    float norm = d / max(uLightRange[i], 0.001);
    float atten = 1.0 / (1.0 + d * d * 0.18);
    atten *= pow(clamp(1.0 - norm, 0.0, 1.0), 2.0);
    vec3 ldir = toLight / max(d, 0.0001);
    float ndl2 = max(dot(n, ldir), 0.0);
    float sh = (i == 0) ? traceShadow(vWorld + n * 0.04, toLight) : 1.0;
    col += uLightColor[i] * atten * (0.20 + 0.80 * ndl2) * uLightStrength[i] * sh;
  }

  float dist = distance(vWorld, cameraPosition);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);

  col = aces(col * 1.08);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.0022;
  fragColor = vec4(col, 1.0);
}`,
  });
  return mat;
}

/* ───────────────────────── particles + selection ───────────────────────── */
function buildParticles() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  particles = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
  particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  particles.frustumCulled = false;
  particles.renderOrder = 4;
  particles.count = MAX_PARTICLES;

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.setMatrixAt(i, zero);
    particles.setColorAt(i, white);
    pData.push({
      life: 0, maxLife: 1, size: 0.1,
      pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      rot: new THREE.Euler(), spin: new THREE.Vector3(),
    });
  }
  particles.instanceMatrix.needsUpdate = true;
  particles.instanceColor.needsUpdate = true;
  scene.add(particles);
}

function buildGlowField(points) {
  if (!points || !points.length) return;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(points.length * 3);
  points.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(230,250,255,1)');
  grad.addColorStop(0.28, 'rgba(110,205,255,0.8)');
  grad.addColorStop(0.65, 'rgba(40,120,255,0.25)');
  grad.addColorStop(1, 'rgba(20,70,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.PointsMaterial({
    map: tex, color: 0x9fe8ff, size: 2.5, transparent: true, opacity: 0.85,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true, fog: false,
  });
  glowField = new THREE.Points(geo, mat);
  glowField.renderOrder = 5;
  glowField.frustumCulled = false;
  scene.add(glowField);
}

function buildHighlight() {
  const box = new THREE.BoxGeometry(1.008, 1.008, 1.008);
  const edges = new THREE.EdgesGeometry(box);
  highlight = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, depthTest: true,
  }));
  highlight.frustumCulled = false;
  highlight.renderOrder = 3;
  highlight.visible = false;
  scene.add(highlight);

  ghostMat = new THREE.MeshBasicMaterial({
    color: 0x9fe8ff, transparent: true, opacity: 0.30, depthWrite: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1,
  });
  ghostMesh = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat);
  ghostMesh.frustumCulled = false;
  ghostMesh.renderOrder = 2;
  ghostLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    color: 0xcff6ff, transparent: true, opacity: 0.65, depthWrite: false,
  }));
  ghostLine.frustumCulled = false;
  ghostLine.renderOrder = 3;
  ghostGroup = new THREE.Group();
  ghostGroup.add(ghostMesh, ghostLine);
  ghostGroup.visible = false;
  scene.add(ghostGroup);
}

function buildHeldTorch() {
  const handleMat = new THREE.MeshBasicMaterial({ color: 0x5b3518 });
  const gripMat = new THREE.MeshBasicMaterial({ color: 0x9a6a3a });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffa52c, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff2b0, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  heldTorch = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.055), handleMat);
  handle.position.y = -0.18;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.07, 0.078), gripMat);
  grip.position.y = 0.07;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 6), flameMat);
  flame.position.y = 0.23;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), coreMat);
  core.position.y = 0.21;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,240,170,0.9)');
    grad.addColorStop(0.35, 'rgba(255,160,50,0.45)');
    grad.addColorStop(1, 'rgba(255,110,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const glowMap = new THREE.CanvasTexture(canvas);
  glowMap.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap, color: 0xffa54a, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  }));
  glow.scale.set(0.55, 0.55, 0.55);
  glow.position.y = 0.23;
  heldTorch.add(handle, grip, flame, core, glow);
  heldTorch.position.set(0.45, -0.42, -0.78);
  heldTorch.rotation.set(-0.16, 0, -0.20);
  heldTorch.scale.setScalar(0.82);
  heldTorch.visible = false;
  heldTorchFlame = flame;
  heldTorchGlow = glow;
  camera.add(heldTorch);
}

function hideGhost() {
  if (ghostGroup) ghostGroup.visible = false;
}

function ensureGhostWorld() {
  if (ghostWorld) return;
  const empty = { fillChunk() {}, blockAt() { return 0; } };
  ghostWorld = new World(new THREE.Scene(), null, 0, empty);
  ghostWorld.createChunk(0, 0);
}

function ghostData(placement) {
  const key = placement.placeId;
  const cached = ghostCache.get(key);
  if (cached) return cached;
  ensureGhostWorld();
  for (let y = 0; y < 6; y++) ghostWorld.setBlock(0, y, 0, 0);
  for (let i = 0; i < placement.parts.length; i++) {
    ghostWorld.setBlock(0, i, 0, placement.parts[i]);
  }
  const geometry = ghostWorld.geometryFor(ghostWorld.chunks.get('0,0'));
  if (!geometry) return null;
  const edges = new THREE.EdgesGeometry(geometry, 25);
  const data = { geometry, edges };
  ghostCache.set(key, data);
  return data;
}

function updateGhost(placement) {
  if (!ghostPreviewSetting || !placement || !ghostGroup) { hideGhost(); return; }
  const data = ghostData(placement);
  if (!data) { hideGhost(); return; }
  if (ghostMesh.geometry !== data.geometry) ghostMesh.geometry = data.geometry;
  if (ghostLine.geometry !== data.edges) ghostLine.geometry = data.edges;
  ghostGroup.position.set(placement.x, placement.y, placement.z);
  ghostGroup.visible = true;
  ghostMat.color.set(placement.block.color || '#9fe8ff').lerp(GHOST_WHITE, 0.25);
}

function spawnBurst(x, y, z, rgb, count = 12, power = 1) {
  if (!particles) return;
  const color = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  for (let i = 0; i < count; i++) {
    const p = pData[pCursor];
    p.pos.set(
      x + (Math.random() - 0.5) * 0.72,
      y + (Math.random() - 0.5) * 0.72,
      z + (Math.random() - 0.5) * 0.72
    );
    p.vel.set(
      (Math.random() - 0.5) * 3.2 * power,
      (0.8 + Math.random() * 3.8) * power,
      (Math.random() - 0.5) * 3.2 * power
    );
    p.life = p.maxLife = 0.45 + Math.random() * 0.55;
    p.size = 0.055 + Math.random() * 0.11;
    p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    particles.setColorAt(pCursor, color);
    pCursor = (pCursor + 1) % MAX_PARTICLES;
  }
  particles.instanceColor.needsUpdate = true;
}

function updateParticles(dt) {
  if (!particles) return;
  let any = false;
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = pData[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      pTmp.matrix.makeScale(0, 0, 0);
      particles.setMatrixAt(i, pTmp.matrix);
      any = true;
      continue;
    }
    p.vel.y -= 22 * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.rot.x += p.spin.x * dt;
    p.rot.y += p.spin.y * dt;
    p.rot.z += p.spin.z * dt;
    const t = p.life / p.maxLife;
    const s = p.size * Math.min(1, t * 2.3);
    pTmp.euler.copy(p.rot);
    pTmp.quat.setFromEuler(pTmp.euler);
    pTmp.scale.set(s, s, s);
    pTmp.matrix.compose(p.pos, pTmp.quat, pTmp.scale);
    particles.setMatrixAt(i, pTmp.matrix);
    any = true;
  }
  if (any) particles.instanceMatrix.needsUpdate = true;
}

/* ───────────────────────── loop ───────────────────────── */
let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  if (skyMode === 'auto') timeOfDay = (timeOfDay + (dt * 24) / DAY_LENGTH) % 24;

  pollGamepad(dt);
  if (entered && !inputLocked) player.update(dt, readInput());
  player.applyCamera(camera);

  const w = weather.update(dt, camera);
  const env = sky.update(dt, camera, {
    timeOfDay,
    mode: skyMode,
    storm: w.storm,
    snow: w.snow,
    flash: w.flash,
    rain: w.rain,
  });
  lastWeather = w;
  lastEnv = env;
  applyLighting(env);
  for (const mat of Object.values(waterMats || {})) mat.uniforms.uTime.value += dt;
  worldMat.uniforms.uTime.value += dt;
  glowTime += dt;
  if (glowField) glowField.material.size = 2.35 + Math.sin(glowTime * 1.7) * 0.28;

  world.update(player.pos, 3);
  updateOccupancy(dt);
  if (grass && grassSetting) { grass.tick(dt); grass.update(player.pos, dt); }
  placeCooldown = Math.max(0, placeCooldown - dt);
  placeRepeatCooldown = Math.max(0, placeRepeatCooldown - dt);
  if (entered && !inputLocked && placeRepeatCooldown <= 0 && (placeHeldTouch || placeHeldMouse || placeHeldPad)) {
    placeBlock();
    placeRepeatCooldown = PLACE_HOLD_INTERVAL;
  }
  updateTarget(dt);
  updateParticles(dt);
  lightClock += dt;
  updateHeldTorch();
  updateLights();

  hud.setStatus(statusData(w, env));

  saveClock += dt;
  if (dirtySave && saveClock > 4) saveNow();

  renderer.render(scene, camera);
  fpsFrames++;
  fpsClock += dt;
  if (fpsClock >= 0.5) {
    hud.setFps(Math.round(fpsFrames / fpsClock));
    fpsFrames = 0;
    fpsClock = 0;
  }
}

function statusData(w = lastWeather, env = lastEnv) {
  return {
    timeOfDay,
    weather: w || { label: 'Clear', rain: 0, storm: 0, snow: 0 },
    night: env ? env.night > 0.5 : false,
    pos: player?.pos,
    blocks: world?.blockChanges || 0,
  };
}

const MAX_LIGHTS = 4;

function applyLightUniforms(uniforms, lights) {
  uniforms.uLightCount.value = lights.length;
  for (let i = 0; i < MAX_LIGHTS; i++) {
    if (i < lights.length) {
      const l = lights[i];
      uniforms.uLightPos.value[i].set(l.x, l.y, l.z);
      uniforms.uLightColor.value[i].setRGB(l.color[0], l.color[1], l.color[2]);
      uniforms.uLightRange.value[i] = l.range;
      uniforms.uLightStrength.value[i] = l.strength;
    } else {
      uniforms.uLightRange.value[i] = 0;
      uniforms.uLightStrength.value[i] = 0;
    }
  }
}

function updateHeldTorch() {
  if (!heldTorch) return;
  const selected = BLOCKS[hud.loadout[hud.selected]];
  const show = !inputLocked && selected?.id === TORCH_ID;
  heldTorch.visible = show;
  if (!show) return;
  const t = lightClock;
  heldTorch.rotation.z = -0.20 + Math.sin(t * 2.1) * 0.018;
  heldTorch.rotation.x = -0.16 + Math.sin(t * 1.4) * 0.012;
  if (heldTorchFlame) {
    heldTorchFlame.scale.set(
      1 + Math.sin(t * 13.0) * 0.11,
      1 + Math.sin(t * 11.0 + 1.2) * 0.16,
      1 + Math.cos(t * 15.0) * 0.09,
    );
  }
  if (heldTorchGlow) {
    heldTorchGlow.material.opacity = 0.62 + 0.18 * Math.sin(t * 9.0) + 0.08 * Math.sin(t * 23.0);
    const gs = 0.52 + 0.06 * Math.sin(t * 13.0);
    heldTorchGlow.scale.set(gs, gs, gs);
  }
}

function updateLights() {
  const selected = BLOCKS[hud.loadout[hud.selected]];
  const held = !inputLocked && selected?.id === TORCH_ID;
  const lights = [];
  if (held) {
    if (heldTorchFlame) heldTorchFlame.getWorldPosition(heldLightPos);
    else heldLightPos.set(player.pos.x, player.pos.y + 1.35, player.pos.z);
    lights.push({
      x: heldLightPos.x, y: heldLightPos.y, z: heldLightPos.z,
      color: [1.0, 0.55, 0.18], range: 10, strength: 1.25, d2: 0, key: 'torch',
    });
  }
  lights.sort((a, b) => a.d2 - b.d2);
  const chosen = lights.slice(0, MAX_LIGHTS);
  const t = lightClock;
  for (const l of chosen) {
    const seed = l.x * 1.7 + l.z * 2.3 + l.y;
    if (l.key === 'torch' || l.key === 'campfire') {
      const noise = Math.sin(t * 13.7 + seed) * 0.55
        + Math.sin(t * 27.3 + seed * 1.31) * 0.30
        + Math.sin(t * 47.1 + seed * 0.73) * 0.15;
      const sputter = Math.sin(t * 7.3 + seed * 4.1) > 0.94 ? 0.68 : 1.0;
      l.strength *= (0.80 + noise * 0.22) * sputter;
      const warmth = 0.90 + 0.10 * Math.sin(t * 17.0 + seed);
      l.color = [l.color[0], l.color[1] * warmth, l.color[2] * (0.72 + 0.20 * warmth)];
    } else if (l.key === 'lantern') {
      l.strength *= 0.92 + 0.06 * Math.sin(t * 9.0 + seed) + 0.02 * Math.sin(t * 23.0 + seed);
    } else if (l.key === 'lamp') {
      l.strength *= 0.96 + 0.04 * Math.sin(t * 2.4 + l.x);
    }
  }
  applyLightUniforms(worldMat.uniforms, chosen);
  for (const mat of Object.values(waterMats || {})) applyLightUniforms(mat.uniforms, chosen);
}

function initOccupancy() {
  if (occTexture || !worldMat) return;
  const data = new Uint8Array(OCC_N * OCC_N * OCC_N);
  occTexture = new THREE.Data3DTexture(data, OCC_N, OCC_N, OCC_N);
  occTexture.format = THREE.RedFormat;
  occTexture.type = THREE.UnsignedByteType;
  occTexture.magFilter = THREE.NearestFilter;
  occTexture.minFilter = THREE.NearestFilter;
  occTexture.wrapS = THREE.ClampToEdgeWrapping;
  occTexture.wrapT = THREE.ClampToEdgeWrapping;
  occTexture.wrapR = THREE.ClampToEdgeWrapping;
  occTexture.unpackAlignment = 1;
  occTexture.needsUpdate = true;
  worldMat.uniforms.uOcc.value = occTexture;
  worldMat.uniforms.uOccSize.value = OCC_N;
}

function updateOccupancy(dt) {
  if (!occTexture || !world || !player) return;
  occTimer -= dt;
  const p = player.pos;
  const moved = Math.abs(p.x - occLast.x) > 0.4
    || Math.abs(p.y - occLast.y) > 0.4
    || Math.abs(p.z - occLast.z) > 0.4;
  if (!occDirty && (!moved && occTimer > 0)) return;
  occDirty = false;
  occTimer = 0.12;
  occLast.copy(p);
  const half = OCC_N / 2;
  const ox = Math.floor(p.x) - half;
  const oy = Math.floor(p.y) - half;
  const oz = Math.floor(p.z) - half;
  occOrigin.set(ox, oy, oz);
  const data = occTexture.image.data;
  let i = 0;
  for (let y = 0; y < OCC_N; y++) {
    for (let z = 0; z < OCC_N; z++) {
      for (let x = 0; x < OCC_N; x++) {
        data[i++] = world.isSolid(ox + x, oy + y, oz + z) ? 255 : 0;
      }
    }
  }
  occTexture.needsUpdate = true;
  worldMat.uniforms.uOccOrigin.value.copy(occOrigin);
  worldMat.uniforms.uOccOn.value = 1;
}

function applyLighting(env) {
  // DaySky already folds weather and lightning into these colours.
  const u = worldMat.uniforms;
  u.uSunDir.value.copy(env.lightDir);
  u.uSunColor.value.copy(env.sunColor);
  u.uAmbColor.value.copy(env.ambColor);
  u.uFogColor.value.copy(env.fogColor);
  const fogOff = fogDistanceSetting >= 120;
  const fogNear = fogOff ? 1000000 : fogDistanceSetting;
  const fogFar = fogOff ? 1000001 : fogDistanceSetting + 45;
  u.uFogNear.value = fogNear;
  u.uFogFar.value = fogFar;
  if (grass) {
    const g = grass.material.uniforms;
    g.uSunDir.value.copy(env.lightDir);
    g.uSunColor.value.copy(env.sunColor);
    g.uAmbColor.value.copy(env.ambColor);
    g.uFogColor.value.copy(env.fogColor);
    g.uFogNear.value = fogNear;
    g.uFogFar.value = fogFar;
  }
  for (const mat of Object.values(waterMats || {})) {
    const w = mat.uniforms;
    w.uSunDir.value.copy(env.lightDir);
    w.uSunColor.value.copy(env.sunColor);
    w.uAmbColor.value.copy(env.ambColor);
    w.uFogColor.value.copy(env.fogColor);
    w.uFogNear.value = fogNear;
    w.uFogFar.value = fogFar;
  }
}

/* ───────────────────────── targeting / mining / placing ───────────────────────── */
function updateTarget(dt) {
  if (!entered || inputLocked) {
    target = null;
    miningHeld = false;
    highlight.visible = false;
    hideGhost();
    hud.setMineProgress(0);
    return;
  }

  camera.getWorldDirection(dir);
  target = world.raycast(camera.position, dir, REACH);

  if (!target) {
    highlight.visible = false;
    hideGhost();
    mineProgress = 0;
    mineKey = '';
    hud.setMineProgress(0);
    return;
  }

  const id = world.getBlock(target.x, target.y, target.z);
  if (!id) {
    target = null;
    highlight.visible = false;
    hideGhost();
    return;
  }

  highlight.visible = true;
  highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
  updateGhost(ghostPreviewSetting ? placementFor(target) : null);

  const block = BLOCKS[id];
  const mining = miningHeld || padMining;
  if (mining) {
    if (block.breakable === false) {
      mineProgress = 0;
      if (performance.now() > bedrockToastAt) {
        bedrockToastAt = performance.now() + 5000;
        hud.toast('Bedrock can’t be broken');
      }
    } else {
      const key = `${target.x},${target.y},${target.z}`;
      if (key !== mineKey) { mineKey = key; mineProgress = 0; }
      mineProgress += dt / Math.max(0.12, block.hardness ?? 0.5);
      if (mineProgress >= 1) {
        breakBlock(target, id);
        mineProgress = 0;
        mineKey = '';
      }
    }
  } else {
    mineProgress = 0;
    mineKey = '';
  }

  hud.setMineProgress(mining ? mineProgress : 0);
  const glow = Math.min(1, mineProgress);
  highlight.material.color.setRGB(1, 1 - 0.55 * glow, 1 - 0.85 * glow);
}

function breakBlock(t, id) {
  const block = BLOCKS[id];
  if (!block || block.breakable === false) return;
  let removed = false;

  if (block.stackBase != null) {
    const baseY = t.y - block.stackIndex;
    const baseDef = BLOCKS[world.getBlock(t.x, baseY, t.z)];
    if (baseDef?.stack) {
      for (let i = 0; i < baseDef.stack.length; i++) {
        if (world.getBlock(t.x, baseY + i, t.z) === baseDef.stack[i]) {
          world.setBlock(t.x, baseY + i, t.z, 0);
          removed = true;
        }
      }
    }
  } else if (block.stack) {
    for (let i = 0; i < block.stack.length; i++) {
      if (world.getBlock(t.x, t.y + i, t.z) === block.stack[i]) {
        world.setBlock(t.x, t.y + i, t.z, 0);
        removed = true;
      }
    }
  } else {
    const above = block.upperVariant ? world.getBlock(t.x, t.y + 1, t.z) : 0;
    const below = block.lowerVariant ? world.getBlock(t.x, t.y - 1, t.z) : 0;
    if (world.setBlock(t.x, t.y, t.z, 0)) {
      if (above === block.upperVariant) world.setBlock(t.x, t.y + 1, t.z, 0);
      if (below === block.lowerVariant) world.setBlock(t.x, t.y - 1, t.z, 0);
      removed = true;
    }
  }

  if (!removed && !world.setBlock(t.x, t.y, t.z, 0)) return;
  const color = window.__blockColors?.[block.layers[1]] || [0.55, 0.55, 0.5];
  spawnBurst(t.x + 0.5, t.y + 0.5, t.z + 0.5, color, 14, 1);
  audio.dig((color[0] + color[1] + color[2]) / 3);
  rumble(0.45, 70);
  dirtySave = true;
  occDirty = true;
}

function placementFor(hit) {
  const x = hit.x + hit.nx;
  const y = hit.y + hit.ny;
  const z = hit.z + hit.nz;
  if (y < 0 || y >= HEIGHT) return null;

  const blockId = hud.loadout[hud.selected];
  if (!blockId) return null;
  const block = BLOCKS[blockId];
  const placeId = block.variants
    ? block.variants[Math.round(player.yaw / (Math.PI / 2)) & 3]
    : block.id;
  const def = BLOCKS[placeId];
  const parts = def.stack
    ? def.stack.slice()
    : def.upperVariant
      ? [placeId, def.upperVariant]
      : [placeId];

  for (let i = 0; i < parts.length; i++) {
    if (y + i >= HEIGHT) return null;
    if (world.getBlock(x, y + i, z)) return null;
    if (BLOCKS[parts[i]].solid !== false && blockIntersectsPlayer(x, y + i, z)) return null;
  }
  return { x, y, z, block, placeId, parts };
}

function placeBlock() {
  if (!entered || inputLocked || placeCooldown > 0) return;
  camera.getWorldDirection(dir);
  const hit = world.raycast(camera.position, dir, REACH);
  if (!hit) return;

  if (!hud.loadout[hud.selected]) { hud.toast('Empty hotbar slot'); return; }
  const placement = placementFor(hit);
  if (!placement) return;
  const { x, y, z, block, parts } = placement;
  for (let i = 0; i < parts.length; i++) {
    if (!world.setBlock(x, y + i, z, parts[i])) {
      for (let j = 0; j < i; j++) world.setBlock(x, y + j, z, 0);
      return;
    }
  }
  const color = window.__blockColors?.[block.layers[1]] || [0.55, 0.55, 0.5];
  spawnBurst(x + 0.5, y + 0.5, z + 0.5, color, 7, 0.55);
  audio.place();
  rumble(0.22, 45);
  placeCooldown = 0.16;
  dirtySave = true;
  occDirty = true;
}

function blockIntersectsPlayer(bx, by, bz) {
  const p = player.pos;
  const r = 0.3, h = 1.8;
  return (
    bx + 1 > p.x - r && bx < p.x + r &&
    by + 1 > p.y && by < p.y + h &&
    bz + 1 > p.z - r && bz < p.z + r
  );
}

/* ───────────────────────── input ───────────────────────── */
function readInput() {
  if (!entered || inputLocked) return ZERO_INPUT;
  const k = keys;
  const fk = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  const sk = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const forward = Math.max(-1, Math.min(1, fk + hud.input.forward + padInput.forward));
  const strafe = Math.max(-1, Math.min(1, sk + hud.input.strafe + padInput.strafe));
  return {
    forward,
    strafe,
    jump: k.has('Space') || hud.input.jump || padInput.jump,
    sprint: k.has('ShiftLeft') || k.has('ShiftRight') || hud.input.sprint || padInput.sprint,
    sneak: k.has('KeyC') || k.has('ControlLeft') || hud.input.sneak || padInput.sneak,
  };
}

function dead(v, zone = 0.16) {
  const a = Math.abs(v);
  if (a < zone) return 0;
  return Math.sign(v) * (a - zone) / (1 - zone);
}

function activePad() {
  if (!navigator.getGamepads) return null;
  let pads;
  try { pads = navigator.getGamepads(); } catch { return null; }
  if (padIndex !== null && pads[padIndex]) return pads[padIndex];
  for (const p of pads) {
    if (p) { padIndex = p.index; return p; }
  }
  return null;
}

function rumble(strength = 0.4, ms = 60) {
  const gp = activePad();
  const act = gp && gp.vibrationActuator;
  if (!act || !act.playEffect) return;
  try {
    const p = act.playEffect('dual-rumble', {
      startDelay: 0, duration: ms,
      strongMagnitude: Math.min(1, strength),
      weakMagnitude: Math.min(1, strength * 0.6),
    });
    if (p && p.catch) p.catch(() => {});
  } catch { /* rumble unsupported */ }
}

function cycleHotbar(dir) {
  if (!entered || inputLocked) return;
  const n = HOTBAR.length;
  selectSlot((hud.selected + dir + n) % n);
}

function menuButtons() {
  return [...document.querySelectorAll('#menu button')].filter((b) => b.offsetParent !== null && !b.disabled);
}

function moveMenuFocus(dir) {
  const list = menuButtons();
  if (!list.length) return;
  menuFocus = menuFocus < 0
    ? (dir > 0 ? 0 : list.length - 1)
    : (menuFocus + dir + list.length) % list.length;
  list.forEach((b, i) => b.classList.toggle('pad-focus', i === menuFocus));
  list[menuFocus].focus({ preventScroll: true });
  list[menuFocus].scrollIntoView({ block: 'nearest' });
}

function clickMenuFocus() {
  if (menuFocus < 0) { moveMenuFocus(1); return; }
  const list = menuButtons();
  const b = list[menuFocus];
  if (b) b.click();
}

function clearMenuFocus() {
  document.querySelectorAll('#menu .pad-focus').forEach((b) => b.classList.remove('pad-focus'));
  menuFocus = -1;
}

function pollGamepad(dt) {
  const gp = activePad();
  if (!gp) {
    padInput.forward = 0; padInput.strafe = 0; padInput.jump = false;
    padInput.sprint = false; padInput.sneak = false;
    padMining = false; prevLt = 0; padPrev = [];
    placeHeldPad = false;
    if (padDebugEl) padDebugEl.textContent = 'No gamepad detected — pair a controller and press a button.';
    return;
  }
  const buttons = gp.buttons.map((b) => !!b.pressed || (b.value || 0) > 0.5);
  const edge = (i) => !!buttons[i] && !padPrev[i];
  const lx = dead(gp.axes[0] || 0);
  const ly = dead(gp.axes[1] || 0);
  const rx = dead(gp.axes[2] || 0);
  const ry = dead(gp.axes[3] || 0);
  const rawLt = gp.buttons[6] ? gp.buttons[6].value || 0 : 0;
  const rawRt = gp.buttons[7] ? gp.buttons[7].value || 0 : 0;
  const axisTriggers = gp.mapping !== 'standard' || gp.buttons.length < 8;
  const lt = Math.max(rawLt, axisTriggers ? gp.axes[5] || 0 : 0);
  const rt = Math.max(rawRt, axisTriggers ? gp.axes[4] || 0 : 0);
  if (padDebugEl) {
    const pressed = buttons.map((v, i) => v ? i : null).filter((v) => v !== null);
    padDebugEl.textContent = `${gp.id}\nmapping: ${gp.mapping || 'non-standard'} · buttons: ${gp.buttons.length}\npressed: [${pressed.join(', ')}] · axes: [${gp.axes.map((a) => a.toFixed(2)).join(', ')}]`;
  }

  if (!padAnnounced) {
    padAnnounced = true;
    hud.toast('Controller connected · LB/RB hotbar · RT mine · LT place · X palette · Y fly', 4500);
  }

  if (!entered) {
    if ((edge(0) || edge(9)) && !hud.el.enter.classList.contains('hidden')) hud.el.enter.click();
    padPrev = buttons; prevLt = lt;
    return;
  }

  if (hud.menuOpen) {
    if (edge(9) || edge(8) || edge(1)) {
      hud.setMenuOpen(false);
      clearMenuFocus();
    } else if (edge(12) || edge(14)) {
      moveMenuFocus(-1);
    } else if (edge(13) || edge(15)) {
      moveMenuFocus(1);
    } else if (edge(0)) {
      clickMenuFocus();
    }
    padMining = false;
    placeHeldPad = false;
    padPrev = buttons; prevLt = lt;
    return;
  }

  if (hud.panelOpen) {
    if (edge(2) || edge(1) || edge(9) || edge(8)) {
      hud.setPanelOpen(false);
    } else if (edge(4)) {
      cycleHotbar(-1);
    } else if (edge(5)) {
      cycleHotbar(1);
    } else if (edge(6)) {
      hud.panelCategory(-1);
    } else if (edge(7)) {
      hud.panelCategory(1);
    } else if (edge(12)) {
      hud.movePanelFocus(0, -1);
    } else if (edge(13)) {
      hud.movePanelFocus(0, 1);
    } else if (edge(14)) {
      hud.movePanelFocus(-1, 0);
    } else if (edge(15)) {
      hud.movePanelFocus(1, 0);
    } else if (edge(0)) {
      hud.activatePanelFocus();
    }
    padInput.forward = 0; padInput.strafe = 0; padInput.jump = false;
    padInput.sprint = false; padInput.sneak = false;
    padMining = false; placeHeldPad = false;
    padPrev = buttons; prevLt = lt;
    return;
  }

  if (edge(9) || edge(8)) {
    hud.setMenuOpen(true);
    menuFocus = -1;
    padMining = false;
    placeHeldPad = false;
    padPrev = buttons; prevLt = lt;
    return;
  }

  if (edge(2)) {
    hud.setPanelOpen(true);
    padInput.forward = 0; padInput.strafe = 0; padInput.jump = false;
    padInput.sprint = false; padInput.sneak = false;
    padMining = false; placeHeldPad = false;
    padPrev = buttons; prevLt = lt;
    return;
  }

  padInput.forward = -ly;
  padInput.strafe = lx;
  padInput.sprint = Math.hypot(lx, ly) > 0.85;
  padInput.jump = !!buttons[0] || !!buttons[12];
  padInput.sneak = !!buttons[13];

  if (!inputLocked) player.lookStick(rx, ry, dt);

  if (edge(3)) setFly(!player.flying);
  if (edge(4) || edge(14) || edge(10)) cycleHotbar(-1);
  if (edge(5) || edge(15) || edge(11)) cycleHotbar(1);
  placeHeldPad = !!buttons[1] || lt > 0.3;
  if (edge(1) || (lt > 0.3 && prevLt <= 0.3)) placeBlock();
  padMining = rt > 0.3;

  padPrev = buttons;
  prevLt = lt;
}

function bindInput() {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!entered) return;
      if (hud.panelOpen) { hud.setPanelOpen(false); return; }
      hud.setMenuOpen(!hud.menuOpen);
      return;
    }
    if (e.code === 'KeyF' && !e.repeat && entered && !inputLocked) {
      setFly(!player.flying);
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); hud.releaseAll?.(); miningHeld = false; padMining = false; placeHeldMouse = false; placeHeldPad = false; });

  // Mouse wheel / trackpad: cycle the 10-slot hotbar.
  window.addEventListener('wheel', (e) => {
    if (!entered || inputLocked) return;
    const dir = Math.sign(e.deltaY);
    if (!dir) return;
    e.preventDefault();
    const now = performance.now();
    if (now - lastWheel < 45) return;
    lastWheel = now;
    cycleHotbar(dir > 0 ? 1 : -1);
  }, { passive: false });

  // Xbox / standard-mapping gamepads.
  window.addEventListener('gamepadconnected', (e) => {
    padIndex = e.gamepad.index;
    padPrev = [];
    prevLt = 0;
    padAnnounced = false;
  });
  window.addEventListener('gamepaddisconnected', (e) => {
    if (padIndex === e.gamepad.index) {
      padIndex = null;
      padPrev = [];
      padAnnounced = false;
      prevLt = 0;
      padMining = false;
      placeHeldPad = false;
      padInput.forward = 0; padInput.strafe = 0; padInput.jump = false;
      padInput.sprint = false; padInput.sneak = false;
      hud.toast('Controller disconnected', 1800);
    }
  });

  document.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) {
      miningHeld = false;
      placeHeldMouse = false;
      mineProgress = 0;
    } else {
      if (mouseFallback) {
        clearTimeout(mouseFallback.timer);
        mouseFallback = null;
      }
      miningHeld = false;
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!entered || inputLocked) return;
    if (document.pointerLockElement === canvas) {
      player.look(e.movementX || 0, e.movementY || 0, 0.0021);
    }
  });

  document.addEventListener('mousedown', (e) => {
    if (isTouch || !entered || inputLocked) return;
    if (document.pointerLockElement !== canvas) return;
    if (e.button === 0) miningHeld = true;
    if (e.button === 2) { placeHeldMouse = true; placeBlock(); e.preventDefault(); }
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) miningHeld = false;
    if (e.button === 2) placeHeldMouse = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!entered || inputLocked) return;

    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== canvas) {
        try { canvas.requestPointerLock?.(); } catch { /* pointer lock may be blocked */ }
        // Fallback for browsers that refuse pointer lock (e.g. a sandboxed preview):
        // drag to look, tap to place, hold to mine — same as touch.
        if (mouseFallback) return;
        const now = performance.now();
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        mouseFallback = {
          x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
          t: now, dragging: false, held: false, timer: null,
        };
        mouseFallback.timer = setTimeout(() => {
          if (mouseFallback && !mouseFallback.dragging && document.pointerLockElement !== canvas) {
            mouseFallback.held = true;
            miningHeld = true;
          }
        }, 270);
        e.preventDefault();
        return;
      }
      if (e.button === 0) miningHeld = true;
      if (e.button === 2) { placeHeldMouse = true; placeBlock(); e.preventDefault(); }
      return;
    }

    if (lookPointer !== null) return;
    const now = performance.now();
    lookPointer = {
      id: e.pointerId,
      x: e.clientX, y: e.clientY,
      sx: e.clientX, sy: e.clientY,
      t: now,
      dragging: false,
      held: false,
      timer: null,
    };
    lookPointer.timer = setTimeout(() => {
      if (lookPointer && !lookPointer.dragging && !inputLocked) {
        lookPointer.held = true;
        miningHeld = true;
      }
    }, 270);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && mouseFallback && document.pointerLockElement !== canvas) {
      const mf = mouseFallback;
      const dx = e.clientX - mf.x;
      const dy = e.clientY - mf.y;
      if (!mf.dragging && Math.hypot(e.clientX - mf.sx, e.clientY - mf.sy) > 8) {
        mf.dragging = true;
        clearTimeout(mf.timer);
        if (mf.held) { mf.held = false; miningHeld = false; }
      }
      if (mf.dragging) player.look(dx, dy, 0.0032);
      mf.x = e.clientX;
      mf.y = e.clientY;
      return;
    }
    const lp = lookPointer;
    if (!lp || e.pointerId !== lp.id || !entered || inputLocked) return;
    const dx = e.clientX - lp.x;
    const dy = e.clientY - lp.y;
    if (!lp.dragging && Math.hypot(e.clientX - lp.sx, e.clientY - lp.sy) > 8) {
      lp.dragging = true;
      clearTimeout(lp.timer);
      if (lp.held) { lp.held = false; miningHeld = false; }
    }
    if (lp.dragging) player.look(dx, dy, 0.0043);
    lp.x = e.clientX;
    lp.y = e.clientY;
  });

  const endLook = (e) => {
    if (e.pointerType === 'mouse' && mouseFallback) {
      const mf = mouseFallback;
      clearTimeout(mf.timer);
      mouseFallback = null;
      if (mf.held) miningHeld = false;
      else if (!mf.dragging && performance.now() - mf.t < 270) placeBlock();
      return;
    }
    const lp = lookPointer;
    if (!lp || e.pointerId !== lp.id) return;
    clearTimeout(lp.timer);
    if (lp.held) {
      miningHeld = false;
    } else if (!lp.dragging && performance.now() - lp.t < 270) {
      placeBlock();
    }
    lookPointer = null;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', (e) => {
    if (e.pointerType === 'mouse' && mouseFallback) {
      clearTimeout(mouseFallback.timer);
      mouseFallback = null;
      miningHeld = false;
      return;
    }
    const lp = lookPointer;
    if (!lp || e.pointerId !== lp.id) return;
    clearTimeout(lp.timer);
    if (lp.held) miningHeld = false;
    lookPointer = null;
  });
  canvas.addEventListener('lostpointercapture', (e) => {
    const lp = lookPointer;
    if (!lp || e.pointerId !== lp.id) return;
    clearTimeout(lp.timer);
    miningHeld = false;
    lookPointer = null;
  });

  // Prevent iOS double-tap zoom / rubber-banding on the play field.
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}

/* ───────────────────────── enter / options ───────────────────────── */
function enterWorld() {
  if (entered) return;
  entered = true;
  try { audio.init(); } catch (e) { console.warn('Audio unavailable', e); }
  audio.setMuted(!soundOn);
  hud.hideLoading();
  hud.setStatus({ ...statusData(), force: true });

  if (isTouch) {
    try {
      const fp = document.documentElement.requestFullscreen?.();
      if (fp && fp.catch) fp.catch(() => {});
    } catch { /* fullscreen may be blocked in a frame */ }
    hud.toast('Drag to look · tap to place · hold to mine', 4200);
  } else {
    try {
      const p = canvas.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
    hud.toast('Click to capture the mouse · Esc for menu', 4200);
  }
  requestWakeLock();
}

function onJumpPress(down) {
  if (!down) return;
  const now = performance.now();
  if (now - lastJumpTap < 310) setFly(!player.flying);
  lastJumpTap = now;
}

function setFly(on) {
  if (!player) return;
  player.flying = on;
  if (on) player.vel.y = 0;
  hud.setFly(on);
  hud.toast(on ? 'Fly mode on · jump to rise, descend button to sink' : 'Fly mode off', 1800);
  dirtySave = true;
}

function toggleSound() {
  const muted = audio.toggle();
  soundOn = !muted;
  hud.setSound(soundOn);
  dirtySave = true;
}

function selectSlot(i) {
  hud.setSelected(i);
  const b = BLOCKS[hud.loadout[i]];
  hud.toast(`Slot ${i + 1} · ${b ? b.name : 'Empty'}`, 900);
  dirtySave = true;
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch { /* not supported */ }
}

function onResize() {
  if (!renderer || !camera) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.6 : 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  weather?.setPixelRatio(renderer.getPixelRatio());
}

/* ───────────────────────── save / load ───────────────────────── */
function readSave() {
  for (const b of PALETTE) inv[b.id] = 64;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(saveKey) || 'null'); } catch { d = null; }
  if (!d || d.v !== 1) { hud.setSelected(0); return; }

  if (Array.isArray(d.edits)) world.loadEdits(d.edits);
  if (d.inv && typeof d.inv === 'object') {
    for (const b of PALETTE) {
      const n = Number(d.inv[b.id]);
      if (Number.isFinite(n)) inv[b.id] = Math.max(0, Math.min(999, n));
    }
  }
  if (Number.isFinite(d.slot)) hud.setSelected(Math.max(0, Math.min(9, d.slot)));
  if (Array.isArray(d.hotbar)) hud.setHotbar(d.hotbar);
  if (Number.isFinite(d.time) && d.time >= 0 && d.time < 24) timeOfDay = d.time;
  if (Number.isFinite(d.nightVariant)) nightVariant = Math.max(0, Math.min(4, d.nightVariant));
  if (typeof d.sky === 'string' && ['auto', 'day', 'sunset', 'night'].includes(d.sky)) {
    skyMode = d.sky;
    if (skyMode === 'day') timeOfDay = 12;
    else if (skyMode === 'sunset') timeOfDay = 18.05;
    else if (skyMode === 'night') timeOfDay = 0.5;
  }
  if (typeof d.weather === 'string' && ['auto', 'clear', 'rain', 'storm', 'snow'].includes(d.weather)) {
    // weather is created after readSave; remember it and apply below.
    window.__pendingWeather = d.weather;
  }
  if (Array.isArray(d.pos) && d.pos.length === 3 && d.pos.every(Number.isFinite)) {
    player.pos.set(d.pos[0], Math.max(1.001, Math.min(HEIGHT - 2, d.pos[1])), d.pos[2]);
    player.vel.set(0, 0, 0);
  }
  if (Number.isFinite(d.yaw)) player.yaw = d.yaw;
  if (Number.isFinite(d.pitch)) player.pitch = Math.max(-1.5, Math.min(1.5, d.pitch));
  if (d.fly) { player.flying = true; hud.setFly(true); }
  if (typeof d.sound === 'boolean') { soundOn = d.sound; hud.setSound(soundOn); }
}

function saveNow() {
  if (ignoreSave || !world || !player) return;
  try {
    const data = {
      v: 1,
      edits: world.serializeEdits(),
      inv,
      slot: hud.selected,
      time: timeOfDay,
      sky: skyMode,
      hotbar: [...hud.loadout],
      nightVariant,
      weather: weather ? weather.mode : 'auto',
      pos: [player.pos.x, player.pos.y, player.pos.z],
      yaw: player.yaw,
      pitch: player.pitch,
      fly: player.flying,
      sound: soundOn,
    };
    localStorage.setItem(saveKey, JSON.stringify(data));
  } catch (e) {
    console.warn('Save failed', e);
  }
  dirtySave = false;
  saveClock = 0;
}

function resetWorld() {
  ignoreSave = true;
  try { localStorage.removeItem(saveKey); } catch { /* ignore */ }
  location.reload();
}
