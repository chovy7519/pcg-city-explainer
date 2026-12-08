# Visual Look & 3D Craft Guide

The visual philosophy of `pcg-city-explainer` combines **architectural diorama miniature photography** (inspired by `factory-skill`) with **exploded mechanical clarity** (inspired by `teardown` and `machine-skill`) and **high-readability Swiss editorial science posters**.

---

## 1. Tilt-Shift Miniature Photography Post-Processing (`studio/core/scene3d.js`)

The 3D pipeline executes 5 crisp WebGL passes (100% custom GLSL shaders on `THREE.WebGLRenderTarget`, zero external CDN dependencies):

1. **MSAA HDR Scene Pass** (`HalfFloatType`, `samples: 4` on WebGL2)
2. **Selective Bright-Pass + 2× Separable 9-Tap Gaussian Bloom** (half-res) — high threshold in daylight (`0.98` in `studio`, `0.88` in `golden`) so sunlit buildings stay sculptural and only emissive accents bloom.
3. **ACES Filmic Tone Mapping + Bloom Composite** → `_rtTone`
4. **Horizontal Anti-Bleed Tilt-Shift Blur (`TILT_H_FRAG`)** → `_rtTiltH`
5. **Vertical Anti-Bleed Tilt-Shift Blur + Photographic Grade (`TILT_V_GRADE_FRAG`)** → Screen

### Anti-Bleed Circle-of-Confusion Formula
```glsl
float coc(vec2 uv) {
  float d = abs(uv.y - uFocusY);
  float k = clamp((d - uBand) / max(0.06, 0.58 - uBand), 0.0, 1.0);
  return pow(k, 1.25) * uAmount;
}
// Gather weighting prevents sharp buildings inside the focus band from bleeding blur outward:
float w = exp(-x * x * 2.2) * clamp(coc(uv) / max(c, 0.001) * 1.5, 0.18, 1.0);
```

- **Default Lens Framing**: Perspective camera `fov = 36°` (slight architectural telephoto), `uFocusY = 0.47`, `uBand = 0.12`, base blur `14px` scaled proportionally by `renderHeight / 1080` so live preview and 1080P MP4 exports match 1:1.

---

## 2. The 4 Curated Visual Themes

| Theme ID | Name | Background | Photographic Grade | Best Use Case |
| :--- | :--- | :--- | :--- | :--- |
| `studio` (Default) | 🏛 精装白模 · 移轴沙盘 | Warm gallery ivory `#ede8df` | Sat `1.20`, Contrast `1.07`, Warm `[1.018, 1.0, 0.972]`, Grain `0.014` | Primary Xiaohongshu / Douyin daylight feed stop-scroll look |
| `golden` | 🌅 暖金微缩 · 落日沙盘 | Warm sand `#e8dfd2` | Sat `1.28`, Contrast `1.11`, Warm `[1.032, 1.0, 0.955]`, Grain `0.017` | Golden-hour architectural model warmth with glowing amber windows |
| `blueprint` | 💠 工程蓝图 · 激光全息 | Deep cobalt `#081326` | Sat `1.12`, Contrast `1.06`, Cool `[0.985, 1.0, 1.025]`, Bloom `0.65` | Auto-record laser scan-wipe finale & exploded structural inspection |
| `obsidian` | 🌌 暗夜流光 · 赛博黑金 | Deep obsidian `#050812` | Sat `1.15`, Contrast `1.08`, Neutral `[1, 1, 1]`, Bloom `0.70` | Cyberpunk night-city aesthetics with bright traffic light-streams |

---

## 3. Material & Composition Rules

- **Never Use Pure White (`0xffffff`) on Large Surfaces**: Under ACES Filmic, pure white clips to flat featureless patches. Use gallery ivory `#ede8df` / `#f4f7fb` and procedural glazed facades (`PCGLab.FX.createBuildingMaterial(theme, variant)`).
- **Grounded Diorama Base**: Every card sits on a dark architectural plinth skirt (`BoxGeometry` beneath `y = 0`) so nothing floats in empty space.
- **One Semantic Accent Per Focus**: Vermilion (`#d93829` / `#ff4d2e`) marks the primary active element (major roads, laser cut blade, commercial hub); cobalt/cyan (`#1a56c4` / `#38bdf8`) marks secondary constraints (minor streets, OBB box, AC-3 ripples); gold (`#fbbf24`) marks highlights and flowing particles.
- **Never Dead-Still**: Keep subtle continuous life in `onFrame(dt)` — shimmering river bump offset, gently gliding traffic light-streams, pulsing beacons, or slow atmospheric dust drift.
