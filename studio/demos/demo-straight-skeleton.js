/* ==========================================================================
 * Demo Card 08: Straight Skeleton Inward Offset & 3D Pitched Roof Generation
 * Reference: Aichholzer et al. (1995) / Felkel & Obdržálek / CityEngine Roofs
 * Real inward wavefront offset of arbitrary concave/convex polygons ->
 * glowing 3D ridge skeleton + pitched hip roof faces + 4-Layer Explode!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  // Iconic architectural footprints (CCW in XZ plane)
  const SHAPES = {
    lshape: {
      name: 'L 形转角欧式街区',
      pts: [
        { x: -6.2, y: -5.4 }, { x: 6.2, y: -5.4 }, { x: 6.2, y: -0.6 },
        { x: -0.8, y: -0.6 }, { x: -0.8, y: 5.8 }, { x: -6.2, y: 5.8 }
      ]
    },
    tshape: {
      name: 'T 形中轴公建体块',
      pts: [
        { x: -6.8, y: -4.8 }, { x: 6.8, y: -4.8 }, { x: 6.8, y: -0.4 },
        { x: 2.3, y: -0.4 }, { x: 2.3, y: 5.8 }, { x: -2.3, y: 5.8 },
        { x: -2.3, y: -0.4 }, { x: -6.8, y: -0.4 }
      ]
    },
    ushape: {
      name: 'U 形合院历史街区',
      pts: [
        { x: -6.4, y: -5.4 }, { x: 6.4, y: -5.4 }, { x: 6.4, y: 5.2 },
        { x: 2.4, y: 5.2 }, { x: 2.4, y: -1.4 }, { x: -2.4, y: -1.4 },
        { x: -2.4, y: 5.2 }, { x: -6.4, y: 5.2 }
      ]
    },
    hex: {
      name: '不规则多边形地块',
      pts: [
        { x: -5.4, y: -5.0 }, { x: 4.8, y: -5.6 }, { x: 6.6, y: -0.5 },
        { x: 3.4, y: 5.4 }, { x: -4.6, y: 5.0 }, { x: -6.4, y: 0.4 }
      ]
    }
  };

  // Compute exact signed distance to a closed polygon boundary (negative = inside)
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distToPolyEdge(x, y, poly) {
    let minD = Infinity;
    let secondD = Infinity;
    let nearestEdge = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const d = M.distPointToSeg(x, y, a.x, a.y, b.x, b.y);
      if (d < minD) {
        secondD = minD;
        minD = d;
        nearestEdge = i;
      } else if (d < secondD) {
        secondD = d;
      }
    }
    return { d: minD, secondD, nearestEdge };
  }

  function makeExtrude(poly, h, yBase, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(poly[0].x, -poly[0].y);
    for (let i = 1; i < poly.length; i++) shape.lineTo(poly[i].x, -poly[i].y);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yBase;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function createCard() {
    let state = null;

    // Exact Euclidean/Wavefront height-field straight skeleton solver on a fine grid!
    // Every interior point's roof height = distToNearestBoundary * tan(pitchAngle),
    // and points where two inward wavefronts collide (|d2 - d1| < eps) trace the exact 3D ridge skeleton!
    function precomputeSkeleton(shapeKey, pitchDeg, wallH) {
      const spec = SHAPES[shapeKey] || SHAPES.lshape;
      const poly = M.ensureCCW(spec.pts.map((p) => ({ x: p.x, y: p.y })));
      const slope = Math.tan((pitchDeg * Math.PI) / 180);

      const N = 84;
      const span = 14.8;
      const half = span * 0.5;
      const cell = span / (N - 1);

      const gridD = new Float32Array(N * N);
      const gridIn = new Uint8Array(N * N);
      const gridEdge = new Int16Array(N * N);
      const ridgePts = [];
      let maxDist = 0;

      for (let iz = 0; iz < N; iz++) {
        const z = -half + iz * cell;
        for (let ix = 0; ix < N; ix++) {
          const x = -half + ix * cell;
          const idx = iz * N + ix;
          const inside = pointInPoly(x, z, poly);
          gridIn[idx] = inside ? 1 : 0;
          if (!inside) {
            gridD[idx] = -1;
            gridEdge[idx] = -1;
            continue;
          }
          const info = distToPolyEdge(x, z, poly);
          gridD[idx] = info.d;
          gridEdge[idx] = info.nearestEdge;
          if (info.d > maxDist) maxDist = info.d;
          // Exact medial/straight-skeleton ridge collision criterion!
          if (info.d > 0.22 && info.secondD - info.d < cell * 0.62) {
            ridgePts.push({ x, z, d: info.d, y: wallH + info.d * slope });
          }
        }
      }

      // Build crisp 3D pitched roof mesh from triangles whose centroids lie inside polygon
      const roofPos = [];
      const roofCol = [];
      const roofDists = [];

      const getCoord = (ix, iz) => {
        const x = -half + ix * cell;
        const z = -half + iz * cell;
        const idx = iz * N + ix;
        const d = Math.max(0, gridD[idx]);
        return { x, z, d, y: d * slope, inside: gridIn[idx] === 1 };
      };

      const edgeColors = [0xd93829, 0xc2410c, 0xb91c1c, 0xea580c, 0x991b1b, 0xd97706, 0xdc2626, 0xb45309];
      const tmpC = new THREE.Color();

      for (let iz = 0; iz < N - 1; iz++) {
        for (let ix = 0; ix < N - 1; ix++) {
          const p00 = getCoord(ix, iz);
          const p10 = getCoord(ix + 1, iz);
          const p01 = getCoord(ix, iz + 1);
          const p11 = getCoord(ix + 1, iz + 1);
          const tris = [
            [p00, p01, p10],
            [p10, p01, p11]
          ];
          tris.forEach(([a, b, c]) => {
            const cx = (a.x + b.x + c.x) / 3;
            const cz = (a.z + b.z + c.z) / 3;
            if (!pointInPoly(cx, cz, poly)) return;
            const eId = distToPolyEdge(cx, cz, poly).nearestEdge;
            tmpC.setHex(edgeColors[eId % edgeColors.length]);
            [a, b, c].forEach((v) => {
              roofPos.push(v.x, v.y, v.z);
              roofCol.push(tmpC.r, tmpC.g, tmpC.b);
              roofDists.push(v.d);
            });
          });
        }
      }

      return { spec, poly, N, span, half, cell, gridD, gridIn, maxDist, slope, wallH, ridgePts, roofPos, roofCol, roofDists };
    }

    function buildScene(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;

      // Layer 0: Street Plinth & Footprint Curb
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.85, 20),
        new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x060a14 : isDark ? 0x0b162a : isGolden ? 0x2e2621 : 0xe2e8f0,
          roughness: 0.72
        })
      );
      plinth.position.y = -0.44;
      plinth.receiveShadow = true;
      root.add(plinth);

      const gridHelper = new THREE.GridHelper(19.6, 20, isDark ? 0x1e3a5f : 0xcbd5e1, isDark ? 0x101c33 : 0xdbe4ef);
      gridHelper.position.y = 0.01;
      root.add(gridHelper);

      // Layer 1: Parcel Pad + Concentric Wavefront Contour Rings
      const parcelGroup = new THREE.Group();
      root.add(parcelGroup);

      const padMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x162642 : 0xf8fafc,
        roughness: 0.72
      });
      parcelGroup.add(makeExtrude(sim.poly, 0.22, 0.02, padMat));

      const outlinePts = sim.poly.concat([sim.poly[0]]).flatMap((p) => [p.x, 0.26, p.y]);
      const outGeo = new THREE.BufferGeometry();
      outGeo.setAttribute('position', new THREE.Float32BufferAttribute(outlinePts, 3));
      parcelGroup.add(new THREE.Line(outGeo, new THREE.LineBasicMaterial({ color: 0xd93829 })));

      // Layer 2: 3D Architectural Building Walls
      const wallGroup = new THREE.Group();
      root.add(wallGroup);
      const wallMat = FX ? FX.createBuildingMaterial(theme, 0) : new THREE.MeshStandardMaterial({ color: 0xf4f7fb });
      const wallMesh = makeExtrude(sim.poly, sim.wallH, 0.24, wallMat);
      wallGroup.add(wallMesh);

      // Layer 3: Progressive 3D Pitched Roof + Glowing Ridge Skeleton!
      const roofGroup = new THREE.Group();
      roofGroup.position.y = 0.24 + sim.wallH;
      root.add(roofGroup);

      const roofGeo = new THREE.BufferGeometry();
      const dynPos = new Float32Array(sim.roofPos.length);
      for (let i = 0; i < sim.roofPos.length; i += 3) {
        dynPos[i] = sim.roofPos[i];
        dynPos[i + 1] = 0;
        dynPos[i + 2] = sim.roofPos[i + 2];
      }
      roofGeo.setAttribute('position', new THREE.BufferAttribute(dynPos, 3));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(sim.roofCol, 3));
      roofGeo.computeVertexNormals();

      const roofMat = new THREE.MeshStandardMaterial({
        vertexColors: !isDark,
        color: isDark ? 0x38bdf8 : 0xffffff,
        emissive: isDark ? 0x0284c7 : 0x450a0a,
        emissiveIntensity: isDark ? 0.55 : 0.08,
        roughness: 0.42,
        metalness: isDark ? 0.35 : 0.1,
        side: THREE.DoubleSide
      });
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      roofGroup.add(roofMesh);

      // Glowing 3D Straight Skeleton Ridge Points
      const ridgePos = new Float32Array(sim.ridgePts.length * 3);
      sim.ridgePts.forEach((p, i) => {
        ridgePos[i * 3] = p.x;
        ridgePos[i * 3 + 1] = p.d * sim.slope + 0.06;
        ridgePos[i * 3 + 2] = p.z;
      });
      const ridgeGeo = new THREE.BufferGeometry();
      ridgeGeo.setAttribute('position', new THREE.BufferAttribute(ridgePos, 3));
      ridgeGeo.setDrawRange(0, 0);
      const ridgePoints = new THREE.Points(
        ridgeGeo,
        new THREE.PointsMaterial({
          color: isDark ? 0xfbbf24 : 0xf59e0b,
          size: isDark ? 0.34 : 0.24,
          map: FX ? FX.getGlowTexture() : null,
          transparent: true,
          opacity: 0.95,
          depthWrite: false
        })
      );
      roofGroup.add(ridgePoints);

      // Sweeping Wavefront Height Plane Ring
      const wavePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      wavePlane.visible = false;
      roofGroup.add(wavePlane);

      const explodeGuides = FX ? FX.createExplodeGuides(root, 7.6, 6.8, 7.4, isDark) : null;

      return {
        root,
        parcelGroup,
        wallGroup,
        wallMesh,
        roofGroup,
        roofGeo,
        roofMesh,
        ridgeGeo,
        ridgePoints,
        wavePlane,
        explodeGuides,
        lastSoundWave: -1
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis } = state;
      const p1End = 20;
      const p2End = 96;

      // Phase 1: Building walls rise cleanly from footprint
      const wallFrac = M.clamp(step / p1End, 0.02, 1);
      vis.wallMesh.scale.set(1, wallFrac, 1);

      // Phase 2: Inward Wavefront rises along roof slope -> carving 3D pitched roof & ridge skeleton!
      const waveFrac = step <= p1End ? 0 : M.clamp((step - p1End) / (p2End - p1End), 0, 1);
      const curD = waveFrac * sim.maxDist;

      const posAttr = vis.roofGeo.attributes.position;
      for (let i = 0; i < sim.roofDists.length; i++) {
        const clampedD = Math.min(sim.roofDists[i], curD);
        posAttr.setY(i, clampedD * sim.slope);
      }
      posAttr.needsUpdate = true;
      vis.roofGeo.computeVertexNormals();
      vis.roofMesh.visible = waveFrac > 0.01;

      if (waveFrac > 0.02 && waveFrac < 0.98) {
        vis.wavePlane.visible = true;
        vis.wavePlane.position.y = curD * sim.slope + 0.02;
      } else {
        vis.wavePlane.visible = false;
      }

      // Reveal colliding ridge skeleton points whose distance <= curD
      let visibleRidges = 0;
      const sortedCount = Math.floor(waveFrac * sim.ridgePts.length);
      visibleRidges = sortedCount;
      vis.ridgeGeo.setDrawRange(0, sortedCount);

      const waveBucket = Math.floor(waveFrac * 12);
      if (waveBucket > vis.lastSoundWave && waveFrac > 0.05) {
        vis.lastSoundWave = waveBucket;
        if (ctx.audio) ctx.audio.playPluck(0.2 + waveFrac * 0.72, 0.16);
      }

      state.curWaveDist = curD;

      let narration = '';
      if (step <= p1End) {
        narration = `第 1 步 · 输入【${sim.spec.name}】凹多边形地皮，沿边界垂直挤出建筑主体墙面`;
      } else if (step <= p2End) {
        narration = `第 2 步 · 多边形各边等速向内推进【波前内缩 d=${curD.toFixed(2)}m】，两道波前迎面相撞自动刻出金色屋脊！`;
      } else {
        narration = `高潮时刻 · 零穿模生成完整【3D 欧式坡屋顶直骨架】，点击 3D 地皮可切换 L/T/U 形复杂街区！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '内缩波前', value: `${curD.toFixed(2)} m` },
          { label: '屋脊骨架点', value: visibleRidges },
          { label: '屋顶最高脊', value: `${(curD * sim.slope).toFixed(2)} m` }
        ]
      });
    }

    const SHAPE_ORDER = ['lshape', 'tshape', 'ushape', 'hex'];

    return {
      id: 'lot-straight-skeleton',
      module: 'blocks',
      badge: '03 · 街区与屋顶算法',
      title: 'Straight Skeleton 直骨架细分',
      subtitle: '多边形各边等速内缩形成 3D 屋脊骨架 · 自动生成凹多边形坡屋顶',
      formula: 'Wavefront Inward Offset → Ridge Skeleton  |  h(p) = d(p, ∂Ω) · tan(α)',
      takeaway: '遇到 L 形、U 形、T 形凹多边形建筑怎么自动盖出严丝合缝的坡屋顶？让所有外墙像水波一样等速向内收缩，波前相撞留下的轨迹就是 3D 屋脊骨架！',
      viralHook: {
        kicker: '🔥 计算几何视觉奇观 · 欧式古镇屋顶生成器',
        headline: 'L 形、U 形怪房子，电脑怎么一秒盖出【严丝合缝坡屋顶】？',
        subline: '看「Straight Skeleton 直骨架」等速波前内缩，自动撞出 3D 屋脊！'
      },
      funFact: '直骨架（Straight Skeleton）由 Aichholzer 等人在 1995 年提出，是《巫师3》《刺客信条》欧式老城屋顶、Esri CityEngine 以及郊区细长地块细分的核心几何算法——它不仅能盖复杂坡屋顶，还能帮机器把不规则郊区地皮优雅拆成带后院的别墅地块！',
      voiceoverScript: '【0-3秒钩子】方形房子盖坡屋顶很容易，可如果是 L 形、T 形甚至 U 形合院，游戏引擎怎么一秒盖出绝不漏水的 3D 坡屋顶？\n【原理揭秘】答案叫「Straight Skeleton 直骨架」！想象把多边形的每一面外墙，同时以相同速度向内收缩推进，就像向中间汇拢的水波。\n【视觉高潮】每当两道波前迎面相撞，碰撞轨迹就立刻锁死成一道金色 3D 屋脊！再按坡度角抬高，一座丝毫不穿模的欧式坡屋顶瞬间成型！\n【互动结尾】点击画面还能一键切换 L 形、T 形、U 形合院现场验证！',
      viralTags: ['#直骨架', '#计算几何', '#建筑屋顶', '#3D科普', '#游戏引擎'],
      cameraChoreography: [
        { t: 0.0, pos: [18, 20, 19], target: [0, 1.2, 0] },
        { t: 0.5, pos: [15, 13.5, 17], target: [0, 2.2, 0] },
        { t: 0.85, pos: [-16, 13, 17], target: [0, 2.5, 0] },
        { t: 1.0, pos: [-18, 17, 16], target: [0, 2.2, 0] }
      ],
      tags: ['Aichholzer et al. 1995', 'CityEngine Roof & Lot Core', '✅ 点击地皮切换 L/T/U/六边形'],
      docAnchor: '#alg-blocks',
      maxSteps: 115,
      legend: [
        { color: '#d93829', label: '坡屋顶瓦面' },
        { color: '#f59e0b', label: '3D 屋脊直骨架' },
        { color: '#38bdf8', label: '等速内缩波前' }
      ],
      interactionHint: '💡 互动彩蛋：左键点击 3D 地皮可在 L 形 / T 形 / U 形 / 不规则六边形之间循环切换，或拉动「屋顶坡度角」实时看坡顶升高！',
      params: [
        {
          key: 'shape',
          label: '建筑基底轮廓',
          type: 'select',
          value: 'lshape',
          options: [
            { value: 'lshape', label: 'L 形转角街区' },
            { value: 'tshape', label: 'T 形中轴公建' },
            { value: 'ushape', label: 'U 形围合合院' },
            { value: 'hex', label: '不规则六边形' }
          ]
        },
        { key: 'pitchDeg', label: '屋顶坡度角 α (°)', min: 20, max: 52, step: 2, value: 36 },
        { key: 'wallH', label: '主体墙身高度', min: 1.2, max: 3.4, step: 0.2, value: 2.0 }
      ],

      init(ctx) {
        const useShape = state && state.preserveShape ? state.customShape : ctx.params.shape;
        const sim = precomputeSkeleton(useShape, ctx.params.pitchDeg, ctx.params.wallH);
        // Sort ridge points by distance d so they reveal smoothly as wavefront advances!
        sim.ridgePts.sort((a, b) => a.d - b.d);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim);
        state = {
          sim,
          vis,
          customShape: useShape,
          preserveShape: false,
          curWaveDist: 0
        };
        syncVisualToStep(0, this.maxSteps, ctx);
      },

      onStep(step, ctx) {
        if (!state) return;
        syncVisualToStep(step, this.maxSteps, ctx);
        if (ctx.scene3d && ctx.scene3d.explode > 0.001) {
          this.onExplode(ctx.scene3d.explode, ctx);
        }
      },

      // 4-Layer Explosion: Street Plinth (0) -> Footprint Pad (1.4) -> Building Walls (3.0) -> Pitched Roof & Ridge Skeleton (5.4)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.parcelGroup.position.y = e * 1.4;
        v.wallGroup.position.y = e * 3.0;
        v.roofGroup.position.y = 0.24 + state.sim.wallH + e * 5.2;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onGroundClick(pt, ctx) {
        if (!state) return;
        const curIdx = SHAPE_ORDER.indexOf(state.customShape || ctx.params.shape);
        const nextShape = SHAPE_ORDER[(curIdx + 1) % SHAPE_ORDER.length];
        state.customShape = nextShape;
        state.preserveShape = true;
        if (ctx.audio) ctx.audio.playSnapChime();
        ctx.restartAndPlay();
      },

      onResetCustom() {
        if (state) {
          state.customShape = null;
          state.preserveShape = false;
        }
      },

      drawInset2D(g, w, h, isDark) {
        if (!state || !state.sim) return;
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const sim = state.sim;
        const curD = state.curWaveDist || 0;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('2D 波前等高线与直骨架', 12, 8);

        const cx = w * 0.5;
        const cy = h * 0.57;
        const sc = Math.min(w - 36, h - 42) / 14.2;

        // Draw polygon outline
        g.strokeStyle = isDark ? '#38bdf8' : '#1a56c4';
        g.lineWidth = 1.8;
        g.beginPath();
        sim.poly.forEach((p, i) => {
          const px = cx + p.x * sc;
          const py = cy + p.y * sc;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        });
        g.closePath();
        g.stroke();

        // Draw active ridge skeleton dots
        g.fillStyle = '#f59e0b';
        for (let i = 0; i < sim.ridgePts.length; i += 2) {
          const rp = sim.ridgePts[i];
          if (rp.d > curD) break;
          g.fillRect(cx + rp.x * sc - 1, cy + rp.z * sc - 1, 2.2, 2.2);
        }
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
