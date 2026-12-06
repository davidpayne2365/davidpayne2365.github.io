import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { World, CHUNK, HEIGHT, SURFACE, defaultId } from '../src/world.js';
import { Player } from '../src/player.js';
import { Sky } from '../src/sky.js';
import { getWorld } from '../src/worlds.js';
import { WATER, LEAVES, HOTBAR, BLOCKS, PALETTE, TEX_SOURCES } from '../src/blocks.js';
import { createWaterMaterial } from '../src/water.js';

const scene = new THREE.Scene();
const material = new THREE.MeshBasicMaterial();
const world = new World(scene, material, 1);
const origin = new THREE.Vector3(0.5, SURFACE + 1.001, 0.5);

console.log('· world generation');
world.refreshAround(origin, true);
assert.equal(defaultId(0), 10, 'bedrock at y=0');
assert.equal(defaultId(4), 3, 'stone near the bottom');
assert.equal(defaultId(8), 1, 'grass at the surface');
assert.equal(defaultId(9), 0, 'air above the surface');
assert.equal(world.getBlock(0, 8, 0), 1);
assert.equal(world.getBlock(0, 7, 0), 2);
assert.equal(world.getBlock(0, 0, 0), 10);
assert.equal(world.getBlock(500, 8, 500), 1, 'unloaded flat column still resolves');

console.log('· mesh generation');
let guard = 0;
while (world.queue.length && guard++ < 10) world.update(origin, 20);
const chunk = world.chunks.get('0,0');
const geo = world.geometryFor(chunk);
assert.ok(geo, 'chunk geometry');
const pos = geo.getAttribute('position');
const layer = geo.getAttribute('layer');
const ao = geo.getAttribute('ao');
assert.ok(pos.count > 0);
assert.equal(pos.count % 4, 0, 'quads');
assert.equal(geo.index.count % 6, 0, 'triangles');
for (let i = 0; i < layer.count; i++) {
  assert.ok(layer.getX(i) >= 0 && layer.getX(i) <= 9, 'layer index in range');
  const a = ao.getX(i);
  assert.ok(a >= 0.449 && a <= 1.001, 'AO in range');
}
console.log(`  ${pos.count / 4} quads, ${geo.index.count / 3} triangles, layers ${layer.count}`);

console.log('· raycasting');
const hit = world.raycast(new THREE.Vector3(0.5, 20, 0.5), new THREE.Vector3(0, -1, 0), 20);
assert.ok(hit, 'ray hits the ground');
assert.equal(hit.x, 0);
assert.equal(hit.y, 8);
assert.equal(hit.z, 0);
assert.equal(hit.ny, 1, 'top face normal');
const miss = world.raycast(new THREE.Vector3(0.5, 20, 0.5), new THREE.Vector3(0, 1, 0), 5);
assert.equal(miss, null, 'ray into empty sky misses');

console.log('· edits, save round trip');
assert.equal(world.setBlock(5, 9, 5, 4), true);
assert.equal(world.getBlock(5, 9, 5), 4);
const saved = world.serializeEdits();
assert.ok(saved.some(([x, y, z, id]) => x === 5 && y === 9 && z === 5 && id === 4));
const world2 = new World(scene, material, 1);
world2.loadEdits(saved);
assert.equal(world2.getBlock(5, 9, 5), 4, 'edit visible before chunk loads');
world2.refreshAround(origin, true);
assert.equal(world2.getBlock(5, 9, 5), 4, 'edit applied when chunk loads');
assert.equal(world2.geometryFor(world2.chunks.get('0,0')).getAttribute('position').count > 0, true);

