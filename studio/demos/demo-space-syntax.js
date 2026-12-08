/* ==========================================================================
 * Demo Card 04 (Graph Evaluation Benchmark): Space Syntax Integration & Choice
 * Reference: Bill Hillier — Space is the Machine (1996) / depthmapX
 * Real All-Pairs Brandes BFS + 3D vitality fins + Click-to-Close Street!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  // Classic Space Syntax spectrum: Deep Indigo (quiet) -> Cyan -> Emerald -> Amber -> Vermilion (hub)
  function vitalityColor(t) {
    const v = M.clamp(t, 0, 1);
    const c = new THREE.Color();
    if (v < 0.25) {
      c.lerpColors(new THREE.Color(0x1e3a8a), new THREE.Color(0x0284c7), v / 0.25);
    } else if (v < 0.52) {
      c.lerpColors(new THREE.Color(0x0284c7), new THREE.Color(0x10b981), (v - 0.25) / 0.27);
    } else if (v < 0.78) {
      c.lerpColors(new THREE.Color(0x10b981), new THREE.Color(0xf59e0b), (v - 0.52) / 0.26);
    } else {
      c.lerpColors(new THREE.Color(0xf59e0b), new THREE.Color(0xd93829), (v - 0.78) / 0.22);
    }
    return c;
  }

  function createCard() {
    let state = null;

    function generateStreetGraph(seed, diagEnabled, closedSet) {
      const rand = M.mulberry32(seed + 31);
      const cols = 6;
      const rows = 6;
      const spacing = 3.2;
      const offsetX = -((cols - 1) * spacing) * 0.5;
      const offsetZ = -((rows - 1) * spacing) * 0.5;

      const nodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
          const jitter = isEdge ? 0.25 : 0.62;
          nodes.push({
            x: offsetX + c * spacing + (rand() - 0.5) * jitter,
            z: offsetZ + r * spacing + (rand() - 0.5) * jitter
          });
        }
      }

      const id = (r, c) => r * cols + c;
      const edges = [];
      const addEdge = (u, v, kind) => {
        const edgeIdx = edges.length;
        edges.push({
          id: edgeIdx,
          u,
          v,
          kind,
          closed: closedSet ? closedSet.has(edgeIdx) : false
        });
      };

      // Horizontal & vertical streets with realistic missing alleys (creating quiet cul-de-sacs)
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (c + 1 < cols) {
            const keep = r === 2 || r === 3 || rand() > 0.16;
            if (keep) addEdge(id(r, c), id(r, c + 1), 'grid');
          }
          if (r + 1 < rows) {
            const keep = c === 2 || c === 3 || rand() > 0.16;
            if (keep) addEdge(id(r, c), id(r + 1, c), 'grid');
          }
        }
      }

      // Optional grand diagonal boulevard cutting across downtown (dramatically boosts integration!)
      if (diagEnabled) {
        addEdge(id(1, 1), id(2, 2), 'diagonal');
        addEdge(id(2, 2), id(3, 3), 'diagonal');
        addEdge(id(3, 3), id(4, 4), 'diagonal');
      }

      const syntax = M.computeSpaceSyntax(nodes.length, edges);

      // Find most integrated active segment to serve as BFS wave epicenter
      let epicenter = 0;
      let bestScore = -1;
      syntax.results.forEach((r, idx) => {
        if (r.active && r.integration > bestScore) {
          bestScore = r.integration;
          epicenter = idx;
        }
      });

      // Context low white-model building blocks inside grid cells
      const blocks = [];
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const p0 = nodes[id(r, c)];
          const p1 = nodes[id(r, c + 1)];
          const p2 = nodes[id(r + 1, c + 1)];
          const p3 = nodes[id(r + 1, c)];
          const cx = (p0.x + p1.x + p2.x + p3.x) * 0.25;
          const cz = (p0.z + p1.z + p2.z + p3.z) * 0.25;
          const distCenter = Math.hypot(cx, cz);
          blocks.push({
            x: cx,
            z: cz,
            w: 1.5 + rand() * 0.55,
            d: 1.5 + rand() * 0.55,
            h: 0.45 + Math.exp(-(distCenter * distCenter) / 48) * 1.45 + rand() * 0.35
          });
        }
      }

      return { nodes, edges, syntax, epicenter, blocks };
    }

    function buildScene(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;

      // Studio ground plinth + subtle grid
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(22.4, 0.8, 22.4),
        new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x060a14 : isDark ? 0x0b162a : isGolden ? 0x2d2621 : 0xe9eef6,
          roughness: 0.72,
          metalness: isDark ? 0.25 : 0.05
        })
      );
      plinth.position.y = -0.4;
      plinth.receiveShadow = true;
      root.add(plinth);

      // Organized 3D layers for clean vertical architectural explosion!
      const blockGroup = new THREE.Group();
      const roadGroup = new THREE.Group();
      const finGroup = new THREE.Group();
      root.add(blockGroup, roadGroup, finGroup);

      // Context illuminated urban blocks (give architectural depth while keeping vitality fins heroic)
      const ctxMats = FX
        ? [0, 1].map((v) => {
            const m = FX.createBuildingMaterial(theme, v);
            m.transparent = true;
            m.opacity = isDark ? 0.78 : 0.88;
            return m;
          })
        : [new THREE.MeshStandardMaterial({ color: isDark ? 0x1e293b : 0xf8fafc, roughness: 0.72 })];

      const blockMeshes = sim.blocks.map((b, idx) => {
        const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
        geo.translate(0, b.h * 0.5, 0);
        const m = new THREE.Mesh(geo, ctxMats[idx % ctxMats.length]);
        m.position.set(b.x, 0.02, b.z);
        m.receiveShadow = true;
        m.castShadow = true;
        blockGroup.add(m);
        return m;
      });

      // Street segments + glowing 3D extruded vitality energy-fins
      const segObjects = sim.edges.map((e) => {
        const a = sim.nodes[e.u];
        const b = sim.nodes[e.v];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const ang = Math.atan2(dz, dx);
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;

        const roadMat = new THREE.MeshStandardMaterial({
          color: 0x64748b,
          roughness: 0.32,
          metalness: 0.22
        });
        const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.44), roadMat);
        roadDeck.position.set(mx, 0.09, mz);
        roadDeck.rotation.y = -ang;
        roadDeck.castShadow = true;
        roadGroup.add(roadDeck);

        // Glowing 3D Vitality Energy Fin rising along street centerline
        const finGeo = new THREE.BoxGeometry(Math.max(0.2, len - 0.26), 1.0, 0.15);
        finGeo.translate(0, 0.5, 0);
        const finMat = new THREE.MeshStandardMaterial({
          color: 0xff4d2e,
          emissive: 0xff4d2e,
          emissiveIntensity: isObsidian ? 1.25 : isDark ? 0.95 : 0.36,
          transparent: true,
          opacity: isDark ? 0.86 : 0.78,
          roughness: 0.22
        });
        const fin = new THREE.Mesh(finGeo, finMat);
        fin.position.set(mx, 0.16, mz);
        fin.rotation.y = -ang;
        fin.scale.set(1, 0.001, 1);
        fin.visible = false;
        finGroup.add(fin);

        // Closed street glowing red holographic barrier crystal
        const barrier = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.38, 0),
          new THREE.MeshStandardMaterial({ color: 0xff2e2e, emissive: 0xff1e1e, emissiveIntensity: 1.5 })
        );
        barrier.position.set(mx, 0.75, mz);
        barrier.visible = e.closed;
        roadGroup.add(barrier);

        return { edge: e, roadDeck, roadMat, fin, finMat, barrier, mx, mz };
      });

      // Junction nodes
      const jMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x94a3b8 : 0x334155,
        emissive: isDark ? 0x0c4a6e : 0x000000,
        emissiveIntensity: isDark ? 0.4 : 0,
        roughness: 0.45
      });
      sim.nodes.forEach((n) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.19, 14), jMat);
        cyl.position.set(n.x, 0.095, n.z);
        roadGroup.add(cyl);
      });

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const trafficFlow = FX ? new FX.FlowParticleSystem(root, 240, { speed: 0.75, size: isDark ? 0.64 : 0.48, additive: isDark }) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, 9.6, 9.6, 6.2, isDark) : null;

      return {
        root,
        isDark,
        isObsidian,
        blockGroup,
        roadGroup,
        finGroup,
        blockMeshes,
        segObjects,
        shockwaves,
        trafficFlow,
        explodeGuides,
        lastWaveDepth: -1,
        flowKey: ''
      };
    }

    function rebuildTrafficStreams(sim, vis, mode) {
      if (!vis.trafficFlow) return;
      const paths = [];
      sim.edges.forEach((e, idx) => {
        const res = sim.syntax.results[idx];
        if (!res || !res.active) return;
        const score = mode === 'choice' ? res.normChoice : res.normInt;
        if (score < 0.18) return;
        const a = sim.nodes[e.u];
        const b = sim.nodes[e.v];
        const col = vitalityColor(score).lerp(new THREE.Color(0xffffff), 0.35);
        paths.push({
          pts: [
            { x: a.x, y: 0.28 + score * 0.45, z: a.z },
            { x: b.x, y: 0.28 + score * 0.45, z: b.z }
          ],
          weight: Math.pow(score, 2.2) * 4 + 0.15,
          color: col
        });
      });
      vis.trafficFlow.setPaths(paths, 220);
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis, params } = state;
      const mode = params.metricMode; // 'integration' | 'choice'
      const finScaleMax = params.finHeight;
      const dists = sim.syntax.depthMatrix[sim.epicenter] || [];
      let maxDepthVal = 1;
      for (let i = 0; i < dists.length; i++) {
        if (dists[i] > maxDepthVal) maxDepthVal = dists[i];
      }

      // Phase 1 (0..18): Graph & Context appear
      // Phase 2 (19..60): Animated BFS Topological Step-Depth Wave from Epicenter
      // Phase 3 (61..100): Full Space Syntax Heatmap + 3D Vitality Light-Fins Rise
      const p1End = 18;
      const p2End = 60;

      const blockScale = M.clamp(step / p1End, 0.01, 1);
      vis.blockMeshes.forEach((bm) => {
        bm.scale.set(1, blockScale, 1);
      });

      const currentWaveDepth = step <= p1End
        ? -1
        : Math.floor(((step - p1End) / (p2End - p1End)) * (maxDepthVal + 1));

      const heatFrac = step <= p2End ? 0 : M.clamp((step - p2End) / (maxSteps - p2End), 0, 1);

      let activeCount = 0;
      let sumInt = 0;
      let maxHubScore = 0;

      vis.segObjects.forEach((so, idx) => {
        const res = sim.syntax.results[idx];
        so.barrier.visible = !res.active;

        if (!res.active) {
          so.roadMat.color.setHex(vis.isDark ? 0x1e293b : 0x94a3b8);
          so.roadMat.emissive.setHex(0x000000);
          so.fin.visible = false;
          return;
        }

        activeCount++;
        sumInt += res.integration;
        const score = mode === 'choice' ? res.normChoice : res.normInt;
        if (score > maxHubScore) maxHubScore = score;

        if (step <= p1End) {
          so.roadMat.color.setHex(vis.isDark ? 0x475569 : 0x64748b);
          so.roadMat.emissive.setHex(0x000000);
          so.fin.visible = false;
        } else if (step <= p2End) {
          const d = dists[idx];
          if (d >= 0 && d <= currentWaveDepth) {
            const waveCol = vitalityColor(1 - d / Math.max(1, maxDepthVal));
            so.roadMat.color.copy(waveCol);
            const isFront = d === currentWaveDepth;
            so.roadMat.emissive.copy(waveCol);
            so.roadMat.emissiveIntensity = isFront ? 0.65 : 0.15;
            so.fin.visible = isFront;
            if (isFront) {
              so.finMat.color.copy(waveCol);
              so.finMat.emissive.copy(waveCol);
              so.fin.scale.set(1, 0.75, 1);
            }
          } else {
            so.roadMat.color.setHex(vis.isDark ? 0x334155 : 0x94a3b8);
            so.roadMat.emissive.setHex(0x000000);
            so.fin.visible = false;
          }
        } else {
          const col = vitalityColor(score);
          so.roadMat.color.copy(col);
          so.roadMat.emissive.copy(col);
          so.roadMat.emissiveIntensity = vis.isDark ? 0.32 : 0.12;

          const ease = 1 - Math.pow(1 - heatFrac, 3);
          const targetH = Math.max(0.08, Math.pow(score, 1.35) * finScaleMax * ease);
          so.fin.visible = score > 0.15 && targetH > 0.09;
          so.finMat.color.copy(col);
          so.finMat.emissive.copy(col);
          so.fin.scale.set(1, targetH, 1);
        }
      });

      const meanInt = activeCount > 0 ? sumInt / activeCount : 0;
      // Emit glowing BFS sonar shockwave + sound each time wave depth steps outward!
      if (step > p1End && step <= p2End && currentWaveDepth > vis.lastWaveDepth && currentWaveDepth >= 0) {
        vis.lastWaveDepth = currentWaveDepth;
        const epiSeg = vis.segObjects[sim.epicenter];
        if (epiSeg && vis.shockwaves) {
          vis.shockwaves.spawn(epiSeg.mx, 0.35, epiSeg.mz, {
            color: vitalityColor(1 - currentWaveDepth / Math.max(1, maxDepthVal)).getHex(),
            maxRadius: 2.2 + currentWaveDepth * 2.1,
            duration: 1.0
          });
        }
        if (ctx.audio) ctx.audio.playWavePing(1 - currentWaveDepth / Math.max(1, maxDepthVal));
      }

      // Activate & sync glowing urban traffic streams in Phase 3 (and live on road closure!)
      const closedCount = sim.edges.length - activeCount;
      const desiredFlowKey = step > p2End ? `${mode}:${closedCount}:${Array.from(state.closedSet).join(',')}` : '';
      if (desiredFlowKey !== vis.flowKey) {
        vis.flowKey = desiredFlowKey;
        if (desiredFlowKey) {
          rebuildTrafficStreams(sim, vis, mode);
        } else if (vis.trafficFlow) {
          vis.trafficFlow.setPaths([], 0);
        }
      }

      const modeName = mode === 'choice' ? '穿行选择度 (Choice)' : '全局集成度 (Integration)';

      let narration = '';
      if (step <= p1End) {
        narration = '第 1 步 · 把整座城市抽象成【对偶拓扑图】：每条街是一个节点，路口连通即连边';
      } else if (step <= p2End) {
        narration = `第 2 步 · 从商业心脏发射【拓扑步深雷达波】（当前转弯步深 Depth = ${Math.max(0, currentWaveDepth)}）`;
      } else {
        narration = `高潮时刻 · 亮起全城【${modeName}光墙与车流】（红=日进斗金 / 蓝=冷清死胡同），点击红街可秒封路！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '活跃街道', value: `${activeCount}/${sim.edges.length}` },
          { label: '平均集成度', value: meanInt.toFixed(2) },
          { label: '封路断口', value: closedCount }
        ]
      });
    }

    return {
      id: 'eval-space-syntax',
      module: 'eval',
      badge: '06 · 城市评估算法',
      title: 'Space Syntax 空间句法商业热力',
      subtitle: '全源最短路量化街道商业活力 · 点击封路全城热力与车流瞬间重算',
      formula: 'Integration(i) ∝ (k - 1) / Σ d(i, j)   |   Choice = Σ σₛₜ(i) / σₛₜ',
      takeaway: '为什么有的街天生旺铺云集、有的街天然冷清？Bill Hillier 证明「构型先于功能」——算每条街到全城的拓扑步深，机器就能提前预测商业活力中心。',
      viralHook: {
        kicker: '🔥 城市经济学揭秘 · UCL 空间句法实验室同源',
        headline: '隔了 50 米，为什么一条街【日进斗金】一条街【倒闭】？',
        subline: '用全源最短路算透城市财富密码：封掉一条街，看全城车流瞬间改道！'
      },
      funFact: '伦敦特拉法加广场改造、北京胡同保护与星巴克/便利店选址，背后都用到了伦敦大学学院 Bill Hillier 创立的空间句法（Space Syntax）。它证明：哪怕没有路牌，仅靠街道网络的「拓扑转弯步数」，就能预测 60%~80% 的真实人流量分布！',
      voiceoverScript: '【0-3秒钩子】你有没有想过，为什么隔了不到 50 米的两条街，一条旺铺一铺难求，另一条开啥倒闭啥？\n【原理揭秘】伦敦大学学院的「空间句法」算法揭开了真相——决定人流量的不是装修，而是道路拓扑！\n【视觉高潮】算法从市中心发射全源最短路雷达波：转弯最少、必经次数最多的街道，升起耀眼的赤红光墙，金色车流疯狂涌入！更神奇的是，只要修路封掉中间一条红街，全城商业心脏瞬间转移！\n【互动结尾】你家楼下的旺铺也在「红街」上吗？',
      viralTags: ['#城市规划', '#商业选址', '#空间句法', '#3D数据可视化', '#涨知识'],
      cameraChoreography: [
        { t: 0.0, pos: [20, 23, 20], target: [0, 0.3, 0] },
        { t: 0.45, pos: [14, 15.5, 19], target: [0, 0.8, 0] },
        { t: 0.82, pos: [-16, 12.5, 18.5], target: [0, 1.2, 0] },
        { t: 1.0, pos: [-19, 16.5, 17.5], target: [0, 1.0, 0] }
      ],
      tags: ['Bill Hillier 1996', 'UCL depthmapX 同源算法', '✅ 点击 3D 街道可实时封路/打通'],
      docAnchor: '#alg-eval',
      maxSteps: 100,
      legend: [
        { color: '#ff4d2e', label: '日进斗金商业核' },
        { color: '#f59e0b', label: '活跃主干街' },
        { color: '#10b981', label: '常规生活街' },
        { color: '#1e3a8a', label: '静谧死胡同' }
      ],
      interactionHint: '💡 核心互动：左键点击 3D 路网中的任意一条红色主街即可「一键封路」（再点恢复），看整城商业光墙与金色车流瞬间重算改道！',
      params: [
        {
          key: 'metricMode',
          label: '空间句法评估指标',
          type: 'select',
          value: 'integration',
          reinitOnChange: false,
          options: [
            { value: 'integration', label: '集成度 Integration（全局可达性）' },
            { value: 'choice', label: '选择度 Choice（必经穿行流量）' }
          ]
        },
        { key: 'finHeight', label: '3D 活力光墙高度', min: 1.0, max: 4.5, step: 0.25, value: 3.1 },
        { key: 'diagonalAve', label: '修建对角线斜向大道（对比提效）', type: 'checkbox', value: true, reinitOnChange: true }
      ],

      init(ctx) {
        const closedSet = state && state.preserveClosed ? state.closedSet : new Set();
        const sim = generateStreetGraph(ctx.seed, ctx.params.diagonalAve, closedSet);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim);
        state = { sim, vis, params: Object.assign({}, ctx.params), closedSet, preserveClosed: false, pulseTime: 0 };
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

      // 4-Layer Space Syntax Analytics Explosion:
      // Plinth Base (0) -> Urban Building Fabric (1.4) -> Dual Street Topology Graph (3.3) -> Glowing Commercial Vitality Fins & Traffic (5.5)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        if (v.blockGroup) v.blockGroup.position.y = e * 1.4;
        if (v.roadGroup) v.roadGroup.position.y = e * 3.3;
        if (v.finGroup) v.finGroup.position.y = e * 5.5;
        if (v.trafficFlow) v.trafficFlow.points.position.y = e * 5.5;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
        if (state.vis.trafficFlow) state.vis.trafficFlow.update(dt);
        state.vis.segObjects.forEach((so) => {
          if (so.barrier.visible) {
            so.barrier.rotation.y += dt * 2.4;
            so.barrier.position.y = 0.72 + Math.sin(state.pulseTime * 4.0) * 0.12;
          }
        });
      },

      onGroundClick(pt, ctx) {
        if (!state || !state.sim) return;
        let bestIdx = -1;
        let bestDist = 1.45;
        state.sim.edges.forEach((e, idx) => {
          const a = state.sim.nodes[e.u];
          const b = state.sim.nodes[e.v];
          const d = M.distPointToSeg(pt.x, pt.z, a.x, a.z, b.x, b.z);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        if (bestIdx < 0) return;

        if (state.closedSet.has(bestIdx)) {
          state.closedSet.delete(bestIdx);
        } else {
          state.closedSet.add(bestIdx);
        }
        state.sim.edges[bestIdx].closed = state.closedSet.has(bestIdx);
        state.sim.syntax = M.computeSpaceSyntax(state.sim.nodes.length, state.sim.edges);
        const so = state.vis.segObjects[bestIdx];
        if (so && state.vis.shockwaves) {
          state.vis.shockwaves.spawn(so.mx, 0.4, so.mz, { color: 0xff4d2e, maxRadius: 3.2, duration: 0.85 });
        }
        if (ctx.audio) ctx.audio.playSnapChime();
        ctx.refreshCurrentStep();
      },

      onResetCustom() {
        if (state) {
          state.closedSet = new Set();
          state.preserveClosed = false;
        }
      },

      // Live Sorted Street Vitality Spectrum Bar Chart
      drawInset2D(g, w, h, isDark) {
        if (!state || !state.sim) return;
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const mode = (state.params && state.params.metricMode) || 'integration';

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText(mode === 'choice' ? '全城选择度分布谱' : '全城集成度分布谱', 12, 10);

        const scores = state.sim.syntax.results
          .filter((r) => r.active)
          .map((r) => (mode === 'choice' ? r.normChoice : r.normInt))
          .sort((a, b) => a - b);

        const ox = 14;
        const oy = h - 24;
        const chartW = w - 28;
        const chartH = h - 56;
        const barW = Math.max(1.5, chartW / Math.max(1, scores.length));

        scores.forEach((s, i) => {
          const bh = Math.max(3, s * chartH);
          const col = vitalityColor(s);
          g.fillStyle = '#' + col.getHexString();
          g.fillRect(ox + i * barW, oy - bh, Math.max(1, barW - 0.5), bh);
        });

        g.font = '500 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText('边缘冷清 ← 街道排名 → 商业核心', 14, h - 18);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
