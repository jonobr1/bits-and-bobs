# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Run all commands from this directory — `website/` is the repo root (`.git` lives here), nested inside `bits-and-bobs/`.

## Development Commands

- `npm run dev` - LESS watcher + esbuild dev server on port 8080 (via concurrently)
- `npm run serve` - esbuild dev server only; serves `public/` and rebuilds JS per request. **No live reload — refresh the browser manually.**
- `npm run less` - Watch/compile `src/main.less` → `public/main.css` (long-running watcher, never exits)
- `npm run build` - Compile LESS and build the minified browser scripts in `public/`, including source maps.
- One-off CSS build (no watcher): `npx lessc src/main.less public/main.css`
- No tests and no lint script. `eslint` is in devDependencies but there is no eslint config. After building, check both `file://` and HTTP. Verify the tokens keep moving after the one-second fade without scrolling. A still image alone can be the fallback.

## Gotchas

- Run `npm run build` and commit `public/index.js`, `renderer.js`, `app.js`, `main.css` and their maps alongside source changes. The dev server serves JavaScript from memory.
- The site uses plain JavaScript without React or JSX.
- `src/` is ESM; `utils/serve.js` and `utils/build.js` are CommonJS (`require`) — package.json has no `"type": "module"`.
- Static images and fonts are referenced by URL from `public/`.
- Codacy analysis config lives in `.codacy/`, with MCP behavior rules in `.github/instructions/codacy.instructions.md`. No local CLI step in the npm scripts.

## Project Architecture

Three.js-based single-page website for Bits & Bobs Co.

### Core Structure
- **Entry point**: `src/index.js` manages the canvas over the static `#app` background and forwards resize and scroll updates.
- **Renderer**: `src/renderer.js` checks WebGL 2 support before loading the standalone scene bundle. It uses a worker with OffscreenCanvas when possible. Opening `public/index.html` directly uses classic scripts on the main thread so file previews animate without a server.
- **Main app**: `src/app.js` — scene setup, post-processing pipeline, animation loop
- **3D components**: `src/token.js` — `TokenGeometry` (a `LatheGeometry` subclass) and the `Token` mesh with a generated gradient texture

### Key Technical Features
- **Post-processing chain**: EffectComposer with RenderPass → FXAA (ShaderPass) → BokehPass → OutputPass
- **Shadows**: PCF shadow mapping with a 512-pixel shadow map on touch devices and 1024 elsewhere.
- **Procedural tokens**: lathe profiles varied by `TokenGeometry.WARP_TYPES` (`BULGE` / `PINCH`)
- **Adaptive rendering**: Reduced motion, data saving and unavailable WebGL use `images/scene.webp`. The animation shares token geometries and disables BokehPass on sustained slow frames.

## File Structure
- `src/` - ES modules (`index.js`, `renderer.js`, `app.js`, `token.js`) plus `main.less`
- `public/` - Static assets (fonts, images, `index.html`, `robots.txt`, `sitemap.xml`) **and committed build output**
- `utils/` - `serve.js` (dev server), `build.js` (production build)

## Dependencies
- Three.js `^0.185`, including `three/addons/*` postprocessing modules
- ESBuild for bundling and the dev server
- LESS + less-watch-compiler for CSS
- Concurrently for parallel script execution
