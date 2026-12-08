/* ==========================================================================
 * PCG Visual Lab — Cinema Visual FX & Procedural Materials Toolkit
 * Provides procedural lit skyscraper facades, glowing particle sprites,
 * expanding shockwave rings, traffic/field light-stream systems, and easing.
 * Zero external assets — 100% offline procedural Canvas/WebGL generation.
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  const _texCache = new Map();

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const x = Math.max(0, Math.min(1, t));
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function easeOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
  }

  function easeInOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // Soft circular additive glow sprite for luminous flow particles & traffic pulses
  function getGlowTexture() {
    if (_texCache.has('glow')) return _texCache.get('glow');
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.22, 'rgba(255,255,255,0.88)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _texCache.set('glow', tex);
    return tex;
  }

  // Procedural illuminated skyscraper window facade textures (albedo + emissive)
  function getFacadeTextures(theme, variant = 0) {
    const key = `facade:${theme}:${variant}`;
    if (_texCache.has(key)) return _texCache.get(key);

    const W = 256;
    const H = 256;
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = W;
    diffCanvas.height = H;
    const dg = diffCanvas.getContext('2d');

    const emisCanvas = document.createElement('canvas');
    emisCanvas.width = W;
    emisCanvas.height = H;
    const eg = emisCanvas.getContext('2d');

    // Deterministic pseudo-random per variant
    let s = (variant + 1) * 2654435761;
    const rand = () => {
      s = (s ^ (s >>> 15)) * 2246822519;
      s = (s ^ (s >>> 13)) * 3266489917;
      return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
    };

    const isObsidian = theme === 'obsidian';
    const isBlueprint = theme === 'blueprint';
    const isGolden = theme === 'golden';

    // Base structural facade tone
    if (isObsidian) {
      dg.fillStyle = variant % 2 === 0 ? '#11192c' : '#162038';
    } else if (isBlueprint) {
      dg.fillStyle = '#0f2547';
    } else if (isGolden) {
      dg.fillStyle = variant % 2 === 0 ? '#f3eadf' : '#e8dfd1';
    } else {
      dg.fillStyle = variant % 2 === 0 ? '#f4f7fb' : '#e9eef6';
    }
    dg.fillRect(0, 0, W, H);
    eg.fillStyle = '#000000';
    eg.fillRect(0, 0, W, H);

    const cols = 8;
    const rows = 12;
    const padX = 5;
    const padY = 5;
    const cellW = W / cols;
    const cellH = H / rows;

    // Subtle horizontal slab bands
    dg.fillStyle = isObsidian
      ? 'rgba(148,163,184,0.14)'
      : isBlueprint
      ? 'rgba(56,189,248,0.22)'
      : 'rgba(15,23,42,0.08)';
    for (let r = 0; r < rows; r++) {
      dg.fillRect(0, r * cellH, W, 3);
    }

    for (let r = 0; r < rows; r++) {
      const floorLitBias = rand() * 0.45 + 0.3;
      for (let c = 0; c < cols; c++) {
        const x = c * cellW + padX;
        const y = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 1.8;

        const roll = rand();
        if (isObsidian) {
          if (roll < floorLitBias * 0.72) {
            // Warm gold / amber or cool cyan lit office windows
            const warm = rand() < 0.72;
            const col = warm
              ? (rand() < 0.5 ? '#ffd580' : '#ffab4c')
              : '#5eead4';
            dg.fillStyle = col;
            dg.fillRect(x, y, ww, wh);
            eg.fillStyle = col;
            eg.globalAlpha = 0.55 + rand() * 0.45;
            eg.fillRect(x, y, ww, wh);
            eg.globalAlpha = 1;
          } else {
            dg.fillStyle = '#1e2c48';
            dg.fillRect(x, y, ww, wh);
          }
        } else if (isBlueprint) {
          const lit = roll < 0.48;
          dg.fillStyle = lit ? '#38bdf8' : '#163561';
          dg.fillRect(x, y, ww, wh);
          if (lit) {
            eg.fillStyle = '#38bdf8';
            eg.globalAlpha = 0.45 + rand() * 0.4;
            eg.fillRect(x, y, ww, wh);
            eg.globalAlpha = 1;
          }
        } else if (isGolden) {
          const lit = roll < 0.46;
          dg.fillStyle = lit ? '#f6bd60' : '#5c728a';
          dg.fillRect(x, y, ww, wh);
          if (lit) {
            eg.fillStyle = '#ffbe5c';
            eg.globalAlpha = 0.35 + rand() * 0.35;
            eg.fillRect(x, y, ww, wh);
            eg.globalAlpha = 1;
          }
        } else {
          // Architectural Studio crisp glazed windows
          dg.fillStyle = roll < 0.35 ? '#3b6cb7' : '#6b8bbd';
          dg.fillRect(x, y, ww, wh);
        }
      }
    }

    const map = new THREE.CanvasTexture(diffCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;

    const emissiveMap = new THREE.CanvasTexture(emisCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) emissiveMap.colorSpace = THREE.SRGBColorSpace;

    const result = { map, emissiveMap };
    _texCache.set(key, result);
    return result;
  }

  // Create a crisp building MeshStandardMaterial with illuminated windows tuned to active theme
  function createBuildingMaterial(theme, variant = 0) {
    const tex = getFacadeTextures(theme, variant);
    const isDark = theme === 'obsidian' || theme === 'blueprint';
    const isGolden = theme === 'golden';
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: isDark || isGolden ? tex.emissiveMap : null,
      emissive: new THREE.Color(isDark ? 0xffffff : isGolden ? 0xffd18a : 0x000000),
      emissiveIntensity: theme === 'obsidian' ? 1.15 : theme === 'blueprint' ? 0.85 : isGolden ? 0.55 : 0.0,
      roughness: isDark ? 0.34 : 0.52,
      metalness: isDark ? 0.38 : 0.14
    });
  }

  // Subtle architectural grid texture for water/ground reflections
  function getWaterShimmerTexture() {
    if (_texCache.has('waterShimmer')) return _texCache.get('waterShimmer');
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#808080';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * size;
      g.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.16)';
      g.lineWidth = 2.5;
      g.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const wy = y + Math.sin((x / size) * Math.PI * 4 + i * 0.9) * 5;
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    _texCache.set('waterShimmer', tex);
    return tex;
  }

  // Expanding luminous shockwave rings (used on bridge land, vertex snap, BFS pulse, WFC collapse)
  class ShockwaveManager {
    constructor(parentGroup) {
      this.group = new THREE.Group();
      parentGroup.add(this.group);
      this.active = [];
    }

    spawn(x, y, z, opts = {}) {
      const color = opts.color !== undefined ? opts.color : 0x38bdf8;
      const maxRadius = opts.maxRadius || 2.2;
      const duration = opts.duration || 0.9;
      const thickness = opts.thickness || 0.14;
      const geo = new THREE.RingGeometry(Math.max(0.05, 1 - thickness), 1.0, 32);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: opts.opacity || 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(0.05, 1, 0.05);
      this.group.add(mesh);
      this.active.push({ mesh, t: 0, duration, maxRadius, baseOpacity: opts.opacity || 0.95 });
    }

    update(dt) {
      for (let i = this.active.length - 1; i >= 0; i--) {
        const w = this.active[i];
        w.t += dt / w.duration;
        if (w.t >= 1) {
          this.group.remove(w.mesh);
          w.mesh.geometry.dispose();
          w.mesh.material.dispose();
          this.active.splice(i, 1);
          continue;
        }
        const ease = easeOutCubic(w.t);
        const r = Math.max(0.05, ease * w.maxRadius);
        w.mesh.scale.set(r, 1, r);
        w.mesh.material.opacity = w.baseOpacity * (1 - w.t) * (1 - w.t * 0.35);
      }
    }

    clear() {
      for (const w of this.active) {
        this.group.remove(w.mesh);
        w.mesh.geometry.dispose();
        w.mesh.material.dispose();
      }
      this.active = [];
    }
  }

  // Luminous particle stream flowing along polyline paths (tensor roads / space syntax traffic!)
  class FlowParticleSystem {
    constructor(parentGroup, maxCount = 260, opts = {}) {
      this.maxCount = maxCount;
      this.paths = [];
      this.particles = [];
      this.speed = opts.speed || 0.28;
      this.size = opts.size || 0.65;
      this.activeCount = 0;

      const positions = new Float32Array(maxCount * 3);
      const colors = new Float32Array(maxCount * 3);
      this.geo = new THREE.BufferGeometry();
      this.geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      this.geo.setDrawRange(0, 0);

      this.mat = new THREE.PointsMaterial({
        size: this.size,
        map: getGlowTexture(),
        vertexColors: true,
        transparent: true,
        opacity: opts.opacity !== undefined ? opts.opacity : 0.95,
        blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true
      });
      this.points = new THREE.Points(this.geo, this.mat);
      this.points.frustumCulled = false;
      parentGroup.add(this.points);
    }

    // paths: array of { pts: [{x,y,z}], weight: number, color: THREE.Color }
    setPaths(paths, count = this.maxCount) {
      this.paths = (paths || []).filter((p) => p.pts && p.pts.length >= 2);
      this.particles = [];
      if (!this.paths.length) {
        this.activeCount = 0;
        this.geo.setDrawRange(0, 0);
        return;
      }

      // Weighted CDF so high-vitality / major roads carry dramatically more glowing streams
      let totalW = 0;
      const cdf = this.paths.map((p) => {
        totalW += Math.max(0.05, p.weight || 1);
        return totalW;
      });

      const n = Math.min(this.maxCount, count);
      const colAttr = this.geo.attributes.color;
      for (let i = 0; i < n; i++) {
        const r = Math.random() * totalW;
        let pathIdx = cdf.findIndex((c) => c >= r);
        if (pathIdx < 0) pathIdx = 0;
        const p = this.paths[pathIdx];
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.particles.push({
          pathIdx,
          t: Math.random(),
          speed: this.speed * (0.65 + Math.random() * 0.75) * dir
        });
        const col = p.color || new THREE.Color(0xffd166);
        colAttr.setXYZ(i, col.r, col.g, col.b);
      }
      colAttr.needsUpdate = true;
      this.activeCount = n;
      this.geo.setDrawRange(0, n);
      this.update(0);
    }

    update(dt) {
      if (!this.activeCount || !this.paths.length) return;
      const posAttr = this.geo.attributes.position;
      for (let i = 0; i < this.activeCount; i++) {
        const pt = this.particles[i];
        const path = this.paths[pt.pathIdx];
        if (!path || path.pts.length < 2) continue;
        pt.t += pt.speed * dt;
        if (pt.t > 1) pt.t -= 1;
        if (pt.t < 0) pt.t += 1;

        const segF = pt.t * (path.pts.length - 1);
        const idx0 = Math.min(path.pts.length - 2, Math.floor(segF));
        const f = segF - idx0;
        const a = path.pts[idx0];
        const b = path.pts[idx0 + 1];
        posAttr.setXYZ(
          i,
          a.x + (b.x - a.x) * f,
          a.y + (b.y - a.y) * f,
          a.z + (b.z - a.z) * f
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  // Subtle architectural vertical corner alignment guides that fade in during Exploded View
  function createExplodeGuides(parentGroup, halfW, halfD, maxHeight, isDark) {
    const group = new THREE.Group();
    const corners = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [halfW, halfD],
      [-halfW, halfD]
    ];
    const pts = [];
    corners.forEach(([x, z]) => {
      pts.push(x, 0, z, x, maxHeight, z);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineDashedMaterial({
      color: isDark ? 0x38bdf8 : 0x1a56c4,
      dashSize: 0.35,
      gapSize: 0.22,
      transparent: true,
      opacity: 0
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.computeLineDistances();
    group.add(lines);
    group.visible = false;
    parentGroup.add(group);
    return {
      group,
      setExplode(e) {
        group.visible = e > 0.02;
        mat.opacity = Math.min(0.65, e * 0.72);
        lines.scale.set(1, Math.max(0.05, e), 1);
      }
    };
  }

  PCGLab.FX = {
    easeOutBack,
    easeOutCubic,
    easeInOutCubic,
    getGlowTexture,
    getFacadeTextures,
    createBuildingMaterial,
    getWaterShimmerTexture,
    ShockwaveManager,
    FlowParticleSystem,
    createExplodeGuides
  };
})(window);
