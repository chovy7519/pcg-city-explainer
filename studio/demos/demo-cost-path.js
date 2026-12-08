/* ==========================================================================
 * Demo Card 06: Anisotropic Cost-Field Shortest Path / Grid A*
 * Reference: Hart, Nilsson & Raphael 1968
 *            Galin et al., Procedural Generation of Roads, Eurographics 2010
 *
 * Real solver: seeded terrain -> directed slope/water edge costs -> binary-heap A*
 * Every HUD number, explored cell, path segment, bridge pier and tunnel shell
 * is derived from that solve. No keyframed fake search or fake path coordinates.
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const GRID_N = 34;
  const HALF_SIZE = 10.2;
  const WORLD_SIZE = HALF_SIZE * 2;
  const CELL = WORLD_SIZE / (GRID_N - 1);
  const WATER_LEVEL = 0.12;
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2], [-1, -1, Math.SQRT2]
  ];

  function cellId(gx, gz) {
    return gz * GRID_N + gx;
  }

  function clamp01(v) {
    return M.clamp(v, 0, 1);
  }

  function fmt(v, digits) {
    if (!Number.isFinite(v)) return '—';
    return v.toFixed(digits === undefined ? 1 : digits);
  }

  function paletteFor(theme) {
    if (theme === 'blueprint') {
      return {
        plinth: 0x071426,
        terrainLow: 0x0b3450,
        terrainHigh: 0x236783,
        rock: 0x3d8ba3,
        riverbed: 0x071d31,
        water: 0x0e719c,
        waterEdge: 0x67e8f9,
        road: 0x0b1d2d,
        roadSide: 0x38bdf8,
        path: 0xff7043,
        stripe: 0xfbbf24,
        start: 0x38bdf8,
        goal: 0xff7043,
        costLow: 0x0e7490,
        costMid: 0x38bdf8,
        costHigh: 0xfbbf24,
        waterCost: 0x1d4ed8,
        explored: 0x1d4ed8,
        open: 0x67e8f9,
        current: 0xfbbf24,
        fill: 0x1e4e68,
        tunnel: 0x07111f,
        portal: 0x67e8f9,
        grid: 0x67e8f9
      };
    }
    if (theme === 'obsidian') {
      return {
        plinth: 0x05070d,
        terrainLow: 0x101827,
        terrainHigh: 0x334155,
        rock: 0x475569,
        riverbed: 0x050b16,
        water: 0x075985,
        waterEdge: 0x38bdf8,
        road: 0x0b0f17,
        roadSide: 0x64748b,
        path: 0xff5a36,
        stripe: 0xfbbf24,
        start: 0x38bdf8,
        goal: 0xff4d2e,
        costLow: 0x0f766e,
        costMid: 0x0891b2,
        costHigh: 0xf97316,
        waterCost: 0x1e40af,
        explored: 0x1e3a8a,
        open: 0x22d3ee,
        current: 0xfbbf24,
        fill: 0x1e293b,
        tunnel: 0x05070c,
        portal: 0xf59e0b,
        grid: 0x64748b
      };
    }
    if (theme === 'golden') {
      return {
        plinth: 0x2b241e,
        terrainLow: 0xb39a70,
        terrainHigh: 0xe2cfad,
        rock: 0xc0a17a,
        riverbed: 0x6f6658,
        water: 0x43899b,
        waterEdge: 0xa5f3fc,
        road: 0x493a2e,
        roadSide: 0xd6c3a5,
        path: 0xd93829,
        stripe: 0xfbbf24,
        start: 0x1a56c4,
        goal: 0xd93829,
        costLow: 0x5f8f79,
        costMid: 0xd6a84b,
        costHigh: 0xc2412d,
        waterCost: 0x2563eb,
        explored: 0x1a56c4,
        open: 0x0891b2,
        current: 0xf59e0b,
        fill: 0x8b7355,
        tunnel: 0x33291f,
        portal: 0xe7c98f,
        grid: 0x7c5e3c
      };
    }
    return {
      plinth: 0x26333d,
      terrainLow: 0x91aa91,
      terrainHigh: 0xd8d1c2,
      rock: 0xb5aa99,
      riverbed: 0x7d877d,
      water: 0x3d91b4,
      waterEdge: 0xbae6fd,
      road: 0x34414b,
      roadSide: 0xd8dee2,
      path: 0xd93829,
      stripe: 0xfbbf24,
      start: 0x1a56c4,
      goal: 0xd93829,
      costLow: 0x3f8f83,
      costMid: 0xd5a83f,
      costHigh: 0xd93829,
      waterCost: 0x2563eb,
      explored: 0x1a56c4,
      open: 0x0891b2,
      current: 0xfbbf24,
      fill: 0x8b938d,
      tunnel: 0x27313a,
      portal: 0xcbd5e1,
      grid: 0x526575
    };
  }

  function createCard() {
    let state = null;

    function cellWorld(gx, gz) {
      return {
        x: (gx / (GRID_N - 1) - 0.5) * WORLD_SIZE,
        z: (gz / (GRID_N - 1) - 0.5) * WORLD_SIZE
      };
    }

    function precompute(params, seed, goalOverride) {
      // Mulberry32 is the only random source used by this card.
      const rand = M.mulberry32(seed);
      const noise = M.createNoise2D(seed + 101);
      const phase = rand() * Math.PI * 2;
      const peakAJitter = (rand() - 0.5) * 1.1;
      const peakBJitter = (rand() - 0.5) * 0.9;
      const relief = Number(params.terrainRelief) || 1;
      const slopeWeight = Number(params.slopeWeight) || 0;
      const waterWeight = Number(params.waterWeight) || 0;
      const total = GRID_N * GRID_N;

      const start = { gx: 3, gz: GRID_N - 5 };
      const defaultGoal = { gx: GRID_N - 5, gz: 5 };
      const goal = goalOverride || defaultGoal;
      const startWorld = cellWorld(start.gx, start.gz);
      const goalWorld = cellWorld(goal.gx, goal.gz);

      const heights = new Float64Array(total);
      const gradX = new Float64Array(total);
      const gradZ = new Float64Array(total);
      const gradMag = new Float64Array(total);
      const waterDepth = new Float64Array(total);
      const water = new Uint8Array(total);

      function riverCenter(z) {
        return 1.25 + Math.sin(z * 0.25 + phase) * 1.55 + Math.sin(z * 0.57 - phase) * 0.32;
      }

      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const id = cellId(gx, gz);
          const p = cellWorld(gx, gz);
          const n = noise.fbm(p.x * 0.105, p.z * 0.105, 4, 2.03, 0.5);
          let h = 0.42 + relief * (0.72 + (n + 0.48) * 1.28);

          const dx1 = p.x - (-3.6 + peakAJitter);
          const dz1 = p.z - (3.2);
          h += relief * 2.55 * Math.exp(-(dx1 * dx1 + dz1 * dz1) / 15.5);

          const dx2 = p.x - (4.6 + peakBJitter);
          const dz2 = p.z - (-3.4);
          h += relief * 1.85 * Math.exp(-(dx2 * dx2 + dz2 * dz2) / 10.8);

          // A continuous meandering river valley, carved after the hills.
          const rv = Math.abs(p.x - riverCenter(p.z));
          const valley = 1 - M.smoothstep(0.82, 2.2, rv);
          const riverBed = -0.40 + noise.fbm(p.x * 0.4, p.z * 0.4, 2) * 0.08;
          h = M.lerp(h, riverBed, valley);

          // Small engineered clearings at route endpoints, not a fake path.
          const ds = Math.hypot(p.x - startWorld.x, p.z - startWorld.z);
          const dg = Math.hypot(p.x - goalWorld.x, p.z - goalWorld.z);
          h = M.lerp(h, 0.72, Math.exp(-(ds * ds) / 2.0) * 0.92);
          h = M.lerp(h, 0.76, Math.exp(-(dg * dg) / 2.0) * 0.92);

          heights[id] = h;
          if (h < WATER_LEVEL) {
            water[id] = 1;
            waterDepth[id] = M.clamp((WATER_LEVEL - h) / 1.25, 0.12, 1.65);
          }
        }
      }

      // Central-difference terrain gradient in world units.
      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const id = cellId(gx, gz);
          const xl = cellId(Math.max(0, gx - 1), gz);
          const xr = cellId(Math.min(GRID_N - 1, gx + 1), gz);
          const zd = cellId(gx, Math.max(0, gz - 1));
          const zu = cellId(gx, Math.min(GRID_N - 1, gz + 1));
          gradX[id] = (heights[xr] - heights[xl]) / (2 * CELL);
          gradZ[id] = (heights[zu] - heights[zd]) / (2 * CELL);
          gradMag[id] = Math.hypot(gradX[id], gradZ[id]);
        }
      }

      function edgeCost(from, to, length) {
        const a = heights[from];
        const b = heights[to];
        const grade = (b - a) / length;
        const uphill = Math.max(0, grade);
        const downhill = Math.max(0, -grade);
        const slope =
          0.52 * (gradMag[from] * gradMag[from] + gradMag[to] * gradMag[to]) * 0.5 +
          1.55 * uphill * uphill +
          0.20 * downhill * downhill;

        let waterFactor = 0;
        if (water[from] || water[to]) {
          const depth = Math.max(waterDepth[from], waterDepth[to]);
          waterFactor = 0.42 + depth * 1.35;
        }

        // Directed cost: reversing an edge changes the uphill/downhill term.
        return length * (1 + slopeWeight * slope + waterWeight * waterFactor);
      }

      function heuristic(id) {
        const gx = id % GRID_N;
        const gz = Math.floor(id / GRID_N);
        return Math.hypot(goal.gx - gx, goal.gz - gz) * CELL;
      }

      const startId = cellId(start.gx, start.gz);
      const goalId = cellId(goal.gx, goal.gz);
      const gScore = new Float64Array(total).fill(Infinity);
      const cameFrom = new Int32Array(total).fill(-1);
      const cameCost = new Float64Array(total);
      const closed = new Uint8Array(total);
      const events = [];
      gScore[startId] = 0;

      const heap = new M.MinHeap((node) => node.f);
      heap.push({ id: startId, g: 0, f: heuristic(startId) });

      while (heap.size > 0) {
        const cur = heap.pop();
        if (closed[cur.id] || cur.g !== gScore[cur.id]) continue;
        closed[cur.id] = 1;

        const event = {
          id: cur.id,
          g: cur.g,
          f: cur.g + heuristic(cur.id),
          relaxed: []
        };
        events.push(event);
        if (cur.id === goalId) break;

        const cgx = cur.id % GRID_N;
        const cgz = Math.floor(cur.id / GRID_N);
        for (let d = 0; d < DIRS.length; d++) {
          const ngx = cgx + DIRS[d][0];
          const ngz = cgz + DIRS[d][1];
          if (ngx < 0 || ngx >= GRID_N || ngz < 0 || ngz >= GRID_N) continue;
          const nid = cellId(ngx, ngz);
          if (closed[nid]) continue;

          // No diagonal corner-cutting through two water cells.
          if (DIRS[d][0] !== 0 && DIRS[d][1] !== 0) {
            const ax = cellId(cgx + DIRS[d][0], cgz);
            const bz = cellId(cgx, cgz + DIRS[d][1]);
            if (water[ax] && water[bz]) continue;
          }

          const length = CELL * DIRS[d][2];
          const stepCost = edgeCost(cur.id, nid, length);
          if (!Number.isFinite(stepCost) || stepCost < 0) continue;
          const tentative = cur.g + stepCost;
          if (tentative < gScore[nid] - 1e-9) {
            gScore[nid] = tentative;
            cameFrom[nid] = cur.id;
            cameCost[nid] = stepCost;
            const h = heuristic(nid);
            const node = { id: nid, g: tentative, f: tentative + h };
            heap.push(node);
            event.relaxed.push({ id: nid, g: tentative, f: node.f });
          }
        }
      }

      const pathIds = [];
      if (startId === goalId || cameFrom[goalId] !== -1) {
        let c = goalId;
        while (c !== -1) {
          pathIds.push(c);
          if (c === startId) break;
          c = cameFrom[c];
        }
        pathIds.reverse();
      }

      const pathEdges = [];
      let pathLength = 0;
      let maxUphill = 0;
      let maxGradient = 0;
      let waterPathCells = 0;
      let cutCells = 0;
      let fillCells = 0;
      let tunnelCells = 0;

      for (let i = 0; i < pathIds.length; i++) {
        if (water[pathIds[i]]) waterPathCells++;
        maxGradient = Math.max(maxGradient, gradMag[pathIds[i]]);
        if (i > 0) {
          const from = pathIds[i - 1];
          const to = pathIds[i];
          const a = cellWorld(from % GRID_N, Math.floor(from / GRID_N));
          const b = cellWorld(to % GRID_N, Math.floor(to / GRID_N));
          const horizontal = Math.hypot(b.x - a.x, b.z - a.z);
          const uphill = Math.max(0, (heights[to] - heights[from]) / horizontal);
          maxUphill = Math.max(maxUphill, uphill);
          pathLength += horizontal;
          pathEdges.push({
            from,
            to,
            cost: cameCost[to],
            length: horizontal,
            grade: (heights[to] - heights[from]) / horizontal,
            water: !!(water[from] || water[to])
          });
        }
      }

      // Vertical alignment design: diffuse the original ground profile over
      // the route to balance cuts and fills. Water crossings stay flat at a
      // fixed bridge deck elevation. The A* edge costs above still use the
      // original terrain, so smoothing cannot retroactively fake the solve.
      const roadY = pathIds.map((id) => water[id] ? WATER_LEVEL + 0.48 : Math.max(WATER_LEVEL + 0.18, heights[id] + 0.16));
      for (let pass = 0; pass < 12; pass++) {
        const previous = roadY.slice();
        for (let i = 1; i < roadY.length - 1; i++) {
          const id = pathIds[i];
          if (water[id]) continue;
          roadY[i] = previous[i - 1] * 0.25 + previous[i] * 0.50 + previous[i + 1] * 0.25;
          roadY[i] = Math.max(WATER_LEVEL + 0.20, roadY[i]);
        }
      }

      const pathKinds = pathIds.map((id, i) => {
        if (water[id]) return 'bridge';
        const cut = heights[id] - roadY[i];
        if (cut > 0.52) {
          tunnelCells++;
          return 'tunnel';
        }
        if (cut > 0.30) {
          cutCells++;
          return 'cut';
        }
        if (roadY[i] - heights[id] > 0.32) {
          fillCells++;
          return 'fill';
        }
        return 'road';
      });

      // Precompute a real terrain-cutting target for every heightfield vertex.
      // Construction progress interpolates the actual vertex Y toward this design surface.
      const carveTargets = new Float64Array(heights);
      if (pathEdges.length) {
        for (let gz = 0; gz < GRID_N; gz++) {
          for (let gx = 0; gx < GRID_N; gx++) {
            const id = cellId(gx, gz);
            if (water[id]) continue;
            // Keep the perimeter skirt welded to the heightfield boundary.
            if (gx === 0 || gz === 0 || gx === GRID_N - 1 || gz === GRID_N - 1) continue;
            const p = cellWorld(gx, gz);
            let bestD2 = Infinity;
            let bestT = 0;
            let bestEdge = -1;
            for (let ei = 0; ei < pathEdges.length; ei++) {
              const edge = pathEdges[ei];
              const aId = edge.from;
              const bId = edge.to;
              const a = cellWorld(aId % GRID_N, Math.floor(aId / GRID_N));
              const b = cellWorld(bId % GRID_N, Math.floor(bId / GRID_N));
              const vx = b.x - a.x;
              const vz = b.z - a.z;
              const l2 = vx * vx + vz * vz || 1;
              const t = clamp01(((p.x - a.x) * vx + (p.z - a.z) * vz) / l2);
              const qx = a.x + vx * t;
              const qz = a.z + vz * t;
              const d2 = (p.x - qx) * (p.x - qx) + (p.z - qz) * (p.z - qz);
              if (d2 < bestD2) {
                bestD2 = d2;
                bestT = t;
                bestEdge = ei;
              }
            }
            if (bestEdge < 0 || bestD2 > 1.25 * 1.25) continue;
            const edge = pathEdges[bestEdge];
            const ai = bestEdge;
            const bi = bestEdge + 1;
            const designY = M.lerp(roadY[ai], roadY[bi], bestT) - 0.13;
            if (heights[id] <= designY) continue;
            const d = Math.sqrt(bestD2);
            const influence = (1 - M.smoothstep(0.38, 1.22, d)) * 0.94;
            carveTargets[id] = M.lerp(heights[id], designY, influence);
          }
        }
      }

      return {
        params: { slopeWeight, waterWeight, relief },
        start,
        goal,
        startId,
        goalId,
        heights,
        gradX,
        gradZ,
        gradMag,
        water,
        waterDepth,
        edgeCost,
        events,
        gScore,
        pathIds,
        pathEdges,
        pathKinds,
        roadY,
        carveTargets,
        totalCost: gScore[goalId],
        pathLength,
        maxUphill,
        maxGradient,
        waterPathCells,
        cutCells,
        fillCells,
        tunnelCells
      };
    }

    function buildScene(scene3d, sim, params) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const pal = paletteFor(scene3d.theme);
      const isDark = scene3d.isDarkTheme();
      const dummy = new THREE.Object3D();
      const tempColor = new THREE.Color();
      let waterTexture = null;

      const terrainGroup = new THREE.Group();
      const costGroup = new THREE.Group();
      const searchGroup = new THREE.Group();
      const pathGroup = new THREE.Group();
      const structureGroup = new THREE.Group();
      root.add(terrainGroup, costGroup, searchGroup, pathGroup, structureGroup);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(WORLD_SIZE + 1.0, 0.82, WORLD_SIZE + 1.0),
        new THREE.MeshStandardMaterial({
          color: pal.plinth,
          roughness: 0.74,
          metalness: isDark ? 0.28 : 0.06
        })
      );
      plinth.position.y = -0.96;
      plinth.receiveShadow = true;
      terrainGroup.add(plinth);

      // Heightfield terrain with theme-specific geological vertex colors.
      const positions = [];
      const colors = [];
      const indices = [];
      const cLow = new THREE.Color(pal.terrainLow);
      const cHigh = new THREE.Color(pal.terrainHigh);
      const cRock = new THREE.Color(pal.rock);
      const cRiver = new THREE.Color(pal.riverbed);
      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const id = cellId(gx, gz);
          const p = cellWorld(gx, gz);
          const h = sim.heights[id];
          positions.push(p.x, h, p.z);
          const elevationT = clamp01((h + 0.15) / 3.7);
          tempColor.copy(cLow).lerp(cHigh, elevationT);
          if (sim.gradMag[id] > 0.72 && !sim.water[id]) {
            tempColor.lerp(cRock, clamp01((sim.gradMag[id] - 0.72) / 1.2) * 0.58);
          }
          if (sim.water[id]) tempColor.copy(cRiver);
          colors.push(tempColor.r, tempColor.g, tempColor.b);
        }
      }
      for (let gz = 0; gz < GRID_N - 1; gz++) {
        for (let gx = 0; gx < GRID_N - 1; gx++) {
          const a = cellId(gx, gz);
          const b = cellId(gx + 1, gz);
          const c = cellId(gx, gz + 1);
          const d = cellId(gx + 1, gz + 1);
          indices.push(a, c, b, b, c, d);
        }
      }
      const terrainGeo = new THREE.BufferGeometry();
      terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      terrainGeo.setIndex(indices);
      terrainGeo.computeVertexNormals();
      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: isDark ? 0.08 : 0.02,
        flatShading: true
      });
      const terrain = new THREE.Mesh(terrainGeo, terrainMat);
      terrain.receiveShadow = true;
      terrain.castShadow = true;
      terrainGroup.add(terrain);

      // Vertical perimeter skirt keeps the sample grid reading as a solid
      // architectural terrain model instead of a floating paper sheet.
      const skirtPositions = [];
      const skirtIndices = [];
      function appendSkirtEdge(ids) {
        for (let i = 0; i < ids.length - 1; i++) {
          const aId = ids[i];
          const bId = ids[i + 1];
          const a = cellWorld(aId % GRID_N, Math.floor(aId / GRID_N));
          const b = cellWorld(bId % GRID_N, Math.floor(bId / GRID_N));
          const yA = sim.heights[aId];
          const yB = sim.heights[bId];
          const base = skirtPositions.length / 3;
          skirtPositions.push(a.x, yA, a.z, b.x, yB, b.z, a.x, -0.58, a.z, b.x, -0.58, b.z);
          skirtIndices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
      }
      const south = [];
      const north = [];
      const west = [];
      const east = [];
      for (let i = 0; i < GRID_N; i++) {
        south.push(cellId(i, 0));
        north.push(cellId(i, GRID_N - 1));
        west.push(cellId(0, i));
        east.push(cellId(GRID_N - 1, i));
      }
      appendSkirtEdge(south);
      appendSkirtEdge(north);
      appendSkirtEdge(west);
      appendSkirtEdge(east);
      const skirtGeo = new THREE.BufferGeometry();
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPositions, 3));
      skirtGeo.setIndex(skirtIndices);
      skirtGeo.computeVertexNormals();
      const skirtMat = new THREE.MeshStandardMaterial({
        color: pal.riverbed,
        roughness: 0.92,
        metalness: isDark ? 0.16 : 0.03,
        side: THREE.DoubleSide
      });
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      terrainGroup.add(skirt);

      const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE + 0.12, WORLD_SIZE + 0.12);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: pal.water,
        roughness: 0.24,
        metalness: isDark ? 0.38 : 0.12,
        transparent: true,
        opacity: isDark ? 0.78 : 0.68,
        depthWrite: false
      });
      if (PCGLab.FX && PCGLab.FX.getWaterShimmerTexture) {
        const waterTex = PCGLab.FX.getWaterShimmerTexture();
        waterTex.wrapS = THREE.RepeatWrapping;
        waterTex.wrapT = THREE.RepeatWrapping;
        waterTex.repeat.set(4, 4);
        waterMat.map = waterTex;
        waterTexture = waterTex;
      }
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.y = WATER_LEVEL;
      water.renderOrder = 2;
      terrainGroup.add(water);

      // Static slope/water cost heat cells.
      const total = GRID_N * GRID_N;
      const costGeo = new THREE.BoxGeometry(CELL * 0.86, 0.032, CELL * 0.86);
      const costMat = new THREE.MeshStandardMaterial({
        color: 0xdce5ec,
        roughness: 0.72,
        transparent: true,
        opacity: params.showCostField === false ? 0 : (isDark ? 0.64 : 0.54),
        depthWrite: false
      });
      const costMesh = new THREE.InstancedMesh(costGeo, costMat, total);
      costMesh.frustumCulled = false;
      costMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      const costLow = new THREE.Color(pal.costLow);
      const costMid = new THREE.Color(pal.costMid);
      const costHigh = new THREE.Color(pal.costHigh);
      const waterCost = new THREE.Color(pal.waterCost);

      for (let id = 0; id < total; id++) {
        const gx = id % GRID_N;
        const gz = Math.floor(id / GRID_N);
        const p = cellWorld(gx, gz);
        dummy.position.set(p.x, sim.water[id] ? WATER_LEVEL + 0.045 : sim.heights[id] + 0.075, p.z);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        costMesh.setMatrixAt(id, dummy.matrix);

        if (sim.water[id]) {
          tempColor.copy(waterCost).lerp(costMid, clamp01(sim.waterDepth[id] / 1.65) * 0.35);
        } else {
          const slopeT = clamp01(sim.gradMag[id] / 1.65);
          if (slopeT < 0.55) tempColor.copy(costLow).lerp(costMid, slopeT / 0.55);
          else tempColor.copy(costMid).lerp(costHigh, (slopeT - 0.55) / 0.45);
        }
        costMesh.setColorAt(id, tempColor);
      }
      costMesh.instanceMatrix.needsUpdate = true;
      if (costMesh.instanceColor) costMesh.instanceColor.needsUpdate = true;
      costGroup.add(costMesh);

      // Dynamic A* closed/open-set layer. All matrices and colors are updated
      // from the solver's actual event replay during scrubbing.
      const searchGeo = new THREE.BoxGeometry(CELL * 0.92, 0.055, CELL * 0.92);
      const searchMat = new THREE.MeshBasicMaterial({
        color: 0xdde7ef,
        transparent: true,
        opacity: isDark ? 0.88 : 0.78,
        depthWrite: false
      });
      const searchMesh = new THREE.InstancedMesh(searchGeo, searchMat, total);
      searchMesh.frustumCulled = false;
      searchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      searchGroup.add(searchMesh);

      const startColor = new THREE.Color(pal.start);
      const goalColor = new THREE.Color(pal.goal);
      const markerRings = [];

      function addEndpointMarker(gx, gz, color, isGoal) {
        const p = cellWorld(gx, gz);
        const y = sim.heights[cellId(gx, gz)] + 0.23;
        const ringMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.61, 32), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.x, y, p.z);
        searchGroup.add(ring);

        const beamMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.075, 1.55, 8), beamMat);
        beam.position.set(p.x, y + 0.76, p.z);
        searchGroup.add(beam);
        markerRings.push({ ring, beam, isGoal, phase: isGoal ? 1.7 : 0.4 });
      }

      addEndpointMarker(sim.start.gx, sim.start.gz, pal.start, false);
      addEndpointMarker(sim.goal.gx, sim.goal.gz, pal.goal, true);

      // One mesh group per actual A* path edge.
      const unitBox = new THREE.BoxGeometry(1, 1, 1);
      const roadMat = new THREE.MeshStandardMaterial({
        color: pal.road,
        roughness: 0.78,
        metalness: 0.08
      });
      const stripeMat = new THREE.MeshBasicMaterial({ color: pal.stripe });
      const pathEdges = [];
      const xAxis = new THREE.Vector3(1, 0, 0);
      for (let i = 0; i < sim.pathEdges.length; i++) {
        const edge = sim.pathEdges[i];
        const a = cellWorld(edge.from % GRID_N, Math.floor(edge.from / GRID_N));
        const b = cellWorld(edge.to % GRID_N, Math.floor(edge.to / GRID_N));
        const ia = sim.pathIds.indexOf(edge.from);
        const ib = sim.pathIds.indexOf(edge.to);
        const ya = sim.roadY[Math.max(0, ia)];
        const yb = sim.roadY[Math.max(0, ib)];
        const dir = new THREE.Vector3(b.x - a.x, yb - ya, b.z - a.z);
        const len = dir.length() || 1;
        const group = new THREE.Group();
        group.position.set((a.x + b.x) * 0.5, (ya + yb) * 0.5, (a.z + b.z) * 0.5);
        group.quaternion.setFromUnitVectors(xAxis, dir.normalize());

        const deck = new THREE.Mesh(unitBox, roadMat);
        deck.scale.set(len + 0.045, 0.12, 0.76);
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);

        const stripe = new THREE.Mesh(unitBox, stripeMat);
        stripe.scale.set(len * 0.86, 0.018, 0.065);
        stripe.position.y = 0.071;
        group.add(stripe);

        group.visible = false;
        pathGroup.add(group);
        pathEdges.push(group);
      }

      // Deterministic traffic motes; unlike generic FX particles these never
      // call Math.random(), preserving seed reproducibility.
      const trafficRand = M.mulberry32((Number(params.seed) || 42) + 909);
      const cumulative = [0];
      for (let i = 1; i < sim.pathIds.length; i++) {
        const a = cellWorld(sim.pathIds[i - 1] % GRID_N, Math.floor(sim.pathIds[i - 1] / GRID_N));
        const b = cellWorld(sim.pathIds[i] % GRID_N, Math.floor(sim.pathIds[i] / GRID_N));
        cumulative.push(cumulative[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
      }
      const trafficCount = 30;
      const trafficPositions = new Float32Array(trafficCount * 3);
      const trafficGeo = new THREE.BufferGeometry();
      trafficGeo.setAttribute('position', new THREE.BufferAttribute(trafficPositions, 3));
      const trafficMat = new THREE.PointsMaterial({
        color: 0xfde68a,
        size: 0.20,
        map: PCGLab.FX && PCGLab.FX.getGlowTexture ? PCGLab.FX.getGlowTexture() : null,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      });
      const trafficPoints = new THREE.Points(trafficGeo, trafficMat);
      trafficPoints.frustumCulled = false;
      trafficPoints.visible = false;
      pathGroup.add(trafficPoints);
      const trafficParticles = [];
      const totalRouteLength = cumulative[cumulative.length - 1] || 1;
      for (let i = 0; i < trafficCount; i++) {
        trafficParticles.push({
          distance: (i / trafficCount) * totalRouteLength + trafficRand() * 0.8,
          speed: 1.15 + trafficRand() * 1.25,
          direction: trafficRand() < 0.5 ? 1 : -1
        });
      }

      // Physical bridge piers, fill embankments, tunnel shells and portal arches.
      const structureItems = [];
      const pierMat = new THREE.MeshStandardMaterial({ color: pal.fill, roughness: 0.86 });
      const tunnelMat = new THREE.MeshStandardMaterial({
        color: pal.tunnel,
        roughness: 0.9,
        metalness: 0.08,
        transparent: true,
        opacity: 0.88
      });
      const portalMat = new THREE.MeshStandardMaterial({
        color: pal.portal,
        roughness: 0.62,
        metalness: isDark ? 0.25 : 0.08,
        emissive: isDark ? pal.portal : 0x000000,
        emissiveIntensity: isDark ? 0.16 : 0
      });

      function registerStructure(mesh, baseScale, vertical) {
        structureGroup.add(mesh);
        structureItems.push({ mesh, baseScale: baseScale.clone(), vertical: !!vertical });
      }

      for (let i = 0; i < sim.pathIds.length; i++) {
        const id = sim.pathIds[i];
        const p = cellWorld(id % GRID_N, Math.floor(id / GRID_N));
        const kind = sim.pathKinds[i];
        if (kind === 'bridge' && i % 2 === 0) {
          const ground = sim.heights[id];
          const deck = sim.roadY[i] - 0.08;
          const height = Math.max(0.25, deck - ground);
          const geo = new THREE.CylinderGeometry(0.085, 0.145, 1, 7);
          geo.translate(0, 0.5, 0);
          const pier = new THREE.Mesh(geo, pierMat);
          pier.position.set(p.x, ground, p.z);
          pier.castShadow = true;
          registerStructure(pier, new THREE.Vector3(1, height, 1), true);
        } else if (kind === 'fill' && i % 2 === 0) {
          const ground = sim.heights[id];
          const height = sim.roadY[i] - ground;
          const geo = new THREE.BoxGeometry(1, 1, 1);
          geo.translate(0, 0.5, 0);
          const fill = new THREE.Mesh(geo, pierMat);
          fill.position.set(p.x, ground, p.z);
          fill.castShadow = true;
          fill.receiveShadow = true;
          registerStructure(fill, new THREE.Vector3(0.44, height, 0.44), true);
        }
      }

      const zAxis = new THREE.Vector3(0, 0, 1);
      for (let i = 0; i < sim.pathEdges.length; i++) {
        if (!sim.pathEdges[i].water && (sim.pathKinds[i] === 'tunnel' || sim.pathKinds[i + 1] === 'tunnel')) {
          const edge = sim.pathEdges[i];
          const a = cellWorld(edge.from % GRID_N, Math.floor(edge.from / GRID_N));
          const b = cellWorld(edge.to % GRID_N, Math.floor(edge.to / GRID_N));
          const ya = sim.roadY[i];
          const yb = sim.roadY[i + 1];
          const dir = new THREE.Vector3(b.x - a.x, yb - ya, b.z - a.z);
          const len = dir.length() || 1;
          const shell = new THREE.Mesh(unitBox, tunnelMat);
          shell.position.set((a.x + b.x) * 0.5, (ya + yb) * 0.5 + 0.37, (a.z + b.z) * 0.5);
          shell.quaternion.setFromUnitVectors(xAxis, dir.normalize());
          registerStructure(shell, new THREE.Vector3(len + 0.06, 0.82, 1.02), false);
        }
      }

      function addPortal(pathIndex) {
        if (pathIndex < 0 || pathIndex >= sim.pathIds.length) return;
        const id = sim.pathIds[pathIndex];
        const p = cellWorld(id % GRID_N, Math.floor(id / GRID_N));
        const y = sim.roadY[pathIndex] + 0.05;
        const prev = sim.pathIds[Math.max(0, pathIndex - 1)];
        const next = sim.pathIds[Math.min(sim.pathIds.length - 1, pathIndex + 1)];
        const pp = cellWorld(prev % GRID_N, Math.floor(prev / GRID_N));
        const np = cellWorld(next % GRID_N, Math.floor(next / GRID_N));
        const tangent = new THREE.Vector3(np.x - pp.x, 0, np.z - pp.z).normalize();
        const portal = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.075, 6, 16, Math.PI), portalMat);
        portal.position.set(p.x, y, p.z);
        portal.quaternion.setFromUnitVectors(zAxis, tangent);
        registerStructure(portal, new THREE.Vector3(1, 1, 1), false);
      }

      for (let i = 0; i < sim.pathKinds.length; i++) {
        if (sim.pathKinds[i] !== 'tunnel') continue;
        if (i === 0 || sim.pathKinds[i - 1] !== 'tunnel') addPortal(i);
        if (i === sim.pathKinds.length - 1 || sim.pathKinds[i + 1] !== 'tunnel') addPortal(i);
      }

      const shockwaves = PCGLab.FX && PCGLab.FX.ShockwaveManager
        ? new PCGLab.FX.ShockwaveManager(pathGroup)
        : null;
      const explodeGuides = PCGLab.FX && PCGLab.FX.createExplodeGuides
        ? PCGLab.FX.createExplodeGuides(root, HALF_SIZE + 0.45, HALF_SIZE + 0.45, 7.0, isDark)
        : null;

      return {
        root,
        terrainGroup,
        costGroup,
        searchGroup,
        pathGroup,
        structureGroup,
        terrain,
        terrainBasePositions: new Float32Array(terrainGeo.attributes.position.array),
        costMesh,
        costMat,
        searchMesh,
        searchMat,
        pathEdges,
        roadMat,
        stripeMat,
        markerRings,
        trafficPoints,
        trafficGeo,
        trafficParticles,
        cumulative,
        totalRouteLength,
        structureItems,
        shockwaves,
        explodeGuides,
        dummy,
        tempColor,
        waterTexture,
        pal
      };
    }

    function updateTraffic(vis, sim, dt) {
      if (!vis.trafficPoints.visible) return;
      const attr = vis.trafficGeo.attributes.position;
      const count = vis.trafficParticles.length;
      for (let i = 0; i < count; i++) {
        const p = vis.trafficParticles[i];
        p.distance += p.speed * p.direction * dt;
        if (p.distance > vis.totalRouteLength) p.distance -= vis.totalRouteLength;
        if (p.distance < 0) p.distance += vis.totalRouteLength;

        let seg = 0;
        while (seg < vis.cumulative.length - 2 && vis.cumulative[seg + 1] < p.distance) seg++;
        const segLen = Math.max(0.0001, vis.cumulative[seg + 1] - vis.cumulative[seg]);
        const t = clamp01((p.distance - vis.cumulative[seg]) / segLen);
        const idA = sim.pathIds[seg];
        const idB = sim.pathIds[seg + 1];
        if (idA === undefined || idB === undefined) continue;
        const ga = cellWorld(idA % GRID_N, Math.floor(idA / GRID_N));
        const gb = cellWorld(idB % GRID_N, Math.floor(idB / GRID_N));
        const y = M.lerp(sim.roadY[seg], sim.roadY[seg + 1], t) + 0.18;
        attr.setXYZ(i, M.lerp(ga.x, gb.x, t), y, M.lerp(ga.z, gb.z, t));
      }
      attr.needsUpdate = true;
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      if (!state || !state.vis) return;
      const sim = state.sim;
      const vis = state.vis;
      const params = state.params;

      const p0End = 10;
      const p1End = 68;
      const p2End = 90;
      const searchT = clamp01((step - p0End) / (p1End - p0End));
      const pathT = clamp01((step - p1End) / (p2End - p1End));
      const buildT = clamp01((step - p2End) / (maxSteps - p2End));
      const eventCount = Math.floor(searchT * sim.events.length);

      const closed = new Set();
      const closedG = new Float64Array(GRID_N * GRID_N);
      const open = new Map();
      let currentId = -1;
      for (let i = 0; i < eventCount; i++) {
        const ev = sim.events[i];
        closed.add(ev.id);
        closedG[ev.id] = ev.g;
        open.delete(ev.id);
        currentId = ev.id;
        for (let r = 0; r < ev.relaxed.length; r++) {
          const rel = ev.relaxed[r];
          if (!closed.has(rel.id)) open.set(rel.id, rel);
        }
      }

      const dummy = vis.dummy;
      const color = vis.tempColor;
      const exploredColor = new THREE.Color(vis.pal.explored);
      const openColor = new THREE.Color(vis.pal.open);
      const currentColor = new THREE.Color(vis.pal.current);
      const startColor = new THREE.Color(vis.pal.start);
      const goalColor = new THREE.Color(vis.pal.goal);
      const maxG = Math.max(1, sim.totalCost || 1);

      for (let id = 0; id < GRID_N * GRID_N; id++) {
        const gx = id % GRID_N;
        const gz = Math.floor(id / GRID_N);
        const p = cellWorld(gx, gz);
        const renderedHeight = M.lerp(sim.heights[id], sim.carveTargets[id], buildT);
        dummy.position.set(p.x, (sim.water[id] ? WATER_LEVEL + 0.055 : renderedHeight) + 0.145, p.z);
        dummy.rotation.set(0, 0, 0);
        let visible = true;
        if (id === currentId) {
          dummy.scale.set(1.06, 1.18, 1.06);
          color.copy(currentColor);
        } else if (open.has(id)) {
          dummy.scale.set(0.82, 0.82, 0.82);
          color.copy(openColor);
        } else if (closed.has(id)) {
          dummy.scale.set(0.92, 0.92, 0.92);
          const gT = clamp01(closedG[id] / maxG);
          color.copy(exploredColor).lerp(currentColor, 0.12 + gT * 0.30);
        } else if (id === sim.startId) {
          dummy.scale.set(1, 1, 1);
          color.copy(startColor);
        } else if (id === sim.goalId) {
          dummy.scale.set(1, 1, 1);
          color.copy(goalColor);
        } else {
          visible = false;
          dummy.scale.set(0, 0, 0);
          color.setHex(0x000000);
        }
        if (!visible) dummy.position.y = sim.heights[id];
        dummy.updateMatrix();
        vis.searchMesh.setMatrixAt(id, dummy.matrix);
        vis.searchMesh.setColorAt(id, color);
      }
      vis.searchMesh.instanceMatrix.needsUpdate = true;
      if (vis.searchMesh.instanceColor) vis.searchMesh.instanceColor.needsUpdate = true;

      const revealEdges = Math.floor(pathT * vis.pathEdges.length);
      for (let i = 0; i < vis.pathEdges.length; i++) {
        vis.pathEdges[i].visible = i < revealEdges;
      }

      const showTraffic = step >= p2End && params.showTraffic !== false && sim.pathIds.length > 1;
      vis.trafficPoints.visible = showTraffic;

      // Real terrain vertex carving follows construction progress.
      if (Math.abs(vis.lastCarveT - buildT) > 0.0005 || vis.lastCarveT === undefined) {
        const pos = vis.terrain.geometry.attributes.position;
        const base = vis.terrainBasePositions;
        for (let id = 0; id < GRID_N * GRID_N; id++) {
          const target = sim.carveTargets[id];
          const k = buildT;
          const newY = base[id * 3 + 1] + (target - base[id * 3 + 1]) * k;
          pos.array[id * 3 + 1] = newY;
          if (!sim.water[id]) {
            const gx = id % GRID_N;
            const gz = Math.floor(id / GRID_N);
            const p = cellWorld(gx, gz);
            dummy.position.set(p.x, newY + 0.075, p.z);
            dummy.scale.set(1, 1, 1);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            vis.costMesh.setMatrixAt(id, dummy.matrix);
          }
        }
        pos.needsUpdate = true;
        vis.costMesh.instanceMatrix.needsUpdate = true;
        vis.terrain.geometry.computeVertexNormals();
        vis.lastCarveT = buildT;
      }

      const itemCount = vis.structureItems.length;
      for (let i = 0; i < itemCount; i++) {
        const item = vis.structureItems[i];
        const start = itemCount <= 1 ? 0 : (i / itemCount) * 0.72;
        const local = M.easeOutCubic ? M.easeOutCubic(clamp01((buildT - start) / 0.28)) : clamp01((buildT - start) / 0.28);
        item.mesh.visible = local > 0.01;
        if (item.vertical) {
          item.mesh.scale.set(item.baseScale.x, Math.max(0.001, item.baseScale.y * local), item.baseScale.z);
        } else {
          const s = Math.max(0.001, local);
          item.mesh.scale.set(item.baseScale.x * s, item.baseScale.y * s, item.baseScale.z * s);
        }
      }

      const costTargetOpacity = params.showCostField === false
        ? 0
        : (ctx.scene3d && ctx.scene3d.isDarkTheme() ? 0.64 : 0.54) * (1 - buildT * 0.55);
      vis.costMat.opacity = costTargetOpacity;
      vis.searchMat.opacity = (ctx.scene3d && ctx.scene3d.isDarkTheme() ? 0.88 : 0.78) * (1 - buildT * 0.52);

      if (vis.shockwaves && pathT >= 1 && !vis.pathComplete && sim.pathIds.length > 1) {
        const goalP = cellWorld(sim.goal.gx, sim.goal.gz);
        vis.shockwaves.spawn(goalP.x, sim.roadY[sim.roadY.length - 1] + 0.22, goalP.z, {
          color: vis.pal.current,
          maxRadius: 2.0,
          duration: 1.0,
          thickness: 0.10
        });
        if (ctx.audio) ctx.audio.playSnapChime();
      }
      vis.pathComplete = pathT >= 1;

      if (eventCount > vis.lastAudioEventCount + Math.max(8, Math.floor(sim.events.length / 10))) {
        if (ctx.audio) ctx.audio.playPluck(clamp01(eventCount / Math.max(1, sim.events.length)), 0.12);
        vis.lastAudioEventCount = eventCount;
      }

      let narration;
      if (step < p0End) {
        narration = `第 1 步 · 每个网格按真实坡度与水深标价：${sim.waterPathCells > 0 ? '河谷是高代价区' : '正在扫描【坡度 ∇h 与水域】'}`;
      } else if (step < p1End) {
        narration = `第 2 步 · A* 按【f = g + h】弹出最小代价节点，已真实探索【${eventCount} 格】，开放集保留【${open.size} 格】`;
      } else if (step < p2End) {
        narration = `第 3 步 · 沿父指针回溯【${Math.max(0, revealEdges)} 条路径边】：不是最短直线，而是综合坡度、下坡方向与建桥成本的最便宜路线`;
      } else {
        narration = `高潮时刻 · 沿真实轨迹生成路基：【${sim.waterPathCells} 个涉水格】架桥，【${sim.cutCells} 个路堑格】开挖，【${sim.tunnelCells} 个隧道格】穿越山体`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: 'A* 已扩展', value: `${eventCount}/${sim.events.length}` },
          { label: '开放集', value: open.size },
          { label: '最优累计代价', value: fmt(sim.totalCost, 1) }
        ]
      });

      state.replay = { eventCount, openCount: open.size, currentId, revealEdges, pathT, buildT };
    }

    return {
      id: 'road-cost-path',
      module: 'roads',
      badge: '02 · 道路网算法',
      title: '代价场 A* 寻路',
      subtitle: '坡度方向 + 水域深度的有向边权 · 二叉堆 A* 与真实路基桥隧生成',
      formula: 'c(a→b) = |ab|·[1+w₁(0.52|∇h|²+1.55(max Δh⁺/d)²+0.20(max Δh⁻/d)²)+w₂·water]  |  f=g+h',
      takeaway: '最短的几何直线未必是最便宜的路：A* 把每一格的坡度、上下坡方向和涉水深度换算成真金白银的造价，再用 f=g+h 找到总代价最低的穿山跨河路线。',
      viralHook: {
        kicker: '🔥 3D 硬核科普 · 游戏道路生成 / 真实选线同源',
        headline: '直线穿山大河，为什么公路却偏要【绕远路】？',
        subline: '把山坡和河水标成价格，看 A* 一笔一笔算出最便宜的生命线'
      },
      funFact: 'Hart、Nilsson 与 Raphael 在 1968 年提出 A*；Galin 等人在 Eurographics 2010 的《Procedural Generation of Roads》中把地形坡度、河流、地质与道路建设成本用于程序化道路选线。真实 GIS 路线规划也使用同类代价表面（cost surface），而不是只比较地图上的直线距离。',
      voiceoverScript: '【0-3秒钩子】地图上明明一条直线就能到，为什么真实公路非要绕山、搭桥？因为直线最短，不等于造价最低！\n【原理揭秘】算法先给每一寸土地记账：坡度越陡，挖土和护坡越贵；上坡比下坡更费力；河水越深，桥梁成本越高。每一条有方向的网格边，都有自己的价格。\n【视觉高潮】A* 从起点不断弹出 f=g+h 最小的节点，蓝色是已经探索的区域，青色是开放集，金色是当前节点。找到终点后沿父指针回溯，再把路径变成路面、桥墩、路堑和隧道！\n【互动结尾】点击任意干燥陆地改写终点，看看路线会怎样重新算账。你想把桥搭在哪里？',
      viralTags: ['#A星算法', '#程序化生成', '#城市规划', '#3D科普', '#算法可视化', '#游戏开发黑科技'],
      cameraChoreography: [
        { t: 0.0, pos: [22, 21, 23], target: [0, 0.25, 0] },
        { t: 0.28, pos: [17, 16.5, 21], target: [0, 0.55, 0] },
        { t: 0.62, pos: [13.5, 13.5, 20], target: [0.4, 0.7, 0.4] },
        { t: 0.86, pos: [-15, 13.5, 19.5], target: [0, 0.95, 0] },
        { t: 1.0, pos: [-20, 18.5, 20], target: [0, 1.15, 0] }
      ],
      tags: ['Hart et al. 1968', 'Galin et al. 2010 · Procedural Roads', '✅ 点击陆地设置新终点 · 有向坡度代价'],
      docAnchor: '#alg-roads',
      maxSteps: 120,
      defaultCamera: 'hero',
      legend: [
        { color: '#d93829', label: '最低代价路径' },
        { color: '#1a56c4', label: 'A* 已关闭节点' },
        { color: '#38bdf8', label: '开放集 / 水域' },
        { color: '#fbbf24', label: '当前节点 / 桥面标线' }
      ],
      interactionHint: '💡 点击任意干燥陆地即可设置新终点并重新运行真实 A*；调整坡度或水域权重后，道路会重新绕山、选择河口或改变桥梁位置。',
      params: [
        { key: 'slopeWeight', label: '坡度 / 上下坡权重 w₁', min: 0, max: 6, step: 0.1, value: 2.4 },
        { key: 'waterWeight', label: '涉水 / 建桥权重 w₂', min: 0, max: 12, step: 0.5, value: 5.5 },
        { key: 'terrainRelief', label: '山地起伏强度', min: 0.2, max: 1.8, step: 0.1, value: 1.0 },
        { key: 'showCostField', label: '显示坡度 / 水域代价热力层', type: 'checkbox', value: true, reinitOnChange: false },
        { key: 'showTraffic', label: '路径完成后显示车流粒子', type: 'checkbox', value: true, reinitOnChange: false }
      ],

      init(ctx) {
        const goal = state && state.userGoal ? { ...state.userGoal } : null;
        const sim = precompute(ctx.params, ctx.seed, goal);
        // Traffic uses the same seed through params without mutating the public map.
        const buildParams = Object.assign({}, ctx.params, { seed: ctx.seed });
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim, buildParams);
        state = {
          sim,
          vis,
          params: Object.assign({}, ctx.params),
          userGoal: goal,
          pulseTime: 0,
          lastCarveT: -1,
          lastAudioEventCount: 0,
          pathComplete: false,
          replay: null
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

      // 5 physically meaningful strata:
      // Terrain & River (0) -> Slope/Water Cost Field (1.45) -> A* Search (2.9)
      // -> Optimal Path & Deck (4.35) -> Piers / Cuts / Tunnels (5.95)
      onExplode(e, ctx) {
        if (!state || !state.vis) return;
        const v = state.vis;
        const buildT = state.replay ? state.replay.buildT : 0;
        const isDark = !!(ctx && ctx.scene3d && ctx.scene3d.isDarkTheme());
        const baseCost = state.params.showCostField === false ? 0 : (isDark ? 0.64 : 0.54) * (1 - buildT * 0.55);
        const baseSearch = (isDark ? 0.88 : 0.78) * (1 - buildT * 0.52);
        v.terrainGroup.position.y = 0;
        v.costGroup.position.y = e * 1.45;
        v.searchGroup.position.y = e * 2.90;
        v.pathGroup.position.y = e * 4.35;
        v.structureGroup.position.y = e * 5.95;
        v.costMat.opacity = state.params.showCostField === false
          ? 0
          : M.lerp(baseCost, isDark ? 0.78 : 0.72, e);
        v.searchMat.opacity = M.lerp(baseSearch, 0.86, e);
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        const rings = state.vis.markerRings;
        for (let i = 0; i < rings.length; i++) {
          const m = rings[i];
          const s = 1 + Math.sin(state.pulseTime * 3.0 + m.phase) * 0.10;
          m.ring.scale.set(s, s, 1);
          m.beam.material.opacity = 0.25 + (Math.sin(state.pulseTime * 2.6 + m.phase) * 0.5 + 0.5) * 0.20;
        }
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
        updateTraffic(state.vis, state.sim, dt);
        if (state.vis.waterTexture) {
          state.vis.waterTexture.offset.x += dt * 0.025;
          state.vis.waterTexture.offset.y += dt * 0.008;
        }
      },

      onGroundClick(pt, ctx) {
        if (!state) return;
        const gx = Math.round((pt.x / WORLD_SIZE + 0.5) * (GRID_N - 1));
        const gz = Math.round((pt.z / WORLD_SIZE + 0.5) * (GRID_N - 1));
        if (gx < 1 || gx >= GRID_N - 1 || gz < 1 || gz >= GRID_N - 1) return;
        const id = cellId(gx, gz);
        if (state.sim.water[id]) return;
        if (gx === state.sim.start.gx && gz === state.sim.start.gz) return;
        state.userGoal = { gx, gz };
        if (ctx.audio) ctx.audio.playWavePing(0.72);
        ctx.restartAndPlay();
      },

      onResetCustom() {
        if (state) state.userGoal = null;
      },

      drawInset2D(g, w, h, isDark) {
        if (!state || !state.sim) return;
        const sim = state.sim;
        const replay = state.replay || { eventCount: 0, openCount: 0, currentId: -1, revealEdges: 0 };
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const gridInk = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(51,65,85,0.16)';
        const mapX = 12;
        const mapY = 27;
        const mapSize = Math.min(h - 53, 94);
        const cell = mapSize / GRID_N;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('A* 代价场 · 实时搜索', 12, 9);

        const closed = new Set();
        const open = new Set();
        const eventCount = replay.eventCount || 0;
        for (let i = 0; i < eventCount; i++) {
          const ev = sim.events[i];
          closed.add(ev.id);
          open.delete(ev.id);
          for (let r = 0; r < ev.relaxed.length; r++) {
            if (!closed.has(ev.relaxed[r].id)) open.add(ev.relaxed[r].id);
          }
        }

        for (let gz = 0; gz < GRID_N; gz++) {
          for (let gx = 0; gx < GRID_N; gx++) {
            const id = cellId(gx, gz);
            let fill;
            if (id === replay.currentId) fill = '#fbbf24';
            else if (open.has(id)) fill = '#22d3ee';
            else if (closed.has(id)) fill = isDark ? '#1d4ed8' : '#60a5fa';
            else if (sim.water[id]) fill = isDark ? '#0c4a6e' : '#7dd3fc';
            else {
              const t = clamp01(sim.gradMag[id] / 1.6);
              if (t < 0.5) {
                fill = isDark ? '#12324a' : `rgba(63,143,131,${0.20 + t * 0.5})`;
              } else {
                fill = isDark ? `rgba(245,158,11,${0.18 + t * 0.55})` : `rgba(217,56,41,${0.16 + t * 0.55})`;
              }
            }
            g.fillStyle = fill;
            g.fillRect(mapX + gx * cell, mapY + gz * cell, Math.max(0.7, cell - 0.18), Math.max(0.7, cell - 0.18));
          }
        }

        // Parent-pointer path, not a decorative curve.
        if (sim.pathIds.length > 1) {
          const visiblePoints = Math.max(1, Math.min(sim.pathIds.length, (replay.revealEdges || 0) + 1));
          g.strokeStyle = '#ff4d2e';
          g.lineWidth = 1.8;
          g.lineJoin = 'round';
          g.beginPath();
          for (let i = 0; i < visiblePoints; i++) {
            const id = sim.pathIds[i];
            const gx = id % GRID_N;
            const gz = Math.floor(id / GRID_N);
            const x = mapX + (gx + 0.5) * cell;
            const y = mapY + (gz + 0.5) * cell;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }

        g.strokeStyle = gridInk;
        g.lineWidth = 1;
        g.strokeRect(mapX - 0.5, mapY - 0.5, mapSize + 1, mapSize + 1);

        const sx = mapX + (sim.start.gx + 0.5) * cell;
        const sy = mapY + (sim.start.gz + 0.5) * cell;
        const gx2 = mapX + (sim.goal.gx + 0.5) * cell;
        const gy2 = mapY + (sim.goal.gz + 0.5) * cell;
        g.fillStyle = '#e2e8f0';
        g.beginPath();
        g.arc(sx, sy, 2.4, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ff4d2e';
        g.beginPath();
        g.arc(gx2, gy2, 2.8, 0, Math.PI * 2);
        g.fill();

        const rx = mapX + mapSize + 13;
        const rw = Math.max(62, w - rx - 10);
        g.textAlign = 'left';
        g.font = '700 11px "Consolas","Microsoft YaHei",monospace';
        g.fillStyle = ink;
        g.fillText('f = g + h', rx, 31);
        g.font = '500 9.5px "Consolas","Microsoft YaHei",monospace';
        g.fillStyle = muted;
        g.fillText('c=d[1+w₁(s↑²+s↓²)', rx, 49);
        g.fillText('     +w₂·water]', rx, 62);

        g.font = '700 10px "Consolas","Microsoft YaHei",monospace';
        g.fillStyle = isDark ? '#93c5fd' : '#1a56c4';
        g.fillText(`closed ${eventCount}`, rx, 82);
        g.fillStyle = isDark ? '#67e8f9' : '#0891b2';
        g.fillText(`open   ${replay.openCount || 0}`, rx, 96);
        g.fillStyle = ink;
        g.fillText(`ΣC ${fmt(sim.totalCost, 1)}`, rx, 112);

        const barY = mapY + mapSize + 5;
        const barW = Math.min(mapSize, 96);
        const grad = g.createLinearGradient(mapX, 0, mapX + barW, 0);
        grad.addColorStop(0, isDark ? '#0e7490' : '#3f8f83');
        grad.addColorStop(0.55, '#d5a83f');
        grad.addColorStop(1, '#d93829');
        g.fillStyle = grad;
        g.fillRect(mapX, barY, barW, 4);
        g.font = '500 9px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText('低造价', mapX, barY + 7);
        g.textAlign = 'right';
        g.fillText('高坡度 / 水域', mapX + barW, barY + 7);
        g.textAlign = 'left';
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
