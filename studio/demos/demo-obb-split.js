/* ==========================================================================
 * Demo Card 02 (Geometric Subdivision Benchmark): OBB Recursive Lot Subdivision
 * Reference: Martin Evans (2015) / Vanegas et al. (EG 2012)
 * Uses real PCGLab.Math.computeMinOBB + clipPolygonHalfPlane + squared decay.
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const PARCEL_PALETTE_LIGHT = [
    0xbfd7ea, 0xdbeafe, 0xfde68a, 0xc7f0db, 0xfed7aa, 0xe2e8f0, 0xd8f3dc, 0xe0e7ff
  ];
  const PARCEL_PALETTE_DARK = [
    0x1e3a5f, 0x1d4ed8, 0x92400e, 0x065f46, 0x9a3412, 0x334155, 0x115e59, 0x3730a3
  ];

  // Build an extruded 3D prism mesh from a 2D CCW polygon in XZ plane
  function makePolygonExtrude(poly, height, yBase, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(poly[0].x, -poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      shape.lineTo(poly[i].x, -poly[i].y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yBase;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makePolyLoopLine(poly, y, color, opacity = 1) {
    const pts = [];
    for (let i = 0; i < poly.length; i++) {
      pts.push(poly[i].x, y, poly[i].y);
    }
    pts.push(poly[0].x, y, poly[0].y);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  }

  function createCard() {
    let state = null;

    function generateBlockPolygon(seed, sides) {
      const rand = M.mulberry32(seed + 17);
      const pts = [];
      const baseR = 7.4;
      for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2 + (rand() - 0.5) * (Math.PI / sides) * 0.45;
        const rx = baseR * (0.82 + rand() * 0.32) * 1.18;
        const rz = baseR * (0.76 + rand() * 0.30) * 0.88;
        pts.push({ x: Math.cos(ang) * rx, y: Math.sin(ang) * rz });
      }
      return M.ensureCCW(pts);
    }

    function precomputeSubdivision(params, seed) {
      const rand = M.mulberry32(seed + 53);
      const rootPoly = generateBlockPolygon(seed, Math.round(params.blockSides));
      const rootArea = Math.abs(M.signedArea(rootPoly));
      const minArea = params.minArea;
      const baseStopProb = params.stopProb;
      const snapThreshold = params.snapThreshold;

      // Record exact recursive events for step-by-step 3D playback
      const events = [];
      const finalLots = [];
      let totalSnaps = 0;
      let probStops = 0;

      // Breadth-first queue so subdivision levels progress evenly across the block
      const queue = [{ poly: rootPoly, depth: 0, id: 1 }];
      let nextId = 2;

      while (queue.length > 0 && finalLots.length < 48) {
        const item = queue.shift();
        const poly = item.poly;
        const depth = item.depth;
        const area = Math.abs(M.signedArea(poly));
        const obb = M.computeMinOBB(poly);
        if (!obb) continue;

        // Squared-decay probability rule (Martin Evans / Vanegas):
        // At deeper levels, continuation probability decays sharply so natural varied lot sizes emerge.
        const violateProb = Math.pow(baseStopProb, Math.pow(2, Math.max(0, depth - 1)));
        const aspect = obb.longLen / Math.max(0.1, obb.shortLen);

        if (area < minArea || depth >= 5 || obb.longLen < 2.2) {
          finalLots.push({ poly, obb, depth, area, reason: '最小面积/尺寸终止' });
          events.push({ type: 'finalize', poly, obb, depth, area, reason: '达到最小地块阈值' });
          continue;
        }

        // Probabilistic early stop for organic size diversity (after depth >= 2)
        if (depth >= 2 && aspect < 2.2 && rand() < (1 - violateProb) * 0.55) {
          probStops++;
          finalLots.push({ poly, obb, depth, area, reason: '概率终止保留大地块' });
          events.push({ type: 'finalize', poly, obb, depth, area, reason: '概率终止 · 保留自然大地块' });
          continue;
        }

        // Split perpendicular to long axis (along short axis) with slight organic jitter
        const jitter = (rand() - 0.5) * obb.longLen * 0.16;
        let ox = obb.center.x + obb.longAxis.x * jitter;
        let oy = obb.center.y + obb.longAxis.y * jitter;
        const nx = obb.longAxis.x;
        const ny = obb.longAxis.y;

        // Vanegas Snap Threshold: snap cut line to nearby polygon vertex to avoid sliver lots
        let snapped = false;
        if (snapThreshold > 0.05) {
          for (let i = 0; i < poly.length; i++) {
            const signedD = (poly[i].x - ox) * nx + (poly[i].y - oy) * ny;
            if (Math.abs(signedD) < snapThreshold) {
              ox = poly[i].x;
              oy = poly[i].y;
              snapped = true;
              totalSnaps++;
              break;
            }
          }
        }

        const left = M.clipPolygonHalfPlane(poly, ox, oy, -nx, -ny);
        const right = M.clipPolygonHalfPlane(poly, ox, oy, nx, ny);
        const areaL = left.length >= 3 ? Math.abs(M.signedArea(left)) : 0;
        const areaR = right.length >= 3 ? Math.abs(M.signedArea(right)) : 0;

        if (areaL < minArea * 0.35 || areaR < minArea * 0.35) {
          finalLots.push({ poly, obb, depth, area, reason: '防碎条兜底终止' });
          events.push({ type: 'finalize', poly, obb, depth, area, reason: '防碎条规则兜底' });
          continue;
        }

        // Compute visual cut segment endpoints spanning the OBB
        const cutSpan = obb.shortLen * 0.56;
        const cutA = { x: ox - obb.shortAxis.x * cutSpan, y: oy - obb.shortAxis.y * cutSpan };
        const cutB = { x: ox + obb.shortAxis.x * cutSpan, y: oy + obb.shortAxis.y * cutSpan };

        events.push({
          type: 'split',
          poly,
          obb,
          depth,
          area,
          cutA,
          cutB,
          snapped,
          left,
          right,
          violateProb
        });

        queue.push({ poly: M.ensureCCW(left), depth: depth + 1, id: nextId++ });
        queue.push({ poly: M.ensureCCW(right), depth: depth + 1, id: nextId++ });
      }

      // Flush remaining queue items as finalized lots
      while (queue.length > 0) {
        const it = queue.shift();
        const obb = M.computeMinOBB(it.poly);
        const area = Math.abs(M.signedArea(it.poly));
        finalLots.push({ poly: it.poly, obb, depth: it.depth, area, reason: '最大数量收敛' });
      }

      // Compute architectural preview building footprint inside each finalized lot
      const buildings = finalLots.map((lot, idx) => {
        const c = M.polygonCentroid(lot.poly);
        const shrink = 0.72;
        const foot = lot.poly.map((p) => ({
          x: c.x + (p.x - c.x) * shrink,
          y: c.y + (p.y - c.y) * shrink
        }));
        const h = 0.9 + (lot.area / Math.max(1, rootArea)) * 8.5 + (idx % 3) * 0.45;
        return { foot, h: M.clamp(h, 0.85, 3.8), area: lot.area };
      });

      return { rootPoly, rootArea, events, finalLots, buildings, totalSnaps, probStops };
    }

    function buildBasePlinth(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;

      // Studio table plinth with neon edge rim
      const baseGeo = new THREE.BoxGeometry(22.5, 0.85, 22.5);
      const baseMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x070b16 : isDark ? 0x0b162a : isGolden ? 0x2e2621 : 0xe2e8f0,
        roughness: 0.72,
        metalness: isDark ? 0.28 : 0.06
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = -0.44;
      baseMesh.receiveShadow = true;
      root.add(baseMesh);

      const gridHelper = new THREE.GridHelper(
        22,
        22,
        isObsidian ? 0x1e3a5f : isDark ? 0x1d4ed8 : 0xcbd5e1,
        isObsidian ? 0x101c33 : isDark ? 0x14243e : 0xdbe4ef
      );
      gridHelper.position.y = 0.005;
      root.add(gridHelper);

      // Surrounding asphalt road border indicating street frontage around the block
      const outerPoly = sim.rootPoly.map((p) => ({ x: p.x * 1.17, y: p.y * 1.17 }));
      const roadMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x0f172a : isDark ? 0x16243d : 0x334155,
        roughness: 0.65,
        metalness: 0.2
      });
      const roadPad = makePolygonExtrude(outerPoly, 0.08, 0.0, roadMat);
      root.add(roadPad);

      // Luminous street frontage ring
      root.add(makePolyLoopLine(outerPoly, 0.095, isDark ? 0x38bdf8 : 0x94a3b8, isDark ? 0.65 : 0.5));

      // Sidewalk curb ring
      const curbPoly = sim.rootPoly.map((p) => ({ x: p.x * 1.04, y: p.y * 1.04 }));
      const curbMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x1e293b : isDark ? 0x1e293b : 0xf8fafc,
        roughness: 0.72
      });
      const curbPad = makePolygonExtrude(curbPoly, 0.14, 0.0, curbMat);
      root.add(curbPad);

      const dynamicGroup = new THREE.Group();
      const parcelGroup = new THREE.Group();
      const overlayGroup = new THREE.Group();
      const bldgGroup = new THREE.Group();
      dynamicGroup.add(parcelGroup, overlayGroup, bldgGroup);
      root.add(dynamicGroup);

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, 9.4, 8.2, 5.6, isDark) : null;
      const bldgMats = FX
        ? [0, 1, 2].map((v) => FX.createBuildingMaterial(theme, v))
        : [new THREE.MeshStandardMaterial({ color: isDark ? 0xcbd5e1 : 0xffffff, roughness: 0.58 })];

      return {
        root,
        dynamicGroup,
        parcelGroup,
        overlayGroup,
        bldgGroup,
        explodeGuides,
        theme,
        isDark,
        isObsidian,
        shockwaves,
        bldgMats,
        lastSplitIdx: -1,
        lastBldgStep: 0
      };
    }

    function clearGroup(g) {
      g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      while (g.children.length > 0) g.remove(g.children[0]);
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis, params } = state;
      clearGroup(vis.parcelGroup);
      clearGroup(vis.overlayGroup);
      clearGroup(vis.bldgGroup);
      const pg = vis.parcelGroup;
      const og = vis.overlayGroup;
      const bg = vis.bldgGroup;

      const palette = vis.isDark ? PARCEL_PALETTE_DARK : PARCEL_PALETTE_LIGHT;
      const splitPhaseEnd = 92;
      const splitEvents = sim.events.filter((e) => e.type === 'split');
      const totalSplits = Math.max(1, splitEvents.length);

      let activeDepth = 0;
      let currentActivePolys = [sim.rootPoly];
      let activeEvent = null;
      let completedSplits = 0;
      let snapCountSoFar = 0;

      if (step <= splitPhaseEnd) {
        const progress = M.clamp(step / splitPhaseEnd, 0, 1);
        const exactIdx = progress * totalSplits;
        completedSplits = Math.floor(exactIdx);
        const subPhase = exactIdx - completedSplits;

        // Reconstruct active polygon partition after `completedSplits` splits
        let polys = [{ poly: sim.rootPoly, depth: 0 }];
        for (let i = 0; i < completedSplits && i < splitEvents.length; i++) {
          const ev = splitEvents[i];
          if (ev.snapped) snapCountSoFar++;
          const idx = polys.findIndex((p) => p.poly === ev.poly);
          if (idx >= 0) {
            polys.splice(idx, 1, { poly: ev.left, depth: ev.depth + 1 }, { poly: ev.right, depth: ev.depth + 1 });
          }
        }
        currentActivePolys = polys;

        // Render all current subdivided parcels
        polys.forEach((p, idx) => {
          const isTarget = splitEvents[completedSplits] && p.poly === splitEvents[completedSplits].poly;
          const col = isTarget
            ? (vis.isDark ? 0xf59e0b : 0xfef08a)
            : palette[idx % palette.length];
          const mat = new THREE.MeshStandardMaterial({
            color: col,
            roughness: 0.62,
            metalness: 0.04
          });
          const plate = makePolygonExtrude(p.poly, isTarget ? 0.34 : 0.24, 0.14, mat);
          pg.add(plate);
          pg.add(makePolyLoopLine(p.poly, isTarget ? 0.50 : 0.40, vis.isDark ? 0x94a3b8 : 0x334155, 0.9));
        });

        // Draw active OBB wireframe + short-axis vermilion laser cut plane!
        if (completedSplits < splitEvents.length) {
          activeEvent = splitEvents[completedSplits];
          activeDepth = activeEvent.depth;

          // Elevated cobalt OBB bounding box around the target parcel
          const obbCorners = activeEvent.obb.corners;
          const obbY = 0.68;
          og.add(makePolyLoopLine(obbCorners, obbY, vis.isDark ? 0x38bdf8 : 0x1a56c4, 1.0));
          og.add(makePolyLoopLine(obbCorners, 0.18, vis.isDark ? 0x38bdf8 : 0x1a56c4, 0.45));

          // Vertical OBB corner pillars
          const pillarPts = [];
          obbCorners.forEach((c) => {
            pillarPts.push(c.x, 0.18, c.y, c.x, obbY, c.y);
          });
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pillarPts, 3));
          og.add(new THREE.LineSegments(pGeo, new THREE.LineBasicMaterial({
            color: vis.isDark ? 0x38bdf8 : 0x1a56c4,
            transparent: true,
            opacity: 0.65
          })));

          // Glowing laser cut energy curtain + bright core line sweeping down!
          if (subPhase > 0.18) {
            const cutLen = Math.hypot(activeEvent.cutB.x - activeEvent.cutA.x, activeEvent.cutB.y - activeEvent.cutA.y);
            const cutAng = Math.atan2(activeEvent.cutB.y - activeEvent.cutA.y, activeEvent.cutB.x - activeEvent.cutA.x);
            const cx = (activeEvent.cutA.x + activeEvent.cutB.x) * 0.5;
            const cz = (activeEvent.cutA.y + activeEvent.cutB.y) * 0.5;

            // Translucent holographic laser curtain
            const bladeGeo = new THREE.BoxGeometry(cutLen, 1.55, 0.07);
            const bladeMat = new THREE.MeshBasicMaterial({
              color: 0xff4d2e,
              transparent: true,
              opacity: 0.72,
              blending: vis.isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
              depthWrite: false
            });
            const blade = new THREE.Mesh(bladeGeo, bladeMat);
            blade.position.set(cx, 0.88, cz);
            blade.rotation.y = -cutAng;
            og.add(blade);

            // White-hot laser cutting edge at ground contact
            const hotCore = new THREE.Mesh(
              new THREE.BoxGeometry(cutLen, 0.09, 0.12),
              new THREE.MeshBasicMaterial({ color: 0xfef08a })
            );
            hotCore.position.set(cx, 0.52, cz);
            hotCore.rotation.y = -cutAng;
            og.add(hotCore);
          }

          // Trigger crisp laser sound + shockwave burst once per new cut!
          if (completedSplits > vis.lastSplitIdx) {
            vis.lastSplitIdx = completedSplits;
            const mx = (activeEvent.cutA.x + activeEvent.cutB.x) * 0.5;
            const mz = (activeEvent.cutA.y + activeEvent.cutB.y) * 0.5;
            if (vis.shockwaves) {
              vis.shockwaves.spawn(mx, 0.52, mz, {
                color: activeEvent.snapped ? 0x38bdf8 : 0xff5a36,
                maxRadius: activeEvent.snapped ? 2.8 : 2.1,
                duration: 0.75
              });
            }
            if (ctx.audio) {
              if (activeEvent.snapped) ctx.audio.playSnapChime();
              else ctx.audio.playLaserSlice();
            }
          }
        }
      } else {
        // Phase 4: All final parcels settled + Illuminated Manhattan towers popping up with elastic bounce!
        completedSplits = splitEvents.length;
        snapCountSoFar = sim.totalSnaps;
        activeDepth = 4;
        const bldgFrac = M.clamp((step - splitPhaseEnd) / (maxSteps - splitPhaseEnd), 0, 1);
        const FX = PCGLab.FX;

        if (params.showBuildings && step > vis.lastBldgStep + 3) {
          vis.lastBldgStep = step;
          if (ctx.audio) ctx.audio.playPluck(0.3 + bldgFrac * 0.65, 0.16);
        }

        sim.finalLots.forEach((lot, idx) => {
          const mat = new THREE.MeshStandardMaterial({
            color: palette[idx % palette.length],
            roughness: 0.62,
            metalness: vis.isDark ? 0.2 : 0.04
          });
          pg.add(makePolygonExtrude(lot.poly, 0.24, 0.14, mat));
          pg.add(makePolyLoopLine(lot.poly, 0.40, vis.isDark ? 0x38bdf8 : 0x334155, 0.85));

          if (params.showBuildings && bldgFrac > 0) {
            const b = sim.buildings[idx];
            const delay = (idx / Math.max(1, sim.buildings.length)) * 0.55;
            const t = M.clamp((bldgFrac - delay) / 0.45, 0, 1);
            if (t > 0.01) {
              const ease = FX ? FX.easeOutBack(t) : 1 - Math.pow(1 - t, 3);
              const bMat = vis.bldgMats[idx % vis.bldgMats.length];
              const hCur = Math.max(0.08, b.h * ease);
              const bMesh = makePolygonExtrude(b.foot, hCur, 0.38, bMat);
              bg.add(bMesh);
              bg.add(makePolyLoopLine(b.foot, 0.38 + hCur + 0.02, vis.isDark ? 0xfbbf24 : 0x94a3b8, 0.72));
            }
          }
        });
      }

      state.activeDepth = activeDepth;

      let narration = '';
      if (step <= 4) {
        narration = '第 1 步 · 输入一块【不规则街区荒地】，四周已铺好临街主干道';
      } else if (step <= splitPhaseEnd && activeEvent) {
        const snapTag = activeEvent.snapped ? ' · 触发【磁吸顶点防碎条】！' : '';
        narration = `第 2 步 · 深度 k=${activeEvent.depth} 套上【最小旋转包围盒】，激光刀沿短轴一刀两半${snapTag}`;
      } else {
        narration = `高潮时刻 · 概率衰减自动收敛出【${sim.finalLots.length} 块自然错落地皮】，曼哈顿街区瞬间拔地而起！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '已切地块', value: step <= splitPhaseEnd ? currentActivePolys.length : sim.finalLots.length },
          { label: '激光切割', value: completedSplits },
          { label: '磁吸防碎', value: snapCountSoFar }
        ]
      });
    }

    return {
      id: 'lot-obb-split',
      module: 'blocks',
      badge: '03 · 街区与地块算法',
      title: 'OBB 最小包围盒激光切割',
      subtitle: '旋转枚举最小面积 OBB · 沿短轴激光切割 + 概率平方衰减终止',
      formula: 'min Area(OBB(θᵢ))   |   P(continue, k) = p₀^(2ᵏ)',
      takeaway: '不规则街区怎么切出方正又大小错落的建筑地皮？先给多边形套上最紧凑的旋转矩形框（OBB），沿短轴一刀两半递归切，切得越深停止概率越陡增。',
      viralHook: {
        kicker: '🔥 3D 几何黑科技 · 曼哈顿街区诞生记',
        headline: '歪瓜裂枣的土地，怎么切出【纽约曼哈顿】？',
        subline: '全靠这把会算「平方概率衰减」的全息激光刀！'
      },
      funFact: '建筑地块划分的工业标准来自 Vanegas et al. (Eurographics 2012) 与 Esri CityEngine：如果无脑均分，全城房子会像火柴盒一样死板；加入「顶点吸附阈值 τ」消除尖锐碎条，再用 p₀^(2ᵏ) 平方概率衰减提前停止，就能自然涌现出大商场+小商铺的真实城市肌理！',
      voiceoverScript: '【0-3秒钩子】给你一块歪七扭八的街区空地，怎么用算法瞬间切出纽约曼哈顿式的方正地皮？\n【原理揭秘】第一步，给不规则多边形旋转套上面积最小的蓝色矩形框（OBB）；第二步，激光刀沿着短轴一刀两半！如果切线离顶点太近，还会触发「磁吸防碎条」，绝不产生尖锐废地。\n【视觉高潮】最妙的是平方衰减概率公式——切得越深停手越快，天然留出大小错落的地皮，最后一键长出整片摩天街区！\n【互动结尾】点赞收藏，下期拆解 6 行代码造摩天大楼！',
      viralTags: ['#几何算法', '#3D科普', '#曼哈顿', '#计算建筑', '#程序化城市'],
      cameraChoreography: [
        { t: 0.0, pos: [17, 22, 17], target: [0, 0.3, 0] },
        { t: 0.45, pos: [14, 15, 16], target: [0, 0.5, 0] },
        { t: 0.78, pos: [-14, 12.5, 16.5], target: [0, 0.9, 0] },
        { t: 1.0, pos: [-17.5, 15.5, 15.5], target: [0, 1.0, 0] }
      ],
      tags: ['Martin Evans 2015', 'Vanegas et al. EG 2012', '✅ 曼哈顿式方正地块标准解法'],
      docAnchor: '#alg-blocks',
      maxSteps: 120,
      legend: [
        { color: '#38bdf8', label: '最小面积 OBB 框' },
        { color: '#ff4d2e', label: '短轴全息激光刀' },
        { color: '#fbbf24', label: '当前待切地块' },
        { color: '#64748b', label: '已完成建筑地皮' }
      ],
      interactionHint: '💡 试玩秘籍：把「最小地块面积」调小可切出超高密度赛博小地皮；把「顶点吸附阈值」拉大可观察青色磁吸冲击波消除尖角碎条！',
      params: [
        { key: 'minArea', label: '最小地块面积阈值', min: 5.5, max: 18.0, step: 0.5, value: 9.0 },
        { key: 'stopProb', label: '基础延续概率 p₀', min: 0.55, max: 0.98, step: 0.03, value: 0.85 },
        { key: 'snapThreshold', label: '顶点吸附阈值 τ', min: 0.0, max: 1.6, step: 0.1, value: 0.7 },
        { key: 'blockSides', label: '街区多边形边数', min: 4, max: 8, step: 1, value: 6 },
        { key: 'showBuildings', label: '最终阶段生长 3D 摩天楼', type: 'checkbox', value: true }
      ],

      init(ctx) {
        const sim = precomputeSubdivision(ctx.params, ctx.seed);
        ctx.scene3d.clearStage();
        const vis = buildBasePlinth(ctx.scene3d, sim);
        state = { sim, vis, params: Object.assign({}, ctx.params), activeDepth: 0 };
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

      // 3-Layer Parcel-to-City Explosion: Street Curb Base (0) -> Subdivided Lots (2.2) -> Manhattan Towers (5.2)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.parcelGroup.position.y = e * 2.2;
        v.overlayGroup.position.y = e * 3.5;
        v.bldgGroup.position.y = e * 5.2;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (state && state.vis && state.vis.shockwaves) {
          state.vis.shockwaves.update(dt);
        }
      },

      // Live 2D Squared Decay Curve P(k) = p0^(2^k)
      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const p0 = (state && state.params && state.params.stopProb) || 0.85;
        const curK = (state && state.activeDepth) || 0;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('概率平方衰减曲线 P(k)', 12, 10);

        const ox = 32;
        const oy = h - 30;
        const pw = w - 48;
        const ph = h - 62;

        // Axes
        g.strokeStyle = isDark ? 'rgba(148,163,184,0.45)' : '#94a3b8';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(ox, 32);
        g.lineTo(ox, oy);
        g.lineTo(ox + pw, oy);
        g.stroke();

        // Curve P(k) = p0^(2^k) for k in [0..4]
        g.strokeStyle = '#1a56c4';
        g.lineWidth = 2.4;
        g.beginPath();
        for (let k = 0; k <= 4; k++) {
          const val = Math.pow(p0, Math.pow(2, k));
          const x = ox + (k / 4) * pw;
          const y = oy - val * ph;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();

        // Data dots & active k highlight
        for (let k = 0; k <= 4; k++) {
          const val = Math.pow(p0, Math.pow(2, k));
          const x = ox + (k / 4) * pw;
          const y = oy - val * ph;
          const active = k === Math.min(4, curK);
          g.beginPath();
          g.arc(x, y, active ? 5.5 : 3.2, 0, Math.PI * 2);
          g.fillStyle = active ? '#d93829' : '#1a56c4';
          g.fill();

          g.font = '600 10px "Consolas",monospace';
          g.fillStyle = muted;
          g.fillText(`k${k}`, x - 6, oy + 4);
        }

        const curVal = Math.pow(p0, Math.pow(2, Math.min(4, curK)));
        g.font = '700 11px "Consolas","Microsoft YaHei",monospace';
        g.fillStyle = '#d93829';
        g.fillText(`当前 k=${curK}: ${(curVal * 100).toFixed(0)}%`, ox + 8, 30);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
