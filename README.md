# Skyforge · Flatlands

A mobile-first voxel world: an endless, perfectly flat Minecraft-style flatland where
every block wears an HD photo texture, under a living sky with real HDRIs and weather.

![Skyforge Flatlands](public/textures/leafy_grass.webp)

## Play

```sh
node server.js 5173
# → http://localhost:5173
```

No build step, no npm install. three.js is vendored in `public/vendor`.

## What's in it

- **Endless flat world** — 16×16×64 chunks stream in as you walk, with edits saved to
  `localStorage`. Bedrock floor, stone, dirt, grass, and lots of room to build.
- **9-slot hotbar** — Grass, Dirt, Stone, Cobblestone, Sand, Snow, Oak Planks, Bricks,
  Gravel. Tap a slot (or press 1–9). Mining adds blocks, placing spends them.
- **HD photo blocks** — 256×256 photo textures from the `textures/photo/` library in
  [skyforge-wilds](https://github.com/davidpayne2365/skyforge-wilds), composited into a
  texture array (grass sides are generated with a turf fringe). One draw call per chunk.
- **Living sky** — the procedural day/night sky from Skyforge Wilds (`js/engine/sky.js`):
  a sun, a detailed moon with phases, dense twinkling stars, the Milky Way with coloured
  nebulae, drifting clouds, and lightning. The sun/moon light and horizon fog follow the
  time of day. (The Poly Haven HDRIs remain in `public/sky` as optional assets.)
- **Living weather** — clear, rain, thunderstorm (lightning bolts, screen flash, delayed
  rolling thunder) and snow. Auto-cycles every 45–90 seconds, or pin a weather in the menu.
- **Mobile-first controls** — fixed thumbstick, drag to look, tap to place, hold to mine,
  jump, and a descend button in fly mode. Desktop: WASD + mouse (pointer lock), LMB mine,
  RMB place, Space jump, Shift sprint, F fly, Esc menu.
- **Audio** — wind, rain, digging, placing, and thunder are synthesised with WebAudio.
- **Save / reset** — auto-saves edits, position, hotbar, sky, weather and sound. Reset from
  the menu (double-tap to confirm).

## Structure

| Path | Purpose |
| --- | --- |
| `src/main.js` | Boot, render loop, input, mining/placing, particles, save/load |
| `src/world.js` | Chunk storage, flat generation, face-culled mesher with baked AO, voxel DDA raycast |
| `src/blocks.js` | Block catalogue, face layers, hardness |
| `src/textures.js` | WebP loading, grass-side compositing, `DataArrayTexture` build |
| `src/player.js` | First-person movement, gravity, collision, fly, head bob |
| `src/sky.js` | HDRI loading, day/sunset/night blending, sun/moon light, fog |
| `src/weather.js` | Rain, snow, lightning, auto weather cycle |
| `src/hud.js` | Hotbar, thumbstick, action buttons, menu, toasts |
| `src/audio.js` | WebAudio wind/rain/dig/place/thunder |
| `server.js` | Tiny static server for local preview |
| `test/` | Node tests for world, mesher, player and sky math |

## Credits

- Photo block textures: Poly Haven (CC0), from the `textures/photo/` library in the
  Skyforge Wilds repo.
- Night sky and lighting: ported from `js/engine/sky.js` in Skyforge Wilds.
- Optional sky HDRIs: [Poly Haven](https://polyhaven.com) (CC0).
- Weather and sky behaviour inspired by `js/engine/weather.js` and `js/engine/sky.js`
  in Skyforge Wilds.
- UI fonts: Outfit and Silkscreen (SIL Open Font License), self-hosted in `fonts/`.
- three.js r169 (MIT), vendored in `public/vendor`.
