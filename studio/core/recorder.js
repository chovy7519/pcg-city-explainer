/* ==========================================================================
 * PCG Visual Lab — Mobile-First Standard MP4 & Editorial Poster Recorder
 * Key Architecture:
 *  1. Default Engine: WebCodecs VideoEncoder (H.264 Main/High Level 4.0) +
 *     FastStart ISO-BMFF MP4 Muxer -> 100% playable on iPhone (iOS), Android,
 *     WeChat, Xiaohongshu, Douyin, Jianying & desktop players!
 *  2. Automatic Fallback: MP4-First MediaRecorder (strictly prefers H.264 MP4
 *     over WebM so audio never accidentally downgrades export to .webm!).
 *  3. Default Layout: 'poster' (学术精装科普海报卡) with bold oversized title,
 *     punchy vermilion hook pill, large legible formula bar, spacious 3D stage,
 *     high-DPI 2D principle inset, and large keyword-highlighted subtitles!
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  const ASPECT_CONFIGS = {
    '3:4': { width: 1080, height: 1440, label: '3:4 小红书' },
    '9:16': { width: 1080, height: 1920, label: '9:16 抖音竖屏' },
    '16:9': { width: 1920, height: 1080, label: '16:9 B站横屏' },
    free: { width: 1440, height: 1080, label: '4:3 标准导出' }
  };

  // Pick best MediaRecorder fallback — strictly MP4 H.264 Level 4.0/4.1 FIRST!
  function pickFallbackMime(wantAudio) {
    if (typeof MediaRecorder === 'undefined') return null;
    const mp4Audio = [
      { mime: 'video/mp4;codecs=avc1.4d4028,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264 Main+AAC)', hasAudio: true },
      { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264 High+AAC)', hasAudio: true },
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264+AAC)', hasAudio: true }
    ];
    const mp4Video = [
      { mime: 'video/mp4;codecs=avc1.4d4028', ext: 'mp4', label: 'MP4 (H.264 手机兼容)', hasAudio: false },
      { mime: 'video/mp4;codecs=avc1.640028', ext: 'mp4', label: 'MP4 (H.264 High)', hasAudio: false },
      { mime: 'video/mp4;codecs=avc1.4d002a', ext: 'mp4', label: 'MP4 (H.264 Main)', hasAudio: false },
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', label: 'MP4 (H.264 Base)', hasAudio: false },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4', hasAudio: false }
    ];
    const webmFallback = [
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (仅电脑播放)', hasAudio: false },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (仅电脑播放)', hasAudio: false },
      { mime: 'video/webm', ext: 'webm', label: 'WebM (仅电脑播放)', hasAudio: false }
    ];

    if (wantAudio) {
      for (const c of mp4Audio) {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      }
    }
    // NEVER downgrade MP4 to WebM just because audio isn't supported in MP4!
    for (const c of mp4Video) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    for (const c of webmFallback) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: '', ext: 'webm', label: 'WebM', hasAudio: false };
  }

  // Probe best mobile-safe H.264 WebCodecs VideoEncoder profile (Level 4.2 for 60fps, Level 4.0 for 30fps)
  async function pickWebCodecsConfig(width, height, fps, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || !PCGLab.FastStartMP4Muxer) {
      return null;
    }
    const codecs = fps > 30
      ? ['avc1.4d402a', 'avc1.64002a', 'avc1.4d002a', 'avc1.640028', 'avc1.4d4028']
      : ['avc1.4d4028', 'avc1.640028', 'avc1.4d402a', 'avc1.42E028', 'avc1.42001f'];
    for (const codec of codecs) {
      for (const accel of ['prefer-hardware', 'prefer-software', 'no-preference']) {
        const cfg = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration: accel,
          latencyMode: 'realtime', // strictly IPPP (no B-frame reordering issues on mobile!)
          avc: { format: 'avc' }
        };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res && res.supported) {
            return cfg;
          }
        } catch (err) {
          // try next config
        }
      }
    }
    return null;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    if (!text) return [];
    const chars = Array.from(text);
    const lines = [];
    let cur = '';
    for (let i = 0; i < chars.length; i++) {
      const next = cur + chars[i];
      if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
        lines.push(cur);
        cur = chars[i];
      } else {
        cur = next;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function parseHighlightRuns(text) {
    if (!text) return [];
    const runs = [];
    const re = /【([^】]+)】/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) runs.push({ text: text.slice(last, m.index), hi: false });
      runs.push({ text: m[1], hi: true });
      last = m.index + m[0].length;
    }
    if (last < text.length) runs.push({ text: text.slice(last), hi: false });
    return runs;
  }

  function drawHighlightedTextCentered(ctx, text, cx, y, maxW, fontSize, fontSans, baseColor, hiColor) {
    const clean = text.replace(/【|】/g, '');
    ctx.font = `700 ${fontSize}px ${fontSans}`;
    const runs = parseHighlightRuns(text);
    let fSize = fontSize;
    let totalW = ctx.measureText(clean).width;
    if (totalW > maxW) {
      fSize = Math.max(19, Math.floor(fontSize * (maxW / totalW) * 0.96));
      ctx.font = `700 ${fSize}px ${fontSans}`;
      totalW = ctx.measureText(clean).width;
    }
    let curX = cx - totalW / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    runs.forEach((r) => {
      ctx.font = `${r.hi ? 900 : 700} ${fSize}px ${fontSans}`;
      ctx.fillStyle = r.hi ? hiColor : baseColor;
      ctx.fillText(r.text, curX, y);
      curX += ctx.measureText(r.text).width;
    });
  }

  class StudioRecorder {
    constructor(getStateFn) {
      this.getState = getStateFn;
      this.compCanvas = document.createElement('canvas');
      this.compCtx = this.compCanvas.getContext('2d', { alpha: false });
      this.staticCanvas = document.createElement('canvas');
      this.staticCtx = this.staticCanvas.getContext('2d', { alpha: false });
      this._wipeFromCanvas = document.createElement('canvas');
      this._wipeFromCtx = this._wipeFromCanvas.getContext('2d', { alpha: false });
      this._wipe = null;
      this._layoutCache = null;
      this._staticCacheKey = '';

      this.recording = false;
      this.engineMode = 'webcodecs'; // 'webcodecs' | 'mediarecorder'
      this.videoEncoder = null;
      this.mp4Muxer = null;
      this.frameCount = 0;
      this.targetFps = 30;
      this.targetBitrate = 12000000;
      this.mediaRecorder = null;
      this.chunks = [];
      this.mimeInfo = null;
      this.startTime = 0;
      this.autoLoopMode = false;
      this.autoHoldRemaining = 0;
      this.frameIntervalMs = 1000 / 30;
      this._lastCapturedTime = 0;
      this.onStatusChange = null;
      this.lastExportBlob = null;
      this.lastExportMeta = '';
    }

    _notify(status) {
      if (typeof this.onStatusChange === 'function') this.onStatusChange(status);
    }

    _isDarkTheme(theme) {
      return theme === 'obsidian' || theme === 'blueprint';
    }

    // Compute golden editorial poster layout (default) or full-bleed clean layout
    _ensureStaticLayer(aspectKey, state) {
      const cfg = ASPECT_CONFIGS[aspectKey] || ASPECT_CONFIGS['3:4'];
      const W = cfg.width;
      const H = cfg.height;
      const isDark = this._isDarkTheme(state.theme);
      const isPortrait = H > W;
      const layoutMode = state.layoutMode || 'poster';
      const fontSans = '"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif';
      const fontMono = '"JetBrains Mono","Consolas","Courier New",monospace';

      const cacheKey = `${layoutMode}|${aspectKey}|${state.card.id}|${state.theme}|${state.watermark || ''}`;
      if (this._staticCacheKey === cacheKey && this._layoutCache) {
        return this._layoutCache;
      }

      if (this.compCanvas.width !== W || this.compCanvas.height !== H) {
        this.compCanvas.width = W;
        this.compCanvas.height = H;
      }

      if (layoutMode === 'fullbleed') {
        this._staticCacheKey = cacheKey;
        this._layoutCache = {
          layoutMode: 'fullbleed',
          W,
          H,
          vpX: 0,
          vpY: 0,
          vpW: W,
          vpH: H,
          isPortrait,
          isDark,
          fontSans,
          fontMono
        };
        return this._layoutCache;
      }

      // ===== Editorial Viral Science Poster Card (Golden Proportions!) =====
      this.staticCanvas.width = W;
      this.staticCanvas.height = H;
      const ctx = this.staticCtx;
      const pad = isPortrait ? 44 : 40;

      // Subtle architectural grid paper background
      ctx.fillStyle = state.theme === 'obsidian'
        ? '#050812'
        : isDark
        ? '#091224'
        : state.theme === 'golden'
        ? '#f5ede2'
        : '#eef2f8';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.07)' : 'rgba(15,23,42,0.045)';
      ctx.lineWidth = 1;
      const gridStep = 44;
      ctx.beginPath();
      for (let x = gridStep; x < W; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = gridStep; y < H; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      // Main refined poster sheet
      const sheetX = 20;
      const sheetY = 20;
      const sheetW = W - 40;
      const sheetH = H - 40;
      ctx.save();
      roundRectPath(ctx, sheetX, sheetY, sheetW, sheetH, 28);
      ctx.fillStyle = state.theme === 'obsidian'
        ? '#0b1222'
        : isDark
        ? '#0e1b33'
        : state.theme === 'golden'
        ? '#fffdf9'
        : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.10)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const innerX = sheetX + pad;
      const innerW = sheetW - pad * 2;
      let cursorY = sheetY + (isPortrait ? 42 : 30);

      // 1. Kicker line
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `700 ${isPortrait ? 24 : 20}px ${fontSans}`;
      ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
      ctx.fillText(`—  PCG 城市生成 · 3D 实时真算 · ${state.card.badge || '算法科普'}  —`, W / 2, cursorY);
      cursorY += isPortrait ? 42 : 32;

      // 2. Oversized Bold Hero Title (ultra-readable on phones!)
      ctx.font = `900 ${isPortrait ? 56 : 44}px ${fontSans}`;
      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.fillText(state.card.title, W / 2, cursorY);
      cursorY += isPortrait ? 74 : 56;

      // 3. High-Impact Vermilion Hook / Subtitle Pill
      const hookText = (state.card.viralHook && state.card.viralHook.headline)
        ? state.card.viralHook.headline.replace(/【|】/g, '')
        : state.card.subtitle;
      let pillFont = isPortrait ? 27 : 22;
      ctx.font = `800 ${pillFont}px ${fontSans}`;
      if (ctx.measureText(hookText).width > innerW - 44) {
        pillFont = Math.max(20, Math.floor(pillFont * ((innerW - 44) / ctx.measureText(hookText).width)));
        ctx.font = `800 ${pillFont}px ${fontSans}`;
      }
      const pillW = Math.min(innerW, ctx.measureText(hookText).width + 54);
      const pillH = isPortrait ? 52 : 42;
      roundRectPath(ctx, (W - pillW) / 2, cursorY, pillW, pillH, 13);
      ctx.fillStyle = '#d93829';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(hookText, W / 2, cursorY + pillH / 2 + 1);
      cursorY += pillH + (isPortrait ? 18 : 13);

      // 4. Crisp Large Formula Strip
      const formulaH = isPortrait ? 52 : 42;
      roundRectPath(ctx, innerX, cursorY, innerW, formulaH, 12);
      ctx.fillStyle = isDark ? '#162642' : '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(96,165,250,0.32)' : '#dbe4f0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      let formFont = isPortrait ? 23 : 19;
      ctx.font = `700 ${formFont}px ${fontMono}`;
      if (ctx.measureText(state.card.formula).width > innerW - 30) {
        formFont = Math.max(16, Math.floor(formFont * ((innerW - 30) / ctx.measureText(state.card.formula).width)));
        ctx.font = `700 ${formFont}px ${fontMono}`;
      }
      ctx.fillStyle = isDark ? '#93c5fd' : '#1e3a8a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.card.formula, W / 2, cursorY + formulaH / 2 + 1);
      cursorY += formulaH + (isPortrait ? 20 : 14);

      // 5. Dynamically pre-measure Legend + "核心直觉" Takeaway so footer NEVER clips or truncates!
      const legend = state.card.legend || [];
      const legendFont = isPortrait ? 22 : 19;
      let legendRows = 0;
      if (legend.length > 0) {
        ctx.font = `700 ${legendFont}px ${fontSans}`;
        legendRows = 1;
        let testX = innerX;
        legend.forEach((item) => {
          const itemW = ctx.measureText(item.label).width + 46;
          if (testX + itemW > innerX + innerW && testX > innerX) {
            testX = innerX;
            legendRows++;
          }
          testX += itemW;
        });
      }
      const legendBlockH = legendRows > 0 ? (legendRows - 1) * 32 + 38 : 0;

      const takeText = '核心直觉：' + (state.card.takeaway || '');
      let takeFont = isPortrait ? 24 : 20;
      ctx.font = `600 ${takeFont}px ${fontSans}`;
      let takeLines = wrapLines(ctx, takeText, innerW);
      if (takeLines.length > 3) {
        takeFont = isPortrait ? 21 : 18;
        ctx.font = `600 ${takeFont}px ${fontSans}`;
        takeLines = wrapLines(ctx, takeText, innerW);
      }
      const takeLineH = Math.round(takeFont * 1.42);
      const takeBlockH = takeLines.length * takeLineH;
      const metaRowH = isPortrait ? 44 : 36;
      const footerH = 20 + legendBlockH + takeBlockH + 16 + metaRowH;

      // Generous 3D Viewport Rectangle sized to exact remaining height
      const vpX = innerX;
      const vpY = cursorY;
      const vpW = innerW;
      const vpH = Math.max(360, sheetY + sheetH - 18 - footerH - vpY);

      // 6. Clean Legend Row below viewport
      let footY = vpY + vpH + 20;
      if (legend.length > 0) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${legendFont}px ${fontSans}`;
        let lx = innerX;
        legend.forEach((item) => {
          const itemW = ctx.measureText(item.label).width + 46;
          if (lx + itemW > innerX + innerW && lx > innerX) {
            lx = innerX;
            footY += 32;
          }
          ctx.beginPath();
          ctx.arc(lx + 9, footY + 13, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = item.color;
          ctx.fill();
          ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
          ctx.fillText(item.label, lx + 24, footY + 14);
          lx += itemW;
        });
        footY += 38;
      }

      // 7. Full Unclipped "核心直觉" Takeaway (renders ALL lines!)
      ctx.font = `600 ${takeFont}px ${fontSans}`;
      ctx.fillStyle = isDark ? '#e2e8f0' : '#1e293b';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      takeLines.forEach((ln, idx) => {
        ctx.fillText(ln, innerX, footY + idx * takeLineH);
      });

      // Subtle divider + Bottom Tags & Watermark
      const dividerY = footY + takeBlockH + 10;
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.25)' : 'rgba(148,163,184,0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, dividerY);
      ctx.lineTo(innerX + innerW, dividerY);
      ctx.stroke();
      ctx.restore();

      const bottomLineY = Math.min(sheetY + sheetH - 30, dividerY + (isPortrait ? 24 : 20));
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${isPortrait ? 20 : 18}px ${fontSans}`;
      ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText((state.card.tags || []).slice(0, 2).join('  ·  '), innerX, bottomLineY);

      ctx.textAlign = 'right';
      ctx.font = `800 ${isPortrait ? 22 : 20}px ${fontSans}`;
      ctx.fillStyle = isDark ? '#60a5fa' : '#1a56c4';
      ctx.fillText(state.watermark || 'PCG·城市生成 3D动态科普', innerX + innerW, bottomLineY);

      this._staticCacheKey = cacheKey;
      this._layoutCache = { layoutMode: 'poster', W, H, vpX, vpY, vpW, vpH, isPortrait, isDark, fontSans, fontMono };
      return this._layoutCache;
    }

    getViewportPixelSize(aspectKey) {
      const state = this.getState();
      if (!state || !state.card) return { vpW: 960, vpH: 1080 };
      const layout = this._ensureStaticLayer(aspectKey, state);
      return { vpW: layout.vpW, vpH: layout.vpH };
    }

    _drawWebGL(ctx, src, vpX, vpY, vpW, vpH) {
      const srcW = src.width || 1;
      const srcH = src.height || 1;
      if (Math.abs(srcW - vpW) <= 2 && Math.abs(srcH - vpH) <= 2) {
        ctx.drawImage(src, vpX, vpY, vpW, vpH);
      } else {
        const srcRatio = srcW / srcH;
        const dstRatio = vpW / vpH;
        let sx = 0, sy = 0, sw = srcW, sh = srcH;
        if (srcRatio > dstRatio) {
          sw = srcH * dstRatio;
          sx = (srcW - sw) / 2;
        } else {
          sh = srcW / dstRatio;
          sy = (srcH - sh) / 2;
        }
        ctx.drawImage(src, sx, sy, sw, sh, vpX, vpY, vpW, vpH);
      }
    }

    _drawHUDAndInset(ctx, vpX, vpY, vpW, vpH, isPortrait, isDark, fontSans, fontMono, state) {
      const hud = state.hud || {};
      const pct = hud.maxSteps ? Math.min(1, (hud.step || 0) / hud.maxSteps) : 0;

      // Top-Right 2D Principle Inset — LARGE & CRYSTAL-CLEAR (322×207 on 1080P!)
      let insetW = 0;
      if (typeof state.drawInset2D === 'function' && state.showInset !== false) {
        const scale = isPortrait ? 1.40 : 1.32;
        const baseW = 230;
        const baseH = 148;
        const iw = Math.round(baseW * scale);
        const ih = Math.round(baseH * scale);
        insetW = iw;
        const ix = vpX + vpW - iw - 18;
        const iy = vpY + 18;
        ctx.save();
        roundRectPath(ctx, ix, iy, iw, ih, 16);
        ctx.fillStyle = isDark ? 'rgba(11,21,40,0.90)' : 'rgba(255,255,255,0.95)';
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.34)' : 'rgba(15,23,42,0.14)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.translate(ix, iy);
        ctx.scale(scale, scale);
        state.drawInset2D(ctx, baseW, baseH, isDark);
        ctx.restore();
      }

      // Top-Left Live Telemetry Card — neatly sized with guaranteed gap from 2D Inset!
      const hudX = vpX + 18;
      const hudY = vpY + 18;
      const stepStr = `STEP ${String(hud.step || 0).padStart(3, '0')} / ${hud.maxSteps || 100}`;
      const metrics = hud.metrics || [];
      const maxHudW = insetW > 0 ? vpW - insetW - 54 : vpW - 36;
      const hudBoxW = Math.min(maxHudW, isPortrait ? 520 : 500);
      const hudBoxH = metrics.length > 0 ? 112 : 58;

      roundRectPath(ctx, hudX, hudY, hudBoxW, hudBoxH, 16);
      ctx.fillStyle = isDark ? 'rgba(11,21,40,0.86)' : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.30)' : 'rgba(15,23,42,0.12)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hudX + 22, hudY + 27, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = state.playing ? '#16a34a' : '#f59e0b';
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 22px ${fontMono}`;
      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.fillText(stepStr, hudX + 38, hudY + 28);

      const barX = hudX + 240;
      const barW = Math.max(54, hudBoxW - 258);
      roundRectPath(ctx, barX, hudY + 22, barW, 11, 6);
      ctx.fillStyle = isDark ? 'rgba(148,163,184,0.24)' : '#e2e8f0';
      ctx.fill();
      if (pct > 0) {
        roundRectPath(ctx, barX, hudY + 22, Math.max(12, barW * pct), 11, 6);
        ctx.fillStyle = '#d93829';
        ctx.fill();
      }

      if (metrics.length > 0) {
        const colW = (hudBoxW - 30) / metrics.length;
        metrics.forEach((m, idx) => {
          const mx = hudX + 18 + idx * colW;
          ctx.font = `600 17px ${fontSans}`;
          ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
          ctx.fillText(m.label, mx, hudY + 64);
          ctx.font = `800 24px ${fontMono}`;
          ctx.fillStyle = isDark ? '#93c5fd' : '#1a56c4';
          ctx.fillText(String(m.value), mx, hudY + 92);
        });
      }

      // Bottom Large Keyword-Highlighted Narration Subtitle Bar
      if (hud.narration) {
        const narH = isPortrait ? 78 : 66;
        const narY = vpY + vpH - narH - 18;
        const narW = vpW - 36;
        roundRectPath(ctx, vpX + 18, narY, narW, narH, 16);
        ctx.fillStyle = 'rgba(12, 20, 38, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Vermilion accent left bar
        roundRectPath(ctx, vpX + 30, narY + 14, 6, narH - 28, 3);
        ctx.fillStyle = '#d93829';
        ctx.fill();

        drawHighlightedTextCentered(
          ctx,
          hud.narration,
          vpX + vpW / 2 + 6,
          narY + narH / 2 + 1,
          narW - 56,
          isPortrait ? 26 : 23,
          fontSans,
          '#f8fafc',
          '#fbbf24'
        );
      }
    }

    // Capture current rendered frame so a silky glowing cyan scan-wipe can transition into Blueprint!
    beginThemeWipe(durationSec = 1.25) {
      if (!this.compCanvas.width || !this.compCanvas.height) return;
      this._wipeFromCanvas.width = this.compCanvas.width;
      this._wipeFromCanvas.height = this.compCanvas.height;
      this._wipeFromCtx.drawImage(this.compCanvas, 0, 0);
      this._wipe = { active: true, t: 0, duration: Math.max(0.2, durationSec) };
    }

    _drawScanWipeOverlay(ctx, W, H) {
      if (!this._wipe || !this._wipe.active) return;
      const raw = Math.max(0, Math.min(1, this._wipe.t));
      // Ultra-smooth cubic ease-in-out
      const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const splitX = W * ease;

      // Keep previous theme on the right of the sweeping scanline
      if (splitX < W - 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, W - splitX, H);
        ctx.clip();
        ctx.drawImage(this._wipeFromCanvas, 0, 0);
        ctx.restore();
      }

      // Luminous cyan-white holographic blueprint scanline beam right along the wipe seam!
      const glowW = 54;
      const edgeFade = Math.sin(Math.PI * Math.min(1, raw)); // fades in/out gently at start & end
      if (edgeFade > 0.02) {
        ctx.save();
        ctx.globalAlpha = edgeFade;
        const grad = ctx.createLinearGradient(splitX - glowW, 0, splitX + glowW, 0);
        grad.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.38, 'rgba(56, 189, 248, 0.36)');
        grad.addColorStop(0.5, 'rgba(224, 242, 254, 0.96)');
        grad.addColorStop(0.62, 'rgba(56, 189, 248, 0.36)');
        grad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(splitX - glowW, 0, glowW * 2, H);

        // Crisp 3px bright core laser line
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(splitX - 1.5, 0, 3, H);
        ctx.restore();
      }
    }

    composeFrame(aspectKey) {
      const state = this.getState();
      if (!state || !state.card || !state.webglCanvas) return null;

      const layout = this._ensureStaticLayer(aspectKey, state);
      const { W, H, vpX, vpY, vpW, vpH, isPortrait, isDark, fontSans, fontMono } = layout;
      const ctx = this.compCtx;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (layout.layoutMode === 'fullbleed') {
        this._drawWebGL(ctx, state.webglCanvas, 0, 0, vpW, vpH);
        this._drawHUDAndInset(ctx, 20, 20, vpW - 40, vpH - 40, isPortrait, isDark, fontSans, fontMono, state);
        this._drawScanWipeOverlay(ctx, W, H);
        return this.compCanvas;
      }

      // Classic High-Craft Science Poster Card Composite
      ctx.drawImage(this.staticCanvas, 0, 0);

      ctx.save();
      roundRectPath(ctx, vpX, vpY, vpW, vpH, 22);
      ctx.clip();
      this._drawWebGL(ctx, state.webglCanvas, vpX, vpY, vpW, vpH);
      this._drawHUDAndInset(ctx, vpX, vpY, vpW, vpH, isPortrait, isDark, fontSans, fontMono, state);
      ctx.restore();

      roundRectPath(ctx, vpX, vpY, vpW, vpH, 22);
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.30)' : 'rgba(15,23,42,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      this._drawScanWipeOverlay(ctx, W, H);

      return this.compCanvas;
    }

    exportPNG(aspectKey, filename) {
      const state = this.getState();
      if (!state || !state.scene3d) return;
      const { vpW, vpH } = this.getViewportPixelSize(aspectKey);
      state.scene3d.beginExportResolution(vpW, vpH);
      const c = this.composeFrame(aspectKey);
      state.scene3d.endExportResolution();
      if (!c) return;
      const url = c.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `pcg-card-${aspectKey.replace(':', 'x')}.png`;
      a.click();
    }

    _triggerDownload(blob, filename) {
      this.lastExportBlob = blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }

    async startRecording(aspectKey, options = {}) {
      if (this.recording) return false;
      const state = this.getState();
      if (!state || !state.scene3d) return false;

      this.aspectKey = aspectKey;
      this.autoLoopMode = !!options.autoLoop;
      this.autoHoldRemaining = options.holdSeconds || 1.8;
      this.filenameBase = options.filenameBase || 'pcg-3d-science';
      this.targetFps = options.fps || 30;
      this.targetBitrate = options.bitrate || 12000000;
      this.frameIntervalMs = 1000 / this.targetFps;
      this._lastCapturedTime = 0;
      this.frameCount = 0;

      const cfg = ASPECT_CONFIGS[aspectKey] || ASPECT_CONFIGS['3:4'];
      const { vpW, vpH } = this.getViewportPixelSize(aspectKey);

      // 1. Try WebCodecs Standard FastStart MP4 (100% playable on iOS / Android / WeChat / Douyin / XHS!)
      const wcConfig = options.forceMediaRecorder
        ? null
        : await pickWebCodecsConfig(cfg.width, cfg.height, this.targetFps, this.targetBitrate);

      if (wcConfig) {
        this.engineMode = 'webcodecs';
        const localMuxer = new PCGLab.FastStartMP4Muxer(cfg.width, cfg.height, this.targetFps);
        this.mp4Muxer = localMuxer;
        let encoderErrored = false;

        this.videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            const buf = new Uint8Array(chunk.byteLength);
            chunk.copyTo(buf);
            const desc = meta && meta.decoderConfig ? meta.decoderConfig.description : null;
            localMuxer.addVideoSample(buf, chunk.type === 'key', desc);
          },
          error: (err) => {
            encoderErrored = true;
            console.error('VideoEncoder error:', err);
          }
        });
        this.videoEncoder.configure(wcConfig);

        if (!encoderErrored) {
          state.scene3d.beginExportResolution(vpW, vpH);
          this.composeFrame(aspectKey);
          this._encodeCurrentWebCodecsFrame();

          this.recording = true;
          this.startTime = performance.now();
          this.lastExportMeta = `标准 MP4 (H.264 ${wcConfig.codec} · ${this.targetFps}fps · 手机直放)`;
          this._notify({
            recording: true,
            elapsed: 0,
            autoLoop: this.autoLoopMode,
            meta: this.lastExportMeta
          });
          return true;
        }
      }

      // 2. Fallback: MP4-First MediaRecorder (CFR captureStream(fps), never drops MP4 for WebM audio!)
      this.engineMode = 'mediarecorder';
      const audioStream = PCGLab.Audio && options.includeAudio ? PCGLab.Audio.getRecordStream() : null;
      const wantAudio = !!(audioStream && audioStream.getAudioTracks().length > 0);
      this.mimeInfo = pickFallbackMime(wantAudio);
      if (!this.mimeInfo) {
        alert('当前浏览器不支持视频录制，请使用新版 Chrome 或 Edge。');
        return false;
      }

      state.scene3d.beginExportResolution(vpW, vpH);
      this.composeFrame(aspectKey);

      // Use Constant Frame Rate stream (much cleaner timestamps for mobile players than captureStream(0)!)
      const videoStream = this.compCanvas.captureStream(this.targetFps);
      const combinedStream = new MediaStream();
      videoStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));
      if (this.mimeInfo.hasAudio && audioStream) {
        audioStream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
      }

      const recOpts = { videoBitsPerSecond: this.targetBitrate };
      if (this.mimeInfo.mime) recOpts.mimeType = this.mimeInfo.mime;

      this.chunks = [];
      this.mediaRecorder = new MediaRecorder(combinedStream, recOpts);
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.mediaRecorder.onstop = () => {
        const stNow = this.getState();
        if (stNow && stNow.scene3d) stNow.scene3d.endExportResolution();
        const blob = new Blob(this.chunks, { type: this.mimeInfo.mime || 'video/mp4' });
        const fn = `${this.filenameBase}-${this.aspectKey.replace(':', 'x')}-${this.targetFps}fps.${this.mimeInfo.ext}`;
        this._triggerDownload(blob, fn);
        this.recording = false;
        this.autoLoopMode = false;
        this._notify({
          recording: false,
          elapsed: 0,
          finished: true,
          meta: `${this.targetFps}fps · ${this.mimeInfo.label}`
        });
      };

      // Single-segment recording (no tiny 250ms fragmented timeslice!) for better mobile seeking
      this.mediaRecorder.start();
      this.recording = true;
      this.startTime = performance.now();
      this._notify({
        recording: true,
        elapsed: 0,
        autoLoop: this.autoLoopMode,
        meta: `${this.targetFps}fps · ${this.mimeInfo.label}`
      });
      return true;
    }

    _encodeCurrentWebCodecsFrame() {
      if (!this.videoEncoder || this.videoEncoder.state !== 'configured') return;
      const timestampUs = Math.round((this.frameCount * 1000000) / this.targetFps);
      const durationUs = Math.round(1000000 / this.targetFps);
      const vf = new VideoFrame(this.compCanvas, { timestamp: timestampUs, duration: durationUs });
      const isKey = this.frameCount % Math.max(15, this.targetFps) === 0;
      this.videoEncoder.encode(vf, { keyFrame: isKey });
      vf.close();
      this.frameCount++;
    }

    isEncoderBusy() {
      return !!(this.recording && this.engineMode === 'webcodecs' && this.videoEncoder && this.videoEncoder.encodeQueueSize > 10);
    }

    // Fixed-timestep helper: returns exact 1/fps seconds during WebCodecs recording for 100% stutter-free silkiness!
    getFixedFrameDt() {
      if (this.recording && this.engineMode === 'webcodecs') {
        return 1 / this.targetFps;
      }
      return null;
    }

    tick(dt, isDemoComplete) {
      if (!this.recording) return;

      // Advance active blueprint scan-wipe smoothly in lockstep with video frames
      if (this._wipe && this._wipe.active) {
        this._wipe.t += dt / this._wipe.duration;
        if (this._wipe.t >= 1) {
          this._wipe.active = false;
          this._wipe = null;
        }
      }

      if (this.engineMode === 'webcodecs') {
        // Deterministic 1:1 frame capture — ZERO dropped frames, ZERO micro-stutter!
        this.composeFrame(this.aspectKey);
        this._encodeCurrentWebCodecsFrame();
        const elapsed = this.frameCount / this.targetFps;
        this._notify({ recording: true, elapsed, autoLoop: this.autoLoopMode, meta: this.lastExportMeta });
      } else {
        const now = performance.now();
        if (!this._lastCapturedTime || now - this._lastCapturedTime >= this.frameIntervalMs * 0.88) {
          this._lastCapturedTime = now;
          this.composeFrame(this.aspectKey);
        }
        const elapsed = (now - this.startTime) / 1000;
        this._notify({ recording: true, elapsed, autoLoop: this.autoLoopMode, meta: this.lastExportMeta });
      }

      if (this.autoLoopMode && isDemoComplete) {
        this.autoHoldRemaining -= dt;
        if (this.autoHoldRemaining <= 0) {
          this.stopRecording();
        }
      }
    }

    async stopRecording() {
      if (!this.recording) return;
      this.recording = false;
      this.autoLoopMode = false;

      if (this.engineMode === 'webcodecs' && this.videoEncoder) {
        const enc = this.videoEncoder;
        const muxer = this.mp4Muxer;
        this.videoEncoder = null;
        this.mp4Muxer = null;

        try {
          await enc.flush();
          enc.close();
        } catch (err) {
          console.error('VideoEncoder flush error:', err);
        }

        const stNow = this.getState();
        if (stNow && stNow.scene3d) stNow.scene3d.endExportResolution();

        const blob = muxer ? muxer.buildBlob() : null;
        if (blob) {
          const fn = `${this.filenameBase}-${this.aspectKey.replace(':', 'x')}-${this.targetFps}fps-mobile.mp4`;
          this._triggerDownload(blob, fn);
        }
        this._notify({
          recording: false,
          elapsed: 0,
          finished: true,
          meta: this.lastExportMeta || '标准 MP4 (H.264 手机通用)'
        });
        return;
      }

      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    }
  }

  PCGLab.ASPECT_CONFIGS = ASPECT_CONFIGS;
  PCGLab.StudioRecorder = StudioRecorder;
})(window);
