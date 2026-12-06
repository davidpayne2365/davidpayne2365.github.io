// A permanent display gallery built near each world's spawn. Every shaped
// object is shown on a stone plinth, with linked doors/structures intact.
import { BLOCKS, PALETTE } from './blocks.js';

const CHUNK = 16;
const HEIGHT = 64;
const ID = Object.fromEntries(BLOCKS.map((b) => [b.key, b.id]));
const FLOOR = ID.checkered_pavement_tiles;
const BORDER = ID.marble_tiles;
const PLINTH = ID.stone_wall_05;
const STONE = ID.stone_wall_05;
const LAMP = ID.lamp;

function partsFor(baseId, rot) {
  const base = BLOCKS[baseId];
  const chosen = base.variants ? base.variants[rot] : baseId;
  const def = BLOCKS[chosen];
  return def.stack
    ? def.stack.slice()
    : def.upperVariant
      ? [chosen, def.upperVariant]
      : [chosen];
}

export function buildShowcase({ axis, baseY, cx, cz, spawn, foundation = false }) {
  const blocks = new Map();
  const chunks = new Map();
  const objects = [];

  const put = (x, y, z, id) => {
    if (y < 0 || y >= HEIGHT) return;
    const key = x + ',' + y + ',' + z;
    blocks.set(key, id);
    const chx = Math.floor(x / CHUNK);
    const chz = Math.floor(z / CHUNK);
    const chKey = chx + ',' + chz;
    let edits = chunks.get(chKey);
    if (!edits) { edits = new Map(); chunks.set(chKey, edits); }
    const lx = x - chx * CHUNK;
    const lz = z - chz * CHUNK;
    edits.set(lx + lz * CHUNK + y * CHUNK * CHUNK, id);
  };

  const box = (x0, y0, z0, x1, y1, z1, id) => {
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) put(x, y, z, id);
  };

  const alongX = axis === 'x';
  const x0 = alongX ? cx - 11 : cx - 22;
  const x1 = alongX ? cx + 11 : cx + 22;
  const z0 = alongX ? cz - 22 : cz - 11;
  const z1 = alongX ? cz + 22 : cz + 11;

  // A level floor, with a solid stone foundation when the local terrain is
  // uneven (the valley gallery is built on a raised terrace).
  if (foundation) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      for (let y = 1; y < baseY; y++) put(x, y, z, STONE);
    }
  }
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const border = x === x0 || x === x1 || z === z0 || z === z1;
    put(x, baseY, z, border ? BORDER : FLOOR);
    for (let y = baseY + 1; y <= baseY + 8; y++) put(x, y, z, 0);
  }

  // A short approach path from the spawn point to the gallery.
  if (!alongX) {
    const sx = Math.round(spawn[0]);
    const sz = Math.round(spawn[2]);
    for (let x = sx - 2; x <= sx + 2; x++) {
      for (let z = z1; z <= sz + 1; z++) {
        put(x, baseY, z, BORDER);
        for (let y = baseY + 1; y <= baseY + 8; y++) put(x, y, z, 0);
      }
    }
  } else {
    const sx = Math.round(spawn[0]);
    const sz = Math.round(spawn[2]);
    for (let z = sz - 2; z <= sz + 2; z++) {
      for (let x = x1; x <= sx + 1; x++) {
        put(x, baseY, z, BORDER);
        for (let y = baseY + 1; y <= baseY + 8; y++) put(x, y, z, 0);
      }
    }
  }

  // Four glowing corner posts frame the gallery.
  for (const [px, pz] of [
    [x0 + 2, z0 + 2], [x1 - 2, z0 + 2],
    [x0 + 2, z1 - 2], [x1 - 2, z1 - 2],
  ]) {
    put(px, baseY + 1, pz, STONE);
    put(px, baseY + 2, pz, LAMP);
  }

  const items = PALETTE.filter((b) => b.category === 'Objects');
  const rot = alongX ? 1 : 0;
  const columns = 10;
  for (let i = 0; i < items.length; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const ox = alongX ? cx + 7 - row * 4 : cx - 18 + col * 4;
    const oz = alongX ? cz - 18 + col * 4 : cz + 7 - row * 4;
    box(ox - 1, baseY + 1, oz - 1, ox + 1, baseY + 1, oz + 1, PLINTH);
    const parts = partsFor(items[i].id, rot);
    for (let j = 0; j < parts.length; j++) put(ox, baseY + 2 + j, oz, parts[j]);
    objects.push({ id: items[i].id, x: ox, y: baseY + 2, z: oz, name: items[i].name });
  }

  return { blocks, chunks, objects, x0, x1, z0, z1, baseY, axis };
}

export function applyShowcase(showcase, cx, cz, data) {
  if (!showcase) return;
  const edits = showcase.chunks.get(cx + ',' + cz);
  if (!edits) return;
  for (const [idx, id] of edits) data[idx] = id;
}
