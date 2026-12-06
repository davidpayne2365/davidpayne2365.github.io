// A flat voxel world: 16×16×64 chunks, lazily generated and meshed, with
// authored face culling, baked vertex ambient occlusion, and precise voxel
// DDA raycasting for placing and mining.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS, faceLayer, BEDROCK } from './blocks.js';

export const CHUNK = 16;
export const HEIGHT = 64;
export const SURFACE = 8;          // y index of the grass block; feet stand at y = 9
export const SPAWN = new THREE.Vector3(0.5, SURFACE + 1.001, 0.5);

const CS2 = CHUNK * CHUNK;
const KEY = (cx, cz) => `${cx},${cz}`;
const AO_LEVELS = [0.45, 0.62, 0.8, 1.0];

export function defaultId(y) {
  if (y === 0) return BEDROCK;
  if (y <= 4) return 3;   // stone
  if (y <= 7) return 2;   // dirt
  if (y === 8) return 1;  // grass
  return 0;
}

// Face order: +X, -X, +Y, -Y, +Z, -Z. Vertices are counter-clockwise from outside.
// u/v select the two tangent axes used for AO neighbour lookups.
const FACES = [
  { n: [1, 0, 0], verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 2, v: 1 },
  { n: [-1, 0, 0], verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 2, v: 1 },
  { n: [0, 1, 0], verts: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 2 },
  { n: [0, -1, 0], verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 2 },
  { n: [0, 0, 1], verts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 1 },
  { n: [0, 0, -1], verts: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 1 },
];

export class World {
  constructor(scene, material, radius = 6, allFaces = false) {
    this.scene = scene;
    this.material = material;
    this.radius = radius;
    this.allFaces = allFaces;
    this.chunks = new Map();       // key -> { cx, cz, data, mesh, queued, dirty }
    this.editsByChunk = new Map(); // key -> Map(localIndex -> blockId)
    this.dirty = new Set();
    this.queue = [];
    this.currentChunk = null;
    this.blockChanges = 0;
  }

  localIndex(x, y, z) { return (x & 15) + (z & 15) * CHUNK + y * CS2; }

  keyFor(x, z) { return KEY(Math.floor(x / CHUNK), Math.floor(z / CHUNK)); }

  createChunk(cx, cz) {
    const key = KEY(cx, cz);
    let ch = this.chunks.get(key);
    if (ch) return ch;
    const data = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    for (let y = 0; y < HEIGHT; y++) {
      const id = defaultId(y);
      if (!id) continue;
      const off = y * CS2;
      data.fill(id, off, off + CS2);
    }
    const edits = this.editsByChunk.get(key);
    if (edits) for (const [idx, id] of edits) data[idx] = id;
    ch = { cx, cz, data, mesh: null, queued: false, dirty: false };
    this.chunks.set(key, ch);
    return ch;
  }

