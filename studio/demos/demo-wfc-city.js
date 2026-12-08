/* ==========================================================================
 * Demo Card 05 (Viral Quantum PCG Flagship): 3D Wave Function Collapse City
 * Reference: Maxim Gumin (2016) / Townscaper / Bad North WFC
 * Real Shannon Entropy Min-Selection + AC-3 Constraint Propagation + 3D Tiles!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  // Modular urban tile prototypes with 4-directional sockets [N, E, S, W]
  // 'R' = Road edge socket, 'G' = Block/Green edge socket
  const TILE_DEFS = [
    { id: 'cross',      kind: 'road', sockets: ['R', 'R', 'R', 'R'], weight: 0.9,  rot: 0 },
    { id: 'straightNS', kind: 'road', sockets: ['R', 'G', 'R', 'G'], weight: 1.85, rot: 0 },
    { id: 'straightEW', kind: 'road', sockets: ['G', 'R', 'G', 'R'], weight: 1.85, rot: 1 },
    { id: 'tN',         kind: 'road', sockets: ['R', 'R', 'G', 'R'], weight: 1.0,  rot: 0 },
    { id: 'tE',         kind: 'road', sockets: ['R', 'R', 'R', 'G'], weight: 1.0,  rot: 1 },
    { id: 'tS',         kind: 'road', sockets: ['G', 'R', 'R', 'R'], weight: 1.0,  rot: 2 },
    { id: 'tW',         kind: 'road', sockets: ['R', 'G', 'R', 'R'], weight: 1.0,  rot: 3 },
    { id: 'cornerNE',   kind: 'road', sockets: ['R', 'R', 'G', 'G'], weight: 1.25, rot: 0 },
    { id: 'cornerES',   kind: 'road', sockets: ['G', 'R', 'R', 'G'], weight: 1.25, rot: 1 },
    { id: 'cornerSW',   kind: 'road', sockets: ['G', 'G', 'R', 'R'], weight: 1.25, rot: 2 },
    { id: 'cornerWN',   kind: 'road', sockets: ['R', 'G', 'G', 'R'], weight: 1.25, rot: 3 },
    { id: 'tower',      kind: 'bldg', sockets: ['G', 'G', 'G', 'G'], weight: 1.65, rot: 0 },
    { id: 'landmark',   kind: 'land', sockets: ['G', 'G', 'G', 'G'], weight: 0.45, rot: 0 },
    { id: 'park',       kind: 'park', sockets: ['G', 'G', 'G', 'G'], weight: 0.95, rot: 0 }
  ];

  // Neighbor directions: 0=N(-z), 1=E(+x), 2=S(+z), 3=W(-x)
  const DIRS = [
    { dx: 0, dz: -1, opp: 2 },
    { dx: 1, dz: 0,  opp: 3 },
    { dx: 0, dz: 1,  opp: 0 },
    { dx: -1, dz: 0, opp: 1 }
  ];

  function createCard() {
    let state = null;

    function computeEntropy(domain, weights) {
      if (domain.length <= 1) return 0;
      let sumW = 0;
      let sumWLogW = 0;
      for (let i = 0; i < domain.length; i++) {
        const w = weights[domain[i]];
        sumW += w;
        sumWLogW += w * Math.log2(w);
      }
      return Math.max(0, Math.log2(sumW) - sumWLogW / sumW);
    }

    function runWFCSolver(gridN, seed, roadBias, densityBias) {
      const weights = TILE_DEFS.map((t) => {
        if (t.kind === 'road') return t.weight * roadBias;
        if (t.kind === 'bldg' || t.kind === 'land') return t.weight * densityBias;
        return t.weight;
      });

      const allTileIds = TILE_DEFS.map((_, i) => i);

      // Try up to 12 deterministic attempts so WFC always solves cleanly with zero contradictions
      for (let attempt = 0; attempt < 12; attempt++) {
        const rand = M.mulberry32(seed + attempt * 997 + 13);
        const totalCells = gridN * gridN;
        const domains = new Array(totalCells);
        const collapsed = new Int32Array(totalCells).fill(-1);
        for (let i = 0; i < totalCells; i++) domains[i] = allTileIds.slice();

        const history = []; // exact collapse timeline for step-by-step 3D animation!
        let failed = false;

        // Pre-seed center cell with a crossroad or landmark to spark iconic symmetry
        const centerIdx = Math.floor(gridN / 2) * gridN + Math.floor(gridN / 2);

        for (let iter = 0; iter < totalCells; iter++) {
          // 1. Pick uncollapsed cell with MINIMUM Shannon Entropy
          let bestIdx = -1;
          let bestH = Infinity;
          if (iter === 0) {
            bestIdx = centerIdx;
            bestH = computeEntropy(domains[centerIdx], weights);
          } else {
            for (let c = 0; c < totalCells; c++) {
              if (collapsed[c] >= 0) continue;
              if (domains[c].length === 0) {
                failed = true;
                break;
              }
              const h = computeEntropy(domains[c], weights) + rand() * 0.0008;
              if (h < bestH) {
                bestH = h;
                bestIdx = c;
              }
            }
          }
          if (failed || bestIdx < 0) {
            failed = true;
            break;
          }

          // 2. Weighted random collapse of bestIdx
          const dom = domains[bestIdx];
          let chosenTile = dom[0];
          if (iter === 0 && dom.includes(0)) {
            chosenTile = 0; // iconic central crossroad hub
          } else {
            let sumW = 0;
            for (let i = 0; i < dom.length; i++) sumW += weights[dom[i]];
            let r = rand() * sumW;
            for (let i = 0; i < dom.length; i++) {
              r -= weights[dom[i]];
              if (r <= 0) {
                chosenTile = dom[i];
                break;
              }
            }
          }

          collapsed[bestIdx] = chosenTile;
          domains[bestIdx] = [chosenTile];

          // 3. AC-3 Constraint Propagation Wave across neighbors
          const propQueue = [bestIdx];
          const affected = [];

          while (propQueue.length > 0 && !failed) {
            const cur = propQueue.shift();
            const cx = cur % gridN;
            const cz = Math.floor(cur / gridN);
            const curDom = domains[cur];

            for (let d = 0; d < 4; d++) {
              const nx = cx + DIRS[d].dx;
              const nz = cz + DIRS[d].dz;
              if (nx < 0 || nx >= gridN || nz < 0 || nz >= gridN) continue;
              const nIdx = nz * gridN + nx;
              if (collapsed[nIdx] >= 0) continue;

              // Collect valid sockets from cur toward dir d
              const allowedSockets = new Set();
              for (let k = 0; k < curDom.length; k++) {
                allowedSockets.add(TILE_DEFS[curDom[k]].sockets[d]);
              }

              const opp = DIRS[d].opp;
              const prevLen = domains[nIdx].length;
              const nextDom = domains[nIdx].filter((tid) => allowedSockets.has(TILE_DEFS[tid].sockets[opp]));

              if (nextDom.length === 0) {
                failed = true;
                break;
              }
              if (nextDom.length < prevLen) {
                domains[nIdx] = nextDom;
                affected.push({ idx: nIdx, count: nextDom.length });
                propQueue.push(nIdx);
              }
            }
          }

          if (failed) break;

          // Snapshot state counts for 2D entropy heatmap
          const stateCounts = new Uint8Array(totalCells);
          for (let c = 0; c < totalCells; c++) stateCounts[c] = domains[c].length;

          history.push({
            order: iter,
            cellIdx: bestIdx,
            x: bestIdx % gridN,
            z: Math.floor(bestIdx / gridN),
            tileId: chosenTile,
            entropyBefore: bestH,
            affected,
            stateCounts
          });
        }

        if (!failed && history.length === totalCells) {
          return { gridN, totalCells, history, finalTiles: collapsed };
        }
      }

      // Ultra-safe fallback (should almost never trigger)
      const fallbackHistory = [];
      const finalTiles = new Int32Array(gridN * gridN).fill(11);
      for (let i = 0; i < gridN * gridN; i++) {
        const sc = new Uint8Array(gridN * gridN).fill(1);
        fallbackHistory.push({
          order: i,
          cellIdx: i,
          x: i % gridN,
          z: Math.floor(i / gridN),
          tileId: 11,
          entropyBefore: 0,
          affected: [],
          stateCounts: sc
        });
      }
      return { gridN, totalCells: gridN * gridN, history: fallbackHistory, finalTiles };
    }

    // Build detailed miniature 3D city block mesh for a collapsed WFC tile
    function createTileMesh(tileDef, tileSize, theme, bldgMats, mats, rand) {
      const g = new THREE.Group();
      const s = tileSize;
      const isDark = theme === 'obsidian' || theme === 'blueprint';

      // Base city tile slab
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(s * 0.97, 0.24, s * 0.97),
        mats.slabMat
      );
      slab.position.y = 0.12;
      slab.receiveShadow = true;
      slab.castShadow = true;
      g.add(slab);

      const addMiniTower = (ox, oz, w, d, h) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(0, h * 0.5, 0);
        const wm = bldgMats[Math.floor(rand() * bldgMats.length)];
        const mesh = new THREE.Mesh(geo, [wm, wm, mats.roofMat, wm, wm, wm]);
        mesh.position.set(ox, 0.24, oz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
      };

      if (tileDef.kind === 'road') {
        const roadW = s * 0.36;
        const sockets = tileDef.sockets; // [N, E, S, W]
        // Center intersection hub
        const hub = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.08, roadW), mats.roadMat);
        hub.position.y = 0.26;
        g.add(hub);

        // Glowing center road node
        const dot = new THREE.Mesh(new THREE.BoxGeometry(roadW * 0.26, 0.09, roadW * 0.26), mats.laneMat);
        dot.position.y = 0.27;
        g.add(dot);

        // Road arms matching exact sockets!
        const armLen = (s - roadW) * 0.5 + 0.03;
        const armOffset = (roadW + armLen) * 0.5 - 0.015;
        if (sockets[0] === 'R') { // N (-z)
          const arm = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.08, armLen), mats.roadMat);
          arm.position.set(0, 0.26, -armOffset);
          g.add(arm);
          const lane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, armLen), mats.laneMat);
          lane.position.set(0, 0.27, -armOffset);
          g.add(lane);
        }
        if (sockets[2] === 'R') { // S (+z)
          const arm = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.08, armLen), mats.roadMat);
          arm.position.set(0, 0.26, armOffset);
          g.add(arm);
          const lane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, armLen), mats.laneMat);
          lane.position.set(0, 0.27, armOffset);
          g.add(lane);
        }
        if (sockets[1] === 'R') { // E (+x)
          const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.08, roadW), mats.roadMat);
          arm.position.set(armOffset, 0.26, 0);
          g.add(arm);
          const lane = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.09, 0.06), mats.laneMat);
          lane.position.set(armOffset, 0.27, 0);
          g.add(lane);
        }
        if (sockets[3] === 'R') { // W (-x)
          const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.08, roadW), mats.roadMat);
          arm.position.set(-armOffset, 0.26, 0);
          g.add(arm);
          const lane = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.09, 0.06), mats.laneMat);
          lane.position.set(-armOffset, 0.27, 0);
          g.add(lane);
        }

        // Fill open corners around road with sleek roadside towers!
        const corners = [
          [-s * 0.30, -s * 0.30],
          [s * 0.30, -s * 0.30],
          [s * 0.30, s * 0.30],
          [-s * 0.30, s * 0.30]
        ];
        corners.forEach(([cx, cz]) => {
          if (rand() < 0.72) {
            addMiniTower(cx, cz, s * 0.26, s * 0.26, 0.55 + rand() * 1.45);
          }
        });
      } else if (tileDef.kind === 'bldg') {
        // Dense illuminated skyscraper cluster
        addMiniTower(-s * 0.20, -s * 0.18, s * 0.36, s * 0.38, 1.4 + rand() * 1.6);
        addMiniTower(s * 0.22, -s * 0.16, s * 0.32, s * 0.36, 1.0 + rand() * 1.3);
        addMiniTower(-s * 0.16, s * 0.22, s * 0.38, s * 0.32, 0.8 + rand() * 1.2);
        addMiniTower(s * 0.22, s * 0.22, s * 0.32, s * 0.32, 1.6 + rand() * 1.5);
      } else if (tileDef.kind === 'land') {
        // Iconic central spire skyscraper with glowing golden crown!
        const h1 = 2.6 + rand() * 1.1;
        addMiniTower(0, 0, s * 0.58, s * 0.58, h1);
        addMiniTower(0, 0, s * 0.36, s * 0.36, h1 + 1.05);
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.08, 1.2, 8),
          mats.laneMat
        );
        spire.position.y = 0.24 + h1 + 1.65;
        g.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        beacon.position.y = 0.24 + h1 + 2.3;
        g.add(beacon);
      } else {
        // Luminous emerald urban park plaza + reflective pool + glowing tree domes
        const lawn = new THREE.Mesh(
          new THREE.BoxGeometry(s * 0.82, 0.06, s * 0.82),
          mats.parkMat
        );
        lawn.position.y = 0.27;
        g.add(lawn);

        const pool = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.20, s * 0.20, 0.08, 18),
          mats.poolMat
        );
        pool.position.y = 0.28;
        g.add(pool);

        const treeSpots = [[-0.28, -0.28], [0.28, -0.26], [-0.26, 0.28], [0.28, 0.26]];
        treeSpots.forEach(([tx, tz]) => {
          const crown = new THREE.Mesh(
            new THREE.DodecahedronGeometry(s * 0.11, 0),
            mats.treeMat
          );
          crown.position.set(tx * s, 0.52, tz * s);
          crown.castShadow = true;
          g.add(crown);
        });
      }

      if (isDark) {
        const rim = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(s * 0.97, 0.24, s * 0.97)),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
        );
        rim.position.y = 0.12;
        g.add(rim);
      }

      return g;
    }

    function buildScene(scene3d, sim, seed) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;
      const rand = M.mulberry32(seed + 409);

      const gridN = sim.gridN;
      const span = 18.0;
      const tileSize = span / gridN;
      const halfSpan = span * 0.5;

      // Ground studio plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(span + 3.0, 0.85, span + 3.0),
        new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x060a14 : isDark ? 0x0b162a : isGolden ? 0x2d2621 : 0xe2e8f0,
          roughness: 0.72,
          metalness: isDark ? 0.28 : 0.06
        })
      );
      plinth.position.y = -0.44;
      plinth.receiveShadow = true;
      root.add(plinth);

      const gridHelper = new THREE.GridHelper(
        span,
        gridN,
        isDark ? 0x38bdf8 : 0x94a3b8,
        isDark ? 0x1e3a5f : 0xcbd5e1
      );
      gridHelper.position.y = 0.01;
      root.add(gridHelper);

      // Shared materials
      const bldgMats = FX
        ? [0, 1, 2].map((v) => FX.createBuildingMaterial(theme, v))
        : [new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })];

      const mats = {
        slabMat: new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x111a2e : isDark ? 0x162642 : isGolden ? 0xefe5d8 : 0xf8fafc,
          roughness: 0.65,
          metalness: isDark ? 0.22 : 0.05
        }),
        roofMat: new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x1e293b : isDark ? 0x38bdf8 : 0xdbeafe,
          roughness: 0.45
        }),
        roadMat: new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x1c2840 : isDark ? 0x1e293b : 0x334155,
          roughness: 0.45,
          metalness: 0.22
        }),
        laneMat: new THREE.MeshStandardMaterial({
          color: isDark ? 0xff5a36 : 0xf59e0b,
          emissive: isDark ? 0xff4d2e : 0xd97706,
          emissiveIntensity: isObsidian ? 1.55 : isDark ? 1.1 : 0.35,
          roughness: 0.25
        }),
        parkMat: new THREE.MeshStandardMaterial({
          color: isDark ? 0x059669 : 0x22c55e,
          emissive: isDark ? 0x065f46 : 0x000000,
          emissiveIntensity: isDark ? 0.55 : 0,
          roughness: 0.72
        }),
        treeMat: new THREE.MeshStandardMaterial({
          color: isDark ? 0x34d399 : 0x16a34a,
          emissive: isDark ? 0x059669 : 0x000000,
          emissiveIntensity: isDark ? 0.45 : 0,
          roughness: 0.55
        }),
        poolMat: new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: isDark ? 1.0 : 0.2,
          roughness: 0.12,
          metalness: 0.5
        })
      };

      // Pre-build both Quantum Superposition Wire-Cubes AND Final Collapsed 3D City Tiles!
      const cellVisuals = [];
      for (let i = 0; i < sim.totalCells; i++) {
        const gx = i % gridN;
        const gz = Math.floor(i / gridN);
        const wx = -halfSpan + (gx + 0.5) * tileSize;
        const wz = -halfSpan + (gz + 0.5) * tileSize;

        // Quantum superposition floating wireframe cube
        const qGroup = new THREE.Group();
        const boxGeo = new THREE.BoxGeometry(tileSize * 0.74, tileSize * 0.74, tileSize * 0.74);
        const qBoxMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: isDark ? 0.16 : 0.14,
          blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false
        });
        const qBox = new THREE.Mesh(boxGeo, qBoxMat);
        const qWireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
        const qWire = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), qWireMat);
        qGroup.add(qBox, qWire);
        qGroup.position.set(wx, 0.9, wz);
        root.add(qGroup);

        // Final 3D collapsed tile (hidden until its exact collapse order arrives!)
        const tileDef = TILE_DEFS[sim.finalTiles[i]];
        const tileMesh = createTileMesh(tileDef, tileSize, theme, bldgMats, mats, rand);
        tileMesh.position.set(wx, 0, wz);
        tileMesh.scale.set(0.01, 0.01, 0.01);
        tileMesh.visible = false;
        root.add(tileMesh);

        cellVisuals.push({ idx: i, gx, gz, wx, wz, qGroup, qBoxMat, qWireMat, tileMesh, tileDef });
      }

      // Vertical Golden Quantum Collapse Beam
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, tileSize * 0.36, 9.5, 16, 1, true), beamMat);
      beamMesh.position.y = 4.75;
      beamMesh.visible = false;
      root.add(beamMesh);

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const trafficFlow = FX ? new FX.FlowParticleSystem(root, 180, { speed: 0.85, size: isDark ? 0.56 : 0.42, additive: isDark }) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, halfSpan, halfSpan, 6.4, isDark) : null;

      return {
        root,
        isDark,
        gridN,
        tileSize,
        halfSpan,
        cellVisuals,
        beamMesh,
        shockwaves,
        trafficFlow,
        explodeGuides,
        lastCollapsedCount: 0,
        flowBuilt: false
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis } = state;
      const FX = PCGLab.FX;
      const total = sim.totalCells;

      // Reserve first 6 steps for dramatic quantum superposition field reveal, last 10 steps for completed glow
      const collapseStart = 6;
      const collapseEnd = maxSteps - 10;
      const collapseFrac = M.clamp((step - collapseStart) / (collapseEnd - collapseStart), 0, 1);
      const exactCollapsed = collapseFrac * total;
      const collapsedCount = Math.min(total, Math.floor(exactCollapsed));
      const subT = exactCollapsed - collapsedCount;

      const latestEvent = collapsedCount > 0 ? sim.history[collapsedCount - 1] : null;
      const stateCounts = latestEvent ? latestEvent.stateCounts : null;

      // Map cellIdx -> collapse order for smooth bouncy arrival animation
      const orderMap = state.orderMap;

      for (let i = 0; i < total; i++) {
        const cv = vis.cellVisuals[i];
        const ord = orderMap[i];
        if (ord < collapsedCount) {
          cv.qGroup.visible = false;
          cv.tileMesh.visible = true;
          const age = Math.min(1, (exactCollapsed - ord) / 1.8);
          const ease = FX ? FX.easeOutBack(age) : 1 - Math.pow(1 - age, 3);
          const sXZ = M.lerp(0.65, 1.0, Math.min(1, age * 1.4));
          cv.tileMesh.scale.set(sXZ, Math.max(0.02, ease), sXZ);
        } else {
          cv.tileMesh.visible = false;
          cv.qGroup.visible = true;
          const remain = stateCounts ? stateCounts[i] : TILE_DEFS.length;
          const ratio = remain / TILE_DEFS.length;
          // Color quantum cubes by remaining possibilities (deep indigo = high entropy -> bright gold = about to collapse!)
          const qCol = new THREE.Color();
          if (ratio > 0.55) {
            qCol.setHex(0x6366f1); // indigo
          } else if (ratio > 0.25) {
            qCol.setHex(0x38bdf8); // cyan
          } else {
            qCol.setHex(0xfbbf24); // golden imminent collapse!
          }
          cv.qBoxMat.color.copy(qCol);
          cv.qWireMat.color.copy(qCol);
          const scaleCube = 0.48 + ratio * 0.52;
          cv.qGroup.scale.setScalar(scaleCube);
        }
      }

      // Position Golden Collapse Laser Beam on active collapsing cell + trigger sound & ripples!
      if (latestEvent && collapsedCount < total) {
        const targetCV = vis.cellVisuals[latestEvent.cellIdx];
        vis.beamMesh.visible = true;
        vis.beamMesh.position.set(targetCV.wx, 4.75, targetCV.wz);
        vis.beamMesh.material.opacity = 0.85 * (1 - subT * 0.65);

        if (collapsedCount > vis.lastCollapsedCount) {
          vis.lastCollapsedCount = collapsedCount;
          if (vis.shockwaves) {
            vis.shockwaves.spawn(targetCV.wx, 0.35, targetCV.wz, { color: 0xfbbf24, maxRadius: vis.tileSize * 1.15, duration: 0.7 });
            // Constraint propagation cyan ripples on constrained neighbors!
            latestEvent.affected.slice(0, 4).forEach((aff) => {
              const acv = vis.cellVisuals[aff.idx];
              if (acv) {
                vis.shockwaves.spawn(acv.wx, 0.4, acv.wz, { color: 0x38bdf8, maxRadius: vis.tileSize * 0.72, duration: 0.55, opacity: 0.75 });
              }
            });
          }
          if (ctx.audio) {
            ctx.audio.playPluck(0.15 + (collapsedCount / total) * 0.8, 0.20);
          }
        }
      } else {
        vis.beamMesh.visible = false;
      }

      // Build glowing traffic light streams along all seamlessly matched road tiles once city finishes!
      if (vis.trafficFlow && collapsedCount >= total && !vis.flowBuilt) {
        vis.flowBuilt = true;
        const paths = [];
        const col = new THREE.Color(0xfef08a);
        const halfT = vis.tileSize * 0.5;
        vis.cellVisuals.forEach((cv) => {
          if (cv.tileDef.kind !== 'road') return;
          const sock = cv.tileDef.sockets;
          const pts = [];
          if (sock[0] === 'R') pts.push({ x: cv.wx, y: 0.38, z: cv.wz - halfT });
          pts.push({ x: cv.wx, y: 0.38, z: cv.wz });
          if (sock[2] === 'R') pts.push({ x: cv.wx, y: 0.38, z: cv.wz + halfT });
          if (pts.length >= 2) paths.push({ pts, weight: 1.5, color: col });

          const ptsEW = [];
          if (sock[3] === 'R') ptsEW.push({ x: cv.wx - halfT, y: 0.38, z: cv.wz });
          ptsEW.push({ x: cv.wx, y: 0.38, z: cv.wz });
          if (sock[1] === 'R') ptsEW.push({ x: cv.wx + halfT, y: 0.38, z: cv.wz });
          if (ptsEW.length >= 2) paths.push({ pts: ptsEW, weight: 1.5, color: new THREE.Color(0x7dd3fc) });
        });
        vis.trafficFlow.setPaths(paths, 160);
      } else if (vis.trafficFlow && collapsedCount < total && vis.flowBuilt) {
        vis.flowBuilt = false;
        vis.trafficFlow.setPaths([], 0);
      }

      state.latestEvent = latestEvent;
      state.collapsedCount = collapsedCount;

      let avgH = 0;
      if (stateCounts) {
        for (let i = 0; i < total; i++) avgH += Math.log2(Math.max(1, stateCounts[i]));
        avgH /= total;
      } else {
        avgH = Math.log2(TILE_DEFS.length);
      }

      let narration = '';
      if (step < collapseStart) {
        narration = `第 1 步 · 所有 ${total} 个网格处于【量子叠加态】：每一格同时可能是道路、公园或摩天楼！`;
      } else if (collapsedCount < total) {
        const affN = latestEvent ? latestEvent.affected.length : 0;
        narration = affN > 0
          ? `第 2 步 · 锁定【最小香农熵】格子瞬间坍缩！青色约束波纹向四周传播，收紧【${affN} 个邻居】可能态`
          : `第 2 步 · 锁定【最小香农熵】格子瞬间坍缩！邻接接口严丝合缝，完成【局部零冲突定型】`;
      } else {
        narration = `高潮时刻 · 【${total} 块 3D 街区零断头无缝咬合】！不靠 AI 也能瞬间坍缩出无限赛博都市`;
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '已坍缩格', value: `${collapsedCount} / ${total}` },
          { label: '全城香农熵', value: `${avgH.toFixed(2)} bit` },
          { label: '约束波纹', value: latestEvent ? latestEvent.affected.length : 0 }
        ]
      });
    }

    return {
      id: 'road-wfc',
      module: 'roads',
      badge: '02 · 量子坍缩算法',
      title: '3D 波函数坍缩 (WFC) 量子造城',
      subtitle: '挑选最小香农熵格坍缩 · 邻接约束波纹传播生成零断头街块',
      formula: 'H(c) = -Σ pᵢ log₂ pᵢ   |   Collapse min H(c) → AC-3 Propagate',
      takeaway: '受量子力学启发的波函数坍缩（WFC）：一开始每格都处于「所有建筑的叠加态」，每次挑最确定的那格坍缩并向邻居传递接口规则，像多米诺骨牌一样自动拼出严丝合缝的 3D 城市！',
      viralHook: {
        kicker: '🔥 量子力学 × 游戏造城 · 《城镇叠叠乐》同款内核',
        headline: '用【量子力学】造一座 3D 城市？每块地都在叠加态！',
        subline: '全网最解压的波函数坍缩（WFC）算法：看香农熵波纹如何拼出零断头都市！'
      },
      funFact: '波函数坍缩（Wave Function Collapse）由独立开发者 Maxim Gumin 于 2016 年提出，瞬间席卷游戏工业：《城镇叠叠乐 (Townscaper)》《绝境北方 (Bad North)》《卡德洞窟》都靠它实现「绝不穿帮的无限程序化关卡」。本质是信息论香农熵 + 约束满足问题（AC-3）的绝妙结合！',
      voiceoverScript: '【0-3秒钩子】如果把量子力学里的「波函数坍缩」拿来造城市，会发生什么？\n【原理揭秘】看这些悬浮的发光方块——它们现在处于「叠加态」，每一格同时可能是十字路口、公园或摩天大楼！\n【视觉高潮】算法每次挑出香农熵最小、最确定的那一格发射光束坍缩，同时把道路接口规则像水波一样传给邻居！一块接一块，几十个街区零断头、严丝合缝咬合成一座发光赛博都市！\n【互动结尾】点击画面里任意一块地，还能触发局部二次坍缩！太上头了！',
      viralTags: ['#波函数坍缩', '#WFC算法', '#量子力学', '#游戏黑科技', '#超解压3D'],
      cameraChoreography: [
        { t: 0.0, pos: [20, 21, 20], target: [0, 0.8, 0] },
        { t: 0.45, pos: [14.5, 13.5, 17.5], target: [0, 1.0, 0] },
        { t: 0.85, pos: [-15.5, 13.0, 17.5], target: [0, 1.2, 0] },
        { t: 1.0, pos: [-18.5, 16.5, 16.5], target: [0, 1.0, 0] }
      ],
      tags: ['Maxim Gumin 2016', 'Townscaper / Bad North 同源', '✅ 零断头路 · 香农熵最小优先'],
      docAnchor: '#alg-roads',
      maxSteps: 130,
      legend: [
        { color: '#6366f1', label: '高熵量子叠加态' },
        { color: '#fbbf24', label: '最小熵坍缩光束' },
        { color: '#38bdf8', label: 'AC-3 约束传播波' },
        { color: '#22c55e', label: '街区公园与摩天楼' }
      ],
      interactionHint: '💡 互动彩蛋：换一组「世界种子」或调节「网格尺寸 / 道路权重」，每次都能坍缩出截然不同、绝不穿帮的 3D 城市！',
      params: [
        { key: 'gridN', label: '量子城市网格 N×N', min: 5, max: 9, step: 1, value: 7 },
        { key: 'roadBias', label: '路网连通密度权重', min: 0.5, max: 2.2, step: 0.1, value: 1.2 },
        { key: 'densityBias', label: '摩天楼群权重', min: 0.5, max: 2.2, step: 0.1, value: 1.2 }
      ],

      init(ctx) {
        const gridN = Math.round(ctx.params.gridN);
        const useSeed = state && state.preserveSeed ? state.customSeed : ctx.seed;
        const sim = runWFCSolver(gridN, useSeed, ctx.params.roadBias, ctx.params.densityBias);
        const orderMap = new Int32Array(sim.totalCells);
        sim.history.forEach((h) => { orderMap[h.cellIdx] = h.order; });

        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, sim, useSeed);
        state = {
          sim,
          vis,
          orderMap,
          latestEvent: null,
          collapsedCount: 0,
          pulseTime: 0,
          customSeed: useSeed,
          preserveSeed: false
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

      // 4-Layer Modular WFC Explosion: Grid Base -> Road Skeleton -> Urban Parks -> Skyscrapers & Spire + Radial Spacing!
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        const layerY = { road: 1.5, park: 3.2, bldg: 4.9, land: 6.1 };
        const radSpread = 1 + 0.14 * e;
        v.cellVisuals.forEach((cv) => {
          const ly = (layerY[cv.tileDef.kind] || 2.5) * e;
          cv.tileMesh.position.set(cv.wx * radSpread, ly, cv.wz * radSpread);
        });
        if (v.trafficFlow) v.trafficFlow.points.position.y = e * 1.5;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        // Gently levitate & spin uncollapsed quantum superposition cubes!
        state.vis.cellVisuals.forEach((cv, idx) => {
          if (cv.qGroup.visible) {
            cv.qGroup.position.y = 0.85 + Math.sin(state.pulseTime * 2.6 + idx * 0.45) * 0.22;
            cv.qGroup.rotation.y += dt * 0.7;
          }
        });
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
        if (state.vis.trafficFlow) state.vis.trafficFlow.update(dt);
      },

      onGroundClick(pt, ctx) {
        // Clicking anywhere in 3D triggers a brand-new quantum seed collapse!
        if (!state) return;
        if (ctx.audio) ctx.audio.playSnapChime();
        state.customSeed = (Math.floor(Math.abs(pt.x * 131 + pt.z * 257)) + Math.floor(performance.now() % 977)) % 9999 + 1;
        state.preserveSeed = true;
        ctx.restartAndPlay();
      },

      onResetCustom() {
        if (state) {
          state.customSeed = null;
          state.preserveSeed = false;
        }
      },

      // Live 2D Shannon Entropy Heatmap Matrix rendered inside top-right inset!
      drawInset2D(g, w, h, isDark) {
        if (!state || !state.sim) return;
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const N = state.sim.gridN;
        const ev = state.latestEvent;
        const counts = ev ? ev.stateCounts : null;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('实时香农熵矩阵 H(c)', 12, 9);

        const matSize = Math.min(w - 92, h - 38);
        const ox = 14;
        const oy = 30;
        const cellS = matSize / N;

        for (let z = 0; z < N; z++) {
          for (let x = 0; x < N; x++) {
            const idx = z * N + x;
            const remain = counts ? counts[idx] : TILE_DEFS.length;
            const isCur = ev && ev.cellIdx === idx;
            let fill = '#312e81';
            if (remain <= 1) fill = '#22c55e';
            else if (remain <= 4) fill = '#fbbf24';
            else if (remain <= 8) fill = '#0284c7';
            else fill = '#4338ca';

            g.fillStyle = isCur ? '#ff4d2e' : fill;
            g.fillRect(ox + x * cellS + 1, oy + z * cellS + 1, cellS - 2, cellS - 2);
          }
        }

        // Right-side legend
        const lx = ox + matSize + 12;
        const items = [
          { col: '#4338ca', txt: '高熵叠加' },
          { col: '#0284c7', txt: '约束收紧' },
          { col: '#fbbf24', txt: '极低熵' },
          { col: '#22c55e', txt: '已坍缩' }
        ];
        g.font = '600 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
        items.forEach((it, i) => {
          const ly = oy + 6 + i * 24;
          g.fillStyle = it.col;
          g.fillRect(lx, ly + 2, 9, 9);
          g.fillStyle = muted;
          g.fillText(it.txt, lx + 14, ly);
        });
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