console.log('· block faces face outward');
const built = new World(scene, material, 0);
built.refreshAround(origin, true);
built.setBlock(4, 20, 4, 4); // floating: all six faces
built.setBlock(6, 9, 6, 4);  // on the ground: five faces (bottom hidden)
built.update(origin, 1000);
const bg = [...built.chunks.values()].find((c) => c.mesh).mesh.geometry;
const bpos = bg.getAttribute('position');
const bnor = bg.getAttribute('normal');
const bidx = bg.index;
function facesOf(x0, y0, z0) {
  const out = [];
  for (let i = 0; i < bidx.count; i += 6) {
    let inside = true;
    let n = null;
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 6; k++) {
      const v = bidx.getX(i + k);
      const x = bpos.getX(v), y = bpos.getY(v), z = bpos.getZ(v);
      if (x < x0 || x > x0 + 1 || y < y0 || y > y0 + 1 || z < z0 || z > z0 + 1) { inside = false; break; }
      cx += x; cy += y; cz += z;
      if (n === null) n = [bnor.getX(v), bnor.getY(v), bnor.getZ(v)];
    }
    if (!inside || !n) continue;
    cx /= 6; cy /= 6; cz /= 6;
    const outward = (cx - (x0 + 0.5)) * n[0] + (cy - (y0 + 0.5)) * n[1] + (cz - (z0 + 0.5)) * n[2];
    out.push({ n: n.map((v) => Math.round(v)).join(','), outward });
  }
  return out;
}
const floating = facesOf(4, 20, 4);
assert.equal(floating.length, 6, 'floating block has six faces');
for (const f of floating) assert.ok(f.outward > 0, 'face ' + f.n + ' points outward');
const grounded = facesOf(6, 9, 6);
assert.equal(grounded.length, 5, 'grounded block has five faces (bottom hidden)');
assert.ok(!grounded.some((f) => f.n === '0,-1,0'), 'grounded block bottom is culled');
for (const f of grounded) assert.ok(f.outward > 0, 'grounded face ' + f.n + ' points outward');

console.log('· player physics');
const player = new Player(world);
const zero = { forward: 0, strafe: 0, jump: false, sprint: false, sneak: false };
for (let i = 0; i < 120; i++) player.update(1 / 60, zero);
assert.ok(Math.abs(player.pos.y - (SURFACE + 1.001)) < 0.06, `stands on ground (${player.pos.y.toFixed(3)})`);
assert.equal(player.onGround, true);

player.update(1 / 60, { ...zero, jump: true });
player.update(1 / 60, zero);
assert.ok(player.pos.y > SURFACE + 1.01, 'jumps');
for (let i = 0; i < 120; i++) player.update(1 / 60, zero);
assert.ok(Math.abs(player.pos.y - (SURFACE + 1.001)) < 0.08, 'lands');

const yaw0 = player.yaw, pitch0 = player.pitch;
player.lookStick(1, -1, 0.1);
assert.ok(player.yaw < yaw0, 'right stick turns');
assert.ok(player.pitch > pitch0, 'right stick looks up');

const startX = player.pos.x, startZ = player.pos.z;
for (let i = 0; i < 60; i++) player.update(1 / 60, { ...zero, forward: 1 });
assert.ok(Math.hypot(player.pos.x - startX, player.pos.z - startZ) > 1, 'walks');

player.flying = true;
player.vel.y = 0;
for (let i = 0; i < 60; i++) player.update(1 / 60, { ...zero, jump: true });
assert.ok(player.pos.y > SURFACE + 3, 'flies up');

player.flying = false;
player.respawn();
for (let i = 0; i < 60; i++) player.update(1 / 60, zero);
let hops = 0, airborne = false;
for (let i = 0; i < 360; i++) {
  player.update(1 / 60, { ...zero, jump: true });
  const up = player.vel.y > 0.5;
  if (up && !airborne) hops++;
  airborne = up;
}
assert.ok(hops >= 2, 'holding jump keeps hopping');

console.log('· auto step-up');
const stepWorld = new World(scene, material, 0);
const stepSpawn = new THREE.Vector3(0.5, 9.001, 0.5);
stepWorld.refreshAround(stepSpawn, true);
for (let z = -12; z <= -1; z++) for (let x = -1; x <= 1; x++) stepWorld.setBlock(x, 9, z, 4);
const stepper = new Player(stepWorld);
stepper.pos.set(0.5, 9.001, 0.5);
stepper.yaw = 0;
const stepInput = { forward: 1, strafe: 0, jump: false, sprint: false, sneak: false };
for (let i = 0; i < 90; i++) stepper.update(1 / 60, stepInput);
assert.ok(stepper.pos.y > 9.8, 'steps onto a one-block ledge');
assert.ok(stepper.pos.z < -0.1, 'keeps walking on top');

