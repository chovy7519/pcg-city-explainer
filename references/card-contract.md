# Card Plugin Contract (`PCGLab.registerCard`)

Every 3D PCG algorithm explainer card is a self-contained IIFE script in `studio/demos/demo-<slug>.js` that registers itself via `PCGLab.registerCard(cardDef)`. Zero bundler or build step required.

---

## 1. Required Metadata & Viral Content Fields

```js
PCGLab.registerCard({
  id: 'my-algorithm-id',          // Unique slug (matches PCGLab.ROADMAP if cataloged)
  module: 'roads',                // 'pipeline' | 'roads' | 'blocks' | 'buildings' | 'neural' | 'eval'
  badge: '02 · 道路网算法',
  title: '算法中文主标题',          // Short, punchy (<= 14 CJK chars)
  subtitle: '一句技术副标题',
  formula: 'Math Formula  |  Key Equation',
  takeaway: '用一句话讲透核心直觉，通俗易懂且科学严谨。',

  // Viral short-video metadata (powers the vermilion hook pill + Script Copy Panel!)
  viralHook: {
    kicker: '🔥 3D 硬核科普 · 专题标签',
    headline: '制造好奇心的 1 句爆款钩子，支持【高亮词】？',
    subline: '副补充说明'
  },
  funFact: '真实论文出处（作者 + 会议/年份）或 3A 游戏 / 真实城市规划案例。',
  voiceoverScript: '【0-3秒钩子】...\n【原理揭秘】...\n【视觉高潮】...\n【互动结尾】...',
  viralTags: ['#程序化生成', '#3D科普', '#算法可视化'],

  tags: ['Author Year', 'Reference System', '✅ Interactive Feature'],
  maxSteps: 120,                  // Typically 100..140 (~6–8s at 18 steps/sec)
  defaultCamera: 'hero',          // 'hero' | 'top' | 'low' | 'iso'
  legend: [
    { color: '#d93829', label: '核心要素 A' },
    { color: '#1a56c4', label: '次级要素 B' }
  ],
  interactionHint: '💡 交互提示：告诉观众怎么点 3D 画面或调参看反转效果。',

  // Smooth multi-keyframe Director Camera track synced to step / maxSteps
  cameraChoreography: [
    { t: 0.0, pos: [24, 24, 24], target: [0, 0.4, 0] },
    { t: 0.5, pos: [15, 13, 19], target: [0, 0.8, 0] },
    { t: 1.0, pos: [-20, 18, 19], target: [0, 0.9, 0] }
  ],

  // Real-time interactive parameters rendered in the right Inspector
  params: [
    { key: 'density', label: '参数名', min: 0.5, max: 2.0, step: 0.1, value: 1.0 },
    { key: 'showOverlay', label: '开关项', type: 'checkbox', value: true, reinitOnChange: false },
    { key: 'mode', label: '模式切换', type: 'select', value: 'a', options: [{ value: 'a', label: '模式 A' }] }
  ],

  // Lifecycle hooks
  init(ctx) {},
  onStep(step, ctx) {},
  onFrame(dt, ctx) {},            // Optional continuous micro-animation
  onExplode(e, ctx) {},           // Required for 3D vertical exploded layers (e in [0, 1])
  onGroundClick(pt, ctx) {},      // Optional interactive raycast click ({ x, z, shiftKey })
  onResetCustom() {},             // Optional reset for user-placed brushes/closures
  drawInset2D(g, w, h, isDark) {} // Live 230x148 mathematical principle diagram
});
```

---

## 2. Context Object (`ctx`) Passed to Hooks

- `ctx.scene3d`: Shared `Scene3D` instance (`stageGroup`, `theme`, `isDarkTheme()`, `clearStage()`, `explode`).
- `ctx.audio`: Shared `SoundEngine` (`playPluck`, `playLaserSlice`, `playSnapChime`, `playWavePing`).
- `ctx.params`: Live map of current parameter values.
- `ctx.seed`: Current integer random seed (always feed to `PCGLab.Math.mulberry32(ctx.seed)`).
- `ctx.setHUD({ step, maxSteps, narration, metrics })`:
  - `narration`: Supports `【关键词】` syntax to auto-highlight core terms in electric gold `#fbbf24` in both live HUD and 1080P exported videos!
  - `metrics`: Array of 3 `{ label, value }` KPI items (always pass real solver numbers; `0` renders cleanly as `0`).
- `ctx.restartAndPlay()` / `ctx.refreshCurrentStep()`.

---

## 3. Guidelines for `onExplode(e, ctx)`

- Organize scene objects into logical `THREE.Group` layers during `init(ctx)` so `onExplode(e)` only updates `.position` / `.scale` / `.opacity` (`O(1)` cost, 60fps silky!).
- Add `PCGLab.FX.createExplodeGuides(root, halfW, halfD, maxH, isDark)` for crisp architectural corner alignment dashed lines.
- Inside `onStep(step, ctx)`, if `ctx.scene3d.explode > 0.001`, call `this.onExplode(ctx.scene3d.explode, ctx)` so scrubbing or theme-switching preserves the exploded pose seamlessly.
- `Scene3D` automatically lifts the camera target smoothly (`explode * 2.6`) as layers rise so tall exploded strata stay centered in frame.
