---
name: pcg-city-explainer
description: >-
  Build interactive, viral-ready 3D procedural city generation (PCG) and urban algorithm science explainers
  as 100% offline browser studios with real-time math/graph/geometry solvers, Tilt-Shift miniature diorama
  photography shaders, 3D vertical exploded architectural layers, live 2D principle insets, procedural Web Audio
  feedback, viral hook + voiceover scripts, and 1-click 60fps mobile-compatible FastStart H.264 MP4 export
  (3:4 Xiaohongshu, 9:16 Douyin, 16:9 Bilibili) featuring a glowing cyan blueprint laser scan-wipe finale.
  Use whenever someone asks to visualize, simulate, explain, or make a viral science video about procedural
  city generation, road networks (L-system, tensor field, A*, WFC, Voronoi), lot subdivision (OBB, straight skeleton),
  building shape grammars (CGA), urban evaluation (Space Syntax, fractal dimension), neural city models, or any
  3D urban/spatial algorithm card.
license: MIT
compatibility: Works in Antigravity, Claude Code, Codex, and OpenCode. 100% offline browser studio (zero build step).
---

# PCG City Explainer

Turn any urban or procedural city generation algorithm (a tensor field road network, Wave Function Collapse city, OBB lot subdivision, CGA skyscraper grammar, Space Syntax vitality analysis, or any of the 29 algorithms in the PCG Urban Atlas) into a **museum-grade 3D interactive explainer card** that runs 100% offline in the browser and exports **60fps mobile-playable FastStart MP4 science videos** in one click.

`SKILL_DIR` is the directory containing this `SKILL.md`. The full offline studio runtime and 5 production flagship demos live inside `SKILL_DIR/studio/`.

---

## The 6 Non-Negotiable Rules

1. **Real Algorithm First — Never Fake an Animation.**
   Every road curve, parcel cut, collapsed tile, skyscraper window, and vitality score MUST come from a deterministic seeded math/geometry/graph solver (`PCGLab.Math.mulberry32(seed)`). Never hardcode fake coordinates or fake HUD numbers. Every readout in the telemetry HUD and 2D inset must read directly from the solver state.
2. **Bright Gallery Studio + Tilt-Shift Miniature Beats Dark Feeds.**
   Default to `studio` (warm gallery paper `#ede8df`, direct warm key sun, soft shadows, procedural PMREM softbox reflections, and 2-pass anti-bleed **Tilt-Shift Miniature Photography** shallow depth-of-field). Avoid pure white `0xffffff` materials on large faces (they clip under ACES Filmic); use warm ivory/slate tones plus **one bold semantic accent** (vermilion `#d93829` or cobalt `#1a56c4`) to mark the active algorithmic work. Keep `golden`, `blueprint`, and `obsidian` as 1-click alternate themes.
3. **Every 3D Card Must Explode Vertically (`onExplode(e)`).**
   A mechanism or urban system becomes unforgettable when the viewer can see every stratum simultaneously. Organize 3D meshes into physically meaningful vertical layers (e.g., `Terrain/Base → Math Field → Minor Network → Major Arterials → Skyscrapers`, or `Podium/Mid/Top + Peeling Glass Curtain Walls`), attach `PCGLab.FX.createExplodeGuides(...)`, and implement `onExplode(e)` using `O(1)` group transforms (zero geometry rebuilds per frame).
4. **Editorial Science Poster Proportions (Readable on a Phone Screen).**
   Default layout is `poster` (学术精装科普海报卡) with bold oversized title, a single scroll-stopping vermilion hook headline pill, large crisp formula strip, generous 3D viewport, large top-right 2D live mathematical inset (`drawInset2D`), keyword-highlighted bottom subtitles (`【关键词】`), full unclipped `核心直觉` takeaway (dynamically measured — never hard-truncated!), and channel watermark.
5. **Interactive "What-If / Break It" Discovery.**
   Whenever possible, give the viewer a live ground-click or parameter toggle that triggers a **computed consequence** (e.g., clicking terrain drops a new radial/grid tensor brush; clicking a Space Syntax red street closes the road and watches commercial vitality & golden traffic streams reroute live; toggling OBB snap threshold exposes sliver-lot disasters).
6. **100% Mobile-Playable 60fps FastStart MP4 Export.**
   Export via WebCodecs `VideoEncoder` (H.264 Main/High Level 4.2 for 60fps / Level 4.0 for 30fps, IPPP `latencyMode: 'realtime'`, BT.709 `colr` box) + `PCGLab.FastStartMP4Muxer` (`ftyp → moov → mdat`, FastStart!) with deterministic fixed-timestep `dt = 1 / fps` and encoder backpressure so exported videos have **zero dropped frames** and play natively on iPhone (iOS), Android, WeChat, Xiaohongshu, Douyin, and Jianying.

---

## Bundled 5 Flagship Archetypes (`studio/demos/`)

Copy the closest flagship when building a new algorithm card:

