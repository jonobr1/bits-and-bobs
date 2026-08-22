# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Run all commands from this directory — `website/` is the repo root (`.git` lives here), nested inside `bits-and-bobs/`.

## Development Commands

- `npm run dev` - LESS watcher + esbuild dev server on port 8080 (via concurrently)
- `npm run serve` - esbuild dev server only; serves `public/` and rebuilds JS per request. **No live reload — refresh the browser manually.**
- `npm run less` - Watch/compile `src/main.less` → `public/main.css` (long-running watcher, never exits)
- `npm run build` - Minified bundle → `public/index.js`. **JS only — it does not compile LESS.**
- One-off CSS build (no watcher): `npx lessc src/main.less public/main.css`
- No tests and no lint script. `eslint` is in devDependencies but there is no eslint config. Verify changes by building and loading the page.

## Gotchas

- Build output is committed: `public/index.js(.map)` and `public/main.css(.map)` are tracked in git — run `npm run build` and commit them alongside source changes.
- No React and no JSX anywhere, despite `react` in the package.json keywords and esbuild's `loader: { '.js': 'jsx' }`. `App(domElement)` is a plain function, not a component.
- `src/` is ESM; `utils/serve.js` and `utils/build.js` are CommonJS (`require`) — package.json has no `"type": "module"`.
- `./images/*` and `./fonts/*` are marked `external` in `utils/serve.js` — referenced by URL from `public/`, not bundled.
- Codacy analysis config lives in `.codacy/`, with MCP behavior rules in `.github/instructions/codacy.instructions.md`. No local CLI step in the npm scripts.

## Project Architecture

Three.js-based single-page website for Bits & Bobs Co.

### Core Structure
- **Entry point**: `src/index.js` creates the `#app` div, inserts it before `#seo`, and calls `App(domElement)`
- **Main app**: `src/app.js` — scene setup, post-processing pipeline, animation loop
- **3D components**: `src/token.js` — `TokenGeometry` (a `LatheGeometry` subclass) and the `Token` mesh with a generated gradient texture

### Key Technical Features
- **Post-processing chain**: EffectComposer with RenderPass → FXAA (ShaderPass) → BokehPass → OutputPass
- **PCSS soft shadows**: injected by string-replacing `ShaderChunk.shadowmap_pars_fragment` at module load in `app.js`
- **Procedural tokens**: lathe profiles varied by `TokenGeometry.WARP_TYPES` (`BULGE` / `PINCH`)
- **Adaptive rendering**: `navigator.maxTouchPoints > 0` drops the shadow map to 512 (from 1024); `prefers-reduced-motion` disables the camera animation

## File Structure
- `src/` - ES modules (`index.js`, `app.js`, `token.js`) plus `main.less`
- `public/` - Static assets (fonts, images, `index.html`, `robots.txt`, `sitemap.xml`) **and committed build output**
- `utils/` - `serve.js` (dev server), `build.js` (production build)

## Dependencies
- Three.js `^0.185`, including `three/addons/*` postprocessing modules
- ESBuild for bundling and the dev server
- LESS + less-watch-compiler for CSS
- Concurrently for parallel script execution
