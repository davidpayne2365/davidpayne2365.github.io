// A flat voxel world: 16×16×64 chunks, lazily generated and meshed, with
// authored face culling, baked vertex ambient occlusion, and precise voxel
// DDA raycasting for placing and mining.
import * as THREE from '../public/vendor/three.module.js';
import { BLOCKS, faceLayer, BEDROCK, WATER } from './blocks.js';
import { emitShape } from './shapes.js';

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
  { n: [0, 0, 1], verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 1 },
  { n: [0, 0, -1], verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], u: 0, v: 1 },
];

export class World {
  constructor(scene, material, radius = 6, generator = null, waterMaterial = null) {
    this.scene = scene;
    this.material = material;
    this.radius = radius;
    this.generator = generator;
    this.waterMaterial = waterMaterial;
    this.waterMaterials = waterMaterial instanceof THREE.Material
      ? { [WATER]: waterMaterial }
      : (waterMaterial || {});
    this.chunks = new Map();       // key -> { cx, cz, data, mesh, queued, dirty }
    this.editsByChunk = new Map(); // key -> Map(localIndex -> blockId)
    this.lightBlocks = new Map();  // "x,y,z" -> { x, y, z, id }
    this.blockLight = new Map();    // "x,y,z" -> 0..15 baked block light
    this.lightDirty = true;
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
    if (this.generator) {
      this.generator.fillChunk(cx, cz, data);
    } else {
      for (let y = 0; y < HEIGHT; y++) {
        const id = defaultId(y);
        if (!id) continue;
        const off = y * CS2;
        data.fill(id, off, off + CS2);
      }
    }
    const edits = this.editsByChunk.get(key);
    if (edits) for (const [idx, id] of edits) data[idx] = id;
    ch = { cx, cz, data, mesh: null, waterMesh: null, waterMeshes: [], built: false, queued: false, dirty: false };
    this.chunks.set(key, ch);
    for (let y = 0; y < HEIGHT; y++) {
      for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
          const id = data[x + z * CHUNK + y * CS2];
          if (BLOCKS[id]?.light) {
            const wx = cx * CHUNK + x, wz = cz * CHUNK + z;
            this.lightBlocks.set(wx + ',' + y + ',' + wz, { x: wx, y, z: wz, id });
            this.lightDirty = true;
          }
        }
      }
    }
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
    return this.generator ? this.generator.blockAt(x, y, z) : defaultId(y);
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= HEIGHT) return false;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const key = KEY(cx, cz);
    let ch = this.chunks.get(key);
    if (!ch) ch = this.createChunk(cx, cz);
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    const idx = lx + lz * CHUNK + y * CS2;
    const oldId = ch.data[idx];
    if (oldId === id) return false;
    ch.data[idx] = id;
    this.updateLightBlock(x, y, z, id);
    if (BLOCKS[oldId]?.light || BLOCKS[id]?.light || this.nearLight(x, y, z)) this.lightDirty = true;
    ch.dirty = true;
    this.dirty.add(key);
    this.blockChanges++;

    let edits = this.editsByChunk.get(key);
    if (!edits) { edits = new Map(); this.editsByChunk.set(key, edits); }
    const base = this.generator ? this.generator.blockAt(x, y, z) : defaultId(y);
    if (id === base) edits.delete(idx); else edits.set(idx, id);
    if (!edits.size) this.editsByChunk.delete(key);

    // Rebuild neighbours when an edit touches a chunk seam.
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK - 1) this.markDirty(cx, cz + 1);
    return true;
  }

  updateLightBlock(x, y, z, id) {
    const key = x + ',' + y + ',' + z;
    if (BLOCKS[id]?.light) this.lightBlocks.set(key, { x, y, z, id });
    else this.lightBlocks.delete(key);
  }

  nearLight(x, y, z) {
    for (const light of this.lightBlocks.values()) {
      if (Math.abs(light.x - x) <= 15 && Math.abs(light.y - y) <= 15 && Math.abs(light.z - z) <= 15) return true;
    }
    return false;
  }

  blockLightAt(x, y, z) {
    return (this.blockLight.get(x + ',' + y + ',' + z) || 0) / 15;
  }

  recomputeBlockLight() {
    const old = this.blockLight;
    const next = new Map();
    const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for (const src of this.lightBlocks.values()) {
      const level = BLOCKS[src.id]?.lightLevel ?? 14;
      if (level <= 0) continue;
      const start = src.x + ',' + src.y + ',' + src.z;
      if ((next.get(start) || 0) >= level) continue;
      next.set(start, level);
      const queue = [[src.x, src.y, src.z, level]];
      while (queue.length) {
        const [x, y, z, l] = queue.pop();
        if (l <= 1) continue;
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (ny < 0 || ny >= HEIGHT) continue;
          if (this.isSolid(nx, ny, nz)) continue;
          const nl = l - 1;
          const key = nx + ',' + ny + ',' + nz;
          if ((next.get(key) || 0) >= nl) continue;
          next.set(key, nl);
          queue.push([nx, ny, nz, nl]);
        }
      }
    }
    const affected = new Set([...old.keys(), ...next.keys()]);
    for (const key of affected) {
      const [x,, z] = key.split(',').map(Number);
      this.markDirty(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
    }
    this.blockLight = next;
    this.lightDirty = false;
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
      const base = this.generator ? this.generator.blockAt(x, y, z) : defaultId(y);
      if (id === base) edits.delete(idx); else edits.set(idx, id);
      const ch = this.chunks.get(key);
      const oldId = ch ? ch.data[idx] : null;
      if (ch) ch.data[idx] = id;
      this.updateLightBlock(x, y, z, id);
      if (oldId !== null && (BLOCKS[oldId]?.light || BLOCKS[id]?.light || this.nearLight(x, y, z))) this.lightDirty = true;
    }
  }

  isSolid(x, y, z) {
    const id = this.getBlock(x, y, z);
    return id !== 0 && BLOCKS[id].solid !== false;
  }

  isWater(x, y, z) { return !!BLOCKS[this.getBlock(x, y, z)]?.water; }

  /* ───────────────────────── meshing ───────────────────────── */

  geometryFor(ch) {
    const { cx, cz, data } = ch;
    const ox = cx * CHUNK, oz = cz * CHUNK;
    const positions = [], normals = [], uvs = [], layers = [], aos = [], glows = [], glowColors = [], blockLights = [], indices = [];
    let vcount = 0;

    // Only full cubes hide neighbouring cube faces. Decorative shapes must
    // leave the surrounding block faces visible.
    const occludes = (x, y, z) => {
      const nid = this.getBlock(x, y, z);
      return nid !== 0 && !BLOCKS[nid]?.water && !BLOCKS[nid].shape;
    };

    for (let y = 0; y < HEIGHT; y++) {
      const yOff = y * CS2;
      for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
          const id = data[x + z * CHUNK + yOff];
          if (!id || BLOCKS[id]?.water) continue;
          const block = BLOCKS[id];
          const wx = ox + x, wz = oz + z;
          const glowColor = block.glowColor || [0.10, 0.60, 1.0];
          if (block.shape) {
            const rot = block.rot || 0;
            const rotPoint = (px, pz) => rot === 1 ? [pz, 1 - px]
              : rot === 2 ? [1 - px, 1 - pz]
              : rot === 3 ? [1 - pz, px]
              : [px, pz];
            const rotNormal = (nx, nz) => rot === 1 ? [nz, -nx]
              : rot === 2 ? [-nx, -nz]
              : rot === 3 ? [-nz, nx]
              : [nx, nz];
            const emitBox = (x0, y0, z0, x1, y1, z1, layer, glowV = 0) => {
              const l = Number.isInteger(layer) ? layer : block.layers[1];
              for (let f = 0; f < 6; f++) {
                const face = FACES[f];
                const [rnx, rnz] = rotNormal(face.n[0], face.n[2]);
                for (let k = 0; k < 4; k++) {
                  const vert = face.verts[k];
                  const lx = x0 + (x1 - x0) * vert[0];
                  const lz = z0 + (z1 - z0) * vert[2];
                  const [rx, rz] = rotPoint(lx, lz);
                  positions.push(wx + rx, y + y0 + (y1 - y0) * vert[1], wz + rz);
                  normals.push(rnx, face.n[1], rnz);
                  uvs.push(face.uv[k][0], face.uv[k][1]);
                  layers.push(l);
                  aos.push(AO_LEVELS[3]);
                  glows.push(glowV);
                  glowColors.push(glowColor[0], glowColor[1], glowColor[2]);
                  blockLights.push(this.blockLightAt(wx, y, wz));
                }
                indices.push(vcount, vcount + 1, vcount + 2, vcount, vcount + 2, vcount + 3);
                vcount += 4;
              }
            };
            emitShape(block, emitBox);
            continue;
          }
          const glow = block.glow || 0;
          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const n = face.n;
            if (occludes(wx + n[0], y + n[1], wz + n[2])) continue;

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
              const s1 = occludes(bx + sx, by + sy, bz + sz);
              const s2 = occludes(bx + tx, by + ty, bz + tz);
              const corner = occludes(bx + sx + tx, by + sy + ty, bz + sz + tz);
              ao[k] = (s1 && s2) ? 0 : 3 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (corner ? 1 : 0));
            }

            for (let k = 0; k < 4; k++) {
              const vert = face.verts[k];
              positions.push(wx + vert[0], y + vert[1], wz + vert[2]);
              normals.push(n[0], n[1], n[2]);
              uvs.push(face.uv[k][0], face.uv[k][1]);
              layers.push(layer);
              aos.push(AO_LEVELS[ao[k]]);
              glows.push(glow);
              glowColors.push(glowColor[0], glowColor[1], glowColor[2]);
              const du = vert[uAxis] * 2 - 1;
              const dv = vert[vAxis] * 2 - 1;
              const ux = uAxis === 0 ? du : 0, uy = uAxis === 1 ? du : 0, uz = uAxis === 2 ? du : 0;
              const vx = vAxis === 0 ? dv : 0, vy = vAxis === 1 ? dv : 0, vz = vAxis === 2 ? dv : 0;
              blockLights.push((
                this.blockLightAt(bx + ux, by + uy, bz + uz)
                + this.blockLightAt(bx + vx, by + vy, bz + vz)
                + this.blockLightAt(bx + ux + vx, by + uy + vy, bz + uz + vz)
                + this.blockLightAt(bx, by, bz)
              ) / 4);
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
    g.setAttribute('glow', new THREE.Float32BufferAttribute(glows, 1));
    g.setAttribute('glowColor', new THREE.Float32BufferAttribute(glowColors, 3));
    g.setAttribute('blockLight', new THREE.Float32BufferAttribute(blockLights, 1));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }

  waterGeometryFor(ch, waterId = null) {
    const { cx, cz, data } = ch;
    const ox = cx * CHUNK, oz = cz * CHUNK;
    const positions = [], normals = [], indices = [];
    let vcount = 0;
    for (let y = 0; y < HEIGHT; y++) {
      const yOff = y * CS2;
      for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
          const cellId = data[x + z * CHUNK + yOff];
          if (!BLOCKS[cellId]?.water) continue;
          if (waterId != null && cellId !== waterId) continue;
          const wx = ox + x, wz = oz + z;
          const above = this.getBlock(wx, y + 1, wz);
          if (above !== 0) continue;
          const yy = y + 1;
          positions.push(wx, yy, wz + 1, wx + 1, yy, wz + 1, wx + 1, yy, wz, wx, yy, wz);
          normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          indices.push(vcount, vcount + 1, vcount + 2, vcount, vcount + 2, vcount + 3);
          vcount += 4;
        }
      }
    }
    if (!vcount) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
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
    if (ch.waterMeshes?.length) {
      for (const mesh of ch.waterMeshes) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    } else if (ch.waterMesh) {
      this.scene.remove(ch.waterMesh);
      ch.waterMesh.geometry.dispose();
    }
    ch.waterMeshes = [];
    ch.waterMesh = null;
    const g = this.geometryFor(ch);
    ch.dirty = false;
    if (g) {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = true;
      mesh.userData.chunk = `${ch.cx},${ch.cz}`;
      this.scene.add(mesh);
      ch.mesh = mesh;
    }
    for (const [id, material] of Object.entries(this.waterMaterials)) {
      if (!material) continue;
      const wg = this.waterGeometryFor(ch, Number(id));
      if (!wg) continue;
      const wm = new THREE.Mesh(wg, material);
      wm.matrixAutoUpdate = false;
      wm.frustumCulled = true;
      wm.renderOrder = 4;
      this.scene.add(wm);
      ch.waterMeshes.push(wm);
      if (!ch.waterMesh) ch.waterMesh = wm;
    }
    ch.built = true;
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
        if (!ch.built && !ch.queued) { ch.queued = true; this.queue.push(ch); added = true; }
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
        }
        if (ch.waterMeshes?.length) {
          for (const mesh of ch.waterMeshes) {
            this.scene.remove(mesh);
            mesh.geometry.dispose();
          }
        }
        ch.waterMeshes = [];
        ch.waterMesh = null;
        ch.built = false;
        ch.queued = false;
        let removedLight = false;
        for (const [lk, light] of this.lightBlocks) {
          if (Math.floor(light.x / CHUNK) === ch.cx && Math.floor(light.z / CHUNK) === ch.cz) {
            this.lightBlocks.delete(lk);
            removedLight = true;
          }
        }
        if (removedLight) this.lightDirty = true;
        if (d > r + 5 && !this.editsByChunk.has(key)) this.chunks.delete(key);
      }
    }
    this.queue = this.queue.filter((ch) => this.chunks.get(KEY(ch.cx, ch.cz)) === ch && !ch.built);
  }

  update(pos, budget = 3) {
    this.refreshAround(pos);

    // Authored edits get priority so the world feels instant.
    let rebuilt = 0;
    for (const key of this.dirty) {
      const ch = this.chunks.get(key);
      this.dirty.delete(key);
      if (ch && ch.built) { this.buildMesh(ch); rebuilt++; }
      if (rebuilt >= 4) break;
    }

    let built = 0;
    while (this.queue.length && built < budget) {
      const ch = this.queue.shift();
      ch.queued = false;
      if (this.chunks.get(KEY(ch.cx, ch.cz)) !== ch || ch.built) continue;
      this.buildMesh(ch);
      built++;
    }
    if (this.lightDirty) this.recomputeBlockLight();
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

    if (this.getBlock(x, y, z) && this.getBlock(x, y, z) !== WATER) return { x, y, z, nx: 0, ny: 1, nz: 0, dist: 0 };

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
      if (this.getBlock(x, y, z) && this.getBlock(x, y, z) !== WATER) return { x, y, z, nx, ny, nz, dist };
    }
    return null;
  }
}
