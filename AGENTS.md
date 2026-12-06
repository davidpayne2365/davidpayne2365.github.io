# Project notes for pi

- Stack: vanilla ES modules + three.js r169 (vendored in `public/vendor`), custom WebGL2
  shaders, no build step. Mobile-first HTML/CSS HUD.
- How to run: `node server.js 5173`, then open http://localhost:5173.
- Tests: `node test/world.test.js` (world gen, mesher, AO,
  raycasting, edits/save round-trip, player physics, sky weights).
- Conventions: assets live under `public/`, game code under `src/`, UI copy is English,
  keep controls touch-first and every new feature reachable on a phone.
