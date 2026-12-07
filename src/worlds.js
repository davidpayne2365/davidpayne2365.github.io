// World generators. `flat` is the original infinite flatlands; `valley` is a
// rolling, lake-and-forest landscape with snowy peaks, saved as its own world.
import { BLOCKS, BEDROCK, LEAVES, WATER } from './blocks.js';
import { CHUNK, HEIGHT, SPAWN, defaultId } from './world.js';
import { buildShowcase, applyShowcase } from './showcase.js';
import { EvansvilleGenerator } from './evansville.js';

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
    this.showcase = buildShowcase({
      axis: 'z', baseY: SPAWN.y - 1, cx: 0, cz: -13,
      spawn: this.spawn, foundation: false,
    });
    this.spawnYaw = 0;
  }
  fillChunk(cx, cz, data) {
    for (let y = 0; y < HEIGHT; y++) {
      const id = defaultId(y);
      if (!id) continue;
      const off = y * CHUNK * CHUNK;
      data.fill(id, off, off + CHUNK * CHUNK);
    }
    applyShowcase(this.showcase, cx, cz, data);
  }
  blockAt(x, y, z) {
    const s = this.showcase?.blocks.get(x + ',' + y + ',' + z);
    return s !== undefined ? s : defaultId(y);
  }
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
    this.temple = this.buildTemple();
    this.glowPoints = this.temple ? this.temple.lamps : [];
    this.showcase = buildShowcase({
      axis: 'x',
      baseY: Math.round(this.spawn[1]) - 1,
      cx: Math.round(this.spawn[0]) - 14,
      cz: Math.round(this.spawn[2]),
      spawn: this.spawn,
      foundation: true,
    });
    this.spawnYaw = Math.PI / 2;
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
    if (this.showcase) {
      const sx = cx * 8, sz = cz * 8;
      if (sx >= this.showcase.x0 - 8 && sx <= this.showcase.x1 + 8
        && sz >= this.showcase.z0 - 8 && sz <= this.showcase.z1 + 8) return null;
    }
    if (this.temple) {
      const t = this.temple;
      if (cx * 8 >= t.x0 - 8 && cx * 8 <= t.x1 + 8 && cz * 8 >= t.z0 - 8 && cz * 8 <= t.z1 + 20) return null;
    }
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
    const show = this.showcase?.blocks.get(x + ',' + y + ',' + z);
    if (show !== undefined) return show;
    const t = this.temple;
    if (t) {
      const b = t.blocks.get(x + ',' + y + ',' + z);
      if (b) return b;
      const surf = this.templeSurfaceAt(x, z);
      if (surf >= 0) {
        const h = this.heightAt(x, z);
        if (y > surf) return 0;
        if (y === surf) return ID.stone_wall_05;
        if (y > h) return ID.stone_wall_05;
      }
    }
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
    // The temple overrides terrain and trees in its plateau/stair area.
    if (this.temple) this.applyTempleToChunk(cx, cz, data);
    // The spawn gallery sits west of the temple and replaces the terrain there.
    applyShowcase(this.showcase, cx, cz, data);
  }

  isWater(x, y, z) {
    const h = this.heightAt(x, z);
    return h < SEA && y > h && y <= SEA;
  }

  findTempleSite() {
    const sx = this.spawn[0], sz = this.spawn[2];
    let best = null;
    for (let r = 34; r <= 74; r += 7) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const cx = Math.round(sx + Math.cos(ang) * r);
        const cz = Math.round(sz + Math.sin(ang) * r);
        let min = 999, max = -999, water = false;
        for (let dx = -16; dx <= 16; dx += 4) for (let dz = -16; dz <= 16; dz += 4) {
          const h = this.heightAt(cx + dx, cz + dz);
          min = Math.min(min, h); max = Math.max(max, h);
          if (h < SEA + 1) water = true;
        }
        if (water || max - min > 7) continue;
        const score = -r * 0.4 - (max - min) * 2;
        if (!best || score > best.score) best = { cx, cz, score };
      }
    }
    if (!best) best = { cx: Math.round(sx + 42), cz: Math.round(sz + 42) };
    let max = -999;
    for (let dx = -17; dx <= 17; dx += 2) for (let dz = -17; dz <= 17; dz += 2) {
      max = Math.max(max, this.heightAt(best.cx + dx, best.cz + dz));
    }
    return { cx: best.cx, cz: best.cz, base: max + 1 };
  }

  templeSurfaceAt(x, z) {
    const t = this.temple;
    if (!t) return -1;
    if (x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1) return t.base;
    if (Math.abs(x - t.cx) <= 4 && z > t.z1 && z <= t.z1 + 12) return t.base - (z - t.z1);
    return -1;
  }

  buildTemple() {
    const site = this.findTempleSite();
    const cx = site.cx, cz = site.cz, base = site.base;
    const x0 = cx - 17, x1 = cx + 17, z0 = cz - 17, z1 = cz + 17;
    const B = ID.stone_wall_05, M = ID.marble_tiles, C = ID.crystal, L = ID.lamp;
    const R = ID.roof_slates_02, D = ID.dark_planks, BL = ID.blue_metal_plate;
    if (B === undefined || C === undefined || L === undefined) return null;
    const blocks = new Map();
    const put = (x, y, z, id) => { blocks.set(x + ',' + y + ',' + z, id); };
    const box = (ax, ay, az, bx, by, bz, id) => {
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++)
        for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++)
          for (let z = Math.min(az, bz); z <= Math.max(az, bz); z++) put(x, y, z, id);
    };
    const X = (dx) => cx + dx, Z = (dz) => cz + dz;

    // Terrace inlays and corner crystal obelisks.
    for (let i = -16; i <= 16; i += 4) {
      put(X(i), base, Z(-17), C); put(X(i), base, Z(17), C);
      put(X(-17), base, Z(i), C); put(X(17), base, Z(i), C);
    }
    for (const ox of [-16, 16]) for (const oz of [-16, 16]) {
      for (let y = 1; y <= 4; y++) put(X(ox), base + y, Z(oz), B);
      for (let y = 5; y <= 11; y++) put(X(ox), base + y, Z(oz), C);
      put(X(ox), base + 12, Z(oz), L);
    }

    // Perimeter walls, door and crystal bands.
    for (let x = -13; x <= 13; x++) for (let y = 1; y <= 9; y++) {
      if (!(Math.abs(x) <= 2 && y <= 6)) {
        let id = ((x + 13) % 4 === 0 && y >= 2 && y <= 3) ? C : B;
        if (y === 4 && (x + 13) % 6 === 0) id = L;
        put(X(x), base + y, Z(13), id);
      }
      let id = ((x + 13) % 4 === 0 && y >= 2 && y <= 3) ? C : B;
      if (y === 4 && (x + 13) % 6 === 0) id = L;
      put(X(x), base + y, Z(-13), id);
    }
    for (let z = -13; z <= 13; z++) for (let y = 1; y <= 9; y++) {
      for (const sx of [-13, 13]) {
        if (sx === -13 && Math.abs(z) <= 2 && y <= 6) continue; // west entrance
        let id = ((z + 13) % 4 === 0 && y >= 2 && y <= 3) ? C : B;
        if (y === 4 && (z + 13) % 6 === 0) id = L;
        put(X(sx), base + y, Z(z), id);
      }
    }
    for (const z of [-3, 3]) {
      for (let y = 1; y <= 9; y++) put(X(-13), base + y, Z(z), C);
      put(X(-13), base + 2, Z(z), L);
      put(X(-13), base + 6, Z(z), L);
    }
    // Grand entrance pillars.
    for (const sx of [-3, 3]) for (let y = 1; y <= 9; y++) put(X(sx), base + y, Z(13), C);
    put(X(-3), base + 2, Z(13), L); put(X(3), base + 2, Z(13), L);
    put(X(-3), base + 6, Z(13), L); put(X(3), base + 6, Z(13), L);

    // Interior partitions: entrance hall / central hall / sanctum / side rooms.
    const partitionZ = (dz, door) => {
      for (let x = -13; x <= 13; x++) for (let y = 1; y <= 9; y++) {
        if (Math.abs(x) <= door && y <= 6) continue;
        let id = ((x + 13) % 5 === 0 && y >= 2 && y <= 3) ? C : B;
        if (y === 4 && (x + 13) % 7 === 0) id = L;
        put(X(x), base + y, Z(dz), id);
      }
    };
    partitionZ(7, 2);
    partitionZ(-7, 1);
    for (const sx of [-8, 8]) {
      for (let z = -6; z <= 6; z++) for (let y = 1; y <= 9; y++) {
        if (Math.abs(z) <= 1 && y <= 6) continue;
        let id = ((z + 6) % 4 === 0 && y >= 2 && y <= 3) ? C : B;
        if (y === 4 && (z + 6) % 8 === 0) id = L;
        put(X(sx), base + y, Z(z), id);
      }
    }

    // Roof with a central oculus and crystal rim.
    for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) {
      if (Math.abs(x) <= 2 && Math.abs(z) <= 2) continue;
      let id = R;
      if ((Math.abs(x) === 3 && Math.abs(z) <= 3) || (Math.abs(z) === 3 && Math.abs(x) <= 3)) id = C;
      put(X(x), base + 10, Z(z), id);
    }

    // Central spire through the oculus.
    for (let y = 11; y <= 18; y++) put(X(0), base + y, Z(0), C);
    put(X(0), base + 19, Z(0), L);
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) put(X(dx), base + 11, Z(dz), C);

    // Four pillars in the central hall.
    for (const dx of [-5, 5]) for (const dz of [-4, 4]) {
      for (let y = 1; y <= 8; y++) put(X(dx), base + y, Z(dz), y === 5 ? C : M);
      put(X(dx), base + 8, Z(dz), L);
    }
    for (const sx of [-4, 4]) for (let y = 1; y <= 8; y++) put(X(sx), base + y, Z(10), y === 5 ? C : M);
    put(X(-4), base + 8, Z(10), L); put(X(4), base + 8, Z(10), L);

    // Central altar.
    box(X(-2), base + 1, Z(-1), X(2), base + 1, Z(1), M);
    box(X(-1), base + 2, Z(-1), X(1), base + 2, Z(1), M);
    put(X(0), base + 3, Z(0), C); put(X(0), base + 4, Z(0), L); put(X(0), base + 5, Z(0), C);
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) put(X(dx), base + 1, Z(dz), BL);

    // Sanctum dais, crystal heart and glowing back wall.
    for (let x = -4; x <= 4; x++) for (let z = -11; z <= -8; z++) put(X(x), base + 1, Z(z), M);
    for (let x = -2; x <= 2; x++) for (let z = -10; z <= -9; z++) put(X(x), base + 2, Z(z), M);
    for (let y = 3; y <= 6; y++) put(X(0), base + y, Z(-10), C);
    put(X(0), base + 7, Z(-10), L);
    for (const sx of [-2, 2]) put(X(sx), base + 2, Z(-10), L);
    for (let x = -6; x <= 6; x++) for (let y = 1; y <= 8; y++) put(X(x), base + y, Z(-13), C);

    // Side chambers: crystal clusters and dark wood shelves.
    for (const sx of [-1, 1]) {
      const cxs = sx * 11;
      const clusterZ = sx < 0 ? -4 : 4;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const id = (dx === 0 && dz === 0) ? L : C;
        put(X(cxs + dx), base + 1, Z(clusterZ + dz), id);
        put(X(cxs + dx), base + 2, Z(clusterZ + dz), id);
      }
      for (let z = -4; z <= 4; z++) {
        if (Math.abs(z) <= 2) continue;
        put(X(sx * 12), base + 2, Z(z), D);
        if (z % 2 === 0) put(X(sx * 12), base + 5, Z(z), D);
      }
    }

    // Entrance path, inlays and lamps.
    for (let z = 7; z <= 13; z++) for (let x = -1; x <= 1; x++) put(X(x), base, Z(z), M);
    for (let z = 8; z <= 12; z += 2) { put(X(-2), base, Z(z), C); put(X(2), base, Z(z), C); }
    for (const sx of [-3, 3]) { put(X(sx), base + 2, Z(9), L); put(X(sx), base + 2, Z(11), L); }

    // Stair rails and lamps.
    for (let i = 0; i < 12; i++) {
      const sy = base - 1 - i;
      const z = z1 + 1 + i;
      for (const rx of [-4, 4]) {
        put(X(rx), sy + 1, z, C);
        if (i % 3 === 0) put(X(rx), sy + 2, z, L);
      }
    }

    const lamps = [];
    for (const [k, id] of blocks) {
      if (id === L) { const [x, y, z] = k.split(',').map(Number); lamps.push([x + 0.5, y + 0.5, z + 0.5]); }
    }
    return { cx, cz, base, x0, x1, z0, z1, blocks, lamps };
  }

  applyTempleToChunk(cx, cz, data) {
    const t = this.temple;
    if (!t) return;
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    if (x0 + CHUNK - 1 < t.x0 || x0 > t.x1 || z0 + CHUNK - 1 < t.z0 || z0 > t.z1 + 12) return;
    const B = ID.stone_wall_05;
    const idx = (x, y, z) => (x - x0) + (z - z0) * CHUNK + y * CHUNK * CHUNK;
    const ax0 = Math.max(x0, t.x0), ax1 = Math.min(x0 + CHUNK - 1, t.x1);
    const az0 = Math.max(z0, t.z0), az1 = Math.min(z0 + CHUNK - 1, t.z1 + 12);
    for (let x = ax0; x <= ax1; x++) for (let z = az0; z <= az1; z++) {
      const surf = this.templeSurfaceAt(x, z);
      if (surf < 0) continue;
      const h = this.heightAt(x, z);
      for (let y = 0; y < HEIGHT; y++) {
        if (y > surf) data[idx(x, y, z)] = 0;
        else if (y === surf) data[idx(x, y, z)] = B;
        else if (y > h) data[idx(x, y, z)] = B;
      }
    }
    for (const [k, id] of t.blocks) {
      const [x, y, z] = k.split(',').map(Number);
      if (x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK && y >= 0 && y < HEIGHT) data[idx(x, y, z)] = id;
    }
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

let flatGen = null, valleyGen = null, cityGen = null;

export function hasWorld(id) { return id === 'flat' || id === 'valley' || id === 'evansville'; }

export function getWorld(id) {
  if (id === 'valley') return valleyGen || (valleyGen = new ValleyGenerator());
  if (id === 'evansville') return cityGen || (cityGen = new EvansvilleGenerator());
  return flatGen || (flatGen = new FlatGenerator());
}
