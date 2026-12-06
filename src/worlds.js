// World generators. `flat` is the original infinite flatlands; `valley` is a
// rolling, lake-and-forest landscape with snowy peaks, saved as its own world.
import { BLOCKS, BEDROCK, LEAVES, WATER } from './blocks.js';
import { CHUNK, HEIGHT, SPAWN, defaultId } from './world.js';

const ID = Object.fromEntries(BLOCKS.map((b) => [b.key, b.id]));
const { grass: GRASS, dirt: DIRT, stone: STONE, sand: SAND, snow: SNOW, planks: PLANKS, gravel: GRAVEL } = ID;
const SEA = 10;

/* ───────────────────────── flat ───────────────────────── */
class FlatGenerator {
  constructor() {
    this.id = 'flat';
    this.name = 'Flatlands';
    this.saveKey = 'skyforge.flatlands.v1';
    this.spawn = [SPAWN.x, SPAWN.y, SPAWN.z];
    this.spawnYaw = 0.25;
  }
  fillChunk(cx, cz, data) {
    for (let y = 0; y < HEIGHT; y++) {
      const id = defaultId(y);
      if (!id) continue;
      const off = y * CHUNK * CHUNK;
      data.fill(id, off, off + CHUNK * CHUNK);
    }
  }
  blockAt(x, y, z) { return defaultId(y); }
  isWater() { return false; }
}

