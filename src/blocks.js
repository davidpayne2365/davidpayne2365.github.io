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
  'forest_floor',
  'grass_path_3',
  'flower_scattered_dirt',
  'mossy_rock',
  'snow_03',
  'coast_sand_01',
  'red_sand',
  'damp_beach_sand',
  'rock_face_03',
  'cliff_side',
  'stone_wall_05',
  'volcanic_rock_tiles',
  'marble_tiles',
  'mossy_stone_wall',
  'red_sandstone_wall',
  'dark_planks',
  'oak_wood_planks',
  'weathered_planks',
  'bamboo_wall',
  'wood_chips',
  'medieval_red_brick',
  'white_bricks',
  'yellow_brick',
  'castle_brick_02_red',
  'factory_brick',
  'mossy_brick',
  'clay_roof_tiles',
  'roof_slates_02',
  'thatch_roof_angled',
  'blue_metal_plate',
  'metal_plate',
  'rusty_metal_02',
  'terracotta_floor_tiles',
  'checkered_pavement_tiles',
  'white_plaster_02',
  'yellow_plaster',
  'blue_plaster_wall',
  'grey_plaster',
  'coral_ground_02',
  'blue_floor_tiles_01',
];

export const TEX = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4,
  SAND: 5, SNOW: 6, PLANKS: 7, BRICK: 8, GRAVEL: 9, LEAVES: 10,
};