| Archetype File | Card ID | Domain | Exploded Layers & Signature Visuals |
| :--- | :--- | :--- | :--- |
| `studio/demos/demo-tensor-field.js` | `road-tensor-field` | Continuous Vector Field & RK2 Roads | 5-layer explosion (terrain/river → tensor needles → minor streets → major arteries/bridges → 80+ lit towers), animated shimmering water, 240 flowing traffic light orbs, click-to-place radial/grid brush |
| `studio/demos/demo-wfc-city.js` | `road-wfc` | Discrete Constraint Satisfaction (WFC) | 4-layer + radial modular explosion, levitating entropy-colored quantum cubes, golden collapse beam, AC-3 cyan propagation shockwaves, live 2D Shannon entropy matrix |
| `studio/demos/demo-obb-split.js` | `lot-obb-split` | Recursive Computational Geometry | 3-layer explosion (street curb → subdivided colored lots → Manhattan towers), glowing holographic laser cut blade, vertex-snap magnetic shockwaves, live `p₀^(2ᵏ)` decay curve |
| `studio/demos/demo-cga-building.js` | `bldg-cga-grammar` | Formal Shape Grammar Derivation | 5-tier vertical explosion + **4 glass curtain walls peeling radially outward off the core**, holographic construction scan ring, ghost-city skyline context, live highlighted CGA rule stack |
| `studio/demos/demo-space-syntax.js` | `eval-space-syntax` | Graph Theory & Urban Analytics | 4-layer explosion (plinth → building fabric → dual street graph → 3D vitality light-fins & 220 traffic streams), BFS concentric sonar wave, **click any street to close/reopen live** |

---

## Workflow: Creating a New 3D PCG Algorithm Card

1. **Research & Lock the Math.**
   Identify the real paper/algorithm, core formula, key parameters (`3–6` meaningful sliders/toggles), and `3–5` clear visual phases across `maxSteps` (`100–140` steps). Check `studio/core/registry.js` (`PCGLab.ROADMAP`) to see if the card ID is already cataloged in the 29-card urban PCG atlas.
2. **Design the Viral Story & Exploded Strata.**
   Before writing Three.js code, define:
   - `viralHook`: 1-line curiosity-gap headline (`<= 24` CJK chars) for the vermilion pill;
   - `funFact` + `voiceoverScript` (30s Douyin/Bilibili narration structure: 0–3s hook → core principle → visual climax → interactive CTA) + `viralTags`;
   - Exact vertical explosion strata (`Layer 0 → Layer N`) for `onExplode(e)`;
   - What the live top-right `drawInset2D(g, w, h, isDark)` diagram visualizes (curve, matrix, derivation tree, spectrum, or step geometry).
3. **Implement `studio/demos/demo-<slug>.js`.**
   Register via `PCGLab.registerCard({ ... })` following the complete schema in `references/card-contract.md`. Reuse shared primitives from:
   - `PCGLab.Math`: `mulberry32`, `createNoise2D`, `SpatialHash2D`, `rk2TensorStep`, `computeMinOBB`, `clipPolygonHalfPlane`, `computeSpaceSyntax`, `distPointToSeg`, `smoothstep`, `clamp`, `lerp`.
   - `PCGLab.FX`: `createBuildingMaterial(theme, variant)`, `ShockwaveManager`, `FlowParticleSystem`, `createExplodeGuides`, `getWaterShimmerTexture`, `easeOutBack`, `easeOutCubic`.
   - `PCGLab.Audio`: `playPluck(normPitch, gain)`, `playLaserSlice()`, `playSnapChime()`, `playWavePing(depthNorm)`.
4. **Mount in `studio/index.html`.**
   Append `<script src="./demos/demo-<slug>.js"></script>` before `<script src="./app.js"></script>`.
5. **Verify Like a Critic (Mandatory).**
   - Run `node --check` on every edited `.js` file (0 syntax errors).
   - Launch a local server and verify in a real headless browser:
     - **0 JS errors & 0 WebGL shader errors**;
     - Visual check in `自由宽屏`, `3:4 小红书`, and `9:16 抖音` (zero HUD/inset/legend/watermark collisions; numeric `0` renders cleanly);
     - Trigger **`💥 一键 3D 爆炸分层拆解`** and confirm clean layer separation + corner guides;
     - Switch through `studio` → `golden` → `blueprint` → `obsidian` themes;
     - Test standard MP4 export and confirm valid `ftyp → moov → mdat` FastStart box structure.

---

## Reference Guides (Read as Needed)

- [references/visual-look.md](./references/visual-look.md) — Tilt-Shift miniature lens parameters, anti-bleed blur math, 4 themes, ACES highlight discipline, lighting rig, and procedural skyscraper materials.
- [references/card-contract.md](./references/card-contract.md) — Complete `PCGLab.registerCard()` API, `onStep` / `onFrame` / `onExplode` / `onGroundClick` / `drawInset2D` lifecycle, camera choreography, and viral copy pack schema.
- [references/export-pipeline.md](./references/export-pipeline.md) — WebCodecs H.264 FastStart MP4 architecture, fixed-timestep zero-drop 60fps loop, glowing cyan blueprint laser scan-wipe + auto-explode finale, and iOS/Android playback rules.
