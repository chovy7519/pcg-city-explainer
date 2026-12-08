/* ==========================================================================
 * Demo Card 01 (Showcase Template): Tensor Field Streamline Road Generation
 * Reference: Chen et al. SIGGRAPH 2008 / ProbableTrain/MapGenerator / symbios-tensor
 *
 * This file also serves as the golden plugin template for adding new 3D cards:
 *   PCGLab.registerCard({ id, module, badge, title, subtitle, formula, ... })
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const HALF_SIZE = 10.5;
  const WATER_LEVEL = -0.18;

  // Build a crisp 3D extruded road deck conforming to terrain height + bridge piers over water
  function buildRoadRibbonGeometry(points, width, getHeight, isMajor) {
    if (points.length < 2) return null;
    const positions = [];
    const indices = [];
    const halfW = width * 0.5;
    const topLift = isMajor ? 0.20 : 0.14;
    const deckThick = isMajor ? 0.14 : 0.09;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;

      // Sample max height across road width so road deck never clips into hillsides
      const hC = getHeight(p.x, p.z);
      const hL = getHeight(p.x + nx * halfW, p.z + nz * halfW);
      const hR = getHeight(p.x - nx * halfW, p.z - nz * halfW);
      const groundY = Math.max(hC, hL, hR);
      const bridgeArch = p.bridgeArch ? p.bridgeArch * 0.36 : 0;
      const topY = p.isBridge
        ? Math.max(groundY, WATER_LEVEL + 0.52) + topLift + bridgeArch
        : Math.max(groundY, WATER_LEVEL + 0.24) + topLift;
      const botY = topY - (p.isBridge ? deckThick * 1.45 : deckThick);

      // 4 vertices per slice: 0=topL, 1=topR, 2=botL, 3=botR
      positions.push(p.x + nx * halfW, topY, p.z + nz * halfW);
      positions.push(p.x - nx * halfW, topY, p.z - nz * halfW);
      positions.push(p.x + nx * halfW, botY, p.z + nz * halfW);
      positions.push(p.x - nx * halfW, botY, p.z - nz * halfW);

      if (i > 0) {
        const a = (i - 1) * 4;
        const b = i * 4;
        // Top face
        indices.push(a, a + 1, b, a + 1, b + 1, b);
        // Left curb face
        indices.push(a + 2, a, b + 2, a, b, b + 2);
        // Right curb face
        indices.push(a + 1, a + 3, b + 1, a + 3, b + 3, b + 1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createCard() {
    let state = null;

    function createRiverInfoFn(seed) {
      const phase = (seed % 7) * 0.65;
      return function getRiverInfo(x, z) {
        const centerZ = Math.sin(x * 0.22 + phase) * 2.1 + 4.3;
        const slope = Math.cos(x * 0.22 + phase) * 2.1 * 0.22;
        const signedDist = z - centerZ;
        const dist = Math.abs(signedDist);
        const angle = Math.atan2(slope, 1);
        return { centerZ, signedDist, dist, angle };
      };
    }

    function createTerrainHeightFn(seed, relief, getRiverInfo) {
      const noise = M.createNoise2D(seed + 101);
      return function getHeight(x, z) {
        // Keep all dry land safely above water level (no random flooded puddles downtown)
        const n = noise.fbm(x * 0.085, z * 0.085, 3, 2.0, 0.5);
        const landElevation = 0.28 + Math.max(0, (n + 0.52) * 1.55) * relief;
        const river = getRiverInfo(x, z);
        // Carve a crisp, unmistakable river valley
        const riverMask = 1 - M.smoothstep(0.95, 2.35, river.dist);
        const channelDepth = riverMask * (landElevation + 0.92);
        return landElevation - channelDepth;
      };
    }

    function evalTensor(x, z, bases, contourWeight, getHeight, getRiverInfo) {
      let tx = 0;
      let ty = 0;
      for (let i = 0; i < bases.length; i++) {
        const b = bases[i];
        const dx = x - b.x;
        const dz = z - b.z;
        const d2 = dx * dx + dz * dz;
        const w = b.weight * Math.exp(-d2 / (2 * b.radius * b.radius));
        if (b.type === 'grid') {
          tx += w * Math.cos(2 * b.angle);
          ty += w * Math.sin(2 * b.angle);
        } else {
          const theta = Math.atan2(dz, dx);
          // Tangential rings + radial spokes
          tx += w * Math.cos(2 * theta);
          ty += w * Math.sin(2 * theta);
        }
      }

      // Riverbank Alignment Field: gently guides riverside avenues parallel to the shoreline
      if (getRiverInfo) {
        const rv = getRiverInfo(x, z);
        if (rv.dist > 1.35 && rv.dist < 4.1) {
          const bankW = 1.05 * (1 - M.smoothstep(1.85, 4.1, rv.dist));
          tx += bankW * Math.cos(2 * rv.angle);
          ty += bankW * Math.sin(2 * rv.angle);
        }
      }

      if (contourWeight > 0.01) {
        const eps = 0.25;
        const gx = (getHeight(x + eps, z) - getHeight(x - eps, z)) / (2 * eps);
        const gz = (getHeight(x, z + eps) - getHeight(x, z - eps)) / (2 * eps);
        const gMag = Math.hypot(gx, gz);
        if (gMag > 0.015) {
          // Align major vector along terrain contour (-gz, gx)
          const angle = Math.atan2(gx, -gz);
          const cw = contourWeight * Math.min(1.35, gMag * 2.1);
          tx += cw * Math.cos(2 * angle);
          ty += cw * Math.sin(2 * angle);
        }
      }

      const mag = Math.hypot(tx, ty);
      if (mag < 1e-6) return { majorX: 1, majorZ: 0, minorX: 0, minorZ: 1, angle: 0 };
      const theta = 0.5 * Math.atan2(ty, tx);
      const majorX = Math.cos(theta);
      const majorZ = Math.sin(theta);
      return {
        majorX,
        majorZ,
        minorX: -majorZ,
        minorZ: majorX,
        angle: theta
      };
    }

    function precomputeSimulation(params, seed, customBases) {
      const rand = M.mulberry32(seed);
      const getRiverInfo = createRiverInfoFn(seed);
      const getHeight = createTerrainHeightFn(seed, params.terrainRelief, getRiverInfo);
      const isWater = (x, z) => getHeight(x, z) < WATER_LEVEL + 0.09;

      const bases = customBases && customBases.length
        ? customBases.map((b) => Object.assign({}, b))
        : [
            { type: 'radial', x: -1.8 + (rand() - 0.5) * 1.4, z: -2.2 + (rand() - 0.5) * 1.2, radius: 6.4, weight: params.radialWeight, angle: 0 },
            { type: 'grid', x: 4.8, z: -2.8, radius: 9.2, weight: 1.0, angle: (params.gridAngle * Math.PI) / 180 },
            { type: 'grid', x: -4.2, z: 7.8, radius: 7.2, weight: 0.72, angle: ((params.gridAngle + 22) * Math.PI) / 180 }
          ];

      const dsepMajor = params.dsep;
      const dsepMinor = params.dsep * 0.68;
      const dstep = 0.42;
      const dtestMajor = dsepMajor * 0.62;
      const dtestMinor = dsepMinor * 0.62;
      const maxBridges = Math.round(params.maxBridges);
      const minBridgeSpacing = 5.0;

      const majorHash = new M.SpatialHash2D(dsepMajor);
      const minorHash = new M.SpatialHash2D(dsepMinor);
      const allRoadsHash = new M.SpatialHash2D(1.0);

      const majorLines = [];
      const minorLines = [];
      const snapEvents = [];
      const bridges = [];

      // Lookahead check: can a Major road build a clean, short, straight bridge to the opposite bank?
      function tryPlanBridge(startX, startZ, dirX, dirZ) {
        if (bridges.length >= maxBridges) return null;
        // Enforce minimum distance from existing bridges
        for (let i = 0; i < bridges.length; i++) {
          if (Math.hypot(startX - bridges[i].x, startZ - bridges[i].z) < minBridgeSpacing) {
            return null;
          }
        }
        // Check angle vs river tangent: refuse grazing / lengthwise river crossings
        const rv = getRiverInfo(startX, startZ);
        const rtx = Math.cos(rv.angle);
        const rtz = Math.sin(rv.angle);
        const cosAlign = Math.abs(dirX * rtx + dirZ * rtz);
        if (cosAlign > 0.62) return null; // must cross at > ~50° angle

        // March straight across water to opposite dry bank (max 11 steps ≈ 4.6m span)
        const spanPts = [];
        let bx = startX;
        let bz = startZ;
        let reachedOpposite = false;
        for (let s = 0; s < 12; s++) {
          bx += dirX * dstep;
          bz += dirZ * dstep;
          if (Math.abs(bx) > HALF_SIZE - 0.65 || Math.abs(bz) > HALF_SIZE - 0.65) {
            return null;
          }
          spanPts.push({ x: bx, z: bz, isBridge: true });
          if (s >= 2 && !isWater(bx, bz)) {
            reachedOpposite = true;
            break;
          }
        }
        if (!reachedOpposite || spanPts.length < 3) return null;

        // Assign smooth arch profile 0 -> 1 -> 0 along bridge span
        for (let i = 0; i < spanPts.length; i++) {
          const t = (i + 1) / (spanPts.length + 1);
          spanPts[i].bridgeArch = Math.sin(Math.PI * t);
        }
        const mid = spanPts[Math.floor(spanPts.length / 2)];
        bridges.push({ x: mid.x, z: mid.z, order: majorLines.length });
        return spanPts;
      }

      function traceOneStreamline(seedX, seedZ, isMajor, lineId) {
        const ownHash = isMajor ? majorHash : minorHash;
        const otherHash = isMajor ? minorHash : majorHash;
        const dtest = isMajor ? dtestMajor : dtestMinor;
        const maxPtsPerDir = isMajor ? 48 : 28;

        const sampleFn = (x, z) => {
          const t = evalTensor(x, z, bases, params.contourWeight, getHeight, getRiverInfo);
          return isMajor ? { x: t.majorX, y: t.majorZ } : { x: t.minorX, y: t.minorZ };
        };

        const initVec = sampleFn(seedX, seedZ);

        function marchDir(dirSign) {
          const pts = [];
          let cx = seedX;
          let cz = seedZ;
          let dx = initVec.x * dirSign;
          let dz = initVec.y * dirSign;

          for (let step = 0; step < maxPtsPerDir; step++) {
            const next = M.rk2TensorStep(cx, cz, dx, dz, dstep, sampleFn);
            const nx = next.x;
            const nz = next.y;

            if (Math.abs(nx) > HALF_SIZE - 0.35 || Math.abs(nz) > HALF_SIZE - 0.35) {
              const clampedX = M.clamp(nx, -HALF_SIZE + 0.35, HALF_SIZE - 0.35);
              const clampedZ = M.clamp(nz, -HALF_SIZE + 0.35, HALF_SIZE - 0.35);
              if (!isWater(clampedX, clampedZ)) {
                pts.push({ x: clampedX, z: clampedZ });
              }
              break;
            }

            // WATER CONSTRAINT: Minor streets never enter water; Major roads need an approved bridge
            if (isWater(nx, nz)) {
              if (!isMajor) {
                break; // Minor street halts cleanly at the shoreline
              }
              const bridgeSpan = tryPlanBridge(cx, cz, next.dx, next.dy);
              if (!bridgeSpan) {
                break; // No bridge quota / too close to existing bridge / oblique angle -> stop at shore
              }
              for (let bi = 0; bi < bridgeSpan.length; bi++) {
                pts.push(bridgeSpan[bi]);
              }
              const landPt = bridgeSpan[bridgeSpan.length - 1];
              cx = landPt.x;
              cz = landPt.z;
              dx = next.dx;
              dz = next.dy;
              continue;
            }

            cx = nx;
            cz = nz;
            dx = next.dx;
            dz = next.dy;

            // Avoid stopping immediately at origin; check spacing against same-family lines
            if (step >= 2) {
              const nearSame = ownHash.findNearest(cx, cz, dtest, (item) => item.lineId === lineId);
              if (nearSame && !isWater(nearSame.x, nearSame.y)) {
                pts.push({ x: nearSame.x, z: nearSame.y });
                snapEvents.push({ x: nearSame.x, z: nearSame.y, isMajor, order: majorLines.length + minorLines.length });
                break;
              }
            }

            // Minor roads snap cleanly into major roads when crossing closely after initial launch
            if (!isMajor && step >= 3) {
              const nearMajor = otherHash.findNearest(cx, cz, 0.55);
              if (nearMajor && !isWater(nearMajor.x, nearMajor.y)) {
                pts.push({ x: nearMajor.x, z: nearMajor.y });
                snapEvents.push({ x: nearMajor.x, z: nearMajor.y, isMajor: false, order: majorLines.length + minorLines.length });
                break;
              }
            }

            pts.push({ x: cx, z: cz });
          }
          return pts;
        }

        const fwd = marchDir(1);
        const bwd = marchDir(-1).reverse();
        const combined = bwd.concat([{ x: seedX, z: seedZ }], fwd);
        if (combined.length < 4) return null;

        for (let i = 0; i < combined.length; i++) {
          ownHash.insert(combined[i].x, combined[i].z, { lineId });
          allRoadsHash.insert(combined[i].x, combined[i].z, { isMajor, lineId });
        }
        return { id: lineId, isMajor, points: combined };
      }

      // 1. Seed queue for Major Streamlines (ensure cross-river arterial candidates + rich coverage)
      const seedQueue = [];
      bases.forEach((b) => {
        seedQueue.push({ x: b.x + 0.55, z: b.z + 0.15 });
        seedQueue.push({ x: b.x - 0.55, z: b.z - 0.35 });
      });
      // Regular candidate grid jittered slightly for rich coverage on both riverbanks
      for (let gx = -HALF_SIZE + 1.6; gx <= HALF_SIZE - 1.6; gx += dsepMajor * 0.85) {
        for (let gz = -HALF_SIZE + 1.6; gz <= HALF_SIZE - 1.6; gz += dsepMajor * 0.85) {
          seedQueue.push({
            x: gx + (rand() - 0.5) * 0.5,
            z: gz + (rand() - 0.5) * 0.5
          });
        }
      }

      let idCounter = 1;
      for (let i = 0; i < seedQueue.length && majorLines.length < 24; i++) {
        const s = seedQueue[i];
        if (Math.abs(s.x) > HALF_SIZE - 0.8 || Math.abs(s.z) > HALF_SIZE - 0.8) continue;
        if (isWater(s.x, s.z)) continue;
        if (majorHash.findNearest(s.x, s.z, dsepMajor * 0.88)) continue;
        const line = traceOneStreamline(s.x, s.z, true, idCounter++);
        if (line) majorLines.push(line);
      }

      // 1b. Cross-River Orthogonal Arterial Bridges (guaranteed clean perpendicular bridges up to maxBridges)
      if (maxBridges > 0 && bridges.length < maxBridges) {
        const needed = maxBridges - bridges.length;
        for (let bIdx = 0; bIdx < needed; bIdx++) {
          const frac = (bIdx + 1) / (needed + 1);
          const candX = M.lerp(-7.2, 7.2, frac) + (rand() - 0.5) * 1.1;
          const rv = getRiverInfo(candX, 0);
          const candZ = rv.centerZ;
          if (Math.abs(candZ) > HALF_SIZE - 2.6) continue;
          let tooClose = false;
          for (let j = 0; j < bridges.length; j++) {
            if (Math.hypot(candX - bridges[j].x, candZ - bridges[j].z) < minBridgeSpacing * 0.82) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;

          // River normal (strictly perpendicular to river shoreline tangent)
          const nx = -Math.sin(rv.angle);
          const nz = Math.cos(rv.angle);

          const buildHalfSpan = (dirSign) => {
            const halfPts = [];
            let px = candX;
            let pz = candZ;
            let onLandSteps = 0;
            for (let s = 1; s <= 16; s++) {
              px += nx * dirSign * dstep;
              pz += nz * dirSign * dstep;
              if (Math.abs(px) > HALF_SIZE - 0.5 || Math.abs(pz) > HALF_SIZE - 0.5) break;
              const waterNow = isWater(px, pz);
              halfPts.push({ x: px, z: pz, isBridge: waterNow });
              if (!waterNow) {
                onLandSteps++;
                const nearMaj = majorHash.findNearest(px, pz, 0.85);
                if (nearMaj && onLandSteps >= 2) {
                  halfPts.push({ x: nearMaj.x, z: nearMaj.y, isBridge: false });
                  snapEvents.push({ x: nearMaj.x, z: nearMaj.y, isMajor: true, order: majorLines.length });
                  break;
                }
                if (onLandSteps >= 5) break;
              }
            }
            return halfPts;
          };

          const negHalf = buildHalfSpan(-1).reverse();
          const posHalf = buildHalfSpan(1);
          const fullPts = negHalf.concat([{ x: candX, z: candZ, isBridge: true }], posHalf);

          // Ensure bridge actually connects dry land on BOTH banks
          const startsDry = fullPts.length > 4 && !isWater(fullPts[0].x, fullPts[0].z);
          const endsDry = fullPts.length > 4 && !isWater(fullPts[fullPts.length - 1].x, fullPts[fullPts.length - 1].z);
          if (!startsDry || !endsDry) continue;

          // Smooth arch profile strictly across the over-water span
          let firstW = -1;
          let lastW = -1;
          for (let i = 0; i < fullPts.length; i++) {
            if (fullPts[i].isBridge) {
              if (firstW < 0) firstW = i;
              lastW = i;
            }
          }
          if (firstW >= 0 && lastW > firstW) {
            for (let i = firstW; i <= lastW; i++) {
              const t = (i - firstW + 1) / (lastW - firstW + 2);
              fullPts[i].bridgeArch = Math.sin(Math.PI * t);
            }
          }

          const lineId = idCounter++;
          for (let i = 0; i < fullPts.length; i++) {
            majorHash.insert(fullPts[i].x, fullPts[i].z, { lineId });
            allRoadsHash.insert(fullPts[i].x, fullPts[i].z, { isMajor: true, lineId });
          }
          bridges.push({ x: candX, z: candZ, order: majorLines.length });
          majorLines.push({ id: lineId, isMajor: true, points: fullPts });
        }
      }

      // 2. Seed Minor Streamlines orthogonally off Major Streamlines (dry land only)
      const minorSeeds = [];
      majorLines.forEach((ml) => {
        for (let k = 2; k < ml.points.length - 2; k += 4) {
          if (!ml.points[k].isBridge && !isWater(ml.points[k].x, ml.points[k].z)) {
            minorSeeds.push(ml.points[k]);
          }
        }
      });
      for (let i = 0; i < minorSeeds.length && minorLines.length < 36; i++) {
        const s = minorSeeds[i];
        if (isWater(s.x, s.z)) continue;
        if (minorHash.findNearest(s.x, s.z, dsepMinor * 0.9)) continue;
        const line = traceOneStreamline(s.x, s.z, false, idCounter++);
        if (line) minorLines.push(line);
      }

      // 3. Architectural preview buildings placed on buildable dry lots aligned with local tensor!
      const buildings = [];
      const bHash = new M.SpatialHash2D(1.1);
      const cbd = bases.find((b) => b.type === 'radial') || { x: 0, z: -2 };

      for (let bx = -HALF_SIZE + 1.1; bx <= HALF_SIZE - 1.1; bx += 0.95) {
        for (let bz = -HALF_SIZE + 1.1; bz <= HALF_SIZE - 1.1; bz += 0.95) {
          const jx = bx + (rand() - 0.5) * 0.45;
          const jz = bz + (rand() - 0.5) * 0.45;
          const h = getHeight(jx, jz);
          if (h < WATER_LEVEL + 0.24) continue; // strict dry riverbank setback

          // Must be near a road (frontage) but not colliding with road centerline
          const nearestRoad = allRoadsHash.findNearest(jx, jz, 1.55);
          if (!nearestRoad) continue;
          const roadDist = Math.sqrt(nearestRoad.distSq);
          const minClear = nearestRoad.item.isMajor ? 0.58 : 0.44;
          if (roadDist < minClear) continue;
          if (bHash.findNearest(jx, jz, 0.78)) continue;

          const tensor = evalTensor(jx, jz, bases, params.contourWeight, getHeight, getRiverInfo);
          const distCbd = Math.hypot(jx - cbd.x, jz - cbd.z);
          const cbdFactor = Math.exp(-(distCbd * distCbd) / 36);
          const bw = 0.46 + rand() * 0.36;
          const bd = 0.44 + rand() * 0.34;
          const bh = 0.45 + cbdFactor * (2.2 + rand() * 2.1) + rand() * 0.55;

          buildings.push({
            x: jx,
            y: h,
            z: jz,
            w: bw,
            d: bd,
            h: bh,
            angle: -tensor.angle,
            distCbd
          });
          bHash.insert(jx, jz, true);
        }
      }
      buildings.sort((a, b) => a.distCbd - b.distCbd);

      return {
        getHeight,
        getRiverInfo,
        bases,
        majorLines,
        minorLines,
        snapEvents,
        bridges,
        buildings
      };
    }

    function buildSceneObjects(scene3d, sim, params) {
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const FX = PCGLab.FX;

      // 1. Sculpted 3D Architectural Terrain Plinth
      const segs = 72;
      const terrainGeo = new THREE.PlaneGeometry(HALF_SIZE * 2, HALF_SIZE * 2, segs, segs);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position;
      const colors = [];
      const col = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = sim.getHeight(vx, vz);
        posAttr.setY(i, vy);

        if (vy < WATER_LEVEL + 0.02) {
          col.setHex(isObsidian ? 0x06162d : isDark ? 0x0c2240 : isGolden ? 0xbfd7ea : 0xdbeafe);
        } else {
          const t = M.clamp((vy - WATER_LEVEL) / 2.2, 0, 1);
          if (isObsidian) {
            col.setRGB(M.lerp(0.055, 0.12, t), M.lerp(0.08, 0.16, t), M.lerp(0.145, 0.25, t));
          } else if (isDark) {
            col.setRGB(M.lerp(0.07, 0.15, t), M.lerp(0.13, 0.24, t), M.lerp(0.24, 0.37, t));
          } else if (isGolden) {
            col.setRGB(M.lerp(0.93, 0.82, t), M.lerp(0.89, 0.76, t), M.lerp(0.83, 0.68, t));
          } else {
            col.setRGB(M.lerp(0.95, 0.87, t), M.lerp(0.96, 0.90, t), M.lerp(0.97, 0.92, t));
          }
        }
        colors.push(col.r, col.g, col.b);
      }
      terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      terrainGeo.computeVertexNormals();

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: isDark ? 0.76 : 0.86,
        metalness: isDark ? 0.18 : 0.04,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
      });
      const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
      terrainMesh.receiveShadow = true;
      root.add(terrainMesh);

      // Architectural plinth base skirt with glowing neon trim rim
      const plinthGeo = new THREE.BoxGeometry(HALF_SIZE * 2 + 0.32, 0.95, HALF_SIZE * 2 + 0.32);
      const plinthMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x060913 : isDark ? 0x091121 : isGolden ? 0x2c2420 : 0x1e293b,
        roughness: 0.55,
        metalness: 0.25
      });
      const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
      plinthMesh.position.y = -0.98;
      plinthMesh.receiveShadow = true;
      root.add(plinthMesh);

      const trimEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(HALF_SIZE * 2 + 0.36, 0.06, HALF_SIZE * 2 + 0.36)),
        new THREE.LineBasicMaterial({
          color: isObsidian ? 0x38bdf8 : isDark ? 0x60a5fa : 0xd97706,
          transparent: true,
          opacity: isDark ? 0.72 : 0.38
        })
      );
      trimEdge.position.y = -0.5;
      root.add(trimEdge);

      // Animated shimmering reflective river water sheet
      const waterTex = FX ? FX.getWaterShimmerTexture() : null;
      const waterGeo = new THREE.PlaneGeometry(HALF_SIZE * 2 - 0.06, HALF_SIZE * 2 - 0.06);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x0369a1 : isDark ? 0x0ea5e9 : isGolden ? 0x3b82f6 : 0x60a5fa,
        emissive: isObsidian ? 0x075985 : isDark ? 0x0369a1 : 0x000000,
        emissiveIntensity: isObsidian ? 0.55 : isDark ? 0.35 : 0.0,
        bumpMap: waterTex,
        bumpScale: 0.04,
        transparent: true,
        opacity: isDark ? 0.62 : 0.54,
        roughness: 0.14,
        metalness: 0.55
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = WATER_LEVEL;
      root.add(waterMesh);

      // 2. 3D Tensor Field Eigen-Needles (Luminous Cyan & Warm Gold)
      const tensorGroup = new THREE.Group();
      tensorGroup.visible = params.showTensorField;
      root.add(tensorGroup);

      const gridN = 14;
      const majorNeedlePos = [];
      const minorNeedlePos = [];
      const needleStep = (HALF_SIZE * 1.84) / (gridN - 1);

      for (let ix = 0; ix < gridN; ix++) {
        for (let iz = 0; iz < gridN; iz++) {
          const x = -HALF_SIZE * 0.92 + ix * needleStep;
          const z = -HALF_SIZE * 0.92 + iz * needleStep;
          const h = sim.getHeight(x, z);
          if (h < WATER_LEVEL + 0.08) continue;
          const y = h + 0.38;
          const t = evalTensor(x, z, sim.bases, params.contourWeight, sim.getHeight, sim.getRiverInfo);
          const mLen = 0.5;
          const nLen = 0.25;

          majorNeedlePos.push(
            x - t.majorX * mLen, y, z - t.majorZ * mLen,
            x + t.majorX * mLen, y, z + t.majorZ * mLen
          );
          minorNeedlePos.push(
            x - t.minorX * nLen, y, z - t.minorZ * nLen,
            x + t.minorX * nLen, y, z + t.minorZ * nLen
          );
        }
      }

      const majNeedleGeo = new THREE.BufferGeometry();
      majNeedleGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorNeedlePos, 3));
      const majNeedleMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x38bdf8 : 0x1a56c4,
        transparent: true,
        opacity: 0.85
      });
      tensorGroup.add(new THREE.LineSegments(majNeedleGeo, majNeedleMat));

      const minNeedleGeo = new THREE.BufferGeometry();
      minNeedleGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorNeedlePos, 3));
      const minNeedleMat = new THREE.LineBasicMaterial({
        color: isDark ? 0xfbbf24 : 0xd97706,
        transparent: true,
        opacity: 0.55
      });
      tensorGroup.add(new THREE.LineSegments(minNeedleGeo, minNeedleMat));

      // 3. Basis Field Anchors (Glowing holographic energy beacons)
      const basisGroup = new THREE.Group();
      root.add(basisGroup);
      const basisRings = [];
      sim.bases.forEach((b) => {
        const y = Math.max(sim.getHeight(b.x, b.z), WATER_LEVEL) + 0.14;
        const isRadial = b.type === 'radial';
        const beaconHex = isRadial ? 0xff4d2e : 0x38bdf8;
        const ringGeo = isRadial
          ? new THREE.RingGeometry(0.48, 0.82, 36)
          : new THREE.RingGeometry(0.48, 0.82, 4);
        ringGeo.rotateX(-Math.PI / 2);
        if (!isRadial) ringGeo.rotateY(b.angle + Math.PI / 4);
        const ringMat = new THREE.MeshBasicMaterial({
          color: beaconHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
          blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(b.x, y + 0.09, b.z);
        basisGroup.add(ring);

        const pinGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.85, 12);
        const pinMat = new THREE.MeshStandardMaterial({
          color: beaconHex,
          emissive: beaconHex,
          emissiveIntensity: isDark ? 1.4 : 0.45
        });
        const pin = new THREE.Mesh(pinGeo, pinMat);
        pin.position.set(b.x, y + 0.92, b.z);
        basisGroup.add(pin);

        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), pinMat);
        cap.position.set(b.x, y + 1.95, b.z);
        basisGroup.add(cap);

        basisRings.push({ ring, cap, baseY: y + 0.09 });
      });

      // 4. Dynamic Road Groups + FX Systems
      const majorRoadGroup = new THREE.Group();
      const minorRoadGroup = new THREE.Group();
      const snapRingGroup = new THREE.Group();
      const probeGroup = new THREE.Group();
      const buildingGroup = new THREE.Group();
      root.add(majorRoadGroup, minorRoadGroup, snapRingGroup, probeGroup, buildingGroup);

      const shockwaves = FX ? new FX.ShockwaveManager(root) : null;
      const flowParticles = FX ? new FX.FlowParticleSystem(root, 260, { speed: 0.24, size: isDark ? 0.62 : 0.45, additive: isDark }) : null;
      const explodeGuides = FX ? FX.createExplodeGuides(root, HALF_SIZE, HALF_SIZE, 7.8, isDark) : null;

      // Glowing arterial road materials tuned for Selective Bloom!
      const majorMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0xff6b35 : isDark ? 0xf97316 : isGolden ? 0xd94826 : 0xd93829,
        roughness: 0.28,
        metalness: 0.25,
        emissive: isObsidian ? 0xff4518 : isDark ? 0xea580c : 0x7f1d1d,
        emissiveIntensity: isObsidian ? 1.15 : isDark ? 0.85 : 0.14
      });

      const minorMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x38bdf8 : isDark ? 0x38bdf8 : 0x1e3a8a,
        roughness: 0.38,
        metalness: 0.22,
        emissive: isObsidian ? 0x0284c7 : isDark ? 0x0284c7 : 0x000000,
        emissiveIntensity: isObsidian ? 0.72 : isDark ? 0.52 : 0.0
      });

      const pierMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x94a3b8 : 0x475569,
        roughness: 0.45,
        metalness: 0.3
      });

      // Procedural illuminated skyscraper window facade materials (3 visual variants!)
      const bldgMats = FX
        ? [0, 1, 2].map((v) => FX.createBuildingMaterial(theme, v))
        : [new THREE.MeshStandardMaterial({ color: isDark ? 0xcbd5e1 : 0xffffff, roughness: 0.55 })];
      const bldgRoofMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x1e293b : isDark ? 0x38bdf8 : isGolden ? 0xd6c7b4 : 0xe2e8f0,
        emissive: isObsidian ? 0x0c4a6e : 0x000000,
        emissiveIntensity: isObsidian ? 0.35 : 0.0,
        roughness: 0.42,
        metalness: 0.25
      });

      const bldgMeshes = sim.buildings.map((b, idx) => {
        const g = new THREE.Group();
        const boxGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
        boxGeo.translate(0, b.h * 0.5, 0);
        const wallM = bldgMats[idx % bldgMats.length];
        const mesh = new THREE.Mesh(boxGeo, [wallM, wallM, bldgRoofMat, wallM, wallM, wallM]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);

        // Tall CBD landmark towers get a glowing rooftop spire beacon!
        if (b.h > 2.45) {
          const crown = new THREE.Mesh(
            new THREE.BoxGeometry(b.w * 0.62, 0.24, b.d * 0.62),
            bldgRoofMat
          );
          crown.position.y = b.h + 0.12;
          g.add(crown);

          const beacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.06, 8, 8),
            new THREE.MeshBasicMaterial({ color: isDark ? 0xfbbf24 : 0xd93829 })
          );
          beacon.position.y = b.h + 0.32;
          g.add(beacon);
        }

        // Crisp architectural wireframe edge highlight
        const edges = new THREE.EdgesGeometry(boxGeo);
        const lineMat = new THREE.LineBasicMaterial({
          color: isObsidian ? 0x38bdf8 : isDark ? 0x60a5fa : 0x94a3b8,
          transparent: true,
          opacity: isObsidian ? 0.22 : 0.45
        });
        g.add(new THREE.LineSegments(edges, lineMat));

        g.position.set(b.x, b.y - 0.04, b.z);
        g.rotation.y = b.angle;
        g.scale.set(1, 0.001, 1);
        g.visible = false;
        buildingGroup.add(g);
        return g;
      });

      // Glowing RK2 Probe Star Sphere
      const probeGeo = new THREE.SphereGeometry(0.24, 16, 16);
      const probeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const probeMesh = new THREE.Mesh(probeGeo, probeMat);
      probeMesh.visible = false;
      probeGroup.add(probeMesh);

      return {
        root,
        waterTex,
        tensorGroup,
        basisGroup,
        majNeedleMat,
        minNeedleMat,
        basisRings,
        majorRoadGroup,
        minorRoadGroup,
        snapRingGroup,
        probeMesh,
        buildingGroup,
        bldgMeshes,
        majorMat,
        minorMat,
        pierMat,
        shockwaves,
        flowParticles,
        explodeGuides,
        flowInitialized: false,
        lastSoundBridges: 0,
        lastSoundRoads: 0,
        lastSoundBldgs: 0
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { sim, vis, params } = state;
      vis.tensorGroup.visible = params.showTensorField;

      // Phase boundaries across 140 steps
      // Phase 1: 0..18   (Field Superposition)
      // Phase 2: 19..74  (Major Arterials RK2)
      // Phase 3: 75..114 (Minor Streets Orthogonal RK2)
      // Phase 4: 115..140 (3D Architectural Massing)
      const p1End = 18;
      const p2End = 74;
      const p3End = 114;

      // Fade tensor needles in during Phase 1, soften slightly during Phase 4 so buildings shine
      const fieldAlpha = step <= p1End
        ? M.clamp(step / p1End, 0.15, 1)
        : step > p3End
        ? M.lerp(0.85, 0.32, (step - p3End) / (maxSteps - p3End))
        : 0.85;
      vis.majNeedleMat.opacity = 0.78 * fieldAlpha;
      vis.minNeedleMat.opacity = 0.48 * fieldAlpha;

      // Helper to rebuild road group cleanly ONLY when its progress01 actually changed (keeps 60fps locked!)
      function updateRoadSet(lines, group, mat, width, isMajor, progress01) {
        const key = progress01.toFixed(4);
        if (group.userData.lastKey === key && group.userData.lastRes) {
          return group.userData.lastRes;
        }
        while (group.children.length > 0) {
          const ch = group.children.pop();
          if (ch.geometry) ch.geometry.dispose();
        }
        if (progress01 <= 0 || lines.length === 0) {
          const emptyRes = { drawnLines: 0, tip: null };
          group.userData.lastKey = key;
          group.userData.lastRes = emptyRes;
          return emptyRes;
        }

        const totalWork = lines.length;
        const scaled = progress01 * totalWork;
        const fullCount = Math.floor(scaled);
        const partialFrac = scaled - fullCount;
        let lastTip = null;

        for (let i = 0; i < Math.min(lines.length, fullCount + 1); i++) {
          const ln = lines[i];
          const frac = i < fullCount ? 1 : partialFrac;
          if (frac <= 0.05) continue;
          const ptCount = Math.max(2, Math.floor(ln.points.length * frac));
          const subPts = ln.points.slice(0, ptCount);
          const geo = buildRoadRibbonGeometry(subPts, width, sim.getHeight, isMajor);
          if (geo) {
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
          }

          // Add clean bridge piers strictly under approved bridge deck spans
          for (let k = 1; k < subPts.length - 1; k += 2) {
            const pt = subPts[k];
            if (!pt.isBridge) continue;
            const rawY = sim.getHeight(pt.x, pt.z);
            if (rawY < WATER_LEVEL + 0.06) {
              const bridgeTopY = Math.max(rawY, WATER_LEVEL + 0.52) + 0.14 + (pt.bridgeArch || 0) * 0.36;
              const pierH = Math.max(0.25, bridgeTopY - rawY);
              const pierGeo = new THREE.CylinderGeometry(0.11, 0.15, pierH, 8);
              const pier = new THREE.Mesh(pierGeo, vis.pierMat);
              pier.position.set(pt.x, rawY + pierH * 0.5, pt.z);
              group.add(pier);
            }
          }

          if (i === fullCount && frac < 0.99) {
            lastTip = subPts[subPts.length - 1];
          }
        }
        const res = { drawnLines: Math.min(lines.length, fullCount + (partialFrac > 0.1 ? 1 : 0)), tip: lastTip };
        group.userData.lastKey = key;
        group.userData.lastRes = res;
        return res;
      }

      const p2Frac = step <= p1End ? 0 : M.clamp((step - p1End) / (p2End - p1End), 0, 1);
      const p3Frac = step <= p2End ? 0 : M.clamp((step - p2End) / (p3End - p2End), 0, 1);
      const p4Frac = step <= p3End ? 0 : M.clamp((step - p3End) / (maxSteps - p3End), 0, 1);

      const majRes = updateRoadSet(sim.majorLines, vis.majorRoadGroup, vis.majorMat, 0.34, true, p2Frac);
      const minRes = updateRoadSet(sim.minorLines, vis.minorRoadGroup, vis.minorMat, 0.19, false, p3Frac);

      // Update glowing RK2 probe sphere at active tip
      const activeTip = p3Frac > 0 && p3Frac < 1 ? minRes.tip : p2Frac > 0 && p2Frac < 1 ? majRes.tip : null;
      if (activeTip) {
        vis.probeMesh.visible = true;
        const py = Math.max(sim.getHeight(activeTip.x, activeTip.z), WATER_LEVEL + 0.34) + 0.28;
        vis.probeMesh.position.set(activeTip.x, py, activeTip.z);
      } else {
        vis.probeMesh.visible = false;
      }

      // Snap intersection highlight rings
      while (vis.snapRingGroup.children.length > 0) {
        const ch = vis.snapRingGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      }
      const totalDrawnLines = majRes.drawnLines + minRes.drawnLines;
      let visibleSnaps = 0;
      sim.snapEvents.forEach((ev) => {
        if (ev.order <= totalDrawnLines) {
          visibleSnaps++;
          const rGeo = new THREE.RingGeometry(0.18, 0.31, 18);
          rGeo.rotateX(-Math.PI / 2);
          const rMat = new THREE.MeshBasicMaterial({
            color: 0x16a34a,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: p4Frac > 0.4 ? 0.25 : 0.78
          });
          const m = new THREE.Mesh(rGeo, rMat);
          const y = Math.max(sim.getHeight(ev.x, ev.z), WATER_LEVEL + 0.34) + 0.13;
          m.position.set(ev.x, y, ev.z);
          vis.snapRingGroup.add(m);
        }
      });

      // Phase 4: 3D Architectural Buildings elastic spring pop-in!
      const showBldg = params.showBuildings && p4Frac > 0;
      const FX = PCGLab.FX;
      let risenCount = 0;
      vis.bldgMeshes.forEach((bm, idx) => {
        if (!showBldg) {
          bm.visible = false;
          return;
        }
        const startT = (idx / Math.max(1, vis.bldgMeshes.length)) * 0.72;
        const localT = M.clamp((p4Frac - startT) / 0.28, 0, 1);
        if (localT <= 0) {
          bm.visible = false;
        } else {
          bm.visible = true;
          const ease = FX ? FX.easeOutBack(localT) : 1 - Math.pow(1 - localT, 3);
          bm.scale.set(1, Math.max(0.01, ease), 1);
          risenCount++;
        }
      });

      // Count visible approved bridges so far & spawn glowing shockwaves + audio!
      const visibleBridges = sim.bridges.filter((br) => br.order < majRes.drawnLines).length;
      if (visibleBridges > vis.lastSoundBridges) {
        const br = sim.bridges[visibleBridges - 1];
        if (br && vis.shockwaves) {
          vis.shockwaves.spawn(br.x, WATER_LEVEL + 0.65, br.z, { color: 0xfbbf24, maxRadius: 3.4, duration: 1.1 });
        }
        if (ctx.audio) ctx.audio.playSnapChime();
        vis.lastSoundBridges = visibleBridges;
      }

      if (totalDrawnLines > vis.lastSoundRoads) {
        if (ctx.audio) ctx.audio.playPluck(M.clamp(totalDrawnLines / 42, 0, 1), 0.18);
        vis.lastSoundRoads = totalDrawnLines;
      }

      if (risenCount >= vis.lastSoundBldgs + 5) {
        if (ctx.audio) ctx.audio.playPluck(0.35 + (risenCount / Math.max(1, vis.bldgMeshes.length)) * 0.6, 0.16);
        vis.lastSoundBldgs = risenCount;
      }

      // Activate luminous flowing traffic streams once major arteries are laid!
      if (vis.flowParticles && !vis.flowInitialized && p2Frac >= 0.92) {
        vis.flowInitialized = true;
        const paths = [];
        const majCol = new THREE.Color(0xfef08a);
        const minCol = new THREE.Color(0x7dd3fc);
        sim.majorLines.forEach((ln) => {
          const pts3d = ln.points.map((p) => {
            const gy = Math.max(sim.getHeight(p.x, p.z), WATER_LEVEL + (p.isBridge ? 0.56 : 0.28));
            return { x: p.x, y: gy + 0.32 + (p.bridgeArch ? p.bridgeArch * 0.36 : 0), z: p.z };
          });
          paths.push({ pts: pts3d, weight: 2.8, color: majCol });
        });
        sim.minorLines.forEach((ln) => {
          const pts3d = ln.points.map((p) => ({
            x: p.x,
            y: Math.max(sim.getHeight(p.x, p.z), WATER_LEVEL + 0.24) + 0.24,
            z: p.z
          }));
          paths.push({ pts: pts3d, weight: 0.9, color: minCol });
        });
        vis.flowParticles.setPaths(paths, 240);
      } else if (vis.flowParticles && p2Frac < 0.2 && vis.flowInitialized) {
        vis.flowInitialized = false;
        vis.flowParticles.setPaths([], 0);
      }

      // Kinetic Viral Narration with 【highlighted】 golden keywords
      let narration = '';
      if (step <= p1End) {
        narration = '第 1 步 · 用数学叠加【隐形城市磁感线】：网格场 + 放射场 + 滨河顺岸引导';
      } else if (step <= p2End) {
        narration = `第 2 步 · RK2 沿着特征线自动生长【${majRes.drawnLines} 条主干道】，遇河智能架起【${visibleBridges} 座拱桥】`;
      } else if (step <= p3End) {
        narration = `第 3 步 · 正交方向织出【次干道毛细血管】，遇河自动停岸、捕捉【${visibleSnaps} 处路口吸附】`;
      } else if (params.showBuildings) {
        narration = `高潮时刻 · 沿路网自动拔地而起【${risenCount} 栋摩天夜景大楼】，一座赛博滨河都市诞生！`;
      } else {
        narration = '交互彩蛋 · 点击 3D 陆地任意位置放置【放射/网格场笔刷】，亲手扭曲全城脉络！';
      }

      ctx.setHUD({
        step,
        maxSteps,
        narration,
        metrics: [
          { label: '主/次流线', value: `${majRes.drawnLines} / ${minRes.drawnLines}` },
          { label: '跨河大桥', value: `${visibleBridges} / ${Math.round(params.maxBridges)}` },
          { label: '摩天大楼', value: risenCount }
        ]
      });
    }

    return {
      id: 'road-tensor-field',
      module: 'roads',
      badge: '02 · 道路网算法',
      title: '张量场超流线城市生成',
      subtitle: '网格场 + 放射场加权叠加 · 沿特征向量 RK2 积分实时追踪',
      formula: 'T(p) = Σ wᵢ·Tᵢ(p)   |   pₙ₊₁ = pₙ + h·v(pₙ + ½h·v(pₙ))',
      takeaway: '先用数学向量场画好城市的「隐形纹理方向」，再让道路像水流一样沿着正交特征线自动流淌成网，遇河架桥、遇路口自动吸附。',
      viralHook: {
        kicker: '🔥 3D 硬核科普 · 3A 游戏同款造城黑科技',
        headline: '1 行数学公式，10 秒凭空长出一座【巴黎+曼哈顿】？',
        subline: '揭秘 SIGGRAPH 经典张量场算法：看不见的「城市磁感线」'
      },
      funFact: '《都市：天际线》Mod、Esri CityEngine 以及众多 3A 开放世界都采用 Chen et al. (SIGGRAPH 2008) 的张量场算法——设计师只需像画笔一样涂抹几个放射场和网格场，就能同时融合「巴黎凯旋门放射街区」与「纽约曼哈顿正交网格」。',
      voiceoverScript: '【0-3秒钩子】你知道 3A 游戏里几百平方公里的城市，是怎么用 1 行数学公式瞬间长出来的吗？\n【原理揭秘】秘密藏在「张量场」里！我们先在地形上铺满看不见的数学磁感线——市中心放一个放射场，新城放一个网格场，河岸自动顺岸引导。\n【视觉高潮】接着让算法用二阶龙格-库塔（RK2）顺着磁感线流淌：主干道遇河自动架起跨江拱桥，次干道精准吸附十字路口，最后几百栋摩天大楼沿街拔地而起！\n【互动结尾】你还想看哪个游戏黑科技？评论区告诉我！',
      viralTags: ['#程序化生成', '#3D科普', '#游戏开发黑科技', '#数学之美', '#城市规划'],
      cameraChoreography: [
        { t: 0.0, pos: [24, 24.5, 24], target: [0, 0.3, 0] },
        { t: 0.22, pos: [19, 17.5, 22], target: [0, 0.5, 0.5] },
        { t: 0.55, pos: [12, 11.5, 22], target: [0, 0.7, 1.5] },
        { t: 0.85, pos: [-16, 13.5, 19.5], target: [0, 1.1, 0] },
        { t: 1.0, pos: [-21, 18.5, 19], target: [0, 0.9, 0] }
      ],
      tags: ['Chen et al. SIGGRAPH 2008', 'ProbableTrain / symbios-tensor', '✅ 美术强可控 · 支持笔刷编辑'],
      docAnchor: '#alg-roads',
      maxSteps: 140,
      legend: [
        { color: '#ff5a36', label: '主干道 + 跨河桥' },
        { color: '#38bdf8', label: '次干道网络' },
        { color: '#22c55e', label: '路口吸附' },
        { color: '#fbbf24', label: '特征向量与车流' }
      ],
      interactionHint: '💡 交互彩蛋：左键点击 3D 地形可直接放置新的「放射场」中心（按住 Shift 放置「网格场」），实时看全城路网随之弯曲！',
      params: [
        { key: 'dsep', label: '流线间距 dsep', min: 1.5, max: 3.4, step: 0.1, value: 2.15 },
        { key: 'maxBridges', label: '最大跨河桥梁数', min: 0, max: 4, step: 1, value: 2 },
        { key: 'radialWeight', label: '放射场中心权重', min: 0.0, max: 2.4, step: 0.1, value: 1.3 },
        { key: 'gridAngle', label: '主网格旋转角 (°)', min: 0, max: 90, step: 5, value: 15 },
        { key: 'contourWeight', label: '地形等高线引导', min: 0.0, max: 2.0, step: 0.1, value: 0.7 },
        { key: 'terrainRelief', label: '地形起伏强度', min: 0.0, max: 1.8, step: 0.1, value: 0.85 },
        { key: 'showTensorField', label: '显示 3D 特征向量场', type: 'checkbox', value: true },
        { key: 'showBuildings', label: '最终阶段浮现 3D 摩天楼', type: 'checkbox', value: true }
      ],

      init(ctx) {
        const customBases = state && state.preserveBases ? state.customBases : null;
        const sim = precomputeSimulation(ctx.params, ctx.seed, customBases);
        ctx.scene3d.clearStage();
        const vis = buildSceneObjects(ctx.scene3d, sim, ctx.params);
        state = {
          sim,
          vis,
          params: Object.assign({}, ctx.params),
          customBases: customBases || null,
          preserveBases: false,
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

      // 5-Layer Vertical Architectural Explosion:
      // Terrain/Water (0) -> Tensor Field (1.7) -> Minor Streets (3.4) -> Major Arterials & Bridges (5.2) -> Skyscrapers (7.3)
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        if (v.basisGroup) v.basisGroup.position.y = e * 1.7;
        if (v.tensorGroup) {
          v.tensorGroup.position.y = e * 1.7;
          if (e > 0.05) {
            v.tensorGroup.visible = true;
            v.majNeedleMat.opacity = Math.max(v.majNeedleMat.opacity, M.lerp(0.45, 0.92, e));
            v.minNeedleMat.opacity = Math.max(v.minNeedleMat.opacity, M.lerp(0.28, 0.72, e));
          }
        }
        v.minorRoadGroup.position.y = e * 3.4;
        v.snapRingGroup.position.y = e * 3.4;
        v.majorRoadGroup.position.y = e * 5.2;
        if (v.flowParticles) v.flowParticles.points.position.y = e * 5.2;
        v.buildingGroup.position.y = e * 7.3;
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        // Breathing pulse + spin on holographic basis beacons
        state.vis.basisRings.forEach((b, idx) => {
          const s = 1 + Math.sin(state.pulseTime * 3.4 + idx) * 0.15;
          b.ring.scale.set(s, s, 1);
          if (b.cap) b.cap.rotation.y += dt * 1.8;
        });
        // Animated shimmering river flow
        if (state.vis.waterTex) {
          state.vis.waterTex.offset.x += dt * 0.09;
          state.vis.waterTex.offset.y += dt * 0.025;
        }
        // Expanding shockwaves & flowing golden traffic light streams
        if (state.vis.shockwaves) state.vis.shockwaves.update(dt);
        if (state.vis.flowParticles) state.vis.flowParticles.update(dt);
      },

      onGroundClick(pt, ctx) {
        if (!state) return;
        if (Math.abs(pt.x) > HALF_SIZE - 0.6 || Math.abs(pt.z) > HALF_SIZE - 0.6) return;
        const nextBases = state.sim.bases.slice();
        if (nextBases.length >= 6) nextBases.splice(1, 1); // keep clean count
        nextBases.push({
          type: pt.shiftKey ? 'grid' : 'radial',
          x: pt.x,
          z: pt.z,
          radius: pt.shiftKey ? 7.5 : 5.8,
          weight: pt.shiftKey ? 1.1 : Math.max(1.1, ctx.params.radialWeight),
          angle: ((ctx.params.gridAngle + 45) * Math.PI) / 180
        });
        state.customBases = nextBases;
        state.preserveBases = true;
        ctx.restartAndPlay();
      },

      onResetCustom() {
        if (state) {
          state.customBases = null;
          state.preserveBases = false;
        }
      },

      // Mini 2D RK2 & Eigenvalue Explainer Diagram rendered inside video/HUD corner
      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 13px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('RK2 中点积分原理', 14, 12);

        // Draw curved streamline arc
        g.strokeStyle = isDark ? 'rgba(148,163,184,0.35)' : '#cbd5e1';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(22, h - 44);
        g.quadraticCurveTo(w * 0.52, h * 0.36, w - 24, 38);
        g.stroke();

        // Point p_n
        const p0 = { x: 34, y: h - 48 };
        const pMid = { x: 106, y: h - 74 };
        const pNext = { x: w - 34, y: 44 };

        // v1 tangent dashed
        g.setLineDash([4, 4]);
        g.strokeStyle = '#d97706';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(pMid.x, pMid.y);
        g.stroke();
        g.setLineDash([]);

        // Final RK2 step vector
        g.strokeStyle = '#d93829';
        g.lineWidth = 2.8;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(pNext.x, pNext.y);
        g.stroke();

        // Dots with non-overlapping label offsets
        [
          { pt: p0, col: '#1a56c4', lbl: 'pₙ', ox: -8, oy: -20 },
          { pt: pMid, col: '#d97706', lbl: '中点', ox: -8, oy: 10 },
          { pt: pNext, col: '#d93829', lbl: 'pₙ₊₁', ox: -14, oy: 10 }
        ].forEach((d) => {
          g.beginPath();
          g.arc(d.pt.x, d.pt.y, 4.5, 0, Math.PI * 2);
          g.fillStyle = d.col;
          g.fill();
          g.font = '700 12px "Consolas","Microsoft YaHei",monospace';
          g.fillStyle = d.col;
          g.fillText(d.lbl, d.pt.x + d.ox, d.pt.y + d.oy);
        });

        g.font = '500 11px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = muted;
        g.fillText('先算中点斜率，再迈出精确弯曲步', 14, h - 20);
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