// With auto-step off, the same ledge stops the player.
stepper.autoStep = false;
stepper.pos.set(0.5, 9.001, 0.5);
stepper.vel.set(0, 0, 0);
for (let i = 0; i < 90; i++) stepper.update(1 / 60, stepInput);
assert.ok(Math.abs(stepper.pos.y - 9.001) < 0.1, 'ledge stops the player when auto-step is off');
assert.ok(stepper.pos.z > 0.2, 'stays in front of the ledge');

console.log('· living sky');
const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 1000);
camera.position.set(0, 10, 0);
const sky = new Sky(scene);
const noon = sky.update(0.016, camera, { timeOfDay: 12, mode: 'auto' });
assert.ok(noon.night < 0.1, 'noon is day');
assert.ok(noon.sunDir.y > 0.5, 'noon sun is high');
assert.ok(noon.sunColor.r > 0 && noon.ambColor.g > 0, 'daylight colours');
const midnight = sky.update(0.016, camera, { timeOfDay: 0.5, mode: 'auto' });
assert.ok(midnight.night > 0.9, 'midnight is night');
assert.ok(midnight.lightDir.y > 0, 'moonlight comes from above');
assert.ok(midnight.sunColor.b > midnight.sunColor.r, 'moonlight is cool');
const sunset = sky.update(0.016, camera, { timeOfDay: 18, mode: 'auto' });
assert.ok(sunset.sunColor.r > sunset.sunColor.b, 'warm sunset light');
assert.ok(sunset.fogColor.r > sunset.fogColor.b, 'warm sunset haze');
assert.equal(sky.variants.length, 5, 'five night variants');
const names = new Set();
for (let i = 0; i < sky.variants.length; i++) names.add(sky.setNightVariant(i));
assert.equal(names.size, 5, 'variant names');
sky.setNightVariant(1); // Aurora
sky.update(0.016, camera, { timeOfDay: 0.5, mode: 'auto' });
assert.ok(sky.uniforms.aurora.value > 0.5, 'aurora variant');
assert.equal(sky.uniforms.starMul.value, 0.9, 'aurora star density');
sky.setNightVariant(2); // Moonrise
sky.update(0.016, camera, { timeOfDay: 0.5, mode: 'auto' });
assert.ok(sky.uniforms.moonSize.value > 1.2, 'larger moon');
sky.setNightVariant(0);

console.log('· uniform block breaking');
const breakTimes = BLOCKS.filter((b) => b.id > 0 && b.breakable !== false).map((b) => b.hardness);
assert.ok(breakTimes.length >= 10, 'breakable blocks');
assert.ok(breakTimes.every((h) => h === 0.6), 'all blocks take 0.6s');
assert.equal(BLOCKS[10].hardness, Infinity, 'bedrock unbreakable');
assert.equal(BLOCKS[12].hardness, Infinity, 'water unbreakable');

console.log('· coloured pool water');
const waterKeys = ['water_azure', 'water_turquoise', 'water_deep'];
const waterBlocks = waterKeys.map((key) => BLOCKS.find((b) => b.key === key));
assert.ok(waterBlocks.every(Boolean), 'three pool water blocks');
assert.equal(new Set(waterBlocks.map((b) => b.waterTint.join(','))).size, 3, 'three distinct water tints');
const poolWorld = new World(scene, material, 0);
waterBlocks.forEach((b, i) => poolWorld.setBlock(2 + i, 20, 2, b.id));
const poolChunk = poolWorld.chunks.get('0,0');
const poolGeo = poolWorld.waterGeometryFor(poolChunk);
assert.ok(poolGeo && poolGeo.index.count > 0, 'pool water surface geometry');
assert.equal(poolGeo.index.count / 6, 3, 'three water surfaces');
for (let i = 0; i < waterBlocks.length; i++) {
  assert.equal(poolWorld.isWater(2 + i, 20, 2), true, 'pool water detected');
  assert.equal(poolWorld.isSolid(2 + i, 20, 2), false, 'pool water is swimmable');
}

