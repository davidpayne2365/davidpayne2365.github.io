import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { World, CHUNK, HEIGHT, SURFACE, defaultId } from '../src/world.js';
import { Player } from '../src/player.js';
import { Sky } from '../src/sky.js';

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

console.log('· built blocks are watertight');
const built = new World(scene, material, 0);
built.refreshAround(origin, true);
built.setBlock(4, 9, 4, 4);
built.update(origin, 1000);
const bg = [...built.chunks.values()].find((c) => c.mesh).mesh.geometry;
const bpos = bg.getAttribute('position');
const bnor = bg.getAttribute('normal');
const bidx = bg.index;
const normals = new Set();
for (let i = 0; i < bidx.count; i += 6) {
  let inside = true;
  let normal = null;
  for (let k = 0; k < 6; k++) {
    const v = bidx.getX(i + k);
    const x = bpos.getX(v), y = bpos.getY(v), z = bpos.getZ(v);
    if (x < 4 || x > 5 || y < 9 || y > 10 || z < 4 || z > 5) { inside = false; break; }
    if (normal === null) normal = [Math.round(bnor.getX(v)), Math.round(bnor.getY(v)), Math.round(bnor.getZ(v))].join(',');
  }
  if (inside && normal) normals.add(normal);
}
assert.equal(normals.size, 6, 'placed block renders all six faces');

console.log('· surface blocks are watertight');
const surf = new World(scene, material, 0);
surf.refreshAround(origin, true);
surf.update(origin, 1000);
const sg = [...surf.chunks.values()].find((c) => c.mesh).mesh.geometry;
const spos = sg.getAttribute('position');
const snor = sg.getAttribute('normal');
const sidx = sg.index;
const surfNormals = new Set();
for (let i = 0; i < sidx.count; i += 6) {
  let inside = true;
  let normal = null;
  for (let k = 0; k < 6; k++) {
    const v = sidx.getX(i + k);
    const x = spos.getX(v), y = spos.getY(v), z = spos.getZ(v);
    if (x < 4 || x > 5 || y < 8 || y > 9 || z < 4 || z > 5) { inside = false; break; }
    if (normal === null) normal = [Math.round(snor.getX(v)), Math.round(snor.getY(v)), Math.round(snor.getZ(v))].join(',');
  }
  if (inside && normal) surfNormals.add(normal);
}
assert.equal(surfNormals.size, 6, 'surface block renders all six faces');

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

const startX = player.pos.x;
for (let i = 0; i < 60; i++) player.update(1 / 60, { ...zero, forward: 1 });
assert.ok(Math.abs(player.pos.x - startX) > 1, 'walks');

player.flying = true;
player.vel.y = 0;
for (let i = 0; i < 60; i++) player.update(1 / 60, { ...zero, jump: true });
assert.ok(player.pos.y > SURFACE + 3, 'flies up');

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

console.log('\nAll tests passed.');