const BLUE_METAL_LAYER = TEX_SOURCES.indexOf('blue_metal_plate');
const CRYSTAL_LAYER = TEX_SOURCES.indexOf('blue_floor_tiles_01');
const DARK_WOOD_LAYER = TEX_SOURCES.indexOf('dark_planks');
const OAK_LAYER = TEX_SOURCES.indexOf('oak_wood_planks');
const WEATHERED_LAYER = TEX_SOURCES.indexOf('weathered_planks');
const WHITE_PLASTER_LAYER = TEX_SOURCES.indexOf('white_plaster_02');
const STONE_BRICK_LAYER = TEX_SOURCES.indexOf('stone_wall_05');
const MOSSY_STONE_LAYER = TEX_SOURCES.indexOf('mossy_stone_wall');
const MARBLE_LAYER = TEX_SOURCES.indexOf('marble_tiles');
const METAL_LAYER = TEX_SOURCES.indexOf('metal_plate');
const RUSTY_LAYER = TEX_SOURCES.indexOf('rusty_metal_02');
const TERRACOTTA_LAYER = TEX_SOURCES.indexOf('terracotta_floor_tiles');
const CHECKERED_LAYER = TEX_SOURCES.indexOf('checkered_pavement_tiles');
const WHITE_BRICK_LAYER = TEX_SOURCES.indexOf('white_bricks');
const YELLOW_LAYER = TEX_SOURCES.indexOf('yellow_brick');
const LEAVES_LAYER = TEX_SOURCES.indexOf('forest_leaves_03');
const CLAY_ROOF_LAYER = TEX_SOURCES.indexOf('clay_roof_tiles');
const SLATE_LAYER = TEX_SOURCES.indexOf('roof_slates_02');
const RED_BRICK_LAYER = TEX_SOURCES.indexOf('medieval_red_brick');
const BLUE_PLASTER_LAYER = TEX_SOURCES.indexOf('blue_plaster_wall');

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
  { id: 12, key: 'water', name: 'Water', icon: 'water', hardness: Infinity, layers: [TEX.LEAVES, TEX.LEAVES, TEX.LEAVES], color: '#2f7f9e', breakable: false, solid: false, water: true, waterTint: [0.08, 0.38, 0.58] },
  { id: 13, key: 'forest_floor', name: 'Forest Floor', icon: 'forest_floor', hardness: BREAK_TIME, layers: [11, 11, 11], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 14, key: 'grass_path_3', name: 'Grass Path', icon: 'grass_path_3', hardness: BREAK_TIME, layers: [12, 12, 12], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 15, key: 'flower_scattered_dirt', name: 'Flower Dirt', icon: 'flower_scattered_dirt', hardness: BREAK_TIME, layers: [13, 13, 13], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 16, key: 'mossy_rock', name: 'Mossy Rock', icon: 'mossy_rock', hardness: BREAK_TIME, layers: [14, 14, 14], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 17, key: 'snow_03', name: 'Packed Snow', icon: 'snow_03', hardness: BREAK_TIME, layers: [15, 15, 15], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 18, key: 'coast_sand_01', name: 'Coast Sand', icon: 'coast_sand_01', hardness: BREAK_TIME, layers: [16, 16, 16], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 19, key: 'red_sand', name: 'Red Sand', icon: 'red_sand', hardness: BREAK_TIME, layers: [17, 17, 17], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 20, key: 'damp_beach_sand', name: 'Beach Sand', icon: 'damp_beach_sand', hardness: BREAK_TIME, layers: [18, 18, 18], color: '#888888', solid: true, palette: true, category: 'Ground' },
  { id: 21, key: 'rock_face_03', name: 'Rugged Rock', icon: 'rock_face_03', hardness: BREAK_TIME, layers: [19, 19, 19], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 22, key: 'cliff_side', name: 'Cliff Rock', icon: 'cliff_side', hardness: BREAK_TIME, layers: [20, 20, 20], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 23, key: 'stone_wall_05', name: 'Stone Bricks', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [21, 21, 21], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 24, key: 'volcanic_rock_tiles', name: 'Volcanic Rock', icon: 'volcanic_rock_tiles', hardness: BREAK_TIME, layers: [22, 22, 22], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 25, key: 'marble_tiles', name: 'Marble Tiles', icon: 'marble_tiles', hardness: BREAK_TIME, layers: [23, 23, 23], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 26, key: 'mossy_stone_wall', name: 'Mossy Stone', icon: 'mossy_stone_wall', hardness: BREAK_TIME, layers: [24, 24, 24], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 27, key: 'red_sandstone_wall', name: 'Red Sandstone', icon: 'red_sandstone_wall', hardness: BREAK_TIME, layers: [25, 25, 25], color: '#888888', solid: true, palette: true, category: 'Stone' },
  { id: 28, key: 'dark_planks', name: 'Dark Planks', icon: 'dark_planks', hardness: BREAK_TIME, layers: [26, 26, 26], color: '#888888', solid: true, palette: true, category: 'Wood' },
  { id: 29, key: 'oak_wood_planks', name: 'Oak Planks', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [27, 27, 27], color: '#888888', solid: true, palette: true, category: 'Wood' },
  { id: 30, key: 'weathered_planks', name: 'Weathered Planks', icon: 'weathered_planks', hardness: BREAK_TIME, layers: [28, 28, 28], color: '#888888', solid: true, palette: true, category: 'Wood' },
  { id: 31, key: 'bamboo_wall', name: 'Bamboo Wall', icon: 'bamboo_wall', hardness: BREAK_TIME, layers: [29, 29, 29], color: '#888888', solid: true, palette: true, category: 'Wood' },
  { id: 32, key: 'wood_chips', name: 'Wood Chips', icon: 'wood_chips', hardness: BREAK_TIME, layers: [30, 30, 30], color: '#888888', solid: true, palette: true, category: 'Wood' },
  { id: 33, key: 'medieval_red_brick', name: 'Medieval Brick', icon: 'medieval_red_brick', hardness: BREAK_TIME, layers: [31, 31, 31], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 34, key: 'white_bricks', name: 'White Bricks', icon: 'white_bricks', hardness: BREAK_TIME, layers: [32, 32, 32], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 35, key: 'yellow_brick', name: 'Yellow Brick', icon: 'yellow_brick', hardness: BREAK_TIME, layers: [33, 33, 33], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 36, key: 'castle_brick_02_red', name: 'Castle Brick', icon: 'castle_brick_02_red', hardness: BREAK_TIME, layers: [34, 34, 34], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 37, key: 'factory_brick', name: 'Factory Brick', icon: 'factory_brick', hardness: BREAK_TIME, layers: [35, 35, 35], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 38, key: 'mossy_brick', name: 'Mossy Brick', icon: 'mossy_brick', hardness: BREAK_TIME, layers: [36, 36, 36], color: '#888888', solid: true, palette: true, category: 'Brick' },
  { id: 39, key: 'clay_roof_tiles', name: 'Clay Roof', icon: 'clay_roof_tiles', hardness: BREAK_TIME, layers: [37, 37, 37], color: '#888888', solid: true, palette: true, category: 'Roof' },
  { id: 40, key: 'roof_slates_02', name: 'Slate Roof', icon: 'roof_slates_02', hardness: BREAK_TIME, layers: [38, 38, 38], color: '#888888', solid: true, palette: true, category: 'Roof' },
  { id: 41, key: 'thatch_roof_angled', name: 'Thatch', icon: 'thatch_roof_angled', hardness: BREAK_TIME, layers: [39, 39, 39], color: '#888888', solid: true, palette: true, category: 'Roof' },
  { id: 42, key: 'blue_metal_plate', name: 'Blue Metal', icon: 'blue_metal_plate', hardness: BREAK_TIME, layers: [40, 40, 40], color: '#888888', solid: true, palette: true, category: 'Metal' },
  { id: 43, key: 'metal_plate', name: 'Metal Plate', icon: 'metal_plate', hardness: BREAK_TIME, layers: [41, 41, 41], color: '#888888', solid: true, palette: true, category: 'Metal' },
  { id: 44, key: 'rusty_metal_02', name: 'Rusty Metal', icon: 'rusty_metal_02', hardness: BREAK_TIME, layers: [42, 42, 42], color: '#888888', solid: true, palette: true, category: 'Metal' },
  { id: 45, key: 'terracotta_floor_tiles', name: 'Terracotta', icon: 'terracotta_floor_tiles', hardness: BREAK_TIME, layers: [43, 43, 43], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 46, key: 'checkered_pavement_tiles', name: 'Checkered Tile', icon: 'checkered_pavement_tiles', hardness: BREAK_TIME, layers: [44, 44, 44], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 47, key: 'white_plaster_02', name: 'White Plaster', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [45, 45, 45], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 48, key: 'yellow_plaster', name: 'Yellow Plaster', icon: 'yellow_plaster', hardness: BREAK_TIME, layers: [46, 46, 46], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 49, key: 'blue_plaster_wall', name: 'Blue Plaster', icon: 'blue_plaster_wall', hardness: BREAK_TIME, layers: [47, 47, 47], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 50, key: 'grey_plaster', name: 'Grey Plaster', icon: 'grey_plaster', hardness: BREAK_TIME, layers: [48, 48, 48], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 51, key: 'coral_ground_02', name: 'Coral Ground', icon: 'coral_ground_02', hardness: BREAK_TIME, layers: [49, 49, 49], color: '#888888', solid: true, palette: true, category: 'Decor' },
  { id: 52, key: 'crystal', name: 'Blue Crystal', icon: 'blue_floor_tiles_01', hardness: BREAK_TIME, layers: [CRYSTAL_LAYER, CRYSTAL_LAYER, CRYSTAL_LAYER], color: '#3fbfff', solid: true, palette: true, category: 'Crystal', glow: 1.1 },
  { id: 53, key: 'lamp', name: 'Glow Lamp', icon: 'blue_metal_plate', hardness: BREAK_TIME, layers: [BLUE_METAL_LAYER, BLUE_METAL_LAYER, BLUE_METAL_LAYER], color: '#8fe8ff', solid: true, palette: true, category: 'Crystal', glow: 2.2, light: true, lightLevel: 14, lightColor: [0.35, 0.65, 1.0], lightRange: 7, lightStrength: 0.75 },

  // Objects: hand-built shapes rather than full cubes.
  { id: 54, key: 'door', name: 'Oak Door', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'doorLower' },
  { id: 55, key: 'door_open', name: 'Open Oak Door', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#8a6237', solid: false, palette: true, category: 'Objects', shape: 'doorOpenLower' },
  { id: 56, key: 'fence', name: 'Oak Fence', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: true, palette: true, category: 'Objects', shape: 'fence' },
  { id: 57, key: 'window', name: 'White Window', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#d9d2c3', solid: true, palette: true, category: 'Objects', shape: 'window' },
  { id: 58, key: 'arch', name: 'Stone Arch', icon: 'mossy_stone_wall', hardness: BREAK_TIME, layers: [MOSSY_STONE_LAYER, MOSSY_STONE_LAYER, MOSSY_STONE_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#797b68', solid: false, palette: true, category: 'Objects', shape: 'archBase' },
  { id: 59, key: 'bench', name: 'Oak Bench', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [OAK_LAYER, OAK_LAYER, OAK_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'bench' },
  { id: 60, key: 'table', name: 'Oak Table', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#745130', solid: true, palette: true, category: 'Objects', shape: 'table' },
  { id: 61, key: 'planter', name: 'Flower Planter', icon: 'terracotta_floor_tiles', hardness: BREAK_TIME, layers: [TERRACOTTA_LAYER, TERRACOTTA_LAYER, TERRACOTTA_LAYER], accentLayer: LEAVES_LAYER, trimLayer: DARK_WOOD_LAYER, flowerLayer: YELLOW_LAYER, color: '#a96f4b', solid: true, palette: true, category: 'Objects', shape: 'planter' },
  { id: 62, key: 'lantern', name: 'Iron Lantern', icon: 'metal_plate', hardness: BREAK_TIME, layers: [METAL_LAYER, METAL_LAYER, METAL_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: METAL_LAYER, glowLayer: CRYSTAL_LAYER, glow: 2.4, color: '#9fc8d2', solid: true, palette: true, category: 'Objects', shape: 'lantern', glowColor: [1.0, 0.52, 0.16], light: true, lightLevel: 13, lightColor: [1.0, 0.55, 0.2], lightRange: 6, lightStrength: 0.7 },
  { id: 63, key: 'crate', name: 'Wooden Crate', icon: 'weathered_planks', hardness: BREAK_TIME, layers: [WEATHERED_LAYER, WEATHERED_LAYER, WEATHERED_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: RUSTY_LAYER, color: '#8c6d45', solid: true, palette: true, category: 'Objects', shape: 'crate' },
  { id: 64, key: 'barrel', name: 'Oak Barrel', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [OAK_LAYER, OAK_LAYER, OAK_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: METAL_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'barrel' },
  { id: 65, key: 'fountain', name: 'Stone Fountain', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [STONE_BRICK_LAYER, STONE_BRICK_LAYER, STONE_BRICK_LAYER], accentLayer: BLUE_METAL_LAYER, trimLayer: WHITE_PLASTER_LAYER, color: '#8e9b92', solid: true, palette: true, category: 'Objects', shape: 'fountain' },
  { id: 66, key: 'column', name: 'Marble Column', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: MARBLE_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#e1ddd0', solid: true, palette: true, category: 'Objects', shape: 'columnBase' },
  { id: 67, key: 'ladder', name: 'Wooden Ladder', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: false, palette: true, category: 'Objects', shape: 'ladder' },
  { id: 68, key: 'rug', name: 'Patterned Rug', icon: 'checkered_pavement_tiles', hardness: BREAK_TIME, layers: [CHECKERED_LAYER, CHECKERED_LAYER, CHECKERED_LAYER], accentLayer: TERRACOTTA_LAYER, trimLayer: WHITE_BRICK_LAYER, color: '#b06a54', solid: false, palette: true, category: 'Objects', shape: 'rug' },
  { id: 69, key: 'campfire', name: 'Campfire', icon: 'rock_01', hardness: BREAK_TIME, layers: [TEX.STONE, TEX.STONE, TEX.STONE], accentLayer: DARK_WOOD_LAYER, trimLayer: TEX.GRAVEL, glowLayer: CRYSTAL_LAYER, glow: 2.6, color: '#d79248', solid: false, palette: true, category: 'Objects', shape: 'campfire', glowColor: [1.0, 0.38, 0.08], light: true, lightLevel: 15, lightColor: [1.0, 0.45, 0.12], lightRange: 7, lightStrength: 0.9 },

  // Upper halves are placed together with their door and are not palette entries.
  { id: 70, key: 'door_upper', name: 'Oak Door', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#8a6237', solid: true, palette: false, category: 'Objects', shape: 'doorUpper', upper: true, lowerId: 54 },
  { id: 71, key: 'door_open_upper', name: 'Open Oak Door', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#8a6237', solid: false, palette: false, category: 'Objects', shape: 'doorOpenUpper', upper: true, lowerId: 55 },

];

// Furniture and doors can face four ways. Rotated variants share the same
// palette entry but carry a rot value used by the shape mesher and by
// placement (which picks the variant nearest the player's facing).
for (const baseId of [54, 55, 70, 71, 59, 60, 62, 67]) {
  const base = BLOCKS[baseId];
  base.variants = [baseId];
  for (let rot = 1; rot < 4; rot++) {
    const variant = {
      ...base,
      id: BLOCKS.length,
      rot,
      palette: false,
      hotbar: false,
      baseId,
      variants: undefined,
    };
    BLOCKS.push(variant);
    base.variants.push(variant.id);
  }
}

// Link each door half to the matching upper/lower half and facing variant.
for (const [lowId, upId] of [[54, 70], [55, 71]]) {
  BLOCKS[lowId].upperId = upId;
  BLOCKS[upId].lowerId = lowId;
  for (let rot = 0; rot < 4; rot++) {
    const low = BLOCKS[BLOCKS[lowId].variants[rot]];
    const up = BLOCKS[BLOCKS[upId].variants[rot]];
    low.upperVariant = up.id;
    up.lowerVariant = low.id;
  }
}

BLOCKS.push(
  // Tall, linked structures. Each base block places every part below; the
  // parts are hidden from the palette and break together with their base.
  { id: 96, key: 'arch_mid', name: 'Stone Arch', icon: 'mossy_stone_wall', hardness: BREAK_TIME, layers: [MOSSY_STONE_LAYER, MOSSY_STONE_LAYER, MOSSY_STONE_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#797b68', solid: false, palette: false, category: 'Objects', shape: 'archMid', stackBase: 58, stackIndex: 1 },
  { id: 97, key: 'arch_top', name: 'Stone Arch', icon: 'mossy_stone_wall', hardness: BREAK_TIME, layers: [MOSSY_STONE_LAYER, MOSSY_STONE_LAYER, MOSSY_STONE_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#797b68', solid: false, palette: false, category: 'Objects', shape: 'archTop', stackBase: 58, stackIndex: 2 },
  { id: 98, key: 'column_mid', name: 'Marble Column', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: MARBLE_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#e1ddd0', solid: true, palette: false, category: 'Objects', shape: 'columnMid', stackBase: 66, stackIndex: 1 },
  { id: 99, key: 'column_top', name: 'Marble Column', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: MARBLE_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#e1ddd0', solid: true, palette: false, category: 'Objects', shape: 'columnTop', stackBase: 66, stackIndex: 2 },
  { id: 100, key: 'tall_window', name: 'Tall Window', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#d9d2c3', solid: true, palette: true, category: 'Objects', shape: 'tallWindowLower' },
  { id: 101, key: 'tall_window_upper', name: 'Tall Window', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#d9d2c3', solid: true, palette: false, category: 'Objects', shape: 'tallWindowUpper', stackBase: 100, stackIndex: 1 },
  { id: 102, key: 'street_lamp', name: 'Street Lamp', icon: 'metal_plate', hardness: BREAK_TIME, layers: [METAL_LAYER, METAL_LAYER, METAL_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: METAL_LAYER, glowLayer: CRYSTAL_LAYER, color: '#9fc8d2', solid: true, palette: true, category: 'Objects', shape: 'lampPostBase' },
  { id: 103, key: 'street_lamp_mid', name: 'Street Lamp', icon: 'metal_plate', hardness: BREAK_TIME, layers: [METAL_LAYER, METAL_LAYER, METAL_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: METAL_LAYER, glowLayer: CRYSTAL_LAYER, color: '#9fc8d2', solid: true, palette: false, category: 'Objects', shape: 'lampPostMid', stackBase: 102, stackIndex: 1 },
  { id: 104, key: 'street_lamp_top', name: 'Street Lamp', icon: 'metal_plate', hardness: BREAK_TIME, layers: [METAL_LAYER, METAL_LAYER, METAL_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: METAL_LAYER, glowLayer: CRYSTAL_LAYER, glow: 2.4, color: '#9fc8d2', solid: true, palette: false, category: 'Objects', shape: 'lampPostTop', stackBase: 102, stackIndex: 2, glowColor: [1.0, 0.65, 0.25], light: true, lightLevel: 14, lightColor: [1.0, 0.65, 0.3], lightRange: 9, lightStrength: 1.0 },
  { id: 105, key: 'bookshelf', name: 'Bookshelf', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: OAK_LAYER, flowerLayer: YELLOW_LAYER, color: '#745130', solid: true, palette: true, category: 'Objects', shape: 'bookshelfLower' },
  { id: 106, key: 'bookshelf_top', name: 'Bookshelf', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: OAK_LAYER, flowerLayer: YELLOW_LAYER, color: '#745130', solid: true, palette: false, category: 'Objects', shape: 'bookshelfUpper', stackBase: 105, stackIndex: 1 },
  { id: 107, key: 'chair', name: 'Oak Chair', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [OAK_LAYER, OAK_LAYER, OAK_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'chair' },
  { id: 108, key: 'stool', name: 'Oak Stool', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [OAK_LAYER, OAK_LAYER, OAK_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'stool' },
  { id: 109, key: 'birdbath', name: 'Birdbath', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [STONE_BRICK_LAYER, STONE_BRICK_LAYER, STONE_BRICK_LAYER], accentLayer: BLUE_METAL_LAYER, trimLayer: WHITE_PLASTER_LAYER, color: '#8e9b92', solid: true, palette: true, category: 'Objects', shape: 'birdbath' },
  { id: 110, key: 'tall_ladder', name: 'Tall Ladder', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: false, palette: true, category: 'Objects', shape: 'ladder' },
  { id: 111, key: 'tall_ladder_upper', name: 'Tall Ladder', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: false, palette: false, category: 'Objects', shape: 'ladder', stackBase: 110, stackIndex: 1 },
  { id: 112, key: 'arched_window', name: 'Arched Window', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#d9d2c3', solid: true, palette: true, category: 'Objects', shape: 'archWindowLower' },
  { id: 113, key: 'arched_window_upper', name: 'Arched Window', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#d9d2c3', solid: true, palette: false, category: 'Objects', shape: 'archWindowUpper', stackBase: 112, stackIndex: 1 },
  { id: 114, key: 'oak_stairs', name: 'Oak Stairs', icon: 'oak_wood_planks', hardness: BREAK_TIME, layers: [OAK_LAYER, OAK_LAYER, OAK_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8a6237', solid: true, palette: true, category: 'Objects', shape: 'stairs' },
  { id: 115, key: 'stone_stairs', name: 'Stone Stairs', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [STONE_BRICK_LAYER, STONE_BRICK_LAYER, STONE_BRICK_LAYER], accentLayer: MOSSY_STONE_LAYER, trimLayer: MARBLE_LAYER, color: '#8e9b92', solid: true, palette: true, category: 'Objects', shape: 'stairs' },
  { id: 116, key: 'roof_ridge', name: 'Roof Ridge', icon: 'clay_roof_tiles', hardness: BREAK_TIME, layers: [CLAY_ROOF_LAYER, CLAY_ROOF_LAYER, CLAY_ROOF_LAYER], accentLayer: SLATE_LAYER, trimLayer: SLATE_LAYER, color: '#a55943', solid: true, palette: true, category: 'Objects', shape: 'roofRidge' },
  { id: 117, key: 'chimney', name: 'Brick Chimney', icon: 'medieval_red_brick', hardness: BREAK_TIME, layers: [RED_BRICK_LAYER, RED_BRICK_LAYER, RED_BRICK_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#9a5f48', solid: true, palette: true, category: 'Objects', shape: 'chimneyBase' },
  { id: 118, key: 'chimney_mid', name: 'Brick Chimney', icon: 'medieval_red_brick', hardness: BREAK_TIME, layers: [RED_BRICK_LAYER, RED_BRICK_LAYER, RED_BRICK_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#9a5f48', solid: true, palette: false, category: 'Objects', shape: 'chimneyMid', stackBase: 117, stackIndex: 1 },
  { id: 119, key: 'chimney_top', name: 'Brick Chimney', icon: 'medieval_red_brick', hardness: BREAK_TIME, layers: [RED_BRICK_LAYER, RED_BRICK_LAYER, RED_BRICK_LAYER], accentLayer: STONE_BRICK_LAYER, trimLayer: STONE_BRICK_LAYER, color: '#9a5f48', solid: true, palette: false, category: 'Objects', shape: 'chimneyTop', stackBase: 117, stackIndex: 2 },
  { id: 120, key: 'awning', name: 'Blue Awning', icon: 'blue_plaster_wall', hardness: BREAK_TIME, layers: [BLUE_PLASTER_LAYER, BLUE_PLASTER_LAYER, BLUE_PLASTER_LAYER], accentLayer: DARK_WOOD_LAYER, trimLayer: WHITE_PLASTER_LAYER, color: '#5c85ad', solid: false, palette: true, category: 'Objects', shape: 'awning' },
  { id: 121, key: 'balcony_rail', name: 'Balcony Railing', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: true, palette: true, category: 'Objects', shape: 'balconyRail' },
  { id: 122, key: 'well', name: 'Stone Well', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [STONE_BRICK_LAYER, STONE_BRICK_LAYER, STONE_BRICK_LAYER], accentLayer: BLUE_METAL_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8e9b92', solid: true, palette: true, category: 'Objects', shape: 'wellBase' },
  { id: 123, key: 'well_top', name: 'Stone Well', icon: 'stone_wall_05', hardness: BREAK_TIME, layers: [STONE_BRICK_LAYER, STONE_BRICK_LAYER, STONE_BRICK_LAYER], accentLayer: BLUE_METAL_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#8e9b92', solid: true, palette: false, category: 'Objects', shape: 'wellTop', stackBase: 122, stackIndex: 1 },
  { id: 124, key: 'bed', name: 'Oak Bed', icon: 'white_plaster_02', hardness: BREAK_TIME, layers: [WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER, WHITE_PLASTER_LAYER], accentLayer: BLUE_PLASTER_LAYER, trimLayer: DARK_WOOD_LAYER, color: '#e1ddd0', solid: true, palette: true, category: 'Objects', shape: 'bed' },
  { id: 125, key: 'counter', name: 'Kitchen Counter', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: MARBLE_LAYER, trimLayer: METAL_LAYER, color: '#745130', solid: true, palette: true, category: 'Objects', shape: 'counter' },
  { id: 126, key: 'wall_shelf', name: 'Wall Shelf', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: false, palette: true, category: 'Objects', shape: 'wallShelf' },
  { id: 127, key: 'trellis', name: 'Garden Trellis', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: OAK_LAYER, color: '#7d5834', solid: false, palette: true, category: 'Objects', shape: 'trellisBase' },
  { id: 128, key: 'trellis_upper', name: 'Garden Trellis', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: OAK_LAYER, color: '#7d5834', solid: false, palette: false, category: 'Objects', shape: 'trellisUpper', stackBase: 127, stackIndex: 1 },
  { id: 129, key: 'fence_gate', name: 'Open Fence Gate', icon: 'dark_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, color: '#7d5834', solid: false, palette: true, category: 'Objects', shape: 'fenceGate' },
  { id: 130, key: 'flower_box', name: 'Flower Box', icon: 'terracotta_floor_tiles', hardness: BREAK_TIME, layers: [TERRACOTTA_LAYER, TERRACOTTA_LAYER, TERRACOTTA_LAYER], accentLayer: LEAVES_LAYER, trimLayer: DARK_WOOD_LAYER, flowerLayer: YELLOW_LAYER, color: '#a96f4b', solid: true, palette: true, category: 'Objects', shape: 'flowerBox' },
);

// Link vertical multi-block structures. Breaking any part removes the whole object.
for (const [baseId, partIds] of [
  [58, [58, 96, 97]],
  [66, [66, 98, 99]],
  [100, [100, 101]],
  [102, [102, 103, 104]],
  [105, [105, 106]],
  [110, [110, 111]],
  [112, [112, 113]],
  [117, [117, 118, 119]],
  [122, [122, 123]],
  [127, [127, 128]],
]) {
  BLOCKS[baseId].stack = partIds;
  for (let i = 1; i < partIds.length; i++) {
    BLOCKS[partIds[i]].stackBase = baseId;
    BLOCKS[partIds[i]].stackIndex = i;
  }
}


// Additional single-block architecture pieces also rotate to face the player.
for (const baseId of [114, 115, 116, 120, 121, 124, 125, 129]) {
  const base = BLOCKS[baseId];
  base.variants = [baseId];
  for (let rot = 1; rot < 4; rot++) {
    const variant = {
      ...base,
      id: BLOCKS.length,
      rot,
      palette: false,
      hotbar: false,
      baseId,
      variants: undefined,
    };
    BLOCKS.push(variant);
    base.variants.push(variant.id);
  }
}


// Three placeable pool waters. Each carries its own tint through the water
// shader, so adjacent water types keep their colour.
BLOCKS.push(
  { id: 155, key: 'water_azure', name: 'Azure Water', icon: 'blue_floor_tiles_01', hardness: BREAK_TIME, layers: [CRYSTAL_LAYER, CRYSTAL_LAYER, CRYSTAL_LAYER], color: '#2d9cdb', solid: false, water: true, waterTint: [0.10, 0.50, 0.92], palette: true, category: 'Water' },
  { id: 156, key: 'water_turquoise', name: 'Turquoise Water', icon: 'blue_floor_tiles_01', hardness: BREAK_TIME, layers: [CRYSTAL_LAYER, CRYSTAL_LAYER, CRYSTAL_LAYER], color: '#22c7b8', solid: false, water: true, waterTint: [0.04, 0.74, 0.70], palette: true, category: 'Water' },
  { id: 157, key: 'water_deep', name: 'Deep Blue Water', icon: 'blue_floor_tiles_01', hardness: BREAK_TIME, layers: [CRYSTAL_LAYER, CRYSTAL_LAYER, CRYSTAL_LAYER], color: '#185c9e', solid: false, water: true, waterTint: [0.03, 0.22, 0.55], palette: true, category: 'Water' },
  { id: 158, key: 'torch', name: 'Torch', icon: 'wood_planks', hardness: BREAK_TIME, layers: [DARK_WOOD_LAYER, DARK_WOOD_LAYER, DARK_WOOD_LAYER], accentLayer: OAK_LAYER, trimLayer: METAL_LAYER, glowLayer: YELLOW_LAYER, glow: 2.6, color: '#ffb45a', solid: false, palette: true, category: 'Objects', shape: 'torch', glowColor: [1.0, 0.42, 0.08], light: true, lightLevel: 14, lightColor: [1.0, 0.55, 0.18], lightRange: 10, lightStrength: 1.25 },
);

export const LEAVES = 11;
export const WATER = 12;

// Extra palette textures become full blocks at IDs 13+.
const baseCategories = {
  grass: 'Ground', dirt: 'Ground', sand: 'Ground', snow: 'Ground', gravel: 'Ground', leaves: 'Ground',
  stone: 'Stone', cobble: 'Stone', planks: 'Wood', brick: 'Brick',
};
for (const b of BLOCKS) {
  if (baseCategories[b.key]) { b.palette = true; b.category = baseCategories[b.key]; }
}

export const HOTBAR = BLOCKS.filter((b) => b.hotbar);
export const PALETTE = BLOCKS.filter((b) => b.palette);
export const BEDROCK = 10;

// Face order used by the mesher: +X, -X, +Y, -Y, +Z, -Z
export function faceLayer(block, face) {
  if (face === 2) return block.layers[0];
  if (face === 3) return block.layers[2];
  return block.layers[1];
}

export function isSolidId(id) { return id !== 0 && BLOCKS[id]?.solid !== false; }
