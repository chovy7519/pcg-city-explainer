# Mobile-Compatible 60fps FastStart MP4 Export Pipeline

Why browser-recorded videos often fail on iPhones, WeChat, and Xiaohongshu — and how `studio/core/mp4-muxer.js` + `studio/core/recorder.js` guarantee 100% phone playback and After-Effects-grade smoothness.

---

## 1. Standard FastStart ISO-BMFF MP4 (`studio/core/mp4-muxer.js`)

Browser `MediaRecorder` frequently falls back to `.webm` (unplayable on iOS/WeChat) or emits fragmented fMP4 chunks (`moof/mdat`) with variable frame rate timestamps that stall mobile decoders.

Instead, our primary export engine uses native **WebCodecs `VideoEncoder`** paired with a pure-JS offline **FastStart ISO-BMFF MP4 Muxer**:

- **Codec Profiles**:
  - `60fps` mode: H.264 Main/High **Level 4.2** (`avc1.4d402a` / `avc1.64002a`) at `16 Mbps`
  - `30fps` mode: H.264 Main/High **Level 4.0** (`avc1.4d4028` / `avc1.640028`) at `12 Mbps`
  - `latencyMode: 'realtime'` ensures pure IPPP frame order (zero B-frame PTS/DTS reorder issues on mobile).
- **Box Layout (FastStart)**:
  1. `ftyp`: `isom`, `iso2`, `avc1`, `mp41`
  2. `moov` (strictly BEFORE `mdat` for instant streaming & duration detection): `mvhd`, `trak`, `tkhd`, `mdia`, `mdhd`, `hdlr`, `minf`, `vmhd`, `dinf`, `stbl` (`stsd → avc1 → avcC + colr(BT.709)`, `stts`, `stss`, `stsc`, `stsz`, `stco`)
  3. `mdat`: contiguous AVCC length-prefixed H.264 samples
- **1:1 Native Resolution Locking**: Before encoding, `scene3d.beginExportResolution(vpW, vpH)` locks the WebGL backing buffer AND all post-processing render targets (including Tilt-Shift blur scale!) to exact export pixels (`1080×1440`, `1080×1920`, `1920×1080`) — zero upscaling blur.

---

## 2. Deterministic Fixed-Timestep Loop (Zero Dropped Frames)

During WebCodecs recording:
1. `app.js` checks `recorder.isEncoderBusy()` (hardware encoder queue backpressure > 10 frames) and yields a rAF tick rather than dropping frames.
2. `dt` is locked to exact `1 / targetFps` (`1/60 = 0.016667s`) instead of jittery wall-clock `rawDt`.
3. Even if switching to Blueprint theme rebuilds 3D meshes in 60ms, the encoded video advances by an exact `16.67ms` frame — **100% stutter-free 60fps silkiness**.

---

## 3. One-Click Auto-Export Finale Choreography

Clicking **「🎬 一键演完 → 蓝图激光扫屏环绕导出 MP4」** orchestrates 4 seamless acts:

1. **Act 1 · Full Evolution (`Step 0 → maxSteps`)**: Runs in bright Tilt-Shift Miniature `studio` theme with Director Camera choreography.
2. **Act 2 · Smooth Orbit Ease-In (`1.0s`)**: Camera accelerates along a cubic S-curve from `0 → 0.28 rad/s` (no sudden motion jump).
3. **Act 3 · Glowing Cyan Blueprint Laser Scan-Wipe (`1.25s`)**: `recorder.beginThemeWipe(1.25)` freezes the completed bright poster frame and sweeps a glowing cyan-white laser scanline from left to right (`easeInOutCubic`), revealing the live orbiting `blueprint` scene underneath.
4. **Act 4 · 3D Exploded Layer Showcase & Soft Rest (`6.4s`)**:
   - At `+0.35s`: Smoothly expands `scene3d.setExplodeTarget(1.0)` so all architectural strata hover apart during the calm `0.28 rad/s` orbit.
   - At `-2.2s`: Smoothly reassembles (`explode → 0.0`).
   - Final `1.2s`: S-curve deceleration to a serene stop → flushes encoder → downloads standard FastStart `.mp4` → restores the user's original theme & camera state.

---

## 4. Dynamic Unclipped Poster Footer

In `StudioRecorder._ensureStaticLayer`, both the multi-row color legend and wrapped `核心直觉` takeaway lines are **pre-measured before computing `vpH`**. Every line is drawn cleanly with zero `.slice(0, 2)` truncation, and a dashed editorial divider separates the takeaway from tags and watermark.
