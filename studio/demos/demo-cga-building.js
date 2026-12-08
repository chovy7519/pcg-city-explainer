/* ==========================================================================
 * Demo Card 03 (Architecture Grammar Benchmark): CGA Shape Grammar Derivation
 * Reference: Müller et al. SIGGRAPH 2006 — Procedural Modeling of Buildings
 * Live 3D step-by-step rule derivation synced with highlighted CGA rule tree.
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});
  const M = PCGLab.Math;

  const CGA_RULES = [
    { id: 0, code: '1. Lot → Setback(1.2) { Foot }' },
    { id: 1, code: '2. Foot → Extrude(H) { Mass }' },
    { id: 2, code: '3. Mass → Setback(top) + Comp(f)' },
    { id: 3, code: '4. Side → Split(y){ G | Repeat }' },
    { id: 4, code: '5. Floor → Split(x){ Wall|Win }' },
    { id: 5, code: '6. Top → RoofRule(Crown)' }
  ];

  function createCard() {
    let state = null;

    function buildScene(scene3d, params, seed) {
      const rand = M.mulberry32(seed + 71);
      const theme = scene3d.theme;
      const isDark = scene3d.isDarkTheme();
      const isObsidian = theme === 'obsidian';
      const isGolden = theme === 'golden';
      const root = new THREE.Group();
      scene3d.stageGroup.add(root);

      const totalFloors = Math.round(params.floors);
      const podiumFloors = Math.min(3, Math.max(2, Math.floor(totalFloors * 0.25)));
      const setbackFloor = Math.max(podiumFloors + 2, Math.floor(totalFloors * 0.68));
      const floorH = 0.72;
      const groundH = 1.05;
      const baseW = 7.2 + (rand() - 0.5) * 1.4;
      const baseD = 5.8 + (rand() - 0.5) * 1.2;
      const bayW = params.bayWidth;
      const winRatio = params.windowRatio;
      const sbScale = 1 - params.setbackRatio;

      // Ground architectural studio plinth + glowing urban grid
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(22, 0.75, 22),
        new THREE.MeshStandardMaterial({
          color: isObsidian ? 0x070b16 : isDark ? 0x0b162a : isGolden ? 0x2f2722 : 0xe2e8f0,
          roughness: 0.75,
          metalness: isDark ? 0.28 : 0.05
        })
      );
      plinth.position.y = -0.38;
      plinth.receiveShadow = true;
      root.add(plinth);

      const gridHelper = new THREE.GridHelper(
        21.6,
        22,
        isObsidian ? 0x1e3a5f : isDark ? 0x1e3a5f : 0xcbd5e1,
        isObsidian ? 0x0f1b30 : isDark ? 0x14243e : 0xdbe4ef
      );
      gridHelper.position.y = 0.01;
      root.add(gridHelper);

      // Subtle translucent ghost-city skyline surrounding the hero lot for dramatic architectural scale
      const ghostMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x172540 : isDark ? 0x162b4d : 0xd8e0ec,
        transparent: true,
        opacity: isDark ? 0.36 : 0.42,
        roughness: 0.65
      });
      const ghostEdgeMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x38bdf8 : 0x94a3b8,
        transparent: true,
        opacity: isDark ? 0.22 : 0.28
      });
      const ghostSpots = [
        [-8.2, -7.2, 3.2, 5.2, 3.0], [8.1, -7.5, 3.4, 6.8, 3.2],
        [-8.4, 6.8, 3.0, 4.4, 3.4], [8.3, 6.9, 3.5, 3.9, 2.8],
        [0.4, -8.5, 4.2, 4.8, 2.6], [-8.8, 0.2, 2.6, 3.4, 4.0],
        [8.7, -0.4, 2.8, 4.9, 3.6]
      ];
      ghostSpots.forEach(([gx, gz, gw, gh, gd]) => {
        const gGeo = new THREE.BoxGeometry(gw, gh, gd);
        const gm = new THREE.Mesh(gGeo, ghostMat);
        gm.position.set(gx, gh * 0.5, gz);
        root.add(gm);
        const ge = new THREE.LineSegments(new THREE.EdgesGeometry(gGeo), ghostEdgeMat);
        ge.position.copy(gm.position);
        root.add(ge);
      });

      // 1. Lot footprint outline + inset setback pad
      const lotGroup = new THREE.Group();
      root.add(lotGroup);
      const lotPad = new THREE.Mesh(
        new THREE.BoxGeometry(baseW + 2.4, 0.14, baseD + 2.4),
        new THREE.MeshStandardMaterial({ color: isObsidian ? 0x111a2e : isDark ? 0x17253d : 0xf8fafc, roughness: 0.72 })
      );
      lotPad.position.y = 0.07;
      lotPad.receiveShadow = true;
      lotGroup.add(lotPad);

      const lotEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(baseW + 2.44, 0.18, baseD + 2.44)),
        new THREE.LineBasicMaterial({ color: 0xff4d2e })
      );
      lotEdge.position.y = 0.09;
      lotGroup.add(lotEdge);

      const footFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(baseW, 0.22, baseD)),
        new THREE.LineBasicMaterial({ color: isDark ? 0x38bdf8 : 0x1a56c4 })
      );
      footFrame.position.y = 0.15;
      lotGroup.add(footFrame);

      // Helper to compute y elevation & tier width/depth for each story i (0 = ground)
      function getFloorSpec(i) {
        const y0 = 0.14 + (i === 0 ? 0 : groundH + (i - 1) * floorH);
        const h = i === 0 ? groundH : floorH;
        let w = baseW;
        let d = baseD;
        if (i >= podiumFloors && i < setbackFloor) {
          w = baseW * 0.88;
          d = baseD * 0.88;
        } else if (i >= setbackFloor) {
          w = baseW * 0.88 * sbScale;
          d = baseD * 0.88 * sbScale;
        }
        return { y0, h, w, d };
      }

      const podiumH = groundH + (podiumFloors - 1) * floorH;
      const midH = Math.max(floorH, (setbackFloor - podiumFloors) * floorH);
      const topH = Math.max(floorH, (totalFloors - setbackFloor) * floorH);
      const totalH = groundH + (totalFloors - 1) * floorH;

      // 2. High-craft Architectural Materials (tuned for Selective Bloom + HDR Reflections)
      const wallMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x162238 : isDark ? 0x263f6b : isGolden ? 0xf5ecdf : 0xf8fafc,
        roughness: isDark ? 0.36 : 0.56,
        metalness: isDark ? 0.35 : 0.08
      });
      const slabMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x334155 : isDark ? 0x64748b : 0xcbd5e1,
        emissive: isObsidian ? 0x0c4a6e : 0x000000,
        emissiveIntensity: isObsidian ? 0.28 : 0,
        roughness: 0.42,
        metalness: 0.28
      });
      const warmGlassMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0xffd580 : isDark ? 0x38bdf8 : isGolden ? 0xfbbf24 : 0x2563eb,
        emissive: isObsidian ? 0xffa73b : isDark ? 0x0ea5e9 : isGolden ? 0xf59e0b : 0x1e3a8a,
        emissiveIntensity: isObsidian ? 1.15 : isDark ? 0.78 : isGolden ? 0.55 : 0.2,
        roughness: 0.12,
        metalness: 0.55
      });
      const coolGlassMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x38bdf8 : isDark ? 0x7dd3fc : 0x3b82f6,
        emissive: isObsidian ? 0x0284c7 : isDark ? 0x0369a1 : 0x1d4ed8,
        emissiveIntensity: isObsidian ? 0.65 : isDark ? 0.42 : 0.15,
        roughness: 0.10,
        metalness: 0.65
      });
      const mullionMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0x94a3b8 : isDark ? 0x94a3b8 : 0x334155,
        roughness: 0.35,
        metalness: 0.48
      });
      const roofMat = new THREE.MeshStandardMaterial({
        color: isObsidian ? 0xff5a36 : isDark ? 0xf97316 : 0xd93829,
        emissive: isObsidian ? 0xff4518 : isDark ? 0xea580c : 0x450a0a,
        emissiveIntensity: isObsidian ? 0.85 : isDark ? 0.48 : 0.1,
        roughness: 0.38,
        metalness: 0.32
      });

      const massGroup = new THREE.Group();
      root.add(massGroup);

      // Podium core
      const podGeo = new THREE.BoxGeometry(baseW, podiumH, baseD);
      podGeo.translate(0, podiumH * 0.5, 0);
      const podMesh = new THREE.Mesh(podGeo, wallMat);
      podMesh.position.y = 0.14;
      podMesh.castShadow = true;
      podMesh.receiveShadow = true;
      massGroup.add(podMesh);

      // Mid shaft core
      const midW = baseW * 0.88;
      const midD = baseD * 0.88;
      const midGeo = new THREE.BoxGeometry(midW, midH, midD);
      midGeo.translate(0, midH * 0.5, 0);
      const midMesh = new THREE.Mesh(midGeo, wallMat);
      midMesh.position.y = 0.14 + podiumH;
      midMesh.castShadow = true;
      midMesh.receiveShadow = true;
      massGroup.add(midMesh);

      // Upper setback tower core
      const topW = midW * sbScale;
      const topD = midD * sbScale;
      const topGeo = new THREE.BoxGeometry(topW, topH, topD);
      topGeo.translate(0, topH * 0.5, 0);
      const topMesh = new THREE.Mesh(topGeo, wallMat);
      topMesh.position.y = 0.14 + podiumH + midH;
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      massGroup.add(topMesh);

      // Holographic Cyan/Gold Construction Scan Ring sweeping up as floors generate!
      const scanGroup = new THREE.Group();
      const scanRingGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(baseW + 1.1, 0.16, baseD + 1.1));
      const scanRing = new THREE.LineSegments(
        scanRingGeo,
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 })
      );
      const scanPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(baseW + 1.1, baseD + 1.1),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      scanPlane.rotation.x = -Math.PI / 2;
      scanGroup.add(scanRing, scanPlane);
      scanGroup.visible = false;
      root.add(scanGroup);

      // Comp(f) face highlight wireframes
      const compGroup = new THREE.Group();
      root.add(compGroup);
      [
        { w: baseW, h: podiumH, d: baseD, y: 0.14 },
        { w: midW, h: midH, d: midD, y: 0.14 + podiumH },
        { w: topW, h: topH, d: topD, y: 0.14 + podiumH + midH }
      ].forEach((tier) => {
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(tier.w + 0.08, tier.h, tier.d + 0.08)),
          new THREE.LineBasicMaterial({ color: isDark ? 0x38bdf8 : 0x1a56c4 })
        );
        wire.position.y = tier.y + tier.h * 0.5;
        compGroup.add(wire);

        const cap = new THREE.Mesh(
          new THREE.PlaneGeometry(tier.w + 0.05, tier.d + 0.05),
          new THREE.MeshBasicMaterial({
            color: 0xff4d2e,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
            depthWrite: false
          })
        );
        cap.rotation.x = -Math.PI / 2;
        cap.position.y = tier.y + tier.h + 0.03;
        compGroup.add(cap);
      });

      // 4. Split(y) Floor slabs (one group per floor for bottom-up growth)
      const slabGroups = [];
      for (let i = 0; i < totalFloors; i++) {
        const sp = getFloorSpec(i);
        const sg = new THREE.Group();
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(sp.w + 0.18, 0.11, sp.d + 0.18),
          slabMat
        );
        slab.position.y = sp.y0 + sp.h;
        slab.castShadow = true;
        sg.add(slab);
        sg.visible = false;
        root.add(sg);
        slabGroups.push(sg);
      }

      // 5. Split(x) Repeat Windows & Mullions (warm lit offices + cool sky glass!)
      const facadeGroups = [];
      let totalWindows = 0;
      for (let i = 0; i < totalFloors; i++) {
        const sp = getFloorSpec(i);
        const fg = new THREE.Group();
        const isGround = i === 0;
        const winH = sp.h * (isGround ? 0.74 : 0.64);
        const winY = sp.y0 + (isGround ? sp.h * 0.44 : sp.h * 0.52);

        const addFacadeSide = (spanLen, depthHalf, rotY, outX, outZ) => {
          const sideGrp = new THREE.Group();
          sideGrp.rotation.y = rotY;
          sideGrp.userData.outNormal = [outX, outZ];
          const bays = Math.max(2, Math.floor((spanLen - 0.45) / bayW));
          const stepX = (spanLen - 0.5) / bays;
          const winW = stepX * winRatio;

          for (let b = 0; b < bays; b++) {
            const cx = -((bays - 1) * 0.5) * stepX + b * stepX;
            const useWarm = rand() < (isGround ? 0.85 : 0.56);
            const pane = new THREE.Mesh(
              new THREE.BoxGeometry(winW, winH, 0.08),
              useWarm ? warmGlassMat : coolGlassMat
            );
            pane.position.set(cx, winY, depthHalf + 0.025);
            sideGrp.add(pane);
            totalWindows++;

            const fin = new THREE.Mesh(
              new THREE.BoxGeometry(0.075, sp.h * 0.96, 0.15),
              mullionMat
            );
            fin.position.set(cx - stepX * 0.5, sp.y0 + sp.h * 0.5, depthHalf + 0.045);
            sideGrp.add(fin);
          }

          if (isGround && rotY === 0) {
            const canopy = new THREE.Mesh(
              new THREE.BoxGeometry(spanLen * 0.48, 0.13, 1.05),
              roofMat
            );
            canopy.position.set(0, sp.y0 + sp.h * 0.88, depthHalf + 0.5);
            canopy.castShadow = true;
            sideGrp.add(canopy);
          }
          fg.add(sideGrp);
        };

        addFacadeSide(sp.w, sp.d * 0.5, 0, 0, 1);
        addFacadeSide(sp.w, sp.d * 0.5, Math.PI, 0, -1);
        addFacadeSide(sp.d, sp.w * 0.5, Math.PI * 0.5, 1, 0);
        addFacadeSide(sp.d, sp.w * 0.5, -Math.PI * 0.5, -1, 0);

        const tierIdx = i < podiumFloors ? 0 : i < setbackFloor ? 1 : 2;
        fg.userData.tierIdx = tierIdx;
        if (slabGroups[i]) slabGroups[i].userData.tierIdx = tierIdx;

        fg.visible = false;
        root.add(fg);
        facadeGroups.push(fg);
      }

      // 6. Roof Crown Rule + Pulsing Aviation Spire Beacon
      const roofGroup = new THREE.Group();
      const roofY = 0.14 + totalH;
      let beaconMesh = null;
      if (params.roofStyle === 'pitched') {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(Math.max(topW, topD) * 0.72, 2.3, 4),
          roofMat
        );
        cone.rotation.y = Math.PI / 4;
        cone.scale.set(topW / Math.max(topW, topD), 1, topD / Math.max(topW, topD));
        cone.position.y = roofY + 1.15;
        cone.castShadow = true;
        roofGroup.add(cone);
        beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        beaconMesh.position.y = roofY + 2.4;
        roofGroup.add(beaconMesh);
      } else if (params.roofStyle === 'terrace') {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(topW * 0.78, 0.78, topD * 0.78), slabMat);
        c1.position.y = roofY + 0.39;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(topW * 0.46, 0.96, topD * 0.46), roofMat);
        c2.position.y = roofY + 1.18;
        c2.castShadow = true;
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 2.2, 10), mullionMat);
        spire.position.y = roofY + 2.65;
        beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        beaconMesh.position.y = roofY + 3.82;
        roofGroup.add(c1, c2, spire, beaconMesh);
      } else {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(topW + 0.24, 0.34, topD + 0.24), mullionMat);
        parapet.position.y = roofY + 0.17;
        const mech = new THREE.Mesh(new THREE.BoxGeometry(topW * 0.52, 0.68, topD * 0.46), roofMat);
        mech.position.set(0.2, roofY + 0.5, -0.2);
        mech.castShadow = true;
        beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        beaconMesh.position.set(0.2, roofY + 1.0, -0.2);
        roofGroup.add(parapet, mech, beaconMesh);
      }
      roofGroup.visible = false;
      root.add(roofGroup);

      const FX = PCGLab.FX;
      const explodeGuides = FX ? FX.createExplodeGuides(root, baseW * 0.55 + 1.4, baseD * 0.55 + 1.4, totalH + 6.5, isDark) : null;

      return {
        root,
        podMesh,
        midMesh,
        topMesh,
        podiumH,
        midH,
        compGroup,
        scanGroup,
        slabGroups,
        facadeGroups,
        roofGroup,
        beaconMesh,
        explodeGuides,
        totalFloors,
        totalWindows,
        totalH,
        lastSlabs: 0,
        lastWinFloors: 0,
        lastRule: -1
      };
    }

    function syncVisualToStep(step, maxSteps, ctx) {
      const { vis } = state;
      let activeRule = 0;
      let visibleSlabs = 0;
      let visibleWinFloors = 0;

      // 6 synchronized grammar phases across 120 steps:
      // 0..14:  Rule 1 Lot & Setback
      // 15..36: Rule 2 Extrude Mass
      // 37..52: Rule 3 Setback & Comp(f) Face Split Highlight
      // 53..74: Rule 4 Split(y) Floor Slabs
      // 75..104: Rule 5 Split(x) Repeat Windows & Mullions
      // 105..120: Rule 6 Roof Crown Rule

      // Mass extrusion animation
      if (step < 15) {
        activeRule = 0;
        vis.podMesh.visible = false;
        vis.midMesh.visible = false;
        vis.topMesh.visible = false;
      } else {
        const extT = M.clamp((step - 15) / 21, 0, 1);
        const podT = M.clamp(extT * 3, 0, 1);
        const midT = M.clamp((extT - 0.3) * 2.5, 0, 1);
        const topT = M.clamp((extT - 0.62) * 2.7, 0, 1);
        vis.podMesh.visible = podT > 0.01;
        vis.podMesh.scale.set(1, Math.max(0.01, podT), 1);
        vis.midMesh.visible = midT > 0.01;
        vis.midMesh.scale.set(1, Math.max(0.01, midT), 1);
        vis.topMesh.visible = topT > 0.01;
        vis.topMesh.scale.set(1, Math.max(0.01, topT), 1);
      }

      // Comp(f) highlight visible sharply in Phase 3, fades once windows appear
      vis.compGroup.visible = step >= 37 && step < 78;

      if (step >= 15 && step < 37) activeRule = 1;
      else if (step >= 37 && step < 53) activeRule = 2;
      else if (step >= 53 && step < 75) activeRule = 3;
      else if (step >= 75 && step < 105) activeRule = 4;
      else if (step >= 105) activeRule = 5;

      // Floor slabs progressive Split(y)
      const slabT = M.clamp((step - 53) / 21, 0, 1);
      const targetSlabs = Math.round(slabT * vis.totalFloors);
      vis.slabGroups.forEach((sg, idx) => {
        const show = idx < targetSlabs;
        sg.visible = show;
        if (show) visibleSlabs++;
      });

      // Facade Repeat Windows progressive Split(x)
      const winT = M.clamp((step - 75) / 29, 0, 1);
      const targetWinFloors = Math.round(winT * vis.totalFloors);
      vis.facadeGroups.forEach((fg, idx) => {
        const show = idx < targetWinFloors;
        fg.visible = show;
        if (show) visibleWinFloors++;
      });

      // Roof crown elastic pop-in
      const FX = PCGLab.FX;
      const roofT = M.clamp((step - 105) / 14, 0, 1);
      vis.roofGroup.visible = roofT > 0.01;
      if (roofT > 0.01) {
        const ease = FX ? FX.easeOutBack(roofT) : 1 - Math.pow(1 - roofT, 3);
        vis.roofGroup.scale.set(1, Math.max(0.05, ease), 1);
      }

      // Sweep glowing holographic scan plane upward during floor/facade construction!
      if (vis.scanGroup) {
        if (step >= 53 && step < 106) {
          vis.scanGroup.visible = true;
          const scanFrac = step < 75 ? slabT : winT;
          vis.scanGroup.position.y = 0.2 + scanFrac * vis.totalH;
        } else {
          vis.scanGroup.visible = false;
        }
      }

      // Synchronized procedural sound feedback
      if (ctx.audio) {
        if (visibleSlabs > vis.lastSlabs) {
          ctx.audio.playPluck(visibleSlabs / Math.max(1, vis.totalFloors), 0.18);
          vis.lastSlabs = visibleSlabs;
        } else if (visibleWinFloors > vis.lastWinFloors) {
          ctx.audio.playPluck(0.25 + (visibleWinFloors / Math.max(1, vis.totalFloors)) * 0.7, 0.18);
          vis.lastWinFloors = visibleWinFloors;
        } else if (activeRule === 5 && vis.lastRule !== 5) {
          ctx.audio.playSnapChime();
        }
      }
      vis.lastRule = activeRule;

      state.activeRule = activeRule;
      const shownWindows = Math.round((visibleWinFloors / Math.max(1, vis.totalFloors)) * vis.totalWindows);

      const narrations = [
        '规则 1/6 · Lot → Setback：红框地皮自动向内退线，锁定合法【建筑基因基底】',
        '规则 2/6 · Footprint → Extrude(H)：沿 Y 轴一键拔高【裙房 + 塔楼三维体量】',
        '规则 3/6 · Comp(f){ side | top }：将体块拆解为【蓝色立面群】与【红色屋顶面】',
        `规则 4/6 · Split(y)：全息扫描切片，瞬间切出【${visibleSlabs} 层楼板】与底商挑高`,
        `规则 5/6 · Split(x) Repeat：周期复制生成【${shownWindows} 组暖光玻璃幕墙】，整楼点亮！`,
        '规则 6/6 · Top → RoofRule：自动装配【Art Deco 退台塔冠与航空信标】，摩天楼诞生！'
      ];

      ctx.setHUD({
        step,
        maxSteps,
        narration: narrations[activeRule],
        metrics: [
          { label: '当前规则', value: `Rule ${activeRule + 1}/6` },
          { label: '派生楼层', value: `${visibleSlabs} F` },
          { label: '幕墙窗格', value: shownWindows }
        ]
      });
    }

    return {
      id: 'bldg-cga-grammar',
      module: 'buildings',
      badge: '04 · 建筑文法算法',
      title: 'CGA 文法摩天大楼逐级派生',
      subtitle: 'Lot → Extrude → Comp → Split → Repeat 一步步推导 3D 大楼',
      formula: 'Lot → Extrude(H) → Comp(f){ side: Split(y){G | Repeat(x)} | top: Roof }',
      takeaway: 'CGA 文法像「空间递归切蛋糕」：先从地皮挤出体量，再把体量拆成面、面切成楼层、楼层按开间周期重复窗洞——改一行参数整栋楼瞬变。',
      viralHook: {
        kicker: '🔥 3D 建筑黑科技 · 《赛博朋克》同款建筑 DNA',
        headline: '6 行代码就能长出一座【摩天大楼】？',
        subline: '揭秘 SIGGRAPH 2006 CGA 形状文法：像写基因一样写建筑！'
      },
      funFact: '《蜘蛛侠》《赛车总动员2》《赛博朋克2077》与好莱坞大片里的海量背景摩天楼，核心思路均源自 Pascal Müller et al. (SIGGRAPH 2006) 提出的 CGA Shape Grammar（Esri CityEngine 内核）。只需修改一个参数，就能把 Art Deco 摩天楼瞬间变成欧式坡屋顶建筑！',
      voiceoverScript: '【0-3秒钩子】你以为游戏里几万栋精致的摩天大楼，都是美术师一根根窗户手搓出来的吗？其实只要 6 行代码！\n【原理揭秘】这就是建筑圈封神的 CGA 形状文法：第 1 行退线定地皮，第 2 行拔高体量，第 3 行把立面和屋顶拆开。\n【视觉高潮】第 4 行沿高度切出十几层楼板，第 5 行沿宽度自动重复上百扇暖光玻璃幕墙，最后一行戴上塔冠信标——一座摩天大楼当场竣工！\n【互动结尾】换个参数就能秒变欧式尖顶，太解压了！',
      viralTags: ['#建筑学', '#3D科普', '#赛博朋克', '#代码美学', '#游戏引擎'],
      cameraChoreography: [
        { t: 0.0, pos: [16, 8, 17], target: [0, 2.0, 0] },
        { t: 0.35, pos: [17, 11.5, 16], target: [0, 4.2, 0] },
        { t: 0.72, pos: [-14, 13.5, 16.5], target: [0, 5.2, 0] },
        { t: 1.0, pos: [-16, 17.5, 15.5], target: [0, 5.6, 0] }
      ],
      tags: ['Müller et al. SIGGRAPH 2006', 'Esri CityEngine 核心引擎', '✅ 规则资产化 · 零手工建模'],
      docAnchor: '#alg-buildings',
      maxSteps: 120,
      defaultCamera: 'hero',
      legend: [
        { color: '#ff4d2e', label: '地皮红线 / 塔冠规则' },
        { color: '#38bdf8', label: 'Comp(f) 全息扫描' },
        { color: '#fbbf24', label: '暖光幕墙窗格' }
      ],
      interactionHint: '💡 试玩秘籍：切换「屋顶文法风格」或拖动「总楼层数 / 窗墙比」，看右侧实时高亮的 CGA 代码栈与 3D 摩天楼瞬间联动！',
      params: [
        { key: 'floors', label: '建筑总楼层数', min: 6, max: 20, step: 1, value: 14 },
        { key: 'bayWidth', label: '开间宽度 bayWidth', min: 1.0, max: 2.2, step: 0.1, value: 1.25 },
        { key: 'windowRatio', label: '立面窗墙比', min: 0.35, max: 0.85, step: 0.05, value: 0.68 },
        { key: 'setbackRatio', label: '高层退台比例', min: 0.05, max: 0.40, step: 0.05, value: 0.22 },
        {
          key: 'roofStyle',
          label: '屋顶文法 RoofRule',
          type: 'select',
          value: 'terrace',
          options: [
            { value: 'terrace', label: '阶梯退台塔冠 (Art Deco)' },
            { value: 'pitched', label: '经典四坡屋顶 (Pitched)' },
            { value: 'parapet', label: '现代女儿墙 + 机房 (Flat)' }
          ]
        }
      ],

      init(ctx) {
        ctx.scene3d.clearStage();
        const vis = buildScene(ctx.scene3d, ctx.params, ctx.seed);
        state = { vis, activeRule: 0, pulseTime: 0 };
        syncVisualToStep(0, this.maxSteps, ctx);
      },

      onStep(step, ctx) {
        if (!state) return;
        syncVisualToStep(step, this.maxSteps, ctx);
        if (ctx.scene3d && ctx.scene3d.explode > 0.001) {
          this.onExplode(ctx.scene3d.explode, ctx);
        }
      },

      // Architectural Grammar Teardown Explosion:
      // Separates Podium / Mid Shaft / Upper Setback / Roof Crown vertically AND peels the 4 glass curtain walls outward!
      onExplode(e) {
        if (!state || !state.vis) return;
        const v = state.vis;
        const tierLift = [e * 0.85, e * 2.55, e * 4.35];
        v.podMesh.position.y = 0.14 + tierLift[0];
        v.midMesh.position.y = 0.14 + v.podiumH + tierLift[1];
        v.topMesh.position.y = 0.14 + v.podiumH + v.midH + tierLift[2];
        v.roofGroup.position.y = e * 6.2;

        v.slabGroups.forEach((sg) => {
          sg.position.y = tierLift[sg.userData.tierIdx || 0];
        });
        v.facadeGroups.forEach((fg) => {
          fg.position.y = tierLift[fg.userData.tierIdx || 0];
          const peel = e * 1.65;
          fg.children.forEach((sideGrp) => {
            const n = sideGrp.userData.outNormal;
            if (n) sideGrp.position.set(n[0] * peel, 0, n[1] * peel);
          });
        });
        if (v.explodeGuides) v.explodeGuides.setExplode(e);
      },

      onFrame(dt) {
        if (!state || !state.vis) return;
        state.pulseTime += dt;
        if (state.vis.beaconMesh) {
          const s = 0.85 + Math.sin(state.pulseTime * 5.2) * 0.35;
          state.vis.beaconMesh.scale.setScalar(s);
        }
      },

      // Live CGA Rule Derivation Code Tree highlighting the exact executing statement
      drawInset2D(g, w, h, isDark) {
        const ink = isDark ? '#e2e8f0' : '#0f172a';
        const muted = isDark ? '#94a3b8' : '#64748b';
        const active = (state && state.activeRule) || 0;

        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = ink;
        g.fillText('CGA 实时派生规则栈', 12, 9);

        CGA_RULES.forEach((r, idx) => {
          const y = 30 + idx * 18.5;
          const isCur = idx === active;
          const isDone = idx < active;
          if (isCur) {
            g.fillStyle = isDark ? 'rgba(217,56,41,0.32)' : 'rgba(217,56,41,0.14)';
            g.fillRect(8, y - 2, w - 16, 17);
          }
          g.font = `${isCur ? '700' : '500'} 10.5px "Consolas",monospace`;
          g.fillStyle = isCur ? '#d93829' : isDone ? (isDark ? '#60a5fa' : '#1a56c4') : muted;
          g.fillText((isCur ? '▶ ' : isDone ? '✓ ' : '· ') + r.code, 12, y);
        });
      }
    };
  }

  PCGLab.registerCard(createCard());
})(window);
