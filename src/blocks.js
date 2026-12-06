// Block catalogue. Layers point into the photo-texture array built in textures.js.
const BREAK_TIME = 0.6;   // every breakable block takes the same 0.6 seconds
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
  'forest_leaves_03',         // 10 leaves
];

export const TEX = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4,
  SAND: 5, SNOW: 6, PLANKS: 7, BRICK: 8, GRAVEL: 9, LEAVES: 10,
};

// id matches the index in this array (0 = air), so world data can be a Uint8Array.
export const BLOCKS = [
  { id: 0, key: 'air', name: 'Air', solid: false },
  { id: 1, hotbar: true, key: 'grass', name: 'Grass', icon: 'leafy_grass', hardness: BREAK_TIME, layers: [TEX.GRASS_TOP, TEX.GRASS_SIDE, TEX.DIRT], color: '#8aa456' },
  { id: 2, hotbar: true, key: 'dirt', name: 'Dirt', icon: 'dirt', hardness: BREAK_TIME, layers: [TEX.DIRT, TEX.DIRT, TEX.DIRT], color: '#6d563b' },
  { id: 3, hotbar: true, key: 'stone', name: 'Stone', icon: 'rock_01', hardness: BREAK_TIME, layers: [TEX.STONE, TEX.STONE, TEX.STONE], color: '#7d7a6d' },
  { id: 4, hotbar: true, key: 'cobble', name: 'Cobblestone', icon: 'cobblestone_floor_08', hardness: BREAK_TIME, layers: [TEX.COBBLE, TEX.COBBLE, TEX.COBBLE], color: '#8f9086' },
  { id: 5, hotbar: true, key: 'sand', name: 'Sand', icon: 'sand_01', hardness: BREAK_TIME, layers: [TEX.SAND, TEX.SAND, TEX.SAND], color: '#c9b98e' },
  { id: 6, hotbar: true, key: 'snow', name: 'Snow', icon: 'snow_02', hardness: BREAK_TIME, layers: [TEX.SNOW, TEX.SNOW, TEX.SNOW], color: '#e8edf1' },
  { id: 7, hotbar: true, key: 'planks', name: 'Oak Planks', icon: 'wood_planks', hardness: BREAK_TIME, layers: [TEX.PLANKS, TEX.PLANKS, TEX.PLANKS], color: '#8a6237' },
  { id: 8, hotbar: true, key: 'brick', name: 'Bricks', icon: 'brick_4', hardness: BREAK_TIME, layers: [TEX.BRICK, TEX.BRICK, TEX.BRICK], color: '#9a5f48' },
  { id: 9, hotbar: true, key: 'gravel', name: 'Gravel', icon: 'gravel', hardness: BREAK_TIME, layers: [TEX.GRAVEL, TEX.GRAVEL, TEX.GRAVEL], color: '#6b5c47' },
  // Bedrock: world floor, not placeable.
  { id: 10, key: 'bedrock', name: 'Bedrock', icon: 'rock_01', hardness: Infinity, layers: [TEX.STONE, TEX.STONE, TEX.STONE], color: '#5d5b53', breakable: false, solid: true },
  { id: 11, key: 'leaves', hotbar: true, name: 'Leaves', icon: 'forest_leaves_03', hardness: BREAK_TIME, layers: [TEX.LEAVES, TEX.LEAVES, TEX.LEAVES], color: '#4e7a2e', solid: true },
  { id: 12, key: 'water', name: 'Water', icon: 'water', hardness: Infinity, layers: [TEX.LEAVES, TEX.LEAVES, TEX.LEAVES], color: '#2f7f9e', breakable: false, solid: false, water: true },
];

export const LEAVES = 11;
export const WATER = 12;

export const HOTBAR = BLOCKS.filter((b) => b.hotbar);
export const BEDROCK = 10;

// Face order used by the mesher: +X, -X, +Y, -Y, +Z, -Z
export function faceLayer(block, face) {
  if (face === 2) return block.layers[0];
  if (face === 3) return block.layers[2];
  return block.layers[1];
}

export function isSolidId(id) { return id !== 0 && BLOCKS[id]?.solid !== false; }
