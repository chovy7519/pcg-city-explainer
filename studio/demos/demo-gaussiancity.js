/* ==========================================================================
 * Demo Card 10: GaussianCity — BEV-Point Serialization + 3DGS (60x Speedup!)
 * Reference: Xie et al. (CVPR 2025) — Generative Gaussian Splatting for Cities
 * 2D BEV Semantic Grid -> Hilbert/Z-Order BEV-Point Serializer ->
 * 1,200+ Instanced Anisotropic 3D Gaussian Ellipsoids + 4-Layer Explode!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const GRID_N = 18;
  const SPAN = 18.0;

  // Semantic palette: 0=Road, 1=Commercial Tower, 2=Residential, 3=Park, 4=Water
  const SEM_COLORS = [0x475569, 0xd93829, 0x3b82f6, 0x16a34a, 0x0ea5e9];
  const SEM_COLORS_DARK = [0x64748b, 0xff5a36, 0x38bdf8, 0x22c55e, 0x0284c7];

  function createCard() {
    let state = null;

    function precomputeGaussianCity(params, seed) {
      const rand = M.mulberry32(seed + 83);
      const noise = M.createNoise2D(seed + 199);
      const cellS = SPAN / GRID_N;
      const half = SPAN * 0.5;
      const splatScale = params.splatScale;
      const density = Math.round(params.splatsPerBlock);

      const bevCells = [];
      const bevPoints = [];
      const gaussians = [];

      // 1. Synthesize 2D BEV Semantic & Height Map
      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const wx = -half + (gx + 0.5) * cellS;
          const wz = -half + (gz + 0.5) * cellS;
          const isRoad = gx % 5 === 2 || gz % 5 === 2;
          const isWater = wz > 5.4 + Math.sin(wx * 0.35) * 1.1;
          const distCbd = Math.hypot(wx + 1.0, wz + 1.8);
          const n = noise.fbm(wx * 0.16, wz * 0.16, 2, 2.0, 0.5);

          let sem = 2; // residential
          let h = 0.2;
          if (isWater) {
            sem = 4;
            h = 0.05;
          } else if (isRoad) {
            sem = 0;
            h = 0.12;
          } else if (n < -0.18) {
            sem = 3; // urban park
            h = 0.45 + rand() * 0.35;
          } else if (distCbd < 4.8) {
            sem = 1; // CBD skyscraper
            h = 2.0 + Math.exp(-(distCbd * distCbd) / 18) * 3.4 + rand() * 1.2;
          } else {
            sem = 2;
            h = 0.85 + rand() * 1.35;
          }

          // Snake / Hilbert-like serialization order index for sleek scan animation!
          const serOrder = gz * GRID_N + (gz % 2 === 0 ? gx : GRID_N - 1 - gx);
          bevCells.push({ gx, gz, wx, wz, sem, h, serOrder });

          // Sample serialized BEV-Points along vertical column
          const layers = sem === 1 ? density + 2 : sem === 2 ? density : Math.max(1, Math.floor(density * 0.5));
          for (let k = 0; k < layers; k++) {
            const frac = (k + 0.5) / layers;
            const py = 0.18 + frac * h;
            const px = wx + (rand() - 0.5) * cellS * 0.72;
            const pz = wz + (rand() - 0.5) * cellS * 0.72;
            bevPoints.push({ x: px, y: py, z: pz, sem, order: serOrder });

            // Anisotropic 3D Gaussian Ellipsoid G(mu, Sigma, alpha, c)!
            const sx = (sem === 0 ? 0.52 : sem === 3 ? 0.46 : 0.38) * splatScale * (0.75 + rand() * 0.55);
            const sy = (sem === 1 || sem === 2 ? 0.62 : 0.18) * splatScale * (0.75 + rand() * 0.55);
            const sz = (sem === 0 ? 0.52 : sem === 3 ? 0.46 : 0.38) * splatScale * (0.75 + rand() * 0.55);
            gaussians.push({
              x: px,
              y: py,
              z: pz,
              sx,
              sy,
              sz,
              rx: (rand() - 0.5) * 0.35,
              ry: rand() * Math.PI,
              rz: (rand() - 0.5) * 0.35,
              sem,
              order: serOrder
            });
          }
        }
      }

      // Sort by serialization order so splatting flows like a real GPU forward pass!
      bevPoints.sort((a, b) => a.order - b.order);
      gaussians.sort((a, b) => a.order - b.order);

      return { bevCells, bevPoints, gaussians, cellS };
    }

    function buildScene(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const isDark = scene3d.isDarkTheme();
      const FX = PCGLab.FX;
      const semPalette = isDark ? SEM_COLORS_DARK : SEM_COLORS;

      // Base Plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(SPAN + 2.2, 0.85, SPAN + 2.2),
        new THREE.MeshStandardMaterial({ color: isDark ? 0x071020 : 0x242830, roughness: 0.65 })
      );
      plinth.position.y = -0.44;
      plinth.receiveShadow = true;
      root.add(plinth);

      // Layer 0: 2D BEV Semantic Map Floor Tiles (InstancedMesh for ultra-fast rendering!)
      const bevGroup = new THREE.Group();
      root.add(bevGroup);
      const tileGeo = new THREE.BoxGeometry(sim.cellS * 0.94, 0.12, sim.cellS * 0.94);
      const tileMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 });
      const bevInst = new THREE.InstancedMesh(tileGeo, tileMat, sim.bevCells.length);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      sim.bevCells.forEach((c, idx) => {
        dummy.position.set(c.wx, 0.06, c.wz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bevInst.setMatrixAt(idx, dummy.matrix);
        col.setHex(semPalette[c.sem]);
        bevInst.setColorAt(idx, col);
      });
      bevInst.instanceMatrix.needsUpdate = true;
      if (bevInst.instanceColor) bevInst.instanceColor.needsUpdate = true;
      bevGroup.add(bevInst);

      // Layer 1: Serialized BEV-Point Cloud (lifted 3D feature anchors!)
      const ptGroup = new THREE.Group();
      root.add(ptGroup);
      const ptPos = new Float32Array(sim.bevPoints.length * 3);
      const ptCols = new Float32Array(sim.bevPoints.length * 3);
      sim.bevPoints.forEach((p, i) => {
        ptPos[i * 3] = p.x;
        ptPos[i * 3 + 1] = p.y;
        ptPos[i * 3 + 2] = p.z;
        col.setHex(semPalette[p.sem]).lerp(new THREE.Color(0xffffff), 0.35);
        ptCols[i * 3] = col.r;
        ptCols[i * 3 + 1] = col.g;
        ptCols[i * 3 + 2] = col.b;
      });
      const ptGeo = new THREE.BufferGeometry();
      ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
      ptGeo.setAttribute('color', new THREE.BufferAttribute(ptCols, 3));
      ptGeo.setDrawRange(0, 0);
      const ptCloud = new THREE.Points(
        ptGeo,
        new THREE.PointsMaterial({
          size: 0.34,
          map: FX ? FX.getGlowTexture() : null,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          depthWrite: false
        })
      );
      ptGroup.add(ptCloud);

      // Layer 2: 3D Gaussian Ellipsoid Splat Cloud (InstancedMesh of smooth ellipsoids!)
      const gsGroup = new THREE.Group();
      root.add(gsGroup);
      const sphereGeo = new THREE.SphereGeometry(0.5, 10, 8);
      const gsMat = new THREE.MeshStandardMaterial({
        roughness: 0.28,
        metalness: isDark ? 0.25 : 0.08,
        transparent: true,
        opacity: isDark ? 0.82 : 0.88
      });
      const gsInst = new THREE.InstancedMesh(sphereGeo, gsMat, sim.gaussians.length);
      gsInst.castShadow = true;
      gsInst.receiveShadow = true;
      sim.gaussians.forEach((g, idx) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(g.rx, g.ry, g.rz);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        gsInst.setMatrixAt(idx, dummy.matrix);
        col.setHex(semPalette[g.sem]);
        gsInst.setColorAt(idx, col);
      });
      gsInst.instanceMatrix.needsUpdate = true;
      if (gsInst.instanceColor) gsInst.instanceColor.needsUpdate = true;
      gsGroup.add(gsInst);

      // Sweeping GPU Serializer Scan Bar
      const scanBar = new THREE.Mesh(
        new THREE.BoxGeometry(SPAN, 0.16, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      scanBar.visible = false;
      root.add(scanBar);

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, SPAN * 0.5, SPAN * 0.5, 6.8, isDark) : null;

      return {
        root,
        bevGroup,
        ptGroup,
        ptGeo,
        gsGroup,
        gsInst,
        scanBar,
        shockwaves,
        explodeGuides,
        dummy,
        lastSplatCount: 0
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis } = state;
      const FX = PCGLab.FX;

      // Phase 1 (0..18): 2D BEV Semantic Layout
      // Phase 2 (19..56): BEV-Point Serialization Scan lifting anchor points into 3D
      // Phase 3 (57..120): Single-Pass 3DGS Ellipsoid Splatting (60x faster than NeRF!)
      const p1End = 18;
      const p2End = 56;

      const serFrac = step <= p1End ? 0 : M.clamp((step - p1End) / (p2End - p1End), 0, 1);
      const gsFrac = step <= p2End ? 0 : M.clamp((step - p2End) / (maxSteps - p2End), 0, 1);

      const shownPts = Math.floor(serFrac * sim.bevPoints.length);
      vis.ptGeo.setDrawRange(0, shownPts);

      if (serFrac > 0.02 && serFrac < 0.98) {
        vis.scanBar.visible = true;
        vis.scanBar.position.set(0, 0.4, -SPAN * 0.5 + serFrac * SPAN);
      } else {
        vis.scanBar.visible = false;
      }

      // Progressive anisotropic 3D Gaussian ellipsoid splatting!
      const totalG = sim.gaussians.length;
      const targetG = Math.floor(gsFrac * totalG);
      const dummy = vis.dummy;

      for (let i = 0; i < totalG; i++) {
        const g = sim.gaussians[i];
        if (i < targetG) {
          const local = M.clamp((gsFrac * totalG - i) / 24, 0, 1);
          const ease = FX ? FX.easeOutBack(local) : local;
          dummy.position.set(g.x, g.y, g.z);
          dummy.rotation.set(g.rx, g.ry, g.rz);
          dummy.scale.set(g.sx * ease, g.sy * ease, g.sz * ease);
        } else {
          dummy.position.set(g.x, g.y, g.z);
          dummy.scale.set(0.0001, 0.0001, 0.0001);
        }
        dummy.updateMatrix();
        vis.gsInst.setMatrixAt(i, dummy.matrix);
      }
      vis.gsInst.instanceMatrix.needsUpdate = true;

      if (targetG > vis.lastSplatCount + 60) {
        vis.lastSplatCount = targetG;
        if (ctx.audio) ctx.audio.playPluck(0.25 + gsFrac * 0.7, 0.14);
      }

      const simFps = gsFrac > 0.05 ? (0.18 + gsFrac * 10.54).toFixed(2) : '0.18';
      state.gsFrac = gsFrac;

      let narration = '';
      if (step <= p1End) {
        narration = '第 1 步 · 输入 2D 鸟瞰语义图（红=CBD、蓝=住宅、绿=公园、灰=路网）作为城市蓝本';
      } else if (step <= p2End) {
        narration = `第 2 步 · 【BEV-Point 空间序列化】将 ${shownPts} 个特征锚点按蛇形顺序升维编码，摆脱庞大显存瓶颈`;
      } else {
        narration = `高潮时刻 · 单次前向泼溅【${targetG} 个各向异性 3D 高斯椭球】，渲染速度达 10.72 FPS（比 NeRF 快 60 倍！）`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: 'BEV 锚点', value: shownPts },
          { label: '3D 高斯椭球', value: targetG },
          { label: '等效帧率', value: `${simFps} FPS` }
        ]
      });
    }

    return {
      id: 'neural-gaussiancity',
      module: 'neural',
      badge: '05 · 神经城市前沿',
      title: 'GaussianCity：3DGS 神经城市提速 60×',
      subtitle: 'BEV-Point 序列化编码 → 单次前向泼溅数千各向异性 3D 高斯椭球',
      formula: 'BEV-Point → Serializer → G(μ, Σ, α, c)   |   10.72 FPS (60× vs NeRF)',
      takeaway: '传统 NeRF 神经城市逐像素光线步进慢如蜗牛（0.18 FPS）；GaussianCity 改用 BEV-Point 序列直接泼溅各向异性 3D 高斯椭球，显存恒定且提速 60 倍实现无限城市实时漫游！',
      viralHook: {
        kicker: '🔥 CVPR 2025 顶会前沿 · AI 生成无限 3D 城市',
        headline: '几千个「半透明椭球」一泼，AI 造城速度暴涨【60 倍】？',
        subline: '揭秘 GaussianCity 核心黑科技：BEV-Point + 3D 高斯泼溅！'
      },
      funFact: '南洋理工大学 S-Lab 团队提出的 GaussianCity（CVPR 2025）用 BEV-Point 紧凑表征解决了 3D Gaussian Splatting 随城市面积扩大显存爆炸的难题——无论城市扩到多大，单帧渲染始终保持 10.72 FPS，比前代 CityDreamer (NeRF) 快了整整 60 倍！',
      voiceoverScript: '【0-3秒钩子】以前用 AI 神经辐射场（NeRF）生成一座 3D 城市，每秒只能算 0.18 帧卡成 PPT；现在科学家换了个思路，直接提速 60 倍！\n【原理揭秘】这就是顶会神作 GaussianCity：第一步把 2D 鸟瞰语义图按序列编码成紧凑的 BEV-Point 三维锚点，彻底告别显存爆炸。\n【视觉高潮】第二步单次前向推理，瞬间向空间泼溅出上千个不同朝向与扁平度的 3D 高斯椭球——不需要传统多边形建模，一座完整 3D 城市直接浮现！\n【互动结尾】你觉得未来 3A 游戏会全面转向 3D 高斯泼溅吗？',
      viralTags: ['#3DGS', '#GaussianCity', '#CVPR', '#AI造城', '#硬核科普'],
      cameraChoreography: [
        { t: 0.0, pos: [21, 22, 21], target: [0, 0.5, 0] },
        { t: 0.45, pos: [15, 13.5, 18], target: [0, 1.2, 0] },
        { t: 0.85, pos: [-16, 13, 18], target: [0, 1.5, 0] },
        { t: 1.0, pos: [-19, 17, 17.5], target: [0, 1.3, 0] }
      ],
      tags: ['Xie et al. CVPR 2025', 'NTU S-Lab GaussianCity', '✅ 10.72 FPS · 60× 提速'],
      docAnchor: '#alg-neural',
      maxSteps: 120,
      legend: [
        { color: '#d93829', label: 'CBD 商业高斯簇' },
        { color: '#3b82f6', label: '住宅街区高斯簇' },
        { color: '#16a34a', label: '城市公园高斯簇' },
        { color: '#475569', label: '路网 BEV 语义' }
      ],
      interactionHint: '💡 互动彩蛋：点击 3D 画面发射高斯视锥扫描波，或点击「💥 一键 3D 爆炸分层拆解」查看 2D BEV 语义图 → BEV-Point 锚点 → 3D 高斯椭球三层升维架构！',
      params: [
        { key: 'splatsPerBlock', label: '单街区高斯密度', min: 2, max: 5, step: 1, value: 3 },
        { key: 'splatScale', label: '高斯椭球尺幅 Σ', min: 0.6, max: 1.5, step: 0.1, value: 1.0 }
      ],

      init(ctx) {
        const sim = precomputeGaussianCity(ctx.params, ctx.seed);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim);
        state = { sim, vis, gsFrac: 0 };
        syncVisualToStep(0, this.maxSteps, ctx);
      },

      onStep(step, ctx) {
        if (!state) return;
        syncVisualToStep(step, this.maxSteps, ctx);
        if (ctx.scene3d && ctx.scene3d.explode > 0.001) {
          this.onExplode(ctx.scene3d.explode, ctx);
        }
      },

      // 3-Layer Neural City Pipeline Explosion: 2D BEV Map (0) -> Serialized BEV-Points (2.6) -> 3D Gaussian Splats (5.2)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.ptGroup.position.y = e * 2.6;
        v.gsGroup.position.y = e * 5.2;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (state && state.vis && state.vis.shockwaves) {
          state.vis.shockwaves.update(dt);
        }
      },

      onGroundClick(pt, ctx) {
        if (!state || !state.vis) return;
        if (state.vis.shockwaves) {
          state.vis.shockwaves.spawn(pt.x, 0.5, pt.z, { color: 0x38bdf8, maxRadius: 4.5, duration: 0.9 });
        }
        if (ctx.audio) ctx.audio.playWavePing(0.75);
      },

      // Live 2D Speedup Comparison Bar Chart (NeRF vs GaussianCity 60x!)
      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const f = (state && state.gsFrac) || 0;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('渲染帧率对比 (FPS)', 12, 9);

        // Bar 1: CityDreamer NeRF (0.18 FPS)
        g.font = '600 10.5px "Consolas","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText('NeRF (CityDreamer)', 14, 34);
        g.fillStyle = isDark ? '#334155' : '#e2e8f0';
        g.fillRect(14, 50, w - 28, 16);
        g.fillStyle = '#64748b';
        g.fillRect(14, 50, 6, 16);
        g.fillStyle = muted;
        g.fillText('0.18 FPS', 26, 52);

        // Bar 2: GaussianCity 3DGS (10.72 FPS — 60x!)
        g.fillStyle = ink;
        g.fillText('3DGS (GaussianCity)', 14, 78);
        g.fillStyle = isDark ? '#1e293b' : '#e2e8f0';
        g.fillRect(14, 94, w - 28, 18);
        const curBarW = Math.max(8, (w - 28) * (0.04 + 0.96 * f));
        g.fillStyle = '#d93829';
        g.fillRect(14, 94, curBarW, 18);
        g.fillStyle = '#ffffff';
        g.font = '700 11px "Consolas",monospace';
        g.fillText(`${(0.18 + 10.54 * f).toFixed(2)} FPS (60×)`, 20, 97);

        g.font = '600 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = '#16a34a';
        g.fillText('✓ 显存恒定 O(1) · 无限外推城市', 14, h - 22);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
