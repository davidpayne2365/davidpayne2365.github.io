// Block catalogue. Layers point into the photo-texture array built in textures.js.
export const TEX_SOURCES = [
  'leafy_grass',              // 0  grass top
  null,                       // 1  grass side (composited at load time)
  'dirt',                     // 2
  'rock_01',                  // 3  stone
  'cobblestone_floor_08',     // 4
  'sand_01',                  // 5
  'snow_02',                  // 6
  'wood_planks',              // 7
  'brick_4',                  // 8
  'gravel',                   // 9
];

export const TEX = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4,
  SAND: 5, SNOW: 6, PLANKS: 7, BRICK: 8, GRAVEL: 9,
};

// id matches the index in this array (0 = air), so world data can be a Uint8Array.
export const BLOCKS = [
  { id: 0, key: 'air', name: 'Air', solid: false },
  { id: 1, key: 'grass', name: 'Grass', icon: 'leafy_grass', hardness: 0.32, layers: [TEX.GRASS_TOP, TEX.GRASS_SIDE, TEX.DIRT], color: '#8aa456' },
  { id: 2, key: 'dirt', name: 'Dirt', icon: 'dirt', hardness: 0.3, layers: [TEX.DIRT, TEX.DIRT, TEX.DIRT], color: '#6d563b' },
  { id: 3, key: 'stone', name: 'Stone', icon: 'rock_01', hardness: 0.85, layers: [TEX.STONE, TEX.STONE, TEX.STONE], color: '#7d7a6d' },
  { id: 4, key: 'cobble', name: 'Cobblestone', icon: 'cobblestone_floor_08', hardness: 0.9, layers: [TEX.COBBLE, TEX.COBBLE, TEX.COBBLE], color: '#8f9086' },
  { id: 5, key: 'sand', name: 'Sand', icon: 'sand_01', hardness: 0.28, layers: [TEX.SAND, TEX.SAND, TEX.SAND], color: '#c9b98e' },
  { id: 6, key: 'snow', name: 'Snow', icon: 'snow_02', hardness: 0.22, layers: [TEX.SNOW, TEX.SNOW, TEX.SNOW], color: '#e8edf1' },
  { id: 7, key: 'planks', name: 'Oak Planks', icon: 'wood_planks', hardness: 0.55, layers: [TEX.PLANKS, TEX.PLANKS, TEX.PLANKS], color: '#8a6237' },
  { id: 8, key: 'brick', name: 'Bricks', icon: 'brick_4', hardness: 1.05, layers: [TEX.BRICK, TEX.BRICK, TEX.BRICK], color: '#9a5f48' },
  { id: 9, key: 'gravel', name: 'Gravel', icon: 'gravel', hardness: 0.36, layers: [TEX.GRAVEL, TEX.GRAVEL, TEX.GRAVEL], color: '#6b5c47' },
  // Bedrock: world floor, not placeable.
  { id: 10, key: 'bedrock', name: 'Bedrock', icon: 'rock_01', hardness: Infinity, layers: [TEX.STONE, TEX.STONE, TEX.STONE], color: '#5d5b53', breakable: false },
];

export const HOTBAR = BLOCKS.slice(1, 10);
export const BEDROCK = 10;

// Face order used by the mesher: +X, -X, +Y, -Y, +Z, -Z
export function faceLayer(block, face) {
  if (face === 2) return block.layers[0];
  if (face === 3) return block.layers[2];
  return block.layers[1];
}

export function isSolidId(id) { return id !== 0; }
