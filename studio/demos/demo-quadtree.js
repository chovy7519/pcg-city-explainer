/* ==========================================================================
 * Demo Card 11: Quadtree Spatial Index vs Brute Force — O(log N + k) vs O(N)
 * Reference: Finkel & Bentley (1974), Acta Informatica — Quad Trees
 * Real recursive 2D/3D Quadtree partitioning ~320 uneven urban buildings,
 * sweeping a live range-query spotlight that prunes 90%+ of the city in O(1),
 * plus 4-layer 3D Exploded View & interactive click-to-query!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const WORLD_HALF = 9.0;
  const WORLD_SPAN = WORLD_HALF * 2;
  const MAX_DEPTH = 5;

  function createCard() {
    let state = null;

    // ------------------------------------------------------------------
    // 1. Real Quadtree Construction & Range Query Engine
    // ------------------------------------------------------------------
    function buildQuadtreeSim(params, seed) {
      const rand = M.mulberry32(seed + 517);
      const count = Math.round(params.buildingCount);
      const capacity = Math.round(params.leafCapacity);
      const queryRadius = params.queryRadius;

      // Generate realistic uneven urban building distribution:
      // Dense CBD + secondary tech hub + sparse suburbs so tree depth visibly adapts!
      const cbdA = { x: -2.6 + (rand() - 0.5) * 1.6, z: -1.8 + (rand() - 0.5) * 1.6 };
      const cbdB = { x: 3.4 + (rand() - 0.5) * 1.4, z: 2.4 + (rand() - 0.5) * 1.4 };

      const buildings = [];
      for (let i = 0; i < count; i++) {
        const r = rand();
        let x, z, h, w, d, zone;
        if (r < 0.48) {
          // Dense downtown cluster A (Gaussian-like via Box-Muller)
          const u1 = Math.max(1e-4, rand());
          const u2 = rand();
          const rad = Math.sqrt(-2 * Math.log(u1)) * 2.15;
          const ang = u2 * Math.PI * 2;
          x = cbdA.x + Math.cos(ang) * rad;
          z = cbdA.z + Math.sin(ang) * rad;
          const dist = Math.hypot(x - cbdA.x, z - cbdA.z);
          h = Math.max(0.7, 3.3 - dist * 0.42 + rand() * 1.25);
          w = 0.32 + rand() * 0.24;
          d = 0.32 + rand() * 0.24;
          zone = 0; // CBD
        } else if (r < 0.76) {
          // Secondary dense hub B
          const u1 = Math.max(1e-4, rand());
          const u2 = rand();
          const rad = Math.sqrt(-2 * Math.log(u1)) * 1.95;
          const ang = u2 * Math.PI * 2;
          x = cbdB.x + Math.cos(ang) * rad;
          z = cbdB.z + Math.sin(ang) * rad;
          const dist = Math.hypot(x - cbdB.x, z - cbdB.z);
          h = Math.max(0.55, 2.35 - dist * 0.32 + rand() * 0.85);
          w = 0.30 + rand() * 0.22;
          d = 0.30 + rand() * 0.22;
          zone = 1; // Midtown
        } else {
          // Sparse suburbs across the whole plinth
          x = (rand() * 2 - 1) * (WORLD_HALF - 0.65);
          z = (rand() * 2 - 1) * (WORLD_HALF - 0.65);
          h = 0.42 + rand() * 0.65;
          w = 0.34 + rand() * 0.26;
          d = 0.34 + rand() * 0.26;
          zone = 2; // Suburb
        }
        x = M.clamp(x, -WORLD_HALF + 0.45, WORLD_HALF - 0.45);
        z = M.clamp(z, -WORLD_HALF + 0.45, WORLD_HALF - 0.45);
        buildings.push({ id: i, x, z, h, w, d, zone });
      }

      // Recursive Quadtree Builder (tracks exact BFS/DFS node list for step animation)
      const allNodes = [];
      let nextNodeId = 0;

      function createNode(cx, cz, half, depth) {
        const node = {
          id: nextNodeId++,
          cx,
          cz,
          half,
          depth,
          points: [],
          children: null
        };
        allNodes.push(node);
        return node;
      }

      function subdivide(node) {
        const nh = node.half * 0.5;
        const d = node.depth + 1;
        node.children = [
          createNode(node.cx - nh, node.cz - nh, nh, d), // NW
          createNode(node.cx + nh, node.cz - nh, nh, d), // NE
          createNode(node.cx - nh, node.cz + nh, nh, d), // SW
          createNode(node.cx + nh, node.cz + nh, nh, d)  // SE
        ];
        // Re-distribute existing points into child leaves
        const pts = node.points;
        node.points = [];
        for (let i = 0; i < pts.length; i++) {
          insertIntoChildren(node, pts[i]);
        }
      }

      function insertIntoChildren(node, b) {
        const east = b.x >= node.cx ? 1 : 0;
        const south = b.z >= node.cz ? 2 : 0;
        insert(node.children[east + south], b);
      }

      function insert(node, b) {
        if (node.children) {
          insertIntoChildren(node, b);
          return;
        }
        node.points.push(b);
        if (node.points.length > capacity && node.depth < MAX_DEPTH) {
          subdivide(node);
        }
      }

      const rootNode = createNode(0, 0, WORLD_HALF, 0);
      for (let i = 0; i < buildings.length; i++) {
        insert(rootNode, buildings[i]);
      }

      // Sort nodes by depth then spatial order for crisp level-by-level animation
      const orderedNodes = allNodes.slice().sort((a, b) => (a.depth - b.depth) || (a.id - b.id));
      const leafNodes = allNodes.filter((n) => !n.children);
      const maxDepthReached = allNodes.reduce((mx, n) => Math.max(mx, n.depth), 0);

      // Smooth cinematic query sweep path touching dense CBD, midtown & sparse suburbs
      const queryPath = [];
      const pathSamples = 64;
      for (let i = 0; i <= pathSamples; i++) {
        const t = i / pathSamples;
        const ang = t * Math.PI * 2;
        const qx = Math.cos(ang) * 5.2 + Math.sin(ang * 2) * 1.4 - 0.4;
        const qz = Math.sin(ang) * 4.4 - Math.cos(ang * 2) * 1.0;
        queryPath.push({
          x: M.clamp(qx, -WORLD_HALF + 1.5, WORLD_HALF - 1.5),
          z: M.clamp(qz, -WORLD_HALF + 1.5, WORLD_HALF - 1.5)
        });
      }

      return {
        buildings,
        rootNode,
        allNodes,
        orderedNodes,
        leafNodes,
        maxDepthReached,
        queryRadius,
        queryPath
      };
    }

    // Real Circle-vs-AABB Quadtree Range Query
    function runRangeQuery(rootNode, qx, qz, radius) {
      const visitedNodeIds = new Set();
      const prunedNodeIds = new Set();
      const hitIds = new Set();
      const checkedIds = new Set();
      let nodeVisits = 0;
      let distChecks = 0;
      const rSq = radius * radius;

      function circleIntersectsBox(node) {
        const dx = Math.max(Math.abs(qx - node.cx) - node.half, 0);
        const dz = Math.max(Math.abs(qz - node.cz) - node.half, 0);
        return dx * dx + dz * dz <= rSq;
      }

      function markPrunedSubtree(node) {
        prunedNodeIds.add(node.id);
        if (node.children) {
          for (let i = 0; i < 4; i++) markPrunedSubtree(node.children[i]);
        }
      }

      function traverse(node) {
        nodeVisits++;
        if (!circleIntersectsBox(node)) {
          markPrunedSubtree(node);
          return;
        }
        visitedNodeIds.add(node.id);
        if (node.children) {
          for (let i = 0; i < 4; i++) traverse(node.children[i]);
        } else {
          for (let i = 0; i < node.points.length; i++) {
            const b = node.points[i];
            distChecks++;
            checkedIds.add(b.id);
            const dx = b.x - qx;
            const dz = b.z - qz;
            if (dx * dx + dz * dz <= rSq) {
              hitIds.add(b.id);
            }
          }
        }
      }

      traverse(rootNode);
      return { visitedNodeIds, prunedNodeIds, hitIds, checkedIds, nodeVisits, distChecks };
    }

    // ------------------------------------------------------------------
    // 2. Build 3D Diorama Scene (4 Explodable Architectural Layers)
    // ------------------------------------------------------------------
    function buildScene(scene3d, sim) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const isDark = scene3d.isDarkTheme();
      const FX = PCGLab.FX;

      // Layer 0: Base Architectural Plinth & Ground Pad
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(WORLD_SPAN + 2.0, 0.85, WORLD_SPAN + 2.0),
        new THREE.MeshStandardMaterial({ color: isDark ? 0x0a1324 : 0x262a32, roughness: 0.65 })
      );
      plinth.position.y = -0.45;
      plinth.receiveShadow = true;
      root.add(plinth);

      const groundPad = new THREE.Mesh(
        new THREE.BoxGeometry(WORLD_SPAN + 0.4, 0.08, WORLD_SPAN + 0.4),
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x0f1c32 : 0xddd6ca,
          roughness: 0.88,
          metalness: 0.05
        })
      );
      groundPad.position.y = 0.01;
      groundPad.receiveShadow = true;
      root.add(groundPad);

      // Subtle base city grid markings
      const gridHelper = new THREE.GridHelper(
        WORLD_SPAN,
        16,
        isDark ? 0x1e3a5f : 0xc6beb0,
        isDark ? 0x162944 : 0xd0c9bc
      );
      gridHelper.position.y = 0.06;
      root.add(gridHelper);

      // Layer 1: Instanced 3D City Buildings (320+ real buildings!)
      const bldgGroup = new THREE.Group();
      root.add(bldgGroup);

      const bGeo = new THREE.BoxGeometry(1, 1, 1);
      bGeo.translate(0, 0.5, 0);
      const bMat = new THREE.MeshStandardMaterial({
        roughness: 0.42,
        metalness: 0.14
      });
      const bldgInst = new THREE.InstancedMesh(bGeo, bMat, sim.buildings.length);
      bldgInst.castShadow = true;
      bldgInst.receiveShadow = true;
      bldgInst.count = 0;
      bldgGroup.add(bldgInst);

      // Layer 2: 3D Quadtree Spatial Subdivision Frames (depth-colored elevation)
      const treeGroup = new THREE.Group();
      root.add(treeGroup);

      const depthPalette = isDark
        ? [0x38bdf8, 0x22d3ee, 0x34d399, 0xa78bfa, 0xfbbf24, 0xfb7185]
        : [0x1e3a5f, 0x0284c7, 0x0d9488, 0x6366f1, 0xd97706, 0xd93829];

      const nodeMeshes = new Map();
      const orderedMeshes = [];

      sim.orderedNodes.forEach((node) => {
        const size = node.half * 2;
        const baseColor = depthPalette[Math.min(node.depth, depthPalette.length - 1)];
        const wallH = Math.max(0.16, 0.62 - node.depth * 0.08);
        const yOff = 0.08 + node.depth * 0.035;

        // Crisp 3D wireframe box frame for each quadrant cell
        const boxGeo = new THREE.BoxGeometry(size - 0.04, wallH, size - 0.04);
        const edgesGeo = new THREE.EdgesGeometry(boxGeo);
        const lineMat = new THREE.LineBasicMaterial({
          color: baseColor,
          transparent: true,
          opacity: 0.68
        });
        const frame = new THREE.LineSegments(edgesGeo, lineMat);
        frame.position.set(node.cx, yOff + wallH * 0.5, node.cz);
        frame.visible = false;
        boxGeo.dispose();

        // Translucent glowing floor highlight plate (only shown when visited by range query!)
        const plateGeo = new THREE.PlaneGeometry(size - 0.08, size - 0.08);
        plateGeo.rotateX(-Math.PI * 0.5);
        const plateMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0x38bdf8 : 0x0ea5e9,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.position.set(node.cx, 0.075 + node.depth * 0.008, node.cz);
        plate.visible = false;

        treeGroup.add(frame);
        treeGroup.add(plate);

        const rec = { node, frame, lineMat, plate, plateMat, baseColor };
        nodeMeshes.set(node.id, rec);
        orderedMeshes.push(rec);
      });

      // Layer 3: Active Range-Query Spotlight Dome + Radar Ring + Hit Laser Pins
      const queryGroup = new THREE.Group();
      root.add(queryGroup);

      const spotGroup = new THREE.Group();
      spotGroup.visible = false;
      queryGroup.add(spotGroup);

      const r = sim.queryRadius;
      // Glowing vermilion query cylinder veil
      const cylGeo = new THREE.CylinderGeometry(r, r, 4.4, 48, 1, true);
      const cylMat = new THREE.MeshBasicMaterial({
        color: isDark ? 0xff5a36 : 0xd93829,
        transparent: true,
        opacity: isDark ? 0.22 : 0.16,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const cylMesh = new THREE.Mesh(cylGeo, cylMat);
      cylMesh.position.y = 2.25;
      spotGroup.add(cylMesh);

      // Crisp ground radar ring
      const ringGeo = new THREE.RingGeometry(r - 0.14, r + 0.06, 64);
      ringGeo.rotateX(-Math.PI * 0.5);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isDark ? 0xff6b4a : 0xd93829,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.12;
      spotGroup.add(ringMesh);

      // Upper halo ring
      const topRing = new THREE.Mesh(ringGeo.clone(), ringMat.clone());
      topRing.position.y = 4.45;
      topRing.material.opacity = 0.65;
      spotGroup.add(topRing);

      // Center query crosshair beacon
      const beaconMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.72, 4),
        new THREE.MeshStandardMaterial({
          color: 0xd93829,
          emissive: 0xd93829,
          emissiveIntensity: 0.75,
          roughness: 0.25
        })
      );
      beaconMesh.rotation.x = Math.PI;
      beaconMesh.position.y = 4.9;
      spotGroup.add(beaconMesh);

      // Hit building vertical golden laser beacons (InstancedMesh)
      const pinGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.0, 6);
      pinGeo.translate(0, 0.5, 0);
      const pinMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85
      });
      const hitPins = new THREE.InstancedMesh(pinGeo, pinMat, sim.buildings.length);
      hitPins.count = 0;
      queryGroup.add(hitPins);

      // Shockwaves & Explode Corner Guides
      const shockwaves = new FX.ShockwaveManager(root);
      const explodeGuides = FX.createExplodeGuides(root, WORLD_HALF + 0.3, WORLD_HALF + 0.3, 6.2, isDark);

      return {
        root,
        isDark,
        bldgGroup,
        bldgInst,
        treeGroup,
        nodeMeshes,
        orderedMeshes,
        queryGroup,
        spotGroup,
        hitPins,
        beaconMesh,
        shockwaves,
        explodeGuides
      };
    }

    // ------------------------------------------------------------------
    // 3. Synchronize 3D Scene, Telemetry HUD & Query State to Step
    // ------------------------------------------------------------------
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    function applyQueryVisuals(qx, qz, queryActive) {
      const { sim, vis } = state;
      const isDark = vis.isDark;

      const qRes = queryActive
        ? runRangeQuery(sim.rootNode, qx, qz, sim.queryRadius)
        : {
            visitedNodeIds: new Set(),
            prunedNodeIds: new Set(),
            hitIds: new Set(),
            checkedIds: new Set(),
            nodeVisits: 0,
            distChecks: 0
          };

      state.lastQuery = { qx, qz, active: queryActive, ...qRes };

      // Update building colors & subtle highlight lift
      const nShown = state.shownBuildings;
      for (let i = 0; i < nShown; i++) {
        const b = sim.buildings[i];
        const isHit = queryActive && qRes.hitIds.has(b.id);
        const isChecked = queryActive && qRes.checkedIds.has(b.id);

        const lift = isHit ? 1.18 : 1.0;
        dummy.position.set(b.x, 0.05, b.z);
        dummy.scale.set(b.w * (isHit ? 1.12 : 1.0), b.h * lift, b.d * (isHit ? 1.12 : 1.0));
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        vis.bldgInst.setMatrixAt(i, dummy.matrix);

        if (isHit) {
          tmpCol.setHex(isDark ? 0xffc83d : 0xf59e0b); // Radiant gold hit!
        } else if (isChecked) {
          tmpCol.setHex(isDark ? 0x38bdf8 : 0x0284c7); // Checked candidate in visited leaf
        } else if (queryActive) {
          // Pruned buildings calmly recede so speedup is visually unmistakable!
          tmpCol.setHex(isDark ? 0x2a3a54 : 0x9aa4b2);
        } else {
          // Architectural warm/cool zone palette before query begins
          if (b.zone === 0) tmpCol.setHex(isDark ? 0x4f7cac : 0x3b6088);
          else if (b.zone === 1) tmpCol.setHex(isDark ? 0x628b9c : 0x648394);
          else tmpCol.setHex(isDark ? 0x738896 : 0x9aa7ad);
        }
        vis.bldgInst.setColorAt(i, tmpCol);
      }
      vis.bldgInst.count = nShown;
      vis.bldgInst.instanceMatrix.needsUpdate = true;
      if (vis.bldgInst.instanceColor) vis.bldgInst.instanceColor.needsUpdate = true;

      // Update Quadtree frames: highlight visited quadrants cyan, dim pruned quadrants
      const nNodes = state.shownNodes;
      for (let i = 0; i < vis.orderedMeshes.length; i++) {
        const rec = vis.orderedMeshes[i];
        const visible = i < nNodes;
        rec.frame.visible = visible;
        if (!visible) {
          rec.plate.visible = false;
          continue;
        }
        if (queryActive) {
          const isVisited = qRes.visitedNodeIds.has(rec.node.id);
          if (isVisited) {
            rec.lineMat.color.setHex(isDark ? 0x38bdf8 : 0x0284c7);
            rec.lineMat.opacity = 0.96;
            const isLeaf = !rec.node.children;
            rec.plate.visible = isLeaf;
            rec.plateMat.color.setHex(isDark ? 0x38bdf8 : 0x0ea5e9);
            rec.plateMat.opacity = isLeaf ? (isDark ? 0.24 : 0.18) : 0.0;
          } else {
            rec.lineMat.color.setHex(isDark ? 0x334155 : 0x94a3b8);
            rec.lineMat.opacity = 0.24;
            rec.plate.visible = false;
          }
        } else {
          rec.lineMat.color.setHex(rec.baseColor);
          rec.lineMat.opacity = 0.72;
          rec.plate.visible = false;
        }
      }

      // Update Range-Query Spotlight & Hit Laser Pins
      vis.spotGroup.visible = queryActive;
      if (queryActive) {
        vis.spotGroup.position.set(qx, 0, qz);
        let pinIdx = 0;
        qRes.hitIds.forEach((id) => {
          const b = sim.buildings[id];
          if (!b) return;
          dummy.position.set(b.x, b.h * 1.18 + 0.08, b.z);
          dummy.scale.set(1, Math.max(0.5, 4.1 - b.h * 1.18), 1);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          vis.hitPins.setMatrixAt(pinIdx++, dummy.matrix);
        });
        vis.hitPins.count = pinIdx;
        vis.hitPins.instanceMatrix.needsUpdate = true;
      } else {
        vis.hitPins.count = 0;
      }
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim } = state;
      const p1End = Math.floor(maxSteps * 0.24); // Spawn 320 uneven city buildings
      const p2End = Math.floor(maxSteps * 0.54); // Recursively subdivide Quadtree cells

      let shownBldgs = sim.buildings.length;
      let shownNodes = 0;
      let queryActive = false;
      let qx = sim.queryPath[0].x;
      let qz = sim.queryPath[0].z;

      if (step <= p1End) {
        const f = p1End > 0 ? step / p1End : 1;
        shownBldgs = Math.max(1, Math.floor(f * sim.buildings.length));
        shownNodes = 0;
        if (step % 5 === 0 && step > 0 && ctx.audio) {
          ctx.audio.playPluck(0.18 + f * 0.32, 0.10);
        }
      } else if (step <= p2End) {
        const f = (step - p1End) / Math.max(1, p2End - p1End);
        shownBldgs = sim.buildings.length;
        shownNodes = Math.max(1, Math.floor(f * sim.orderedNodes.length));
        if (step % 4 === 0 && ctx.audio) {
          ctx.audio.playPluck(0.45 + f * 0.35, 0.12);
        }
      } else {
        shownBldgs = sim.buildings.length;
        shownNodes = sim.orderedNodes.length;
        queryActive = true;
        if (state.manualQuery) {
          qx = state.manualQuery.x;
          qz = state.manualQuery.z;
        } else {
          const f = (step - p2End) / Math.max(1, maxSteps - p2End);
          const idxF = f * (sim.queryPath.length - 1);
          const idx0 = Math.min(sim.queryPath.length - 1, Math.floor(idxF));
          const idx1 = Math.min(sim.queryPath.length - 1, idx0 + 1);
          const frac = idxF - idx0;
          qx = M.lerp(sim.queryPath[idx0].x, sim.queryPath[idx1].x, frac);
          qz = M.lerp(sim.queryPath[idx0].z, sim.queryPath[idx1].z, frac);
        }
        if (step % 10 === 0 && ctx.audio) {
          ctx.audio.playWavePing(0.62);
        }
      }

      state.shownBuildings = shownBldgs;
      state.shownNodes = shownNodes;
      applyQueryVisuals(qx, qz, queryActive);

      const q = state.lastQuery;
      const totalB = sim.buildings.length;
      const checks = queryActive ? Math.max(1, q.distChecks) : totalB;
      const speedup = queryActive ? (totalB / checks).toFixed(1) : '1.0';
      const prunedPct = queryActive
        ? Math.round((1 - checks / totalB) * 100)
        : 0;

      let narration = '';
      if (step <= p1End) {
        narration = `第 1 步 · 生成【${shownBldgs} 栋非均匀城市建筑】——市中心摩天楼密如蜂巢，远郊稀疏`;
      } else if (step <= p2End) {
        narration = `第 2 步 · 【四叉树递归剖分】超容象限一分为四（已建 ${shownNodes} 个空间节点），市中心自动细化至 Depth ${sim.maxDepthReached}`;
      } else {
        narration = `高潮时刻 · 聚光灯范围检索仅需【${q.distChecks} 次检测】（命中 ${q.hitIds.size} 栋），整块剪枝 ${prunedPct}% 城市，比暴力遍历快 【${speedup}×】！`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '暴力对比', value: `${totalB} 次` },
          { label: '四叉树检测', value: queryActive ? `${q.distChecks} 次` : '待检索' },
          { label: '剪枝加速', value: queryActive ? `${speedup}×` : `${shownNodes} 节点` }
        ]
      });
    }

    return {
      id: 'eng-quadtree',
      module: 'eval',
      badge: '06 · 评估与工程加速',
      title: 'Quadtree 四叉树空间索引 vs 暴力搜索',
      subtitle: '同样查附近建筑：暴力扫全城 320 栋，四叉树直接剪枝 90%+ 瞬间命中！',
      formula: 'Query Time: O(log N + k)   vs   Brute Force O(N) / All-Pairs O(N²)',
      takeaway: '开放世界动辄数十万建筑，若两两检测碰撞（O(N²)）电脑秒变幻灯片；四叉树把拥挤市中心自动一分为四递归装箱，检索时凡与范围不相交的象限整块跳过，性能飙升数十倍！',
      viralHook: {
        kicker: '⚡ 开放世界游戏引擎 60FPS 不卡顿的秘密',
        headline: 'GTA 城里十万栋楼，为什么查附近建筑只要【十几步】？',
        subline: '实景对比：暴力遍历 O(N) vs 四叉树空间剪枝 O(log N + k)！'
      },
      funFact: '四叉树（Quadtree）早在 1974 年由 Raphael Finkel 与 Jon Bentley 提出，至今仍是 Unreal/Unity、地图瓦片引擎（高德/Google Maps）和海量路网碰撞检测的基石——遇到稀疏郊区一格罩住，遇到密集 CBD 自动细化到 5 层，把查询时间从 O(N) 压缩到 O(log N + k)！',
      voiceoverScript: '【0-3秒钩子】开放世界游戏里一城几十万栋建筑，每次判碰撞、查附近路口，电脑为什么不会直接卡死？\n【原理揭秘】靠的就是这棵神奇的四叉树！第一步把整座城市装进大盒子，只要一个盒子里楼太多，就把它一分为四继续切——你看市中心密密麻麻切了五层，郊区几乎一刀没切。\n【视觉高潮】第二步发射红色范围探照灯：暴力搜索得傻傻检查全城 320 栋楼，而四叉树只要发现某个大象限和圆圈不挨边，直接整块剪枝跳过！最终只测十几次就精准锁定全部金光建筑，瞬间提速 20 倍！\n【互动结尾】点击任意街区移动探照灯，亲自测试不同地段的剪枝倍率吧！',
      viralTags: ['#四叉树', '#Quadtree', '#游戏引擎', '#算法可视化', '#空间索引'],
      cameraChoreography: [
        { t: 0.0, pos: [20, 22, 20], target: [0, 0.5, 0] },
        { t: 0.38, pos: [16, 17, 17], target: [-0.8, 0.8, -0.5] },
        { t: 0.72, pos: [-15, 16, 18], target: [0.5, 1.0, 0.5] },
        { t: 1.0, pos: [-18, 18.5, 17], target: [0, 0.8, 0] }
      ],
      tags: ['Finkel & Bentley 1974', 'O(log N + k) 空间剪枝', '✅ 实时真算四叉树'],
      docAnchor: '#alg-engineering',
      maxSteps: 130,
      legend: [
        { color: '#f59e0b', label: '范围命中建筑' },
        { color: '#0284c7', label: '四叉树访问象限' },
        { color: '#d93829', label: '空间范围检索圈' },
        { color: '#94a3b8', label: 'O(1) 整块剪枝区' }
      ],
      interactionHint: '💡 互动彩蛋：点击城市任意位置移动「红色范围检索探照灯」，实时观察市中心 vs 郊区的四叉树剪枝加速比；或点击「💥 一键 3D 爆炸分层拆解」查看 4 层空间索引架构！',
      params: [
        { key: 'buildingCount', label: '城市建筑总数 N', min: 160, max: 440, step: 20, value: 320 },
        { key: 'leafCapacity', label: '单象限最大容量', min: 2, max: 8, step: 1, value: 4 },
        { key: 'queryRadius', label: '检索探照灯半径', min: 1.8, max: 4.5, step: 0.3, value: 2.7 }
      ],

      init(ctx) {
        const sim = buildQuadtreeSim(ctx.params, ctx.seed);
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim);
        state = {
          sim,
          vis,
          shownBuildings: 0,
          shownNodes: 0,
          manualQuery: null,
          lastQuery: {
            qx: 0,
            qz: 0,
            active: false,
            visitedNodeIds: new Set(),
            prunedNodeIds: new Set(),
            hitIds: new Set(),
            checkedIds: new Set(),
            nodeVisits: 0,
            distChecks: 0
          }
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

      // 4-Layer Spatial Index Explosion:
      // Plinth (0) -> 320 Buildings (1.5) -> Quadtree 3D Partition Frames (3.8) -> Query Spotlight & Hit Lasers (5.8)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        v.bldgGroup.position.y = e * 1.5;
        v.treeGroup.position.y = e * 3.8;
        v.queryGroup.position.y = e * 5.8;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt, elapsed) {
        if (!state || !state.vis) return;
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
        if (state.vis.beaconMesh && state.vis.spotGroup.visible) {
          state.vis.beaconMesh.rotation.y = elapsed * 2.2;
          state.vis.beaconMesh.position.y = 4.85 + Math.sin(elapsed * 4.0) * 0.14;
        }
      },

      onGroundClick(pt, ctx) {
        if (!state || !state.sim) return;
        const qx = M.clamp(pt.x, -WORLD_HALF + 0.8, WORLD_HALF - 0.8);
        const qz = M.clamp(pt.z, -WORLD_HALF + 0.8, WORLD_HALF - 0.8);
        state.manualQuery = { x: qx, z: qz };
        state.shownBuildings = state.sim.buildings.length;
        state.shownNodes = state.sim.orderedNodes.length;
        applyQueryVisuals(qx, qz, true);

        const q = state.lastQuery;
        const totalB = state.sim.buildings.length;
        const checks = Math.max(1, q.distChecks);
        const speedup = (totalB / checks).toFixed(1);
        const prunedPct = Math.round((1 - checks / totalB) * 100);

        if (state.vis.shockwaves) {
          state.vis.shockwaves.spawn(qx, 0.2, qz, {
            color: 0xd93829,
            maxRadius: state.sim.queryRadius * 1.25,
            duration: 0.75
          });
        }
        if (ctx.audio) ctx.audio.playWavePing(0.72);

        ctx.setHUD({
          step: this.maxSteps,
          maxSteps: this.maxSteps,
          narration: `交互检索 · 新锚点仅测【${q.distChecks} 次】（命中 ${q.hitIds.size} 栋），整块剪枝 ${prunedPct}%，加速 【${speedup}×】！`,
          metrics: [
            { label: '暴力对比', value: `${totalB} 次` },
            { label: '四叉树检测', value: `${q.distChecks} 次` },
            { label: '剪枝加速', value: `${speedup}×` }
          ]
        });
      },

      // Live 2D Quadtree Spatial Map + Brute Force vs Quadtree Speedup Bars
      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const panelBg = isDark ? 'rgba(15,23,42,0.55)' : 'rgba(241,245,249,0.85)';

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 11.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('2D 四叉树剪枝与耗时对比', 10, 8);

        if (!state || !state.sim) return;
        const { sim, lastQuery, shownNodes, shownBuildings } = state;

        // Left square: live 2D Quadtree map
        const mapSize = Math.min(h - 36, 108);
        const mx = 10;
        const my = 28;
        const toX = (wx) => mx + ((wx + WORLD_HALF) / WORLD_SPAN) * mapSize;
        const toY = (wz) => my + ((wz + WORLD_HALF) / WORLD_SPAN) * mapSize;

        g.fillStyle = panelBg;
        g.fillRect(mx, my, mapSize, mapSize);

        // Draw Quadtree cells
        for (let i = 0; i < shownNodes; i++) {
          const n = sim.orderedNodes[i];
          const x0 = toX(n.cx - n.half);
          const y0 = toY(n.cz - n.half);
          const s = (n.half * 2 / WORLD_SPAN) * mapSize;
          const isVis = lastQuery.active && lastQuery.visitedNodeIds.has(n.id);

          if (isVis && !n.children) {
            g.fillStyle = isDark ? 'rgba(56,189,248,0.28)' : 'rgba(14,165,233,0.22)';
            g.fillRect(x0, y0, s, s);
          }
          g.strokeStyle = isVis
            ? (isDark ? '#38bdf8' : '#0284c7')
            : (isDark ? 'rgba(148,163,184,0.32)' : 'rgba(100,116,139,0.35)');
          g.lineWidth = isVis ? 1.15 : 0.65;
          g.strokeRect(x0, y0, s, s);
        }

        // Draw building dots
        for (let i = 0; i < shownBuildings; i++) {
          const b = sim.buildings[i];
          const px = toX(b.x);
          const py = toY(b.z);
          const isHit = lastQuery.active && lastQuery.hitIds.has(b.id);
          g.fillStyle = isHit
            ? '#f59e0b'
            : (lastQuery.active ? (isDark ? '#475569' : '#94a3b8') : (isDark ? '#7dd3fc' : '#334155'));
          g.beginPath();
          g.arc(px, py, isHit ? 2.1 : 1.1, 0, Math.PI * 2);
          g.fill();
        }

        // Draw query range circle
        if (lastQuery.active) {
          const qpx = toX(lastQuery.qx);
          const qpy = toY(lastQuery.qz);
          const qpr = (sim.queryRadius / WORLD_SPAN) * mapSize;
          g.strokeStyle = '#d93829';
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(qpx, qpy, qpr, 0, Math.PI * 2);
          g.stroke();
        }

        // Right column: Brute Force vs Quadtree comparison bars
        const bx = mx + mapSize + 10;
        const bw = Math.max(48, w - bx - 10);
        const totalB = sim.buildings.length;
        const qChecks = lastQuery.active ? Math.max(1, lastQuery.distChecks) : totalB;
        const speedup = lastQuery.active ? (totalB / qChecks).toFixed(1) : '—';

        g.font = '600 9.5px "Consolas","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText(`暴力 O(N): ${totalB}`, bx, my + 2);
        g.fillStyle = isDark ? '#334155' : '#cbd5e1';
        g.fillRect(bx, my + 16, bw, 12);
        g.fillStyle = '#64748b';
        g.fillRect(bx, my + 16, bw, 12);

        g.fillStyle = ink;
        g.fillText(`四叉树: ${lastQuery.active ? qChecks : '构建中'}`, bx, my + 36);
        g.fillStyle = isDark ? '#1e293b' : '#e2e8f0';
        g.fillRect(bx, my + 50, bw, 12);
        const qFrac = lastQuery.active ? Math.max(0.06, qChecks / totalB) : 0.25;
        g.fillStyle = '#0284c7';
        g.fillRect(bx, my + 50, bw * qFrac, 12);

        // Speedup badge
        g.font = '700 13px "Consolas",monospace';
        g.fillStyle = '#d93829';
        g.fillText(lastQuery.active ? `${speedup}× FASTER` : `${shownNodes} NODES`, bx, my + 72);

        g.font = '600 9.5px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = '#16a34a';
        const prunedPct = lastQuery.active ? Math.round((1 - qChecks / totalB) * 100) : 0;
        g.fillText(lastQuery.active ? `剪枝 ${prunedPct}% 节点` : `深度 D=${sim.maxDepthReached}`, bx, my + 92);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
