/* ==========================================================================
 * Demo Card 07: Extended L-System Road Growth (Parish & Müller SIGGRAPH 2001)
 * Real L-System string rewriting + 3D Turtle geometry + Global population
 * hotspot attraction + river/water constraint avoidance + 4-Layer Explode!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const HALF_SIZE = 10.5;
  const WATER_LEVEL = -0.18;

  const LSYS_RULES = [
    'Axiom : R(0)',
    'R(g)  → F [ +θ R(g+1) ] F [ -θ R(g+1) ]',
    'Goal  : steer(θ) → arg max PopDensity(p)',
    'Check : isWater(p) → bridge | turnAlongBank',
    'Snap  : dist(p, road) < τ → snapCrossroad'
  ];

  function createCard() {
    let state = null;

    function createEnv(seed, relief) {
      const noise = M.createNoise2D(seed + 211);
      const phase = (seed % 9) * 0.52;
      const getRiverZ = (x) => Math.sin(x * 0.24 + phase) * 2.0 + 4.8;
      const getHeight = (x, z) => {
        const n = noise.fbm(x * 0.09, z * 0.09, 3, 2.0, 0.5);
        const land = 0.26 + Math.max(0, (n + 0.5) * 1.35) * relief;
        const rDist = Math.abs(z - getRiverZ(x));
        const rMask = 1 - M.smoothstep(0.95, 2.25, rDist);
        return land - rMask * (land + 0.92);
      };
      const isWater = (x, z) => getHeight(x, z) < WATER_LEVEL + 0.08;
      return { getRiverZ, getHeight, isWater };
    }

    function evalPopDensity(x, z, hotspots) {
      let val = 0.08;
      for (let i = 0; i < hotspots.length; i++) {
        const h = hotspots[i];
        const d2 = (x - h.x) * (x - h.x) + (z - h.z) * (z - h.z);
        val += h.weight * Math.exp(-d2 / (2 * h.radius * h.radius));
      }
      return val;
    }

    function precomputeLSystem(params, seed, customHotspots) {
      const rand = M.mulberry32(seed + 37);
      const env = createEnv(seed, params.terrainRelief);

      const hotspots = customHotspots && customHotspots.length
        ? customHotspots.map((h) => Object.assign({}, h))
        : [
            { x: -3.2 + (rand() - 0.5) * 1.4, z: -2.6 + (rand() - 0.5) * 1.2, radius: 4.4, weight: 1.35 },
            { x: 4.6 + (rand() - 0.5) * 1.2, z: -1.4 + (rand() - 0.5) * 1.2, radius: 4.0, weight: 1.15 },
            { x: -0.6 + (rand() - 0.5) * 1.2, z: -6.2 + (rand() - 0.5) * 1.0, radius: 3.6, weight: 0.95 }
          ];

      const maxGen = Math.round(params.generations);
      const branchDeg = params.branchAngle;
      const goalWeight = params.goalAttract;
      const segLen = 1.45;
      const snapDist = 0.85;

      const nodeHash = new M.SpatialHash2D(1.0);
      const segments = [];
      const snapEvents = [];

      // Priority-like BFS queue of L-system turtle rewrite tasks
      const startX = -0.4;
      const startZ = -1.2;
      nodeHash.insert(startX, startZ, { id: 0 });

      const queue = [
        { x: startX, z: startZ, angle: 0, gen: 0, isMajor: true, symbol: 'R(0)' },
        { x: startX, z: startZ, angle: Math.PI, gen: 0, isMajor: true, symbol: 'R(0)' },
        { x: startX, z: startZ, angle: Math.PI * 0.5, gen: 0, isMajor: true, symbol: 'R(0)' },
        { x: startX, z: startZ, angle: -Math.PI * 0.5, gen: 0, isMajor: true, symbol: 'R(0)' }
      ];

      let segId = 0;
      const maxSegs = 230;

      while (queue.length > 0 && segments.length < maxSegs) {
        const cur = queue.shift();
        if (cur.gen > maxGen) continue;

        // Global Goal (Population Density) steering: sample 5 candidate angles within +-24°
        let bestAngle = cur.angle;
        let bestScore = -Infinity;
        const stepL = cur.isMajor ? segLen : segLen * 0.78;

        for (let k = -2; k <= 2; k++) {
          const candAng = cur.angle + k * 0.14;
          const tx = cur.x + Math.cos(candAng) * stepL;
          const tz = cur.z + Math.sin(candAng) * stepL;
          if (Math.abs(tx) > HALF_SIZE - 0.55 || Math.abs(tz) > HALF_SIZE - 0.55) continue;
          const pop = evalPopDensity(tx, tz, hotspots);
          const waterPen = env.isWater(tx, tz) ? (cur.isMajor ? -0.95 : -4.0) : 0;
          const straightBias = -Math.abs(k) * 0.08;
          const score = pop * goalWeight + waterPen + straightBias + (rand() - 0.5) * 0.08;
          if (score > bestScore) {
            bestScore = score;
            bestAngle = candAng;
          }
        }

        let nx = cur.x + Math.cos(bestAngle) * stepL;
        let nz = cur.z + Math.sin(bestAngle) * stepL;
        if (Math.abs(nx) > HALF_SIZE - 0.45 || Math.abs(nz) > HALF_SIZE - 0.45) continue;

        // Local constraint: minor street halts at water; major attempts straight bridge leap across river
        let isBridge = false;
        if (env.isWater(nx, nz)) {
          if (!cur.isMajor) continue;
          let bx = nx;
          let bz = nz;
          let landed = false;
          for (let b = 0; b < 4; b++) {
            bx += Math.cos(bestAngle) * 0.85;
            bz += Math.sin(bestAngle) * 0.85;
            if (Math.abs(bx) > HALF_SIZE - 0.6 || Math.abs(bz) > HALF_SIZE - 0.6) break;
            if (!env.isWater(bx, bz)) {
              nx = bx;
              nz = bz;
              landed = true;
              isBridge = true;
              break;
            }
          }
          if (!landed) continue;
        }

        // Local constraint: snap to existing nearby intersection to close city loops!
        let snapped = false;
        const near = nodeHash.findNearest(nx, nz, snapDist, (item) => {
          return Math.hypot(item.x - cur.x, item.y - cur.z) < 0.25;
        });
        if (near) {
          nx = near.x;
          nz = near.y;
          snapped = true;
          snapEvents.push({ x: nx, z: nz, order: segments.length });
        }

        if (Math.hypot(nx - cur.x, nz - cur.z) < 0.35) continue;

        segments.push({
          id: segId++,
          x0: cur.x,
          z0: cur.z,
          x1: nx,
          z1: nz,
          angle: Math.atan2(nz - cur.z, nx - cur.x),
          gen: cur.gen,
          isMajor: cur.isMajor,
          isBridge,
          snapped
        });

        if (snapped) continue; // closed loop cleanly, stop expanding this branch
        nodeHash.insert(nx, nz, { id: segId, x: nx, y: nz });

        // L-System Rewriting Rule: F → continue forward + probabilistic [+θ] / [-θ] side branches!
        const popHere = evalPopDensity(nx, nz, hotspots);
        const branchRad = (branchDeg * Math.PI) / 180;

        // Forward continuation
        if (cur.gen + 1 <= maxGen) {
          queue.push({
            x: nx,
            z: nz,
            angle: bestAngle + (rand() - 0.5) * 0.12,
            gen: cur.gen + 1,
            isMajor: cur.isMajor && cur.gen < 3,
            symbol: 'F'
          });
        }

        // Side branch left [+θ]
        const branchProb = M.clamp(0.42 + popHere * 0.36, 0.35, 0.92);
        if (cur.gen + 1 <= maxGen && rand() < branchProb) {
          queue.push({
            x: nx,
            z: nz,
            angle: bestAngle + branchRad + (rand() - 0.5) * 0.12,
            gen: cur.gen + 1,
            isMajor: cur.isMajor && cur.gen < 2 && rand() < 0.5,
            symbol: '[+F]'
          });
        }

        // Side branch right [-θ]
        if (cur.gen + 1 <= maxGen && rand() < branchProb * 0.92) {
          queue.push({
            x: nx,
            z: nz,
            angle: bestAngle - branchRad + (rand() - 0.5) * 0.12,
            gen: cur.gen + 1,
            isMajor: cur.isMajor && cur.gen < 2 && rand() < 0.45,
            symbol: '[-F]'
          });
        }
      }

      // Generate architectural buildings flanking completed L-System road segments
      const buildings = [];
      const bHash = new M.SpatialHash2D(0.95);
      segments.forEach((s) => {
        if (s.isBridge) return;
        const mx = (s.x0 + s.x1) * 0.5;
        const mz = (s.z0 + s.z1) * 0.5;
        const nx = -Math.sin(s.angle);
        const nz = Math.cos(s.angle);
        const offset = s.isMajor ? 0.72 : 0.56;
        for (const side of [-1, 1]) {
          const bx = mx + nx * offset * side;
          const bz = mz + nz * offset * side;
          if (Math.abs(bx) > HALF_SIZE - 0.8 || Math.abs(bz) > HALF_SIZE - 0.8) continue;
          const y = env.getHeight(bx, bz);
          if (y < WATER_LEVEL + 0.24) continue;
          if (bHash.findNearest(bx, bz, 0.74)) continue;
          const pop = evalPopDensity(bx, bz, hotspots);
          const h = 0.45 + pop * (1.55 + rand() * 1.45) + rand() * 0.35;
          buildings.push({
            x: bx,
            y,
            z: bz,
            w: 0.46 + rand() * 0.30,
            d: 0.44 + rand() * 0.28,
            h: M.clamp(h, 0.5, 4.1),
            angle: -s.angle,
            pop
          });
          bHash.insert(bx, bz, true);
        }
      });

      return { env, hotspots, segments, snapEvents, buildings };
    }

    function buildScene(scene3d, sim, params) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;

      // Layer 0: Sculpted Terrain + Shimmering River + Plinth
      const segs = 64;
      const terrainGeo = new THREE.PlaneGeometry(HALF_SIZE * 2, HALF_SIZE * 2, segs, segs);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position;
      const colors = [];
      const col = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = sim.env.getHeight(vx, vz);
        posAttr.setY(i, vy);
        if (vy < WATER_LEVEL + 0.02) {
          col.setHex(isObsidian ? 0x06162d : isDark ? 0x0c2240 : 0xdbeafe);
        } else {
          const t = M.clamp((vy - WATER_LEVEL) / 2.0, 0, 1);
          if (isObsidian) col.setRGB(M.lerp(0.06, 0.12, t), M.lerp(0.08, 0.16, t), M.lerp(0.15, 0.25, t));
          else if (isDark) col.setRGB(M.lerp(0.07, 0.15, t), M.lerp(0.13, 0.24, t), M.lerp(0.24, 0.37, t));
          else if (isGolden) col.setRGB(M.lerp(0.92, 0.82, t), M.lerp(0.88, 0.76, t), M.lerp(0.82, 0.68, t));
          else col.setRGB(M.lerp(0.94, 0.86, t), M.lerp(0.93, 0.87, t), M.lerp(0.91, 0.85, t));
        }
        colors.push(col.r, col.g, col.b);
      }
      terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      terrainGeo.computeVertexNormals();
      const terrainMesh = new THREE.Mesh(
        terrainGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: isDark ? 0.15 : 0.04 })
      );
      terrainMesh.receiveShadow = true;
      root.add(terrainMesh);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(HALF_SIZE * 2 + 0.32, 0.92, HALF_SIZE * 2 + 0.32),
        new THREE.MeshStandardMaterial({ color: isDark ? 0x071020 : 0x242830, roughness: 0.6 })
      );
      plinth.position.y = -0.96;
      plinth.receiveShadow = true;
      root.add(plinth);

      const waterTex = FX ? FX.getWaterShimmerTexture() : null;
      const waterMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(HALF_SIZE * 2 - 0.06, HALF_SIZE * 2 - 0.06).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x0ea5e9 : 0x3b82f6,
          emissive: isDark ? 0x0369a1 : 0x000000,
          emissiveIntensity: isDark ? 0.42 : 0,
          bumpMap: waterTex,
          bumpScale: 0.04,
          transparent: true,
          opacity: isDark ? 0.6 : 0.52,
          roughness: 0.15,
          metalness: 0.5
        })
      );
      waterMesh.position.y = WATER_LEVEL;
      root.add(waterMesh);

      // Layer 1: Population Density Hotspot Beacons & Heatmap Rings
      const popGroup = new THREE.Group();
      root.add(popGroup);
      const popBeacons = [];
      sim.hotspots.forEach((h) => {
        const y = Math.max(sim.env.getHeight(h.x, h.z), WATER_LEVEL + 0.2) + 0.25;
        const disc = new THREE.Mesh(
          new THREE.RingGeometry(0.4, h.radius * 0.55, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: isDark ? 0xfbbf24 : 0xd97706,
            transparent: true,
            opacity: isDark ? 0.35 : 0.28,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        disc.position.set(h.x, y, h.z);
        popGroup.add(disc);

        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: isDark ? 1.2 : 0.4 })
        );
        crystal.position.set(h.x, y + 1.15, h.z);
        popGroup.add(crystal);
        popBeacons.push({ disc, crystal });
      });

      // Layer 2: L-System Road Segments (pre-built for silky 60fps growth!)
      const roadGroup = new THREE.Group();
      root.add(roadGroup);

      const majMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0xff5a36 : 0xd93829,
        emissive: isDark ? 0xff4518 : 0x450a0a,
        emissiveIntensity: isDark ? 0.95 : 0.1,
        roughness: 0.35
      });
      const minMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x38bdf8 : 0x1a56c4,
        emissive: isDark ? 0x0284c7 : 0x000000,
        emissiveIntensity: isDark ? 0.55 : 0,
        roughness: 0.45
      });

      const segMeshes = sim.segments.map((s) => {
        const dx = s.x1 - s.x0;
        const dz = s.z1 - s.z0;
        const len = Math.hypot(dx, dz);
        const y0 = Math.max(sim.env.getHeight(s.x0, s.z0), WATER_LEVEL + 0.28) + 0.18;
        const y1 = Math.max(sim.env.getHeight(s.x1, s.z1), WATER_LEVEL + 0.28) + 0.18;
        const ym = Math.max(y0, y1) + (s.isBridge ? 0.32 : 0.04);

        const w = s.isMajor ? 0.34 : 0.19;
        const h = s.isMajor ? 0.14 : 0.09;
        const geo = new THREE.BoxGeometry(len, h, w);
        geo.translate(len * 0.5, 0, 0);
        const mesh = new THREE.Mesh(geo, s.isMajor ? majMat : minMat);
        mesh.position.set(s.x0, ym, s.z0);
        mesh.rotation.y = -s.angle;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.visible = false;
        roadGroup.add(mesh);
        return { mesh, seg: s, ym };
      });

      // Glowing Turtle Pen Sphere
      const turtleMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      turtleMesh.visible = false;
      roadGroup.add(turtleMesh);

      // Layer 3: Illuminated Architectural Buildings
      const buildingGroup = new THREE.Group();
      root.add(buildingGroup);
      const bldgMats = FX ? [0, 1, 2].map((v) => FX.createBuildingMaterial(theme, v)) : [new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })];
      const roofMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x38bdf8 : 0xdbe4ef, roughness: 0.5 });

      const bldgMeshes = sim.buildings.map((b, idx) => {
        const g = new THREE.Group();
        const boxGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
        boxGeo.translate(0, b.h * 0.5, 0);
        const wm = bldgMats[idx % bldgMats.length];
        const m = new THREE.Mesh(boxGeo, [wm, wm, roofMat, wm, wm, wm]);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        g.position.set(b.x, b.y - 0.03, b.z);
        g.rotation.y = b.angle;
        g.scale.set(1, 0.01, 1);
        g.visible = false;
        buildingGroup.add(g);
        return g;
      });

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, HALF_SIZE, HALF_SIZE, 6.8, isDark) : null;

      return {
        root,
        waterTex,
        popGroup,
        popBeacons,
        roadGroup,
        segMeshes,
        turtleMesh,
        buildingGroup,
        bldgMeshes,
        shockwaves,
        explodeGuides,
        lastDrawn: 0,
        lastSnaps: 0
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis, params } = state;
      const FX = PCGLab.FX;

      const p1End = 12;
      const p2End = 96;
      const roadFrac = step <= p1End ? 0 : M.clamp((step - p1End) / (p2End - p1End), 0, 1);
      const bldgFrac = step <= p2End ? 0 : M.clamp((step - p2End) / (maxSteps - p2End), 0, 1);

      const exactCount = roadFrac * sim.segments.length;
      const fullCount = Math.floor(exactCount);
      const partial = exactCount - fullCount;

      let curGen = 0;
      let activeTip = null;
      let snapCount = 0;

      vis.segMeshes.forEach((item, idx) => {
        if (idx < fullCount) {
          item.mesh.visible = true;
          item.mesh.scale.set(1, 1, 1);
          curGen = Math.max(curGen, item.seg.gen);
          if (item.seg.snapped) snapCount++;
        } else if (idx === fullCount && partial > 0.04) {
          item.mesh.visible = true;
          item.mesh.scale.set(Math.max(0.05, partial), 1, 1);
          curGen = Math.max(curGen, item.seg.gen);
          activeTip = {
            x: M.lerp(item.seg.x0, item.seg.x1, partial),
            y: item.ym + 0.25,
            z: M.lerp(item.seg.z0, item.seg.z1, partial)
          };
        } else {
          item.mesh.visible = false;
        }
      });

      if (activeTip) {
        vis.turtleMesh.visible = true;
        vis.turtleMesh.position.set(activeTip.x, activeTip.y, activeTip.z);
      } else {
        vis.turtleMesh.visible = false;
      }

      if (fullCount > vis.lastDrawn + 2) {
        vis.lastDrawn = fullCount;
        if (ctx.audio) ctx.audio.playPluck(M.clamp(fullCount / Math.max(1, sim.segments.length), 0, 1), 0.16);
      }
      if (snapCount > vis.lastSnaps) {
        const lastS = sim.snapEvents[Math.min(sim.snapEvents.length - 1, snapCount - 1)];
        if (lastS && vis.shockwaves) {
          vis.shockwaves.spawn(lastS.x, 0.55, lastS.z, { color: 0x22c55e, maxRadius: 1.8, duration: 0.7 });
        }
        if (ctx.audio) ctx.audio.playSnapChime();
        vis.lastSnaps = snapCount;
      }

      let risen = 0;
      const showBldg = params.showBuildings && bldgFrac > 0;
      vis.bldgMeshes.forEach((bm, idx) => {
        if (!showBldg) {
          bm.visible = false;
          return;
        }
        const st = (idx / Math.max(1, vis.bldgMeshes.length)) * 0.65;
        const lt = M.clamp((bldgFrac - st) / 0.35, 0, 1);
        if (lt <= 0) {
          bm.visible = false;
        } else {
          bm.visible = true;
          const ease = FX ? FX.easeOutBack(lt) : 1 - Math.pow(1 - lt, 3);
          bm.scale.set(1, Math.max(0.01, ease), 1);
          risen++;
        }
      });

      state.curGen = curGen;
      state.drawnSegs = fullCount;

      let narration = '';
      if (step <= p1End) {
        narration = '第 1 步 · 在地形上标记【人口密度热点】作为全局引力目标，L-System 海龟就位';
      } else if (step <= p2End) {
        narration = `第 2 步 · 迭代重写第【${curGen} 代】规则 F[+F]F[-F]：路网自动追逐人口热点、遇河架桥、遇路【吸附成环】`;
      } else {
        narration = `高潮时刻 · 沿 L-System 枝干长出【${risen} 栋城市建筑】，点击 3D 地形可随时空降新人口中心！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '重写代数', value: `Gen ${curGen}` },
          { label: '生长路段', value: fullCount },
          { label: '成环吸附', value: snapCount }
        ]
      });
    }

    return {
      id: 'road-lsystem',
      module: 'roads',
      badge: '02 · 道路网算法',
      title: '扩展 L-System 道路生长',
      subtitle: '字符串重写 + 海龟几何 + 人口引力目标与水域避让约束',
      formula: 'Axiom → F[+F]F[-F]   |   Turtle + Global Goal + Local Snap',
      takeaway: '最初用来模拟植物分枝的 L-System，被 Parish & Müller 加上「全局人口引力 + 局部遇水架桥/遇路吸附」两套规则后，让道路像树根一样自动长出一整座有机城市。',
      viralHook: {
        kicker: '🔥 SIGGRAPH 2001 开山鼻祖 · 用植物生长公式造城',
        headline: '画一棵树的数学公式，居然能【长出一座城市】？',
        subline: '揭秘现代游戏造城起点：扩展 L-System 海龟几何 + 人口引力！'
      },
      funFact: 'Yoav Parish 与 Pascal Müller 在 SIGGRAPH 2001 发表的《Procedural Modeling of Cities》是整个现代城市程序化生成（PCG）学科的开山之作，也是商业软件 Esri CityEngine 的直接起源——它第一次证明用短短几行植物分枝文法就能生成整个曼哈顿路网！',
      voiceoverScript: '【0-3秒钩子】你敢信吗？科学家当年用来画树枝分叉的数学公式，稍微改两行，就能直接长出一座真实城市！\n【原理揭秘】这就是 SIGGRAPH 2001 开山神作——扩展 L-System！一只看不见的「数学海龟」每走一步就按规则左右分枝，同时嗅探高人口密度热点主动拐弯。\n【视觉高潮】遇到河流自动停岸或架桥，碰到已有马路瞬间吸附闭合十字路口，最后沿街拔起成片大楼！\n【互动结尾】点击地图任何角落空降新商圈，看全城路网立刻朝你疯长！',
      viralTags: ['#LSystem', '#程序化城市', '#3D科普', '#SIGGRAPH', '#算法之美'],
      cameraChoreography: [
        { t: 0.0, pos: [22, 23, 22], target: [0, 0.3, 0] },
        { t: 0.45, pos: [16, 15, 20], target: [0, 0.6, 0] },
        { t: 0.85, pos: [-17, 14.5, 19], target: [0, 1.0, 0] },
        { t: 1.0, pos: [-21, 18.5, 18.5], target: [0, 0.9, 0] }
      ],
      tags: ['Parish & Müller SIGGRAPH 2001', 'CityEngine 起源算法', '✅ 点击地形可新增人口增长核'],
      docAnchor: '#alg-roads',
      maxSteps: 130,
      legend: [
        { color: '#d93829', label: 'L-System 主干枝' },
        { color: '#1a56c4', label: '分枝次干道' },
        { color: '#f59e0b', label: '人口引力热点' },
        { color: '#22c55e', label: '十字路口吸附' }
      ],
      interactionHint: '💡 互动彩蛋：左键点击 3D 地形任意位置空降新的「人口增长核」，实时观看 L-System 道路分枝朝新商圈拐弯生长！',
      params: [
        { key: 'generations', label: 'L-System 重写代数', min: 4, max: 9, step: 1, value: 7 },
        { key: 'branchAngle', label: '分枝夹角 θ (°)', min: 55, max: 105, step: 5, value: 85 },
        { key: 'goalAttract', label: '人口热点引力权重', min: 0.2, max: 2.2, step: 0.2, value: 1.2 },
        { key: 'terrainRelief', label: '地形起伏强度', min: 0.0, max: 1.6, step: 0.1, value: 0.75 },
        { key: 'showBuildings', label: '最终阶段生长 3D 建筑', type: 'checkbox', value: true }
      ],

      init(ctx) {
        const custom = state && state.preserveHotspots ? state.customHotspots : null;
        const sim = precomputeLSystem(ctx.params, ctx.seed, custom);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim, ctx.params);
        state = {
          sim,
          vis,
          params: Object.assign({}, ctx.params),
          customHotspots: custom || null,
          preserveHotspots: false,
          curGen: 0,
          drawnSegs: 0,
          pulseTime: 0
        };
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

      // 4-Layer Explosion: Terrain/River (0) -> Population Hotspots (1.9) -> L-System Road Tree (3.9) -> Buildings (6.2)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.popGroup.position.y = e * 1.9;
        v.roadGroup.position.y = e * 3.9;
        v.buildingGroup.position.y = e * 6.2;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        state.vis.popBeacons.forEach((b, i) => {
          b.crystal.rotation.y += dt * 1.8;
          const s = 1 + Math.sin(state.pulseTime * 3.0 + i) * 0.12;
          b.disc.scale.set(s, s, 1);
        });
        if (state.vis.waterTex) state.vis.waterTex.offset.x += dt * 0.08;
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
      },

      onGroundClick(pt, ctx) {
        if (!state) return;
        if (Math.abs(pt.x) > HALF_SIZE - 0.8 || Math.abs(pt.z) > HALF_SIZE - 0.8) return;
        const next = state.sim.hotspots.slice();
        if (next.length >= 5) next.shift();
        next.push({ x: pt.x, z: pt.z, radius: 4.5, weight: 1.65 });
        state.customHotspots = next;
        state.preserveHotspots = true;
        if (ctx.audio) ctx.audio.playSnapChime();
        ctx.restartAndPlay();
      },

      onResetCustom() {
        if (state) {
          state.customHotspots = null;
          state.preserveHotspots = false;
        }
      },

      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const gen = (state && state.curGen) || 0;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('L-System 重写规则栈', 12, 9);

        LSYS_RULES.forEach((line, idx) => {
          const y = 30 + idx * 21;
          const active = idx === Math.min(4, Math.floor(gen / 2));
          if (active) {
            g.fillStyle = isDark ? 'rgba(217,56,41,0.28)' : 'rgba(217,56,41,0.12)';
            g.fillRect(8, y - 2, w - 16, 18);
          }
          g.font = `${active ? '700' : '500'} 10px "Consolas",monospace`;
          g.fillStyle = active ? '#d93829' : muted;
          g.fillText((active ? '▶ ' : '· ') + line, 12, y);
        });
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
