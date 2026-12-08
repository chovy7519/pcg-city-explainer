/* ==========================================================================
 * PCG Visual Lab — Complete Math, Noise, Geometry, Graph & Spatial Kernels
 * Zero external dependencies. Shared across all 29 3D algorithm cards.
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 2D Gradient Perlin Noise + fBm + Worley Cellular + Domain Warping + Gradient
  function createNoise2D(seed) {
    const rand = mulberry32(seed);
    const perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    const grad2 = [
      [1, 1], [-1, 1], [1, -1], [-1, -1],
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];

    function fade(t) {
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function perlin(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const X = xi & 255;
      const Y = yi & 255;
      const xf = x - xi;
      const yf = y - yi;
      const u = fade(xf);
      const v = fade(yf);

      const aa = perm[perm[X] + Y] & 7;
      const ab = perm[perm[X] + Y + 1] & 7;
      const ba = perm[perm[X + 1] + Y] & 7;
      const bb = perm[perm[X + 1] + Y + 1] & 7;

      const x1 = lerp(
        grad2[aa][0] * xf + grad2[aa][1] * yf,
        grad2[ba][0] * (xf - 1) + grad2[ba][1] * yf,
        u
      );
      const x2 = lerp(
        grad2[ab][0] * xf + grad2[ab][1] * (yf - 1),
        grad2[bb][0] * (xf - 1) + grad2[bb][1] * (yf - 1),
        u
      );
      return lerp(x1, x2, v);
    }

    function fbm(x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
      let sum = 0;
      let amp = 1;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        sum += amp * perlin(x * freq, y * freq);
        norm += amp;
        amp *= gain;
        freq *= lacunarity;
      }
      return sum / norm;
    }

    function worley(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      let d1 = Infinity;
      let d2 = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const cx = xi + dx;
          const cy = yi + dy;
          const h1 = perm[(perm[cx & 255] + (cy & 255)) & 255];
          const h2 = perm[(h1 + 73) & 255];
          const px = cx + h1 / 255;
          const py = cy + h2 / 255;
          const d = Math.hypot(x - px, y - py);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
      return { f1: d1, f2: d2, edge: d2 - d1 };
    }

    function domainWarp(x, y, strength = 1.2, octaves = 4) {
      const qx = fbm(x, y, octaves);
      const qy = fbm(x + 5.2, y + 1.3, octaves);
      return fbm(x + strength * qx, y + strength * qy, octaves);
    }

    function grad(x, y, eps = 0.02, octaves = 3) {
      const dx = (fbm(x + eps, y, octaves) - fbm(x - eps, y, octaves)) / (2 * eps);
      const dy = (fbm(x, y + eps, octaves) - fbm(x, y - eps, octaves)) / (2 * eps);
      return { dx, dy, mag: Math.hypot(dx, dy) };
    }

    return { perlin, fbm, worley, domainWarp, grad };
  }

  // =========================================================================
  // Spatial Indexes: SpatialHash2D & Quadtree (with visited node tracing)
  // =========================================================================
  class SpatialHash2D {
    constructor(cellSize) {
      this.cellSize = cellSize;
      this.buckets = new Map();
    }

    clear() {
      this.buckets.clear();
    }

    _key(cx, cy) {
      return cx + ',' + cy;
    }

    insert(x, y, item) {
      const cx = Math.floor(x / this.cellSize);
      const cy = Math.floor(y / this.cellSize);
      const k = this._key(cx, cy);
      let arr = this.buckets.get(k);
      if (!arr) {
        arr = [];
        this.buckets.set(k, arr);
      }
      arr.push({ x, y, item });
    }

    queryRadius(x, y, radius) {
      const r2 = radius * radius;
      const minX = Math.floor((x - radius) / this.cellSize);
      const maxX = Math.floor((x + radius) / this.cellSize);
      const minY = Math.floor((y - radius) / this.cellSize);
      const maxY = Math.floor((y + radius) / this.cellSize);
      const out = [];
      for (let cx = minX; cx <= maxX; cx++) {
        for (let cy = minY; cy <= maxY; cy++) {
          const arr = this.buckets.get(this._key(cx, cy));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const p = arr[i];
            const dx = p.x - x;
            const dy = p.y - y;
            const d2 = dx * dx + dy * dy;
            if (d2 <= r2) {
              out.push({ x: p.x, y: p.y, distSq: d2, item: p.item });
            }
          }
        }
      }
      return out;
    }

    findNearest(x, y, radius, excludeFn) {
      const hits = this.queryRadius(x, y, radius);
      let best = null;
      let bestD2 = Infinity;
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (excludeFn && excludeFn(h.item)) continue;
        if (h.distSq < bestD2) {
          bestD2 = h.distSq;
          best = h;
        }
      }
      return best;
    }
  }

  class Quadtree {
    constructor(bounds, capacity = 4, maxDepth = 7, depth = 0) {
      this.bounds = bounds; // { x, y, hw, hh } (center + half-width/height)
      this.capacity = capacity;
      this.maxDepth = maxDepth;
      this.depth = depth;
      this.points = [];
      this.children = null;
    }

    _contains(x, y) {
      const b = this.bounds;
      return x >= b.x - b.hw && x <= b.x + b.hw && y >= b.y - b.hh && y <= b.y + b.hh;
    }

    _intersects(rx, ry, rhw, rhh) {
      const b = this.bounds;
      return !(
        rx - rhw > b.x + b.hw ||
        rx + rhw < b.x - b.hw ||
        ry - rhh > b.y + b.hh ||
        ry + rhh < b.y - b.hh
      );
    }

    _subdivide() {
      const { x, y, hw, hh } = this.bounds;
      const nhw = hw * 0.5;
      const nhh = hh * 0.5;
      const nd = this.depth + 1;
      this.children = [
        new Quadtree({ x: x - nhw, y: y - nhh, hw: nhw, hh: nhh }, this.capacity, this.maxDepth, nd),
        new Quadtree({ x: x + nhw, y: y - nhh, hw: nhw, hh: nhh }, this.capacity, this.maxDepth, nd),
        new Quadtree({ x: x - nhw, y: y + nhh, hw: nhw, hh: nhh }, this.capacity, this.maxDepth, nd),
        new Quadtree({ x: x + nhw, y: y + nhh, hw: nhw, hh: nhh }, this.capacity, this.maxDepth, nd)
      ];
    }

    insert(x, y, data) {
      if (!this._contains(x, y)) return false;
      if (!this.children && (this.points.length < this.capacity || this.depth >= this.maxDepth)) {
        this.points.push({ x, y, data });
        return true;
      }
      if (!this.children) {
        this._subdivide();
        const old = this.points;
        this.points = [];
        for (let i = 0; i < old.length; i++) {
          this._insertChild(old[i].x, old[i].y, old[i].data);
        }
      }
      return this._insertChild(x, y, data);
    }

    _insertChild(x, y, data) {
      for (let i = 0; i < 4; i++) {
        if (this.children[i].insert(x, y, data)) return true;
      }
      return false;
    }

    queryRadius(qx, qy, radius, trace) {
      const found = [];
      const visited = [];
      let checks = 0;
      const r2 = radius * radius;
      const walk = (node) => {
        if (!node._intersects(qx, qy, radius, radius)) return;
        if (trace) visited.push(node.bounds);
        if (!node.children) {
          for (let i = 0; i < node.points.length; i++) {
            checks++;
            const pt = node.points[i];
            const dx = pt.x - qx;
            const dy = pt.y - qy;
            if (dx * dx + dy * dy <= r2) found.push(pt);
          }
        } else {
          for (let i = 0; i < 4; i++) walk(node.children[i]);
        }
      };
      walk(this);
      return { found, visited, checks };
    }

    getAllBounds(out = []) {
      out.push({ bounds: this.bounds, depth: this.depth });
      if (this.children) {
        for (let i = 0; i < 4; i++) this.children[i].getAllBounds(out);
      }
      return out;
    }
  }

  // =========================================================================
  // 2D Computational Geometry (Shoelace, Clipping, Min OBB, SAT, Half-Edge)
  // =========================================================================
  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const rX = bx - ax;
    const rY = by - ay;
    const sX = dx - cx;
    const sY = dy - cy;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-8) return null;
    const qpX = cx - ax;
    const qpY = cy - ay;
    const t = (qpX * sY - qpY * sX) / denom;
    const u = (qpX * rY - qpY * rX) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { x: ax + t * rX, y: ay + t * rY, t, u };
    }
    return null;
  }

  function distPointToSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-10) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  // Shoelace signed area (>0 CCW, <0 CW in standard XY)
  function signedArea(poly) {
    let a = 0;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % n];
      a += p1.x * p2.y - p2.x * p1.y;
    }
    return a * 0.5;
  }

  function ensureCCW(poly) {
    return signedArea(poly) < 0 ? poly.slice().reverse() : poly.slice();
  }

  function polygonCentroid(poly) {
    let cx = 0;
    let cy = 0;
    let a = 0;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % n];
      const cross = p1.x * p2.y - p2.x * p1.y;
      a += cross;
      cx += (p1.x + p2.x) * cross;
      cy += (p1.y + p2.y) * cross;
    }
    if (Math.abs(a) < 1e-8) {
      let sx = 0, sy = 0;
      for (const p of poly) { sx += p.x; sy += p.y; }
      return { x: sx / n, y: sy / n };
    }
    return { x: cx / (3 * a), y: cy / (3 * a) };
  }

  // Sutherland-Hodgman half-plane clip: keeps points where (p - origin) · normal >= 0
  function clipPolygonHalfPlane(poly, ox, oy, nx, ny) {
    const out = [];
    const n = poly.length;
    if (n < 3) return out;
    const dot = (p) => (p.x - ox) * nx + (p.y - oy) * ny;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const da = dot(a);
      const db = dot(b);
      const aIn = da >= -1e-7;
      const bIn = db >= -1e-7;
      if (aIn && bIn) {
        out.push({ x: b.x, y: b.y });
      } else if (aIn && !bIn) {
        const t = da / (da - db);
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      } else if (!aIn && bIn) {
        const t = da / (da - db);
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
        out.push({ x: b.x, y: b.y });
      }
    }
    // Remove degenerate duplicate vertices
    const clean = [];
    for (let i = 0; i < out.length; i++) {
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(out[i].x - prev.x, out[i].y - prev.y) > 1e-4) {
        clean.push(out[i]);
      }
    }
    if (clean.length > 1 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) < 1e-4) {
      clean.pop();
    }
    return clean.length >= 3 ? clean : [];
  }

  // Exact Minimum-Area Oriented Bounding Box (OBB) by testing every polygon edge orientation
  // (Vanegas 2012 / Martin Evans standard lot-subdivision algorithm)
  function computeMinOBB(poly) {
    const n = poly.length;
    if (n < 3) return null;
    let best = null;
    const candidates = [];

    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      const ux = ex / len;
      const uy = ey / len;
      const vx = -uy;
      const vy = ux;

      let minU = Infinity, maxU = -Infinity;
      let minV = Infinity, maxV = -Infinity;
      for (let j = 0; j < n; j++) {
        const pu = poly[j].x * ux + poly[j].y * uy;
        const pv = poly[j].x * vx + poly[j].y * vy;
        if (pu < minU) minU = pu;
        if (pu > maxU) maxU = pu;
        if (pv < minV) minV = pv;
        if (pv > maxV) maxV = pv;
      }

      const w = maxU - minU;
      const h = maxV - minV;
      const area = w * h;
      const cu = (minU + maxU) * 0.5;
      const cv = (minV + maxV) * 0.5;
      const cx = cu * ux + cv * vx;
      const cy = cu * uy + cv * vy;

      const corners = [
        { x: minU * ux + minV * vx, y: minU * uy + minV * vy },
        { x: maxU * ux + minV * vx, y: maxU * uy + minV * vy },
        { x: maxU * ux + maxV * vx, y: maxU * uy + maxV * vy },
        { x: minU * ux + maxV * vx, y: minU * uy + maxV * vy }
      ];

      const rec = {
        area,
        width: w,
        height: h,
        center: { x: cx, y: cy },
        uAxis: { x: ux, y: uy },
        vAxis: { x: vx, y: vy },
        longAxis: w >= h ? { x: ux, y: uy } : { x: vx, y: vy },
        shortAxis: w >= h ? { x: vx, y: vy } : { x: ux, y: uy },
        longLen: Math.max(w, h),
        shortLen: Math.min(w, h),
        corners
      };
      candidates.push(rec);
      if (!best || area < best.area) best = rec;
    }

    if (best) best.candidates = candidates;
    return best;
  }

  // 2D SAT (Separating Axis Theorem) for two oriented rectangles:
  // rect = { x, y, hw, hh, angle } -> returns null or { nx, ny, overlap } MTV pushing A away from B
  function satRectMTV(a, b) {
    function getCorners(r) {
      const c = Math.cos(r.angle);
      const s = Math.sin(r.angle);
      const ux = c * r.hw, uy = s * r.hw;
      const vx = -s * r.hh, vy = c * r.hh;
      return [
        { x: r.x - ux - vx, y: r.y - uy - vy },
        { x: r.x + ux - vx, y: r.y + uy - vy },
        { x: r.x + ux + vx, y: r.y + uy + vy },
        { x: r.x - ux + vx, y: r.y - uy + vy }
      ];
    }
    const ca = getCorners(a);
    const cb = getCorners(b);
    const axes = [
      { x: Math.cos(a.angle), y: Math.sin(a.angle) },
      { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
      { x: Math.cos(b.angle), y: Math.sin(b.angle) },
      { x: -Math.sin(b.angle), y: Math.cos(b.angle) }
    ];

    let minOverlap = Infinity;
    let bestAxis = null;

    for (let i = 0; i < axes.length; i++) {
      const ax = axes[i];
      let minA = Infinity, maxA = -Infinity;
      let minB = Infinity, maxB = -Infinity;
      for (let j = 0; j < 4; j++) {
        const pa = ca[j].x * ax.x + ca[j].y * ax.y;
        const pb = cb[j].x * ax.x + cb[j].y * ax.y;
        if (pa < minA) minA = pa;
        if (pa > maxA) maxA = pa;
        if (pb < minB) minB = pb;
        if (pb > maxB) maxB = pb;
      }
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = { x: ax.x, y: ax.y };
      }
    }

    // Ensure MTV points from B toward A
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    if (dx * bestAxis.x + dy * bestAxis.y < 0) {
      bestAxis.x = -bestAxis.x;
      bestAxis.y = -bestAxis.y;
    }
    return { nx: bestAxis.x, ny: bestAxis.y, overlap: minOverlap };
  }

  // Minimal Left-Turn Half-Edge Face Extraction on a planar graph
  // nodes: [{ x, y }], edges: [[u, v], ...] -> returns { faces: [[nodeIdx...]], outerFace }
  function extractMinimalLeftTurnFaces(nodes, edges) {
    const adj = nodes.map(() => []);
    edges.forEach(([u, v]) => {
      if (u === v) return;
      adj[u].push(v);
      adj[v].push(u);
    });

    // Sort neighbors CCW by outgoing edge angle
    for (let u = 0; u < nodes.length; u++) {
      const pu = nodes[u];
      adj[u].sort((a, b) => {
        const angA = Math.atan2(nodes[a].y - pu.y, nodes[a].x - pu.x);
        const angB = Math.atan2(nodes[b].y - pu.y, nodes[b].x - pu.x);
        return angA - angB;
      });
    }

    const visited = new Set();
    const allFaces = [];

    for (let u = 0; u < nodes.length; u++) {
      for (const v of adj[u]) {
        const key0 = u + '->' + v;
        if (visited.has(key0)) continue;
        const cycle = [];
        let curU = u;
        let curV = v;
        let guard = 0;
        while (guard++ < 500) {
          const k = curU + '->' + curV;
          if (visited.has(k)) break;
          visited.add(k);
          cycle.push(curU);
          const nbrs = adj[curV];
          const backIdx = nbrs.indexOf(curU);
          if (backIdx < 0) break;
          // Minimal left turn = previous neighbor in CCW order (wrapping around)
          const nextIdx = (backIdx - 1 + nbrs.length) % nbrs.length;
          curU = curV;
          curV = nbrs[nextIdx];
          if (curU === u && curV === v) break;
        }
        if (cycle.length >= 3) {
          const poly = cycle.map((idx) => nodes[idx]);
          const area = signedArea(poly);
          allFaces.push({ indices: cycle, poly, area });
        }
      }
    }

    // Positive-area cycles are interior blocks; negative-area cycle is outer unbounded face
    const interior = allFaces.filter((f) => f.area > 1e-4);
    const outer = allFaces.find((f) => f.area < -1e-4) || null;
    return { faces: interior, outerFace: outer };
  }

  // =========================================================================
  // Graph Algorithms: MinHeap, Grid A*, Space Syntax (Integration & Choice)
  // =========================================================================
  class MinHeap {
    constructor(scoreFn) {
      this.items = [];
      this.scoreFn = scoreFn || ((x) => x);
    }

    get size() {
      return this.items.length;
    }

    push(item) {
      this.items.push(item);
      this._up(this.items.length - 1);
    }

    pop() {
      if (this.items.length === 0) return null;
      const top = this.items[0];
      const end = this.items.pop();
      if (this.items.length > 0) {
        this.items[0] = end;
        this._down(0);
      }
      return top;
    }

    _up(i) {
      const s = this.scoreFn;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (s(this.items[i]) >= s(this.items[p])) break;
        const tmp = this.items[i];
        this.items[i] = this.items[p];
        this.items[p] = tmp;
        i = p;
      }
    }

    _down(i) {
      const s = this.scoreFn;
      const n = this.items.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let sm = i;
        if (l < n && s(this.items[l]) < s(this.items[sm])) sm = l;
        if (r < n && s(this.items[r]) < s(this.items[sm])) sm = r;
        if (sm === i) break;
        const tmp = this.items[i];
        this.items[i] = this.items[sm];
        this.items[sm] = tmp;
        i = sm;
      }
    }
  }

  // Grid A* returning { path, explored } for Cost-Field Shortest Path demos
  function astarGrid(cols, rows, start, goal, costFn) {
    const idx = (x, y) => y * cols + x;
    const total = cols * rows;
    const gScore = new Float64Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const explored = [];

    const startId = idx(start.x, start.y);
    const goalId = idx(goal.x, goal.y);
    gScore[startId] = 0;

    const heap = new MinHeap((n) => n.f);
    heap.push({ x: start.x, y: start.y, f: Math.hypot(goal.x - start.x, goal.y - start.y) });

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    while (heap.size > 0) {
      const cur = heap.pop();
      const cid = idx(cur.x, cur.y);
      if (closed[cid]) continue;
      closed[cid] = 1;
      explored.push({ x: cur.x, y: cur.y, g: gScore[cid] });
      if (cid === goalId) break;

      for (let d = 0; d < dirs.length; d++) {
        const nx = cur.x + dirs[d][0];
        const ny = cur.y + dirs[d][1];
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nid = idx(nx, ny);
        if (closed[nid]) continue;
        const stepCost = costFn(cur.x, cur.y, nx, ny, dirs[d][2]);
        if (!Number.isFinite(stepCost) || stepCost < 0) continue;
        const tentG = gScore[cid] + stepCost;
        if (tentG < gScore[nid]) {
          gScore[nid] = tentG;
          cameFrom[nid] = cid;
          const h = Math.hypot(goal.x - nx, goal.y - ny);
          heap.push({ x: nx, y: ny, f: tentG + h });
        }
      }
    }

    const path = [];
    if (cameFrom[goalId] !== -1 || startId === goalId) {
      let c = goalId;
      while (c !== -1) {
        path.push({ x: c % cols, y: Math.floor(c / cols) });
        c = cameFrom[c];
      }
      path.reverse();
    }
    return { path, explored, totalCost: gScore[goalId] };
  }

  // Space Syntax (Bill Hillier): Dual-graph segment Integration (Closeness) & Choice (Betweenness)
  // edges: [{ u, v, closed? }] -> returns per-edge { integration, choice, meanDepth, normInt, normChoice }
  function computeSpaceSyntax(nodeCount, edges) {
    const m = edges.length;
    const active = edges.map((e) => !e.closed);

    // Build dual adjacency: two street segments are adjacent if they share a junction node
    const nodeToEdges = Array.from({ length: nodeCount }, () => []);
    for (let i = 0; i < m; i++) {
      if (!active[i]) continue;
      nodeToEdges[edges[i].u].push(i);
      nodeToEdges[edges[i].v].push(i);
    }

    const dualAdj = Array.from({ length: m }, () => []);
    for (let n = 0; n < nodeCount; n++) {
      const inc = nodeToEdges[n];
      for (let i = 0; i < inc.length; i++) {
        for (let j = i + 1; j < inc.length; j++) {
          dualAdj[inc[i]].push(inc[j]);
          dualAdj[inc[j]].push(inc[i]);
        }
      }
    }

    // Brandes BFS for exact Closeness (Integration) & Betweenness (Choice) on unweighted dual graph
    const integration = new Float64Array(m);
    const meanDepth = new Float64Array(m);
    const choice = new Float64Array(m);
    const depthMatrix = [];

    for (let s = 0; s < m; s++) {
      if (!active[s]) {
        depthMatrix.push(null);
        continue;
      }
      const dist = new Int32Array(m).fill(-1);
      const sigma = new Float64Array(m);
      const pred = Array.from({ length: m }, () => []);
      const stack = [];
      const queue = [s];
      dist[s] = 0;
      sigma[s] = 1;

      let head = 0;
      while (head < queue.length) {
        const v = queue[head++];
        stack.push(v);
        const nbrs = dualAdj[v];
        for (let k = 0; k < nbrs.length; k++) {
          const w = nbrs[k];
          if (dist[w] < 0) {
            dist[w] = dist[v] + 1;
            queue.push(w);
          }
          if (dist[w] === dist[v] + 1) {
            sigma[w] += sigma[v];
            pred[w].push(v);
          }
        }
      }

      depthMatrix.push(dist);

      // Total Depth & Integration (Hillier formula: (k - 2) / (TD - (k - 1)) scaled smoothly)
      let td = 0;
      let reachable = 0;
      for (let i = 0; i < m; i++) {
        if (i !== s && dist[i] > 0) {
          td += dist[i];
          reachable++;
        }
      }
      if (reachable > 0) {
        const md = td / reachable;
        meanDepth[s] = md;
        // Relative Asymmetry inverse -> higher = more integrated (accessible)
        integration[s] = reachable / Math.max(1, td);
      }

      // Brandes dependency accumulation for Choice (Betweenness)
      const delta = new Float64Array(m);
      while (stack.length > 0) {
        const w = stack.pop();
        const ps = pred[w];
        for (let k = 0; k < ps.length; k++) {
          const v = ps[k];
          delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]);
        }
        if (w !== s) choice[w] += delta[w];
      }
    }

    // Normalize to [0, 1] for crisp heatmap visualization
    let minInt = Infinity, maxInt = -Infinity;
    let maxChoice = 0;
    for (let i = 0; i < m; i++) {
      if (!active[i] || integration[i] <= 0) continue;
      if (integration[i] < minInt) minInt = integration[i];
      if (integration[i] > maxInt) maxInt = integration[i];
      if (choice[i] > maxChoice) maxChoice = choice[i];
    }

    const results = [];
    for (let i = 0; i < m; i++) {
      const normInt = active[i] && maxInt > minInt
        ? (integration[i] - minInt) / (maxInt - minInt)
        : active[i] ? 0.5 : 0;
      const normChoice = active[i] && maxChoice > 0 ? Math.sqrt(choice[i] / maxChoice) : 0;
      results.push({
        integration: integration[i],
        meanDepth: meanDepth[i],
        choice: choice[i] * 0.5,
        normInt,
        normChoice,
        active: active[i]
      });
    }

    return { results, depthMatrix };
  }

  // 2nd-order Runge-Kutta (Midpoint) integration step on an undirected eigenvector field
  function rk2TensorStep(x, y, prevDx, prevDy, stepSize, sampleEigenFn) {
    const v1 = sampleEigenFn(x, y);
    let d1x = v1.x;
    let d1y = v1.y;
    if (prevDx !== 0 || prevDy !== 0) {
      if (d1x * prevDx + d1y * prevDy < 0) {
        d1x = -d1x;
        d1y = -d1y;
      }
    }
    const midX = x + d1x * stepSize * 0.5;
    const midY = y + d1y * stepSize * 0.5;

    const v2 = sampleEigenFn(midX, midY);
    let d2x = v2.x;
    let d2y = v2.y;
    if (d2x * d1x + d2y * d1y < 0) {
      d2x = -d2x;
      d2y = -d2y;
    }

    const len = Math.hypot(d2x, d2y) || 1;
    d2x /= len;
    d2y /= len;

    return {
      x: x + d2x * stepSize,
      y: y + d2y * stepSize,
      dx: d2x,
      dy: d2y
    };
  }

  PCGLab.Math = {
    clamp,
    lerp,
    smoothstep,
    mulberry32,
    createNoise2D,
    SpatialHash2D,
    Quadtree,
    segIntersect,
    distPointToSeg,
    signedArea,
    ensureCCW,
    polygonCentroid,
    clipPolygonHalfPlane,
    computeMinOBB,
    satRectMTV,
    extractMinimalLeftTurnFaces,
    MinHeap,
    astarGrid,
    computeSpaceSyntax,
    rk2TensorStep
  };
})(window);