console.log('· shaped objects');
for (const b of BLOCKS) assert.equal(BLOCKS[b.id], b, 'block id matches array index');
const shaped = BLOCKS.filter((b) => b.shape && b.palette);
assert.equal(shaped.length, 38, 'thirty-eight non-cube objects');
assert.equal(BLOCKS[112].stack.length, 2, 'arched window is two blocks high');
assert.equal(BLOCKS[117].stack.length, 3, 'chimney is three blocks high');
assert.equal(BLOCKS[122].stack.length, 2, 'well is two blocks high');
assert.equal(BLOCKS[127].stack.length, 2, 'trellis is two blocks high');
assert.equal(BLOCKS[114].variants.length, 4, 'stairs rotate to face the player');
assert.equal(BLOCKS[58].stack.length, 3, 'arch is three blocks high');
assert.equal(BLOCKS[96].stackBase, 58, 'arch middle links to base');
assert.equal(BLOCKS[100].stack.length, 2, 'tall window is two blocks high');
assert.equal(BLOCKS[102].stack.length, 3, 'street lamp is three blocks high');
assert.equal(BLOCKS[105].stack.length, 2, 'bookshelf is two blocks high');
assert.equal(BLOCKS[110].stack.length, 2, 'tall ladder is two blocks high');
assert.equal(BLOCKS[54].variants.length, 4, 'door has four facing variants');
assert.equal(BLOCKS[54].upperId, 70, 'door has an upper half');
assert.equal(BLOCKS[70].lowerId, 54, 'door upper links back to its lower half');
assert.equal(BLOCKS[54].upperVariant, 70, 'front-facing door half pair');
const shapeWorld = new World(scene, material, 0);
let shapeIndex = 0;
for (const b of shaped) {
  shapeWorld.setBlock(2 + (shapeIndex % 10), 20 + Math.floor(shapeIndex / 10) * 2, 2, b.id);
  shapeIndex++;
}
shapeWorld.setBlock(2, 21, 2, 70);
shapeWorld.setBlock(3, 21, 2, 71);
const shapeGeo = shapeWorld.geometryFor(shapeWorld.chunks.get('0,0'));
assert.ok(shapeGeo && shapeGeo.index.count > 0, 'shaped geometry builds');
const shapeLayers = shapeGeo.getAttribute('layer');
for (let i = 0; i < shapeLayers.count; i++) {
  assert.ok(shapeLayers.getX(i) >= 0 && shapeLayers.getX(i) < TEX_SOURCES.length, 'shape texture layer in range');
}
for (const b of shaped) {
  for (const key of ['accentLayer', 'trimLayer', 'glowLayer', 'flowerLayer']) {
    if (b[key] != null) assert.ok(b[key] >= 0 && b[key] < TEX_SOURCES.length, `valid ${key}`);
  }
}
const stackWorld = new World(scene, material, 0);
for (let i = 0; i < BLOCKS[58].stack.length; i++) stackWorld.setBlock(8, 20 + i, 8, BLOCKS[58].stack[i]);
const stackGeo = stackWorld.geometryFor(stackWorld.chunks.get('0,0'));
assert.ok(stackGeo && stackGeo.index.count > 0, 'stacked arch geometry builds');
assert.equal(stackWorld.isSolid(8, 20, 8), false, 'arch is walk-through');
assert.equal(stackWorld.isSolid(8, 22, 8), false, 'arch top is walk-through');
const rotated = new World(scene, material, 0);
rotated.setBlock(4, 20, 4, BLOCKS[54].variants[1]);
const rotatedGeo = rotated.geometryFor(rotated.chunks.get('0,0'));
assert.ok(rotatedGeo && rotatedGeo.index.count > 0, 'rotated door geometry builds');
assert.equal(shapeWorld.isSolid(2, 20, 2), true, 'closed door is solid');
assert.equal(shapeWorld.isSolid(3, 20, 2), false, 'open door is walk-through');
assert.equal(shapeWorld.isSolid(4, 20, 2), true, 'fence is solid');
assert.equal(shapeWorld.isSolid(2, 21, 2), true, 'closed door upper half is solid');
assert.equal(shapeWorld.isSolid(3, 21, 2), false, 'open door upper half is walk-through');

