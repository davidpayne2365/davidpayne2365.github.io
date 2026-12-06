// Builds one GPU texture array from the HD photo textures, plus a composited
// grass-side tile. A texture array gives every block face crisp tiling with
// no atlas bleeding and only one material for the whole world.
import * as THREE from '../public/vendor/three.module.js';
import { TEX_SOURCES } from './blocks.js';

const SIZE = 256;
const TEX_DIR = 'public/textures';

export function iconUrl(name) { return `${TEX_DIR}/${name}.webp`; }

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

function makeGrassSide(grass, dirt) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(dirt, 0, 0, SIZE, SIZE);

  // A soft, irregular fringe where the turf turns into soil.
  const fringe = (x) => {
    const n =
      Math.sin(x * 0.083 + 0.4) * 0.5 +
      Math.sin(x * 0.211 + 1.7) * 0.28 +
      Math.sin(x * 0.53 + 0.3) * 0.14;
    const tuft = Math.pow(Math.max(0, Math.sin(x * 0.73 + 2.2)), 7) * 0.035;
    return 0.285 + n * 0.05 + tuft;
  };

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(SIZE, 0);
  for (let x = SIZE; x >= 0; x -= 4) ctx.lineTo(x, SIZE * fringe(x));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(grass, 0, 0, SIZE, SIZE);
  ctx.restore();

  // Slight darkening right at the fringe so the transition reads at a distance.
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = 'rgba(70, 60, 38, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= SIZE; x += 4) ctx.lineTo(x, SIZE * fringe(x) + 1.5);
  ctx.stroke();
  ctx.restore();
  return canvas;
}

export async function buildBlockTextures(renderer, onProgress = () => {}) {
  const total = TEX_SOURCES.filter(Boolean).length;
  let loaded = 0;
  const images = new Array(TEX_SOURCES.length);

  await Promise.all(TEX_SOURCES.map(async (name, i) => {
    if (!name) return;
    images[i] = await loadImage(`${TEX_DIR}/${name}.webp`);
    loaded += 1;
    onProgress(loaded / total);
  }));

  images[1] = makeGrassSide(images[0], images[2]);

  const layerCount = TEX_SOURCES.length;
  const data = new Uint8Array(SIZE * SIZE * 4 * layerCount);
  const colors = new Array(layerCount);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';

  for (let layer = 0; layer < layerCount; layer++) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(images[layer], 0, 0, SIZE, SIZE);
    const src = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const base = layer * SIZE * SIZE * 4;

    // Flip rows so v=0 is the bottom of the picture, matching normal UVs.
    for (let y = 0; y < SIZE; y++) {
      const srcRow = y * SIZE * 4;
      const dstRow = base + (SIZE - 1 - y) * SIZE * 4;
      for (let x = 0; x < SIZE * 4; x++) data[dstRow + x] = src[srcRow + x];
    }

    // Average colour (for break particles).
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < src.length; i += 32) {
      r += src[i]; g += src[i + 1]; b += src[i + 2]; n++;
    }
    colors[layer] = [r / n / 255, g / n / 255, b / n / 255];
  }

  const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, layerCount);
  texture.name = 'photo-blocks';
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;

  return { texture, colors };
}