/* ───────────────────────── valley noise ───────────────────────── */
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function noise2(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  const u = smooth(fx), v = smooth(fz);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
function fbm(x, z, seed, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * f, z * f, seed + i * 37);
    norm += amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class ValleyGenerator {
  constructor() {
    this.id = 'valley';
    this.name = 'Skyforge Valley';
    this.saveKey = 'skyforge.valley.v1';
    this.seed = 20260;
    this.spawn = this.findSpawn();
  }

  heightAt(x, z) {
    // Broad rolling ground.
    const rolling = fbm(x * 0.009, z * 0.009, this.seed + 11, 4);
    // A bigger ridge line for mountains.
    const ridge = Math.pow(fbm(x * 0.0035 + 31, z * 0.0035 - 17, this.seed + 41, 3), 2.4);
    // Broad depressions become lakes.
    const lake = fbm(x * 0.008 + 123, z * 0.008 + 321, this.seed + 71, 3);
    let h = 6 + rolling * 12 + ridge * 51;
    if (lake < 0.46) h -= (0.46 - lake) * 55;
    // A narrow winding river.
    const river = Math.abs(fbm(x * 0.006 + 7, z * 0.006 - 3, this.seed + 13, 3) - 0.5);
    if (river < 0.026) h = Math.min(h, 8.5);
    return Math.floor(clamp(h, 3, 38));
  }

  surfaceAt(h) {
    if (h <= SEA) return h < SEA - 4 ? GRAVEL : SAND;
    if (h <= SEA + 1) return SAND;
    if (h >= 30) return SNOW;
    if (h >= 26) return STONE;
    return GRASS;
  }

  treeAt(cx, cz) {
    const r = hash2(cx, cz, this.seed + 901);
    if (r > 0.31) return null;
    const x = cx * 8 + Math.floor(hash2(cx, cz, this.seed + 902) * 8);
    const z = cz * 8 + Math.floor(hash2(cx, cz, this.seed + 903) * 8);
    const h = this.heightAt(x, z);
    if (h <= SEA + 1 || h > 24) return null;
    if (this.surfaceAt(h) !== GRASS) return null;
    const trunk = 4 + Math.floor(hash2(cx, cz, this.seed + 904) * 3);
    return { x, z, h, trunk };
  }

  treeShape(tree, x, y, z) {
    const top = tree.h + tree.trunk;
    if (x === tree.x && z === tree.z && y > tree.h && y <= top) return PLANKS;
    const dy = y - top;
    if (dy < -2 || dy > 1) return 0;
    const r = dy <= 0 ? 2 : 1;
    const dx = x - tree.x, dz = z - tree.z;
    if (Math.abs(dx) > r || Math.abs(dz) > r) return 0;
    if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) return 0; // rounded canopy
    return LEAVES;
  }

  treeBlockAt(x, y, z) {
    const c0x = Math.floor((x - 3) / 8), c1x = Math.floor((x + 3) / 8);
    const c0z = Math.floor((z - 3) / 8), c1z = Math.floor((z + 3) / 8);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const t = this.treeAt(cx, cz);
      if (!t) continue;
      const id = this.treeShape(t, x, y, z);
      if (id) return id;
    }
    return 0;
  }

  baseAt(x, y, z, h = this.heightAt(x, z)) {
    if (y === 0) return BEDROCK;
    if (y > h) {
      if (y <= SEA && h < SEA) return WATER;
      return 0;
    }
    if (y === h) return this.surfaceAt(h);
    if (h <= SEA + 1) {
      if (y >= h - 2) return SAND;
      return STONE;
    }
    if (h >= 26) return STONE;
    if (y >= h - 3) return DIRT;
    return STONE;
  }

  blockAt(x, y, z) {
    const h = this.heightAt(x, z);
    const base = this.baseAt(x, y, z, h);
    if (base) return base;
    if (y > h) return this.treeBlockAt(x, y, z);
    return 0;
  }

  fillChunk(cx, cz, data) {
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    const idx = (x, y, z) => x + z * CHUNK + y * CHUNK * CHUNK;
    data.fill(0);
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const wx = x0 + x, wz = z0 + z;
      const h = this.heightAt(wx, wz);
      data[idx(x, 0, z)] = BEDROCK;
      for (let y = 1; y <= h; y++) data[idx(x, y, z)] = this.baseAt(wx, y, wz, h);
      if (h < SEA) for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = WATER;
    }
    // Trees whose trunk or canopy reaches into this chunk.
    const c0x = Math.floor((x0 - 3) / 8), c1x = Math.floor((x0 + CHUNK + 2) / 8);
    const c0z = Math.floor((z0 - 3) / 8), c1z = Math.floor((z0 + CHUNK + 2) / 8);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const t = this.treeAt(cx, cz);
      if (!t) continue;
      const top = t.h + t.trunk;
      for (let y = t.h + 1; y <= top + 1; y++) {
        if (y < 0 || y >= HEIGHT) continue;
        for (let x = t.x - 2; x <= t.x + 2; x++) {
          if (x < x0 || x >= x0 + CHUNK) continue;
          for (let z = t.z - 2; z <= t.z + 2; z++) {
            if (z < z0 || z >= z0 + CHUNK) continue;
            const id = this.treeShape(t, x, y, z);
            if (!id) continue;
            const i = idx(x - x0, y, z - z0);
            if (id === PLANKS) { if (data[i] === 0) data[i] = PLANKS; }
            else if (data[i] === 0) data[i] = LEAVES;
          }
        }
      }
    }
  }

  isWater(x, y, z) {
    const h = this.heightAt(x, z);
    return h < SEA && y > h && y <= SEA;
  }

  findSpawn() {
    let best = null;
    for (let r = 0; r <= 56; r += 4) {
      const steps = r === 0 ? 1 : Math.max(8, Math.round(r * 0.7));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
        const h = this.heightAt(x, z);
        if (h < 13 || h > 22 || this.surfaceAt(h) !== GRASS) continue;
        if (this.treeBlockAt(x, h + 1, z) || this.treeBlockAt(x, h + 2, z)) continue;
        let water = 0, wx = 0, wz = 0;
        for (let dx = -20; dx <= 20; dx += 4) for (let dz = -20; dz <= 20; dz += 4) {
          if (this.heightAt(x + dx, z + dz) < SEA) { water++; wx += dx; wz += dz; }
        }
        if (water < 5) continue;
        const score = water * 3 - r * 0.25;
        if (!best || score > best.score) best = { score, x, z, h, wx, wz };
      }
    }
    if (!best) {
      this.spawnYaw = 0;
      return [0.5, this.heightAt(0, 0) + 1.001, 0.5];
    }
    this.spawnYaw = Math.atan2(-best.wx, -best.wz);
    return [best.x + 0.5, best.h + 1.001, best.z + 0.5];
  }
}

let flatGen = null, valleyGen = null;

export function hasWorld(id) { return id === 'flat' || id === 'valley'; }

export function getWorld(id) {
  if (id === 'valley') return valleyGen || (valleyGen = new ValleyGenerator());
  return flatGen || (flatGen = new FlatGenerator());
}