console.log('· torch light sources');
const torch = BLOCKS.find((b) => b.key === 'torch');
assert.ok(torch && torch.light, 'torch emits light');
const lightWorld = new World(scene, material, 0);
lightWorld.setBlock(3, 20, 3, torch.id);
assert.equal(lightWorld.lightBlocks.size, 1, 'torch registered as a light');
lightWorld.recomputeBlockLight();
assert.ok(lightWorld.blockLightAt(3, 20, 3) > 0.8, 'torch cell is bright');
assert.ok(lightWorld.blockLightAt(8, 20, 3) > 0.05, 'torch light spreads');
lightWorld.setBlock(3, 20, 3, 0);
assert.equal(lightWorld.lightBlocks.size, 0, 'torch light removed with block');

console.log('· spawn showcase');
for (const worldId of ['flat', 'valley']) {
  const w = getWorld(worldId);
  assert.equal(w.showcase.objects.length, PALETTE.filter((b) => b.category === 'Objects').length, worldId + ' exhibits every object');
  assert.ok(w.showcase.objects.length >= 37, worldId + ' has a full gallery');
  const exhibit = w.showcase.objects[0];
  assert.ok(w.blockAt(exhibit.x, exhibit.y, exhibit.z) > 0, worldId + ' exhibit is placed');
  assert.equal(w.blockAt(Math.floor(w.spawn[0]), Math.floor(w.spawn[1]), Math.floor(w.spawn[2])), 0, worldId + ' spawn is clear');
  assert.ok(w.blockAt(exhibit.x, w.showcase.baseY, exhibit.z) > 0, worldId + ' exhibition floor');
}
assert.equal(getWorld('flat').spawnYaw, 0, 'flatlands faces the gallery');
assert.ok(Math.abs(getWorld('valley').spawnYaw - Math.PI / 2) < 0.01, 'valley faces the gallery');

console.log('· valley world');
assert.equal(HOTBAR.length, 10, 'ten hotbar slots');
assert.ok(PALETTE.length >= 40, 'palette has all the nice textures');
assert.equal(new Set(PALETTE.map((b) => b.id)).size, PALETTE.length, 'unique palette ids');
for (const b of PALETTE) assert.ok(b.layers.every((l) => l >= 0 && l < TEX_SOURCES.length), 'valid palette texture layer');
const valley = getWorld('valley');
assert.ok(valley.spawn[1] > 11, 'valley spawn is on land');
const vw = new World(scene, material, 2, valley, createWaterMaterial());
const vp = new THREE.Vector3(valley.spawn[0], valley.spawn[1], valley.spawn[2]);
vw.refreshAround(vp, true);
let vguard = 0;
while (vw.queue.length && vguard++ < 10) vw.update(vp, 50);
let water = 0, leaves = 0, trees = 0;
let waterAt = null, waterChunk = null;
for (const ch of vw.chunks.values()) {
  for (let y = 0; y < HEIGHT; y++) for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
    const id = ch.data[x + z * CHUNK + y * CHUNK * CHUNK];
    if (id === WATER) { water++; if (!waterAt) { waterAt = [ch.cx * CHUNK + x, y, ch.cz * CHUNK + z]; waterChunk = ch; } }
    if (id === LEAVES) leaves++;
  }
}
assert.ok(water > 0, 'valley has water');
assert.ok(leaves > 0, 'valley has leaves');
assert.ok(vw.waterGeometryFor(waterChunk).getAttribute('position').count > 0, 'water surface geometry');
assert.ok([...vw.chunks.values()].some((c) => c.waterMesh), 'water mesh built');
assert.equal(vw.isWater(waterAt[0], waterAt[1], waterAt[2]), true, 'water detected');
assert.equal(vw.isSolid(waterAt[0], waterAt[1], waterAt[2]), false, 'water is walk-through');
const seaHit = vw.raycast(new THREE.Vector3(waterAt[0] + 0.5, 40, waterAt[2] + 0.5), new THREE.Vector3(0, -1, 0), 40);
assert.ok(seaHit && seaHit.y < waterAt[1], 'ray passes through water to the floor');
assert.equal(vw.getBlock(Math.floor(vp.x), Math.floor(vp.y), Math.floor(vp.z)), 0, 'spawn is clear');
for (let k = 0; k <= 2; k++) {
  const h = valley.heightAt(vp.x + k * 9, vp.z - k * 7);
  assert.ok(h >= 3 && h <= 38, 'valley heights in range');
}

console.log('\nAll tests passed.');