  getBlock(x, y, z) {
    if (y < 0) return BEDROCK;
    if (y >= HEIGHT) return 0;
    const ch = this.chunks.get(KEY(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    if (ch) {
      const lx = x - ch.cx * CHUNK, lz = z - ch.cz * CHUNK;
      return ch.data[lx + lz * CHUNK + y * CS2];
    }
    const edits = this.editsByChunk.get(KEY(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    if (edits) {
      const idx = (x - Math.floor(x / CHUNK) * CHUNK) + (z - Math.floor(z / CHUNK) * CHUNK) * CHUNK + y * CS2;
      if (edits.has(idx)) return edits.get(idx);
    }
    return defaultId(y);
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= HEIGHT) return false;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const key = KEY(cx, cz);
    let ch = this.chunks.get(key);
    if (!ch) ch = this.createChunk(cx, cz);
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    const idx = lx + lz * CHUNK + y * CS2;
    if (ch.data[idx] === id) return false;
    ch.data[idx] = id;
    ch.dirty = true;
    this.dirty.add(key);
    this.blockChanges++;

    let edits = this.editsByChunk.get(key);
    if (!edits) { edits = new Map(); this.editsByChunk.set(key, edits); }
    // Record every edit, including blocks that match the generated terrain, so a
    // player-placed grass block can be told apart from natural ground.
    edits.set(idx, id);

    // Rebuild neighbours when an edit touches a chunk seam.
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK - 1) this.markDirty(cx, cz + 1);
    return true;
  }

  markDirty(cx, cz) {
    const key = KEY(cx, cz);
    const ch = this.chunks.get(key);
    if (!ch) return;
    ch.dirty = true;
    this.dirty.add(key);
  }

  serializeEdits() {
    const out = [];
    for (const [key, edits] of this.editsByChunk) {
      const [cxs, czs] = key.split(',');
      const cx = Number(cxs), cz = Number(czs);
      for (const [idx, id] of edits) {
        const lx = idx % CHUNK;
        const lz = Math.floor(idx / CHUNK) % CHUNK;
        const y = Math.floor(idx / CS2);
        out.push([cx * CHUNK + lx, y, cz * CHUNK + lz, id]);
      }
    }
    return out;
  }

  loadEdits(list) {
    for (const [x, y, z, id] of list) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
      const key = KEY(cx, cz);
      const idx = (x - cx * CHUNK) + (z - cz * CHUNK) * CHUNK + y * CS2;
      let edits = this.editsByChunk.get(key);
      if (!edits) { edits = new Map(); this.editsByChunk.set(key, edits); }
      edits.set(idx, id);
      const ch = this.chunks.get(key);
      if (ch) ch.data[idx] = id;
    }
  }

  /* ───────────────────────── meshing ───────────────────────── */

  geometryFor(ch) {
    const { cx, cz, data } = ch;
    const ox = cx * CHUNK, oz = cz * CHUNK;
    const editMap = this.editsByChunk.get(KEY(cx, cz));
    const positions = [], normals = [], uvs = [], layers = [], aos = [], indices = [];
    let vcount = 0;

    const solid = (x, y, z) => this.getBlock(x, y, z) !== 0;

    for (let y = 0; y < HEIGHT; y++) {
      const yOff = y * CS2;
      for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
          const id = data[x + z * CHUNK + yOff];
          if (!id) continue;
          const block = BLOCKS[id];
          const wx = ox + x, wz = oz + z;
          const edited = editMap ? editMap.has(x + z * CHUNK + y * CS2) : false;
          // Built blocks (anything at or above the surface, edited, or not the
          // natural terrain block) render all six faces. This guarantees a
          // watertight surface and build base, even around a phantom neighbour.
          const forceAll = this.allFaces || y >= SURFACE || edited || id !== defaultId(y);

          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const n = face.n;
            if (!forceAll && solid(wx + n[0], y + n[1], wz + n[2])) continue;

            const bx = wx + n[0], by = y + n[1], bz = wz + n[2];
            const layer = faceLayer(block, f);
            const uAxis = face.u, vAxis = face.v;

            const ao = [0, 0, 0, 0];
            for (let k = 0; k < 4; k++) {
              const vert = face.verts[k];
              const du = vert[uAxis] * 2 - 1;
              const dv = vert[vAxis] * 2 - 1;
              const sx = uAxis === 0 ? du : 0, sy = uAxis === 1 ? du : 0, sz = uAxis === 2 ? du : 0;
              const tx = vAxis === 0 ? dv : 0, ty = vAxis === 1 ? dv : 0, tz = vAxis === 2 ? dv : 0;
              const s1 = solid(bx + sx, by + sy, bz + sz);
              const s2 = solid(bx + tx, by + ty, bz + tz);
              const corner = solid(bx + sx + tx, by + sy + ty, bz + sz + tz);
              ao[k] = (s1 && s2) ? 0 : 3 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (corner ? 1 : 0));
            }

            for (let k = 0; k < 4; k++) {
              const vert = face.verts[k];
              positions.push(wx + vert[0], y + vert[1], wz + vert[2]);
              normals.push(n[0], n[1], n[2]);
              uvs.push(face.uv[k][0], face.uv[k][1]);
              layers.push(layer);
              aos.push(AO_LEVELS[ao[k]]);
            }

            // Flip the quad diagonal on strong AO gradients to avoid seams.
            if (ao[0] + ao[2] >= ao[1] + ao[3]) {
              indices.push(vcount, vcount + 1, vcount + 2, vcount, vcount + 2, vcount + 3);
            } else {
              indices.push(vcount + 1, vcount + 2, vcount + 3, vcount + 1, vcount + 3, vcount);
            }
            vcount += 4;
          }
        }
      }
    }

    if (!vcount) return null;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(aos, 1));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }

  buildMesh(ch) {
    if (ch.mesh) {
      this.scene.remove(ch.mesh);
      ch.mesh.geometry.dispose();
      ch.mesh = null;
    }
    const g = this.geometryFor(ch);
    ch.dirty = false;
    if (!g) return;
    const mesh = new THREE.Mesh(g, this.material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = true;
    mesh.userData.chunk = `${ch.cx},${ch.cz}`;
    this.scene.add(mesh);
    ch.mesh = mesh;
  }

  /* ───────────────────────── streaming ───────────────────────── */

  refreshAround(pos, force = false) {
    const ccx = Math.floor(pos.x / CHUNK), ccz = Math.floor(pos.z / CHUNK);
    if (!force && this.currentChunk === `${ccx},${ccz}`) return;
    this.currentChunk = `${ccx},${ccz}`;
    const r = this.radius;

    let added = false;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const ch = this.createChunk(ccx + dx, ccz + dz);
        if (!ch.mesh && !ch.queued) { ch.queued = true; this.queue.push(ch); added = true; }
      }
    }
    // Near chunks first.
    if (added) {
      this.queue.sort((a, b) => {
        const da = Math.max(Math.abs(a.cx - ccx), Math.abs(a.cz - ccz));
        const db = Math.max(Math.abs(b.cx - ccx), Math.abs(b.cz - ccz));
        return da - db;
      });
    }

    // Drop meshes / unedited chunk data far behind.
    for (const [key, ch] of this.chunks) {
      const d = Math.max(Math.abs(ch.cx - ccx), Math.abs(ch.cz - ccz));
      if (d > r + 2) {
        if (ch.mesh) {
          this.scene.remove(ch.mesh);
          ch.mesh.geometry.dispose();
          ch.mesh = null;
          ch.queued = false;
        }
        if (d > r + 5 && !this.editsByChunk.has(key)) this.chunks.delete(key);
      }
    }
    this.queue = this.queue.filter((ch) => this.chunks.get(KEY(ch.cx, ch.cz)) === ch && !ch.mesh);
  }

  update(pos, budget = 3) {
    this.refreshAround(pos);

    // Authored edits get priority so the world feels instant.
    let rebuilt = 0;
    for (const key of this.dirty) {
      const ch = this.chunks.get(key);
      this.dirty.delete(key);
      if (ch && ch.mesh) { this.buildMesh(ch); rebuilt++; }
      if (rebuilt >= 4) break;
    }

    let built = 0;
    while (this.queue.length && built < budget) {
      const ch = this.queue.shift();
      ch.queued = false;
      if (this.chunks.get(KEY(ch.cx, ch.cz)) !== ch || ch.mesh) continue;
      this.buildMesh(ch);
      built++;
    }
  }

  /* ───────────────────────── interaction ───────────────────────── */

  raycast(origin, dir, maxDist = 7) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

    const tDeltaX = stepX ? Math.abs(1 / dir.x) : Infinity;
    const tDeltaY = stepY ? Math.abs(1 / dir.y) : Infinity;
    const tDeltaZ = stepZ ? Math.abs(1 / dir.z) : Infinity;

    let tMaxX = stepX > 0 ? (x + 1 - origin.x) / dir.x : stepX < 0 ? (origin.x - x) / -dir.x : Infinity;
    let tMaxY = stepY > 0 ? (y + 1 - origin.y) / dir.y : stepY < 0 ? (origin.y - y) / -dir.y : Infinity;
    let tMaxZ = stepZ > 0 ? (z + 1 - origin.z) / dir.z : stepZ < 0 ? (origin.z - z) / -dir.z : Infinity;

    if (this.getBlock(x, y, z)) return { x, y, z, nx: 0, ny: 1, nz: 0, dist: 0 };

    let dist = 0;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 128; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; dist = tMaxX; tMaxX += tDeltaX;
        nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; dist = tMaxY; tMaxY += tDeltaY;
        nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; dist = tMaxZ; tMaxZ += tDeltaZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
      if (dist > maxDist) return null;
      if (this.getBlock(x, y, z)) return { x, y, z, nx, ny, nz, dist };
    }
    return null;
  }
}
