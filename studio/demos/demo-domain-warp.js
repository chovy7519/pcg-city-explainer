/* ==========================================================================
 * Demo Card 09: Domain Warping + Analytic Gradient Slope Buildability
 * Reference: Inigo Quilez — Domain Warping f(p + w·f(p)) / Uber Noise
 * Real-time morphing 3D warped canyon terrain + analytic slope |∇h(p)|
 * buildability classifier + 4-Layer Vertical Explode + Click Slope Probe!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const HALF_SIZE = 10.0;
  const GRID_N = 64;

  function createCard() {
    let state = null;

    function createWarpEvaluator(seed, relief) {
      const n1 = M.createNoise2D(seed + 13);
      const n2 = M.createNoise2D(seed + 97);
      const n3 = M.createNoise2D(seed + 241);

      function evalBaseAndWarp(x, z, warpStrength) {
        const sx = x * 0.14;
        const sz = z * 0.14;
        // First warp octave q = fBm(p)
        const qx = n1.fbm(sx, sz, 3, 2.0, 0.5);
        const qz = n2.fbm(sx + 5.2, sz + 1.3, 3, 2.0, 0.5);
        // Second warp octave r = fBm(p + w*q)
        const wx = sx + warpStrength * qx;
        const wz = sz + warpStrength * qz;
        const rx = n3.fbm(wx + 1.7, wz + 9.2, 3, 2.0, 0.5);
        const rz = n1.fbm(wx + 8.3, wz + 2.8, 3, 2.0, 0.5);

        const hRaw = n2.fbm(sx + warpStrength * rx, sz + warpStrength * rz, 4, 2.05, 0.5);
        const h = (hRaw + 0.35) * 3.1 * relief;
        return { h, qx: rx, qz: rz };
      }

      function evalSlope(x, z, warpStrength) {
        const eps = 0.28;
        const hx1 = evalBaseAndWarp(x + eps, z, warpStrength).h;
        const hx0 = evalBaseAndWarp(x - eps, z, warpStrength).h;
        const hz1 = evalBaseAndWarp(x, z + eps, warpStrength).h;
        const hz0 = evalBaseAndWarp(x, z - eps, warpStrength).h;
        const gx = (hx1 - hx0) / (2 * eps);
        const gz = (hz1 - hz0) / (2 * eps);
        return Math.hypot(gx, gz);
      }

      return { evalBaseAndWarp, evalSlope };
    }

    function precomputeSim(params, seed) {
      const rand = M.mulberry32(seed + 51);
      const evaluator = createWarpEvaluator(seed, params.relief);
      const maxWarp = params.warpStrength;
      const slopeLimit = params.slopeLimit;
      const waterY = -0.15;

      // Sample final warped terrain to find buildable flat-valley settlement spots
      const buildings = [];
      const bHash = new M.SpatialHash2D(0.95);
      let buildableSamples = 0;
      let steepSamples = 0;
      const histBins = new Int32Array(12);

      for (let gx = -HALF_SIZE + 0.9; gx <= HALF_SIZE - 0.9; gx += 0.85) {
        for (let gz = -HALF_SIZE + 0.9; gz <= HALF_SIZE - 0.9; gz += 0.85) {
          const jx = gx + (rand() - 0.5) * 0.36;
          const jz = gz + (rand() - 0.5) * 0.36;
          const ev = evaluator.evalBaseAndWarp(jx, jz, maxWarp);
          const sl = evaluator.evalSlope(jx, jz, maxWarp);
          const bin = Math.min(11, Math.floor((sl / 1.4) * 12));
          histBins[bin]++;
          if (ev.h <= waterY + 0.14) continue;
          if (sl < slopeLimit) {
            buildableSamples++;
            if (!bHash.findNearest(jx, jz, 0.78) && buildings.length < 110) {
              const bw = 0.42 + rand() * 0.30;
              const bd = 0.40 + rand() * 0.28;
              const bh = 0.55 + (1 - sl / Math.max(0.1, slopeLimit)) * (1.5 + rand() * 1.3);
              buildings.push({ x: jx, y: ev.h, z: jz, w: bw, d: bd, h: bh, angle: rand() * Math.PI * 0.5 });
              bHash.insert(jx, jz, true);
            }
          } else {
            steepSamples++;
          }
        }
      }

      return { evaluator, maxWarp, slopeLimit, waterY, buildings, buildableSamples, steepSamples, histBins };
    }

    function buildScene(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const FX = PCGLab.FX;

      // Layer 0: Real-time Morphable Warped Terrain + River Water + Plinth
      const terrainGeo = new THREE.PlaneGeometry(HALF_SIZE * 2, HALF_SIZE * 2, GRID_N, GRID_N);
      terrainGeo.rotateX(-Math.PI / 2);
      const count = terrainGeo.attributes.position.count;
      terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const terrainMesh = new THREE.Mesh(
        terrainGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: isDark ? 0.16 : 0.04 })
      );
      terrainMesh.receiveShadow = true;
      terrainMesh.castShadow = true;
      root.add(terrainMesh);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(HALF_SIZE * 2 + 0.32, 0.92, HALF_SIZE * 2 + 0.32),
        new THREE.MeshStandardMaterial({ color: isDark ? 0x071020 : 0x242830, roughness: 0.62 })
      );
      plinth.position.y = -1.2;
      root.add(plinth);

      const waterTex = FX ? FX.getWaterShimmerTexture() : null;
      const waterMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(HALF_SIZE * 2 - 0.05, HALF_SIZE * 2 - 0.05).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x0ea5e9 : 0x3b82f6,
          emissive: isDark ? 0x0369a1 : 0x000000,
          emissiveIntensity: isDark ? 0.45 : 0,
          bumpMap: waterTex,
          bumpScale: 0.04,
          transparent: true,
          opacity: 0.56,
          roughness: 0.15,
          metalness: 0.5
        })
      );
      waterMesh.position.y = sim.waterY;
      root.add(waterMesh);

      // Layer 1: Floating Analytic Slope Heatmap Layer (|∇h(p)|)
      const slopeGroup = new THREE.Group();
      root.add(slopeGroup);
      const slopeGeo = new THREE.PlaneGeometry(HALF_SIZE * 2, HALF_SIZE * 2, 40, 40);
      slopeGeo.rotateX(-Math.PI / 2);
      const sPos = slopeGeo.attributes.position;
      const sCols = new Float32Array(sPos.count * 3);
      const sc = new THREE.Color();
      for (let i = 0; i < sPos.count; i++) {
        const vx = sPos.getX(i);
        const vz = sPos.getZ(i);
        const ev = sim.evaluator.evalBaseAndWarp(vx, vz, sim.maxWarp);
        const sl = sim.evaluator.evalSlope(vx, vz, sim.maxWarp);
        sPos.setY(i, Math.max(ev.h, sim.waterY) + 0.18);
        if (ev.h <= sim.waterY + 0.06) sc.setHex(0x0284c7);
        else if (sl < sim.slopeLimit) sc.setHex(0x16a34a); // green buildable plain
        else sc.setHex(0xd93829); // red forbidden steep cliff!
        sCols[i * 3] = sc.r;
        sCols[i * 3 + 1] = sc.g;
        sCols[i * 3 + 2] = sc.b;
      }
      slopeGeo.setAttribute('color', new THREE.BufferAttribute(sCols, 3));
      const slopeMesh = new THREE.Mesh(
        slopeGeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.0, side: THREE.DoubleSide, wireframe: true })
      );
      slopeGroup.add(slopeMesh);

      // Layer 2: Domain Warp Displacement Field Arrows
      const warpGroup = new THREE.Group();
      root.add(warpGroup);
      const arrowPts = [];
      for (let gx = -HALF_SIZE + 1.2; gx <= HALF_SIZE - 1.2; gx += 1.9) {
        for (let gz = -HALF_SIZE + 1.2; gz <= HALF_SIZE - 1.2; gz += 1.9) {
          const ev = sim.evaluator.evalBaseAndWarp(gx, gz, sim.maxWarp);
          const y = Math.max(ev.h, sim.waterY) + 0.5;
          arrowPts.push(gx, y, gz, gx + ev.qx * 1.15, y, gz + ev.qz * 1.15);
        }
      }
      const arrowGeo = new THREE.BufferGeometry();
      arrowGeo.setAttribute('position', new THREE.Float32BufferAttribute(arrowPts, 3));
      const arrowMat = new THREE.LineBasicMaterial({
        color: isDark ? 0xfbbf24 : 0xd97706,
        transparent: true,
        opacity: 0.72
      });
      warpGroup.add(new THREE.LineSegments(arrowGeo, arrowMat));

      // Layer 3: Buildable-Zone 3D Settlement
      const bldgGroup = new THREE.Group();
      root.add(bldgGroup);
      const bldgMats = FX ? [0, 1, 2].map((v) => FX.createBuildingMaterial(theme, v)) : [new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })];
      const roofMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x38bdf8 : 0xdbe4ef, roughness: 0.5 });

      const bldgMeshes = sim.buildings.map((b, idx) => {
        const g = new THREE.Group();
        const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
        geo.translate(0, b.h * 0.5, 0);
        const wm = bldgMats[idx % bldgMats.length];
        const m = new THREE.Mesh(geo, [wm, wm, roofMat, wm, wm, wm]);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        g.position.set(b.x, b.y - 0.04, b.z);
        g.rotation.y = b.angle;
        g.scale.set(1, 0.01, 1);
        g.visible = false;
        bldgGroup.add(g);
        return g;
      });

      // Interactive Slope Probe Beacon (appears when user clicks terrain!)
      const probePin = new THREE.Group();
      const pinStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 2.2, 10),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      pinStem.position.y = 1.1;
      const pinHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      pinHead.position.y = 2.25;
      probePin.add(pinStem, pinHead);
      probePin.visible = false;
      root.add(probePin);

      const explodeGuides = FX ? FX.createExplodeGuides(root, HALF_SIZE, HALF_SIZE, 6.8, isDark) : null;

      return {
        root,
        isDark,
        terrainGeo,
        waterTex,
        slopeGroup,
        slopeMesh,
        warpGroup,
        arrowMat,
        bldgGroup,
        bldgMeshes,
        probePin,
        pinHead,
        explodeGuides,
        lastWarpKey: '',
        lastSoundBucket: -1
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis, params } = state;
      const FX = PCGLab.FX;

      // Phase 1 (0..18): Base fBm terrain (warp = 0)
      // Phase 2 (19..64): Live Domain Warping morph (w: 0 -> maxWarp)
      // Phase 3 (65..92): Analytic Gradient Slope Classification |∇h(p)| sweep
      // Phase 4 (93..125): 3D Settlement grows strictly on flat buildable valleys!
      const p1End = 18;
      const p2End = 64;
      const p3End = 92;

      const warpFrac = step <= p1End ? 0 : M.clamp((step - p1End) / (p2End - p1End), 0, 1);
      const slopeFrac = step <= p2End ? 0 : M.clamp((step - p2End) / (p3End - p2End), 0, 1);
      const bldgFrac = step <= p3End ? 0 : M.clamp((step - p3End) / (maxSteps - p3End), 0, 1);

      const curWarp = sim.maxWarp * (FX ? FX.easeInOutCubic(warpFrac) : warpFrac);
      const stateKey = `${curWarp.toFixed(3)}|${slopeFrac.toFixed(2)}`;

      if (vis.lastWarpKey !== stateKey) {
        vis.lastWarpKey = stateKey;
        const pos = vis.terrainGeo.attributes.position;
        const colAttr = vis.terrainGeo.attributes.color;
        const c = new THREE.Color();
        const isDark = vis.isDark;

        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          const ev = sim.evaluator.evalBaseAndWarp(vx, vz, curWarp);
          pos.setY(i, ev.h);

          // Natural elevation tone blended with analytic slope classification during Phase 3+
          const t = M.clamp((ev.h - sim.waterY) / 3.4, 0, 1);
          if (ev.h <= sim.waterY + 0.04) {
            c.setHex(isDark ? 0x08213f : 0xbfd7ea);
          } else if (slopeFrac > 0.02) {
            const sl = sim.evaluator.evalSlope(vx, vz, curWarp);
            const buildable = sl < sim.slopeLimit;
            const targetCol = buildable
              ? new THREE.Color(isDark ? 0x10b981 : 0x86efac)
              : new THREE.Color(isDark ? 0xf97316 : 0xe04f2d);
            const baseCol = isDark
              ? new THREE.Color().setRGB(M.lerp(0.08, 0.22, t), M.lerp(0.14, 0.28, t), M.lerp(0.24, 0.40, t))
              : new THREE.Color().setRGB(M.lerp(0.92, 0.72, t), M.lerp(0.90, 0.68, t), M.lerp(0.84, 0.62, t));
            c.lerpColors(baseCol, targetCol, slopeFrac * (bldgFrac > 0.3 ? 0.55 : 0.78));
          } else {
            if (isDark) c.setRGB(M.lerp(0.08, 0.22, t), M.lerp(0.14, 0.28, t), M.lerp(0.24, 0.40, t));
            else c.setRGB(M.lerp(0.93, 0.73, t), M.lerp(0.90, 0.69, t), M.lerp(0.84, 0.63, t));
          }
          colAttr.setXYZ(i, c.r, c.g, c.b);
        }
        pos.needsUpdate = true;
        colAttr.needsUpdate = true;
        vis.terrainGeo.computeVertexNormals();
      }

      vis.warpGroup.visible = warpFrac > 0.05;
      vis.arrowMat.opacity = warpFrac > 0 ? M.clamp(warpFrac * 0.78, 0.15, 0.78) * (1 - bldgFrac * 0.5) : 0;
      vis.slopeMesh.material.opacity = slopeFrac * 0.28;

      let risen = 0;
      const showBldg = params.showBuildings && bldgFrac > 0;
      vis.bldgMeshes.forEach((bm, idx) => {
        if (!showBldg) {
          bm.visible = false;
          return;
        }
        const st = (idx / Math.max(1, vis.bldgMeshes.length)) * 0.62;
        const lt = M.clamp((bldgFrac - st) / 0.38, 0, 1);
        if (lt <= 0) bm.visible = false;
        else {
          bm.visible = true;
          bm.scale.set(1, Math.max(0.01, FX ? FX.easeOutBack(lt) : lt), 1);
          risen++;
        }
      });

      const sndBucket = Math.floor((step / maxSteps) * 14);
      if (sndBucket > vis.lastSoundBucket && step > p1End) {
        vis.lastSoundBucket = sndBucket;
        if (ctx.audio) ctx.audio.playPluck(0.2 + (step / maxSteps) * 0.7, 0.14);
      }

      state.curWarp = curWarp;
      const totalSamples = Math.max(1, sim.buildableSamples + sim.steepSamples);
      const buildPct = Math.round((sim.buildableSamples / totalSamples) * 100);

      let narration = '';
      if (state.probeMsg) {
        narration = state.probeMsg;
      } else if (step <= p1End) {
        narration = '第 1 步 · 原始多八度 fBm 分形地形——起伏虽自然，但缺少真实河谷与流线山脊';
      } else if (step <= p2End) {
        narration = `第 2 步 · 注入二次【Domain Warping 域扭曲 w=${curWarp.toFixed(2)}】，像流体大理石一样扭出蜿蜒河谷！`;
      } else if (step <= p3End) {
        narration = `第 3 步 · 实时求解地形梯度【|∇h(p)| 坡度导数】：绿色为平缓可建区，赤红为陡坡禁建悬崖！`;
      } else {
        narration = `高潮时刻 · 【${risen} 栋城市建筑】严格落户绿色平地河谷、自动避开所有红色悬崖，点击地形可实测任意点坡度！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '域扭曲 w', value: curWarp.toFixed(2) },
          { label: '可建平地率', value: `${buildPct}%` },
          { label: '落户建筑', value: risen }
        ]
      });
    }

    return {
      id: 'noise-domain-warp',
      module: 'buildings',
      badge: '04 · 程序化连续场',
      title: 'Domain Warping 域扭曲与坡度导数',
      subtitle: '二次域扭曲造自然河谷 · 解析梯度 |∇h| 精准区分平地可建与陡坡禁建',
      formula: 'h(p) = fBm(p + w·fBm(p + w·fBm(p)))   |   |∇h(p)| < θ_build',
      takeaway: '把噪声函数的输出重新塞回自己的输入坐标（域扭曲），就能把呆板山包瞬间扭成地质河谷；再求一次梯度导数 |∇h|，机器立刻知道哪里能建城、哪里是陡坡禁区！',
      viralHook: {
        kicker: '🔥 3A 开放世界地形密码 · Inigo Quilez 经典域扭曲',
        headline: '把噪声套进自己，一秒扭出【绝美大峡谷与宜居河谷】？',
        subline: '揭秘 Domain Warping + 坡度导数选址：让城市自动长在平地上！'
      },
      funFact: '皮克斯前首席渲染科学家 Inigo Quilez 推广的 Domain Warping（域扭曲）是《我的世界》《塞尔达》《幽灵行动》等开放世界地形的核心秘技——只需把 fBm 嵌套两次，就能无中生有造出类似板块挤压的自然峡谷与河流冲积平原！',
      voiceoverScript: '【0-3秒钩子】为什么普通随机数生成的山脉像假塑料，而 3A 游戏里的山谷却像真卫星拍的一样？\n【原理揭秘】秘密只在一句套娃公式：Domain Warping 域扭曲！把噪声的输出重新加回输入坐标里，地形瞬间像流动的大理石一样扭出自然河谷与山脊！\n【视觉高潮】接着让电脑计算每个点的梯度导数：红色陡坡自动设为禁建区，绿色平缓河谷一键长出整片依山傍水的现代城市！\n【互动结尾】点击画面任意一点，现场探针测量当地海拔与可建坡度！',
      viralTags: ['#域扭曲', '#地形生成', '#程序化地形', '#3D科普', '#游戏开发'],
      cameraChoreography: [
        { t: 0.0, pos: [22, 22, 22], target: [0, 0.5, 0] },
        { t: 0.45, pos: [17, 14, 19], target: [0, 0.8, 0] },
        { t: 0.85, pos: [-17, 13.5, 19], target: [0, 1.0, 0] },
        { t: 1.0, pos: [-20, 17.5, 18.5], target: [0, 0.9, 0] }
      ],
      tags: ['Inigo Quilez Domain Warping', 'Uber Noise Analytic Derivative', '✅ 点击地形实测坡度探针'],
      docAnchor: '#alg-buildings',
      maxSteps: 125,
      legend: [
        { color: '#16a34a', label: '平缓可建区 (|∇h|<θ)' },
        { color: '#e04f2d', label: '陡坡禁建崖 (|∇h|≥θ)' },
        { color: '#d97706', label: '域扭曲位移场' },
        { color: '#3b82f6', label: '自然河谷水域' }
      ],
      interactionHint: '💡 互动彩蛋：左键点击 3D 山谷或悬崖任意一点，立即投放【坡度测量探针】实时判定该坐标是否满足城市可建标准！',
      params: [
        { key: 'warpStrength', label: '域扭曲强度 w', min: 0.0, max: 2.2, step: 0.1, value: 1.3 },
        { key: 'slopeLimit', label: '可建坡度上限 θ', min: 0.25, max: 1.0, step: 0.05, value: 0.55 },
        { key: 'relief', label: '山谷起伏高度', min: 0.4, max: 1.6, step: 0.1, value: 1.0 },
        { key: 'showBuildings', label: '平地河谷自动建城', type: 'checkbox', value: true }
      ],

      init(ctx) {
        const sim = precomputeSim(ctx.params, ctx.seed);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim);
        state = { sim, vis, params: Object.assign({}, ctx.params), curWarp: 0, probeMsg: '' };
        syncVisualToStep(0, this.maxSteps, ctx);
      },

      onStep(step, ctx) {
        if (!state) return;
        state.params = Object.assign({}, ctx.params);
        syncVisualToStep(step, this.maxSteps, ctx);
        if (ctx.scene3d && ctx.scene3d.explode > 0.001) {
          this.onExplode(ctx.scene3d.explode, ctx);
        }
      },

      // 4-Layer Explosion: Warped Terrain/River (0) -> Slope Heatmap Wireframe (2.0) -> Warp Vectors (3.8) -> Buildable City (5.8)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.slopeGroup.position.y = e * 2.0;
        if (e > 0.05) v.slopeMesh.material.opacity = Math.max(v.slopeMesh.material.opacity, e * 0.62);
        v.warpGroup.position.y = e * 3.8;
        v.bldgGroup.position.y = e * 5.8;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (state && state.vis && state.vis.waterTex) {
          state.vis.waterTex.offset.x += dt * 0.07;
        }
      },

      onGroundClick(pt, ctx) {
        if (!state || !state.sim) return;
        if (Math.abs(pt.x) > HALF_SIZE - 0.5 || Math.abs(pt.z) > HALF_SIZE - 0.5) return;
        const w = state.curWarp || state.sim.maxWarp;
        const ev = state.sim.evaluator.evalBaseAndWarp(pt.x, pt.z, w);
        const sl = state.sim.evaluator.evalSlope(pt.x, pt.z, w);
        const isWet = ev.h <= state.sim.waterY + 0.06;
        const ok = !isWet && sl < state.sim.slopeLimit;

        state.vis.probePin.visible = true;
        state.vis.probePin.position.set(pt.x, Math.max(ev.h, state.sim.waterY), pt.z);
        state.vis.pinHead.material.color.setHex(isWet ? 0x38bdf8 : ok ? 0x22c55e : 0xef4444);

        const verdict = isWet ? '【水域禁建】' : ok ? '【平缓可建 ✓】' : '【陡坡禁建 ✗】';
        state.probeMsg = `坡度探针读数 · 海拔 h=${ev.h.toFixed(2)}m · 梯度 |∇h|=${sl.toFixed(2)} → ${verdict}`;
        if (ctx.audio) ctx.audio.playSnapChime();
        ctx.refreshCurrentStep();
      },

      drawInset2D(g, w, h, isDark) {
        if (!state || !state.sim) return;
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const bins = state.sim.histBins;
        const maxB = Math.max(1, ...bins);

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('坡度导数分布 |∇h| 直方图', 12, 9);

        const ox = 16;
        const oy = h - 26;
        const cw = w - 32;
        const ch = h - 58;
        const bw = cw / bins.length;
        const threshIdx = (state.sim.slopeLimit / 1.4) * bins.length;

        for (let i = 0; i < bins.length; i++) {
          const bh = (bins[i] / maxB) * ch;
          g.fillStyle = i < threshIdx ? '#16a34a' : '#d93829';
          g.fillRect(ox + i * bw + 1.5, oy - bh, bw - 3, bh);
        }

        // Threshold dashed line
        const tx = ox + M.clamp(threshIdx, 0, bins.length) * bw;
        g.strokeStyle = '#fbbf24';
        g.lineWidth = 2;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(tx, 28);
        g.lineTo(tx, oy);
        g.stroke();
        g.setLineDash([]);

        g.font = '600 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText('平地可建 ← θ_build → 陡坡禁建', 16, h - 19);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
