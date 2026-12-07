// Evansville city world for Skyforge Flatlands.
//
// Drop-in chunk generator: reads the RLE city produced by
// `tools/export-city.mjs` and answers `fillChunk()` / `blockAt()` in the
// engine's native 16x16x64 block format. No mesher changes needed.
//
//   idx = (x & 15) + (z & 15) * 16 + y * 256
//
// Outside the city footprint the generator falls back to flat grass at the
// spawn elevation, so the endless flatland still works in every direction.

export const CITY_ID = "evansville";

const CS2 = 16 * 16;

/** RLE stream: repeated [u16 count][u8 blockId] triples. */
export function decodeChunk(bin, off, len, out) {
  let i = off, w = 0;
  const end = off + len;
  while (i + 3 <= end) {
    const n = bin[i] | (bin[i + 1] << 8);
    const id = bin[i + 2];
    for (let k = 0; k < n && w < out.length; k++) out[w++] = id;
    i += 3;
  }
  return out;
}

export class CityData {
  constructor(manifest, bin, index) {
    this.man = manifest;
    this.bin = bin;
    this.index = index;
    this.cache = new Map();      // "cx,cz" -> Uint8Array
    this.cacheOrder = [];
    this.maxCached = 512;        // 512 * 16 KB = 8 MB
  }

  has(cx, cz) { return this.index.has(cx + "," + cz); }

  chunk(cx, cz) {
    const key = cx + "," + cz;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const span = this.index.get(key);
    if (!span) return null;
    const data = new Uint8Array(CS2 * this.man.height);
    decodeChunk(this.bin, span[0], span[1], data);
    this.cache.set(key, data);
    this.cacheOrder.push(key);
    if (this.cacheOrder.length > this.maxCached) {
      const evict = this.cacheOrder.shift();
      this.cache.delete(evict);
    }
    return data;
  }

  /** block id at world block coords; 0 (air) outside the city */
  sample(x, y, z) {
    if (y < 0 || y >= this.man.height) return y < 0 ? 1 : 0;
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    const ch = this.chunk(cx, cz);
    if (!ch) return 0;
    const lx = x - cx * 16, lz = z - cz * 16;
    return ch[lx + lz * 16 + y * CS2];
  }
}

export async function loadCity(base, { fetchImpl = globalThis.fetch } = {}) {
  const manRes = await fetchImpl(base + "city.json");
  if (!manRes.ok) throw new Error(`city.json: HTTP ${manRes.status}`);
  const man = await manRes.json();

  const binRes = await fetchImpl(base + "chunks.bin");
  if (!binRes.ok) throw new Error(`chunks.bin: HTTP ${binRes.status}`);
  const bin = new Uint8Array(await binRes.arrayBuffer());

  const index = new Map();
  for (const [cx, cz, off, len] of man.chunks) index.set(cx + "," + cz, [off, len]);

  if (man.format !== "skyforge-city/1") {
    throw new Error(`unexpected city format: ${man.format}`);
  }
  return new CityData(man, bin, index);
}

export class EvansvilleGenerator {
  constructor({ base = "public/cities/evansville/", fetchImpl } = {}) {
    this.id = CITY_ID;
    this.name = "Evansville";
    this.saveKey = "skyforge.evansville.v1";
    this.base = base;
    this.fetchImpl = fetchImpl;
    this.city = null;
    this.spawn = [0.5, 10.001, 0.5];
    this.spawnYaw = 0;
    this._flatY = 8;
  }

  /** Load the city atlas. main.js awaits this before creating the World. */
  async prepare() {
    try {
      this.city = await loadCity(this.base, { fetchImpl: this.fetchImpl });
      this.spawn = this.city.man.spawn || this.spawn;
      this.spawnYaw = this.city.man.spawnYaw || 0;
      this._flatY = Math.max(1, Math.round(this.spawn[1]) - 2);
      return this;
    } catch (err) {
      // A missing city must not brick the game - fall back to flatland.
      console.warn("[evansville] city data unavailable:", err.message);
      this.city = null;
      return this;
    }
  }

  _fillFlat(data) {
    for (let y = 0; y <= this._flatY; y++) {
      const id = y === 0 ? 10 : y < this._flatY ? 3 : 1;   // bedrock / stone / grass
      const off = y * CS2;
      data.fill(id, off, off + CS2);
    }
  }

  fillChunk(cx, cz, data) {
    const ch = this.city ? this.city.chunk(cx, cz) : null;
    if (ch) data.set(ch);
    else this._fillFlat(data);
  }

  blockAt(x, y, z) {
    if (!this.city) {
      if (y < 0) return 10;
      if (y > this._flatY) return 0;
      return y === 0 ? 10 : y < this._flatY ? 3 : 1;
    }
    return this.city.sample(x, y, z);
  }

  isWater(x, z) {
    if (!this.city) return false;
    // scan the top few blocks for a water column
    for (let y = this.city.man.height - 1; y >= 0; y--) {
      const id = this.city.sample(x, y, z);
      if (id === 0) continue;
      return id === 12;
    }
    return false;
  }
}
