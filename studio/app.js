/* ==========================================================================
 * PCG Visual Lab — Main Editorial Science Studio & Gallery Controller
 * Default: High-clarity Academic Science Poster layout + Bright Studio Theme
 * + WebCodecs FastStart Standard MP4 (100% iPhone/Android/WeChat playable!).
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  function escapeHtml(str) {
    return (str == null ? '' : String(str))
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderHighlightHtml(text) {
    return escapeHtml(text).replace(/【([^】]+)】/g, '<span class="kw-hi">$1</span>');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const dom = {
      tabGallery: document.getElementById('tab-gallery'),
      tabStudio: document.getElementById('tab-studio'),
      liveCountPill: document.getElementById('live-count-pill'),
      studioNavTools: document.getElementById('studio-nav-tools'),
      btnPrevCard: document.getElementById('btn-prev-card'),
      btnNextCard: document.getElementById('btn-next-card'),
      cardSelect: document.getElementById('card-selector'),
      aspectBadge: document.getElementById('aspect-badge'),
      btnSoundQuick: document.getElementById('btn-sound-quick'),
      backToDoc: document.getElementById('back-to-doc'),
      galleryView: document.getElementById('gallery-view'),
      studioView: document.getElementById('studio-view'),
      gStatLive: document.getElementById('g-stat-live'),
      gStatTotal: document.getElementById('g-stat-total'),
      moduleFilters: document.getElementById('module-filters'),
      gallerySearch: document.getElementById('gallery-search'),
      ctrlOnlyLive: document.getElementById('ctrl-only-live'),
      galleryGrid: document.getElementById('gallery-grid'),
      stageCard: document.getElementById('stage-card'),
      cardBadge: document.getElementById('card-badge'),
      cardTitle: document.getElementById('card-title'),
      cardSubtitle: document.getElementById('card-subtitle'),
      cardFormula: document.getElementById('card-formula'),
      safeZoneGuide: document.getElementById('safe-zone-guide'),
      webglCanvas: document.getElementById('webgl-canvas'),
      insetCanvas: document.getElementById('inset-canvas'),
      hudDot: document.getElementById('hud-dot'),
      hudStepText: document.getElementById('hud-step-text'),
      hudProgressFill: document.getElementById('hud-progress-fill'),
      hudMetrics: document.getElementById('hud-metrics'),
      hudNarration: document.getElementById('hud-narration'),
      cardLegend: document.getElementById('card-legend'),
      cardTakeaway: document.getElementById('card-takeaway-text'),
      cardTags: document.getElementById('card-tags'),
      cardWatermark: document.getElementById('card-watermark'),
      recIndicator: document.getElementById('rec-indicator'),
      recTimer: document.getElementById('rec-timer'),
      recStatusMsg: document.getElementById('rec-status-msg'),
      scienceFactBox: document.getElementById('science-fact-box'),
      voiceoverBox: document.getElementById('voiceover-box'),
      viralTagsBox: document.getElementById('viral-tags-box'),
      btnCopyScript: document.getElementById('btn-copy-script'),
      btnPlay: document.getElementById('btn-play'),
      btnStep: document.getElementById('btn-step'),
      btnReplay: document.getElementById('btn-replay'),
      btnAutoRecord: document.getElementById('btn-auto-record'),
      btnManualRecord: document.getElementById('btn-manual-record'),
      btnExportPng: document.getElementById('btn-export-png'),
      btnRandSeed: document.getElementById('btn-rand-seed'),
      btnResetParams: document.getElementById('btn-reset-params'),
      ctrlSpeed: document.getElementById('ctrl-speed'),
      valSpeed: document.getElementById('val-speed'),
      btnExplodeToggle: document.getElementById('btn-explode-toggle'),
      ctrlExplode: document.getElementById('ctrl-explode'),
      valExplode: document.getElementById('val-explode'),
      ctrlTiltShift: document.getElementById('ctrl-tiltshift'),
      ctrlTiltStrength: document.getElementById('ctrl-tilt-strength'),
      valTiltStrength: document.getElementById('val-tilt-strength'),
      ctrlTiltFocus: document.getElementById('ctrl-tilt-focus'),
      valTiltFocus: document.getElementById('val-tilt-focus'),
      ctrlAutoExplode: document.getElementById('ctrl-auto-explode'),
      ctrlBloom: document.getElementById('ctrl-bloom'),
      valBloom: document.getElementById('val-bloom'),
      ctrlSeed: document.getElementById('ctrl-seed'),
      ctrlRecQuality: document.getElementById('ctrl-rec-quality'),
      ctrlWatermark: document.getElementById('ctrl-watermark'),
      ctrlDirectorCam: document.getElementById('ctrl-director-cam'),
      ctrlAutoRotate: document.getElementById('ctrl-autorotate'),
      ctrlShowInset: document.getElementById('ctrl-show-inset'),
      ctrlSound: document.getElementById('ctrl-sound'),
      ctrlSafeZone: document.getElementById('ctrl-safezone'),
      paramsContainer: document.getElementById('params-container'),
      interactionHint: document.getElementById('interaction-hint')
    };

    const scene3d = new PCGLab.Scene3D(dom.webglCanvas);
    scene3d.autoRotate = dom.ctrlAutoRotate.checked;
    scene3d.directorCamera = dom.ctrlDirectorCam.checked;
    scene3d.setTiltShift({
      enabled: dom.ctrlTiltShift ? dom.ctrlTiltShift.checked : true,
      strength: dom.ctrlTiltStrength ? parseFloat(dom.ctrlTiltStrength.value) : 1.0,
      focusY: dom.ctrlTiltFocus ? parseFloat(dom.ctrlTiltFocus.value) : 0.47
    });

    function syncExplodeUI(val) {
      if (dom.ctrlExplode) dom.ctrlExplode.value = val.toFixed(2);
      if (dom.valExplode) dom.valExplode.textContent = Math.round(val * 100) + '%';
      if (dom.btnExplodeToggle) {
        dom.btnExplodeToggle.textContent = val > 0.35 ? '🧲 合拢城市各层' : '💥 一键 3D 爆炸分层拆解';
      }
    }

    scene3d.onExplodeChange = (val) => {
      syncExplodeUI(val);
      if (appState.card && typeof appState.card.onExplode === 'function') {
        appState.card.onExplode(val, makeCardContext());
      }
    };

    const appState = {
      view: 'studio',
      filterMod: 'all',
      searchQuery: '',
      onlyLive: false,
      card: null,
      params: {},
      seed: 42,
      step: 0,
      stepAccum: 0,
      playing: true,
      speed: 1.0,
      aspect: 'free',
      layoutMode: 'poster', // 'poster' (default!) | 'fullbleed'
      theme: 'studio',      // 'studio' (default!) | 'golden' | 'blueprint' | 'obsidian'
      showInset: true,
      watermark: dom.ctrlWatermark.value,
      hud: { step: 0, maxSteps: 100, narration: '', metrics: [] },
      climaxPlayed: false,
      autoFinale: null
    };

    // Expose recorder on PCGLab for diagnostics/testing
    function unlockAudio() {
      if (PCGLab.Audio && dom.ctrlSound.checked) {
        PCGLab.Audio.ensureContext();
      }
    }
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    const recorder = new PCGLab.StudioRecorder(() => ({
      card: appState.card,
      scene3d,
      webglCanvas: dom.webglCanvas,
      theme: appState.theme,
      layoutMode: appState.layoutMode,
      showInset: appState.showInset,
      playing: appState.playing,
      hud: appState.hud,
      watermark: appState.watermark,
      drawInset2D: appState.card && appState.card.drawInset2D ? appState.card.drawInset2D : null
    }));
    PCGLab._recorder = recorder;

    function getRecQualityOpts() {
      const v = (dom.ctrlRecQuality && dom.ctrlRecQuality.value) || '60-16-mp4';
      if (v === '30-12-mp4') return { fps: 30, bitrate: 12000000, forceMediaRecorder: false, includeAudio: false };
      if (v === '30-12-mr') return { fps: 30, bitrate: 12000000, forceMediaRecorder: true, includeAudio: dom.ctrlSound.checked };
      return { fps: 60, bitrate: 16000000, forceMediaRecorder: false, includeAudio: false };
    }

    recorder.onStatusChange = (st) => {
      if (st.recording) {
        dom.recIndicator.classList.remove('hidden');
        const mm = String(Math.floor(st.elapsed / 60)).padStart(2, '0');
        const ss = String(Math.floor(st.elapsed % 60)).padStart(2, '0');
        dom.recTimer.textContent = `REC ${mm}:${ss}`;
        dom.btnManualRecord.textContent = '⏹ 停止并导出';
        dom.btnAutoRecord.disabled = true;
        dom.recStatusMsg.textContent = st.autoLoop
          ? `正在封装手机通用 MP4（${st.meta || 'H.264'}），演完自动下载…`
          : `正在录制（${st.meta || 'H.264'}），点击「停止并导出」即可下载。`;
      } else {
        dom.recIndicator.classList.add('hidden');
        dom.btnManualRecord.textContent = '⏺ 手动录制';
        dom.btnAutoRecord.disabled = false;
        if (appState.autoFinale) {
          const f = appState.autoFinale;
          appState.autoFinale = null;
          scene3d.directorCamera = f.origDirectorCam;
          scene3d.autoRotate = f.origAutoRotate;
          scene3d.autoRotateSpeed = f.origAutoRotateSpeed;
          scene3d.setExplodeTarget(0, true);
          if (appState.theme !== f.origTheme) {
            setTheme(f.origTheme);
          }
        }
        if (st.finished) {
          dom.recStatusMsg.textContent = `✅ 导出成功（${st.meta || '标准 MP4'}）！已含 5 秒工程蓝图环绕展示，手机可直接播放。`;
        }
      }
    };

    function makeCardContext() {
      return {
        scene3d,
        audio: PCGLab.Audio,
        params: appState.params,
        seed: appState.seed,
        setHUD(hud) {
          appState.hud = hud;
          renderHUD();
        },
        restartAndPlay() {
          restartDemo(true);
        },
        refreshCurrentStep() {
          if (appState.card) appState.card.onStep(appState.step, makeCardContext());
        }
      };
    }

    function renderHUD() {
      const h = appState.hud;
      dom.hudStepText.textContent = `STEP ${String(h.step || 0).padStart(3, '0')} / ${h.maxSteps || 100}`;
      const pct = h.maxSteps ? Math.min(100, ((h.step || 0) / h.maxSteps) * 100) : 0;
      dom.hudProgressFill.style.width = pct.toFixed(1) + '%';
      dom.hudNarration.innerHTML = '▶ ' + renderHighlightHtml(h.narration || '');
      dom.hudDot.classList.toggle('playing', appState.playing);

      dom.hudMetrics.innerHTML = (h.metrics || [])
        .map(
          (m) =>
            `<div class="hud-metric-item"><span class="hud-metric-lbl">${escapeHtml(m.label)}</span><span class="hud-metric-val">${escapeHtml(m.value)}</span></div>`
        )
        .join('');

      if (appState.showInset && appState.card && typeof appState.card.drawInset2D === 'function') {
        dom.insetCanvas.style.display = 'block';
        const g = dom.insetCanvas.getContext('2d');
        g.clearRect(0, 0, dom.insetCanvas.width, dom.insetCanvas.height);
        appState.card.drawInset2D(g, dom.insetCanvas.width, dom.insetCanvas.height, scene3d.isDarkTheme());
      } else {
        dom.insetCanvas.style.display = 'none';
      }
    }

    function updatePlayBtn() {
      dom.btnPlay.textContent = appState.playing ? '⏸ 暂停' : '▶ 播放';
      dom.hudDot.classList.toggle('playing', appState.playing);
    }

    function updateAspectBadge() {
      const modeName = appState.layoutMode === 'poster' ? '科普海报卡' : '纯净 3D';
      const ratioMap = {
        free: '自由宽屏',
        '3:4': '3:4 小红书 1080×1440',
        '9:16': '9:16 抖音 1080×1920',
        '16:9': '16:9 B站 1920×1080'
      };
      dom.aspectBadge.textContent = `${modeName} · ${ratioMap[appState.aspect] || '自由宽屏'}`;
    }

    // ============ Gallery View ============
    function getModuleLabel(modId) {
      const m = PCGLab.MODULES.find((x) => x.id === modId);
      return m ? m.label : modId;
    }

    function buildModuleFilters() {
      dom.moduleFilters.innerHTML = '';
      PCGLab.MODULES.forEach((mod) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mod-pill' + (mod.id === appState.filterMod ? ' active' : '');
        btn.textContent = mod.label;
        btn.addEventListener('click', () => {
          appState.filterMod = mod.id;
          buildModuleFilters();
          renderGalleryGrid();
        });
        dom.moduleFilters.appendChild(btn);
      });
    }

    function renderGalleryGrid() {
      const liveMap = new Map(PCGLab.cards.map((c) => [c.id, c]));
      const totalCount = Math.max(PCGLab.ROADMAP.length, PCGLab.cards.length);
      dom.liveCountPill.textContent = `${PCGLab.cards.length}/${totalCount}`;
      dom.gStatLive.textContent = String(PCGLab.cards.length);
      dom.gStatTotal.textContent = String(totalCount);

      const items = PCGLab.ROADMAP.map((r) => ({
        meta: liveMap.get(r.id) || r,
        roadmap: r,
        isLive: liveMap.has(r.id)
      }));
      PCGLab.cards.forEach((c) => {
        if (!PCGLab.ROADMAP.some((r) => r.id === c.id)) {
          items.unshift({ meta: c, roadmap: { num: 'NEW', batch: '扩展' }, isLive: true });
        }
      });

      const q = appState.searchQuery.trim().toLowerCase();
      const filtered = items
        .filter((it) => {
          if (appState.onlyLive && !it.isLive) return false;
          if (appState.filterMod !== 'all' && it.meta.module !== appState.filterMod) return false;
          if (q) {
            const hay = `${it.meta.title} ${it.meta.subtitle} ${it.meta.formula} ${it.meta.id}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => (b.isLive ? 1 : 0) - (a.isLive ? 1 : 0));

      dom.galleryGrid.innerHTML = '';
      filtered.forEach((it) => {
        const el = document.createElement('div');
        el.className = 'g-card ' + (it.isLive ? 'is-live' : 'is-planned');
        const hookText = it.meta.viralHook ? it.meta.viralHook.headline.replace(/【|】/g, '') : '';
        el.innerHTML = `
          <div class="g-card-top">
            <span class="g-card-num">#${it.roadmap.num} · ${it.meta.id}</span>
            <span class="${it.isLive ? 'g-badge-live' : 'g-badge-plan'}">${it.isLive ? '● LIVE 3D 真算' : it.roadmap.batch}</span>
          </div>
          <div class="g-card-title">${escapeHtml(it.meta.title)}</div>
          ${hookText ? `<div class="g-card-hook">🔥 ${escapeHtml(hookText)}</div>` : ''}
          <div class="g-card-sub">${escapeHtml(it.meta.subtitle)}</div>
          <div class="g-card-formula">${escapeHtml(it.meta.formula)}</div>
          <div class="g-card-foot">
            <span class="g-mod-tag">${escapeHtml(getModuleLabel(it.meta.module))}</span>
            <span class="${it.isLive ? 'g-open-cta' : 'g-wait-cta'}">${it.isLive ? '▶ 进入 3D 演播室' : '规划中'}</span>
          </div>
        `;
        if (it.isLive) {
          el.addEventListener('click', () => {
            window.location.hash = `alg=${it.meta.id}`;
            switchView('studio');
            loadCard(it.meta.id);
          });
        }
        dom.galleryGrid.appendChild(el);
      });
    }

    function switchView(viewName) {
      appState.view = viewName === 'gallery' ? 'gallery' : 'studio';
      const isGallery = appState.view === 'gallery';
      dom.galleryView.classList.toggle('hidden', !isGallery);
      dom.studioView.classList.toggle('hidden', isGallery);
      dom.studioNavTools.classList.toggle('hidden', isGallery);
      dom.tabGallery.classList.toggle('active', isGallery);
      dom.tabStudio.classList.toggle('active', !isGallery);
      if (!isGallery) {
        requestAnimationFrame(() => scene3d.resize());
      } else {
        renderGalleryGrid();
      }
    }

    // ============ Studio Controls ============
    function buildParamControls(card) {
      dom.paramsContainer.innerHTML = '';
      appState.params = {};
      (card.params || []).forEach((p) => {
        appState.params[p.key] = p.value;
        if (p.type === 'checkbox') {
          const lbl = document.createElement('label');
          lbl.className = 'toggle-item';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !!p.value;
          cb.addEventListener('change', () => {
            appState.params[p.key] = cb.checked;
            if (p.reinitOnChange) {
              restartDemo(true);
            } else if (appState.card) {
              appState.card.onStep(appState.step, makeCardContext());
            }
          });
          const sp = document.createElement('span');
          sp.textContent = p.label;
          lbl.appendChild(cb);
          lbl.appendChild(sp);
          dom.paramsContainer.appendChild(lbl);
        } else if (p.type === 'select') {
          const row = document.createElement('div');
          row.className = 'ctrl-row';
          const lbl = document.createElement('label');
          lbl.textContent = p.label;
          const sel = document.createElement('select');
          sel.className = 'inspector-select';
          (p.options || []).forEach((opt) => {
            const o = document.createElement('option');
            o.value = opt.value;
            o.textContent = opt.label;
            if (opt.value === p.value) o.selected = true;
            sel.appendChild(o);
          });
          sel.addEventListener('change', () => {
            appState.params[p.key] = sel.value;
            if (p.reinitOnChange === false && appState.card) {
              appState.card.onStep(appState.step, makeCardContext());
            } else {
              restartDemo(true);
            }
          });
          row.appendChild(lbl);
          row.appendChild(sel);
          dom.paramsContainer.appendChild(row);
        } else {
          const row = document.createElement('div');
          row.className = 'ctrl-row';
          const lbl = document.createElement('label');
          const valEl = document.createElement('strong');
          valEl.textContent = String(p.value);
          lbl.textContent = p.label + ' ';
          lbl.appendChild(valEl);

          const inp = document.createElement('input');
          inp.type = 'range';
          inp.min = p.min;
          inp.max = p.max;
          inp.step = p.step;
          inp.value = p.value;
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value);
            valEl.textContent = String(v);
            appState.params[p.key] = v;
          });
          inp.addEventListener('change', () => {
            restartDemo(true);
          });

          row.appendChild(lbl);
          row.appendChild(inp);
          dom.paramsContainer.appendChild(row);
        }
      });

      if (card.interactionHint) {
        dom.interactionHint.style.display = 'block';
        dom.interactionHint.textContent = card.interactionHint;
      } else {
        dom.interactionHint.style.display = 'none';
      }
    }

    function populateCardSelector() {
      dom.cardSelect.innerHTML = '';
      PCGLab.cards.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.badge} · ${c.title}`;
        dom.cardSelect.appendChild(opt);
      });
    }

    function renderScriptPanel(card) {
      dom.scienceFactBox.innerHTML = card.funFact
        ? `<strong>🔬 硬核科学彩蛋：</strong>${escapeHtml(card.funFact)}`
        : `<strong>🔬 核心原理：</strong>${escapeHtml(card.takeaway)}`;
      dom.voiceoverBox.textContent = card.voiceoverScript || card.takeaway || '';
      dom.viralTagsBox.textContent = (card.viralTags || card.tags || []).join('  ');
    }

    function loadCard(cardId) {
      const card = PCGLab.getCard(cardId);
      if (!card) return;
      appState.card = card;
      dom.cardSelect.value = card.id;

      dom.cardBadge.textContent = card.badge || '';
      dom.cardTitle.textContent = card.title;
      // Display the punchy viral hook headline cleanly inside the signature vermilion pill!
      const hookPill = card.viralHook && card.viralHook.headline
        ? card.viralHook.headline.replace(/【|】/g, '')
        : card.subtitle;
      dom.cardSubtitle.textContent = hookPill;
      dom.cardFormula.textContent = card.formula;
      dom.cardTakeaway.textContent = card.takeaway;
      dom.cardTags.textContent = (card.tags || []).join('  ·  ');
      dom.backToDoc.href = `https://github.com/chovy7519/pcg-city-explainer#readme`;

      dom.cardLegend.innerHTML = (card.legend || [])
        .map(
          (l) =>
            `<span class="legend-item"><span class="legend-swatch" style="background:${l.color}"></span>${escapeHtml(l.label)}</span>`
        )
        .join('');

      renderScriptPanel(card);
      buildParamControls(card);

      scene3d.onGroundClick = (pt) => {
        if (appState.card && typeof appState.card.onGroundClick === 'function') {
          appState.card.onGroundClick(pt, makeCardContext());
        }
      };

      if (card.cameraChoreography && card.cameraChoreography.length >= 2) {
        scene3d.setChoreography(card.cameraChoreography);
      } else {
        scene3d.setChoreography([
          { t: 0.0, pos: [23, 23, 23], target: [0, 0.4, 0] },
          { t: 0.48, pos: [17, 14, 19], target: [0, 0.7, 0] },
          { t: 0.85, pos: [-16, 15.5, 20], target: [0, 0.9, 0] },
          { t: 1.0, pos: [-20, 19, 19], target: [0, 0.8, 0] }
        ]);
      }

      scene3d.setCameraPreset(card.defaultCamera || 'hero', true);
      restartDemo(true);
    }

    function stepCardIndex(delta) {
      if (!PCGLab.cards.length) return;
      const curIdx = PCGLab.cards.findIndex((c) => c.id === (appState.card && appState.card.id));
      const nextIdx = (curIdx + delta + PCGLab.cards.length) % PCGLab.cards.length;
      const nextId = PCGLab.cards[nextIdx].id;
      window.location.hash = `alg=${nextId}`;
      loadCard(nextId);
    }

    function restartDemo(autoPlay = true) {
      if (!appState.card) return;
      appState.step = 0;
      appState.stepAccum = 0;
      appState.playing = autoPlay;
      appState.climaxPlayed = false;
      scene3d.setExplodeTarget(0, true);
      scene3d.setChoreographyProgress(0);
      appState.card.init(makeCardContext());
      updatePlayBtn();
    }

    function setTheme(themeId) {
      appState.theme = themeId;
      dom.stageCard.setAttribute('data-theme', themeId);
      document.querySelectorAll('.theme-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.theme === themeId);
      });
      scene3d.setTheme(themeId);
      if (appState.card) {
        const prevStep = appState.step;
        const prevExplode = scene3d.explode;
        appState.card.init(makeCardContext());
        appState.step = prevStep;
        appState.card.onStep(appState.step, makeCardContext());
        if (prevExplode > 0.001 && typeof appState.card.onExplode === 'function') {
          appState.card.onExplode(prevExplode, makeCardContext());
        }
      }
    }

    function setLayoutMode(mode) {
      appState.layoutMode = mode === 'fullbleed' ? 'fullbleed' : 'poster';
      dom.stageCard.classList.toggle('layout-poster', appState.layoutMode === 'poster');
      dom.stageCard.classList.toggle('layout-fullbleed', appState.layoutMode === 'fullbleed');
      document.querySelectorAll('.layout-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.layout === appState.layoutMode);
      });
      updateAspectBadge();
      renderHUD();
      requestAnimationFrame(() => scene3d.resize());
      setTimeout(() => scene3d.resize(), 260);
    }

    function setAspectRatio(ratioKey) {
      appState.aspect = ratioKey;
      dom.stageCard.classList.remove('ratio-free', 'ratio-3x4', 'ratio-9x16', 'ratio-16x9');
      const clsMap = {
        free: 'ratio-free',
        '3:4': 'ratio-3x4',
        '9:16': 'ratio-9x16',
        '16:9': 'ratio-16x9'
      };
      dom.stageCard.classList.add(clsMap[ratioKey] || 'ratio-free');
      document.querySelectorAll('.ratio-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.ratio === ratioKey);
      });
      updateAspectBadge();
      requestAnimationFrame(() => scene3d.resize());
      setTimeout(() => scene3d.resize(), 280);
    }

    function syncSoundUI(enabled) {
      dom.ctrlSound.checked = enabled;
      if (PCGLab.Audio) PCGLab.Audio.setEnabled(enabled);
      dom.btnSoundQuick.textContent = enabled ? '🔊 预览音效' : '🔇 已静音';
    }

    // ============ Event Bindings ============
    dom.tabGallery.addEventListener('click', () => {
      window.location.hash = 'gallery';
      switchView('gallery');
    });

    dom.tabStudio.addEventListener('click', () => {
      if (appState.card) window.location.hash = `alg=${appState.card.id}`;
      switchView('studio');
    });

    dom.gallerySearch.addEventListener('input', () => {
      appState.searchQuery = dom.gallerySearch.value;
      renderGalleryGrid();
    });

    dom.ctrlOnlyLive.addEventListener('change', () => {
      appState.onlyLive = dom.ctrlOnlyLive.checked;
      renderGalleryGrid();
    });

    dom.btnPrevCard.addEventListener('click', () => stepCardIndex(-1));
    dom.btnNextCard.addEventListener('click', () => stepCardIndex(1));

    dom.cardSelect.addEventListener('change', () => {
      window.location.hash = `alg=${dom.cardSelect.value}`;
      loadCard(dom.cardSelect.value);
    });

    dom.btnSoundQuick.addEventListener('click', () => {
      syncSoundUI(!dom.ctrlSound.checked);
      if (dom.ctrlSound.checked && PCGLab.Audio) {
        PCGLab.Audio.ensureContext();
        PCGLab.Audio.playSnapChime();
      }
    });

    dom.ctrlSound.addEventListener('change', () => {
      syncSoundUI(dom.ctrlSound.checked);
    });

    dom.btnPlay.addEventListener('click', () => {
      if (appState.card && appState.step >= appState.card.maxSteps) {
        restartDemo(true);
        return;
      }
      appState.playing = !appState.playing;
      updatePlayBtn();
    });

    dom.btnStep.addEventListener('click', () => {
      if (!appState.card) return;
      appState.playing = false;
      updatePlayBtn();
      appState.step = Math.min(appState.card.maxSteps, appState.step + 1);
      scene3d.setChoreographyProgress(appState.step / Math.max(1, appState.card.maxSteps));
      appState.card.onStep(appState.step, makeCardContext());
    });

    dom.btnReplay.addEventListener('click', () => restartDemo(true));

    dom.ctrlSpeed.addEventListener('input', () => {
      appState.speed = parseFloat(dom.ctrlSpeed.value);
      dom.valSpeed.textContent = appState.speed.toFixed(2).replace(/\.00$/, '.0') + 'x';
    });

    dom.ctrlBloom.addEventListener('input', () => {
      const v = parseFloat(dom.ctrlBloom.value);
      dom.valBloom.textContent = v.toFixed(1) + 'x';
      scene3d.setBloomMultiplier(v);
    });

    if (dom.btnExplodeToggle) {
      dom.btnExplodeToggle.addEventListener('click', () => {
        const next = scene3d.explodeTarget > 0.35 ? 0 : 1;
        scene3d.setExplodeTarget(next, false);
        if (PCGLab.Audio) PCGLab.Audio.playSnapChime();
      });
    }

    if (dom.ctrlExplode) {
      dom.ctrlExplode.addEventListener('input', () => {
        const v = parseFloat(dom.ctrlExplode.value);
        scene3d.setExplodeTarget(v, false);
        syncExplodeUI(v);
      });
    }

    if (dom.ctrlTiltShift) {
      dom.ctrlTiltShift.addEventListener('change', () => {
        scene3d.setTiltShift({ enabled: dom.ctrlTiltShift.checked });
      });
    }

    if (dom.ctrlTiltStrength) {
      dom.ctrlTiltStrength.addEventListener('input', () => {
        const v = parseFloat(dom.ctrlTiltStrength.value);
        dom.valTiltStrength.textContent = v.toFixed(1) + 'x';
        scene3d.setTiltShift({ strength: v });
      });
    }

    if (dom.ctrlTiltFocus) {
      dom.ctrlTiltFocus.addEventListener('input', () => {
        const v = parseFloat(dom.ctrlTiltFocus.value);
        dom.valTiltFocus.textContent = Math.round(v * 100) + '%';
        scene3d.setTiltShift({ focusY: v });
      });
    }

    dom.ctrlSeed.addEventListener('change', () => {
      appState.seed = Math.max(1, parseInt(dom.ctrlSeed.value, 10) || 42);
      if (appState.card && appState.card.onResetCustom) appState.card.onResetCustom();
      restartDemo(true);
    });

    dom.btnRandSeed.addEventListener('click', () => {
      appState.seed = Math.floor(Math.random() * 9000) + 100;
      dom.ctrlSeed.value = String(appState.seed);
      if (appState.card && appState.card.onResetCustom) appState.card.onResetCustom();
      restartDemo(true);
    });

    dom.btnResetParams.addEventListener('click', () => {
      if (!appState.card) return;
      if (appState.card.onResetCustom) appState.card.onResetCustom();
      buildParamControls(appState.card);
      restartDemo(true);
    });

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme));
    });

    document.querySelectorAll('.layout-btn').forEach((btn) => {
      btn.addEventListener('click', () => setLayoutMode(btn.dataset.layout));
    });

    document.querySelectorAll('.ratio-btn').forEach((btn) => {
      btn.addEventListener('click', () => setAspectRatio(btn.dataset.ratio));
    });

    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        scene3d._userInteractTimer = 8.0;
        scene3d.setCameraPreset(btn.dataset.cam, false);
      });
    });

    dom.ctrlDirectorCam.addEventListener('change', () => {
      scene3d.directorCamera = dom.ctrlDirectorCam.checked;
      if (scene3d.directorCamera) scene3d._userInteractTimer = 0;
    });

    dom.ctrlAutoRotate.addEventListener('change', () => {
      scene3d.autoRotate = dom.ctrlAutoRotate.checked;
    });

    dom.ctrlShowInset.addEventListener('change', () => {
      appState.showInset = dom.ctrlShowInset.checked;
      renderHUD();
    });

    dom.ctrlSafeZone.addEventListener('change', () => {
      dom.safeZoneGuide.classList.toggle('hidden', !dom.ctrlSafeZone.checked);
    });

    dom.ctrlWatermark.addEventListener('input', () => {
      appState.watermark = dom.ctrlWatermark.value.trim();
      dom.cardWatermark.textContent = appState.watermark;
    });

    dom.btnCopyScript.addEventListener('click', () => {
      if (!appState.card) return;
      const c = appState.card;
      const hook = c.viralHook ? c.viralHook.headline.replace(/【|】/g, '') : c.title;
      const full = `【爆款标题】${hook}\n\n【30秒口播脚本】\n${c.voiceoverScript || c.takeaway}\n\n【科学彩蛋】\n${c.funFact || c.takeaway}\n\n${(c.viralTags || c.tags || []).join(' ')}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(full).then(() => {
          dom.btnCopyScript.textContent = '✅ 已复制！';
          setTimeout(() => { dom.btnCopyScript.textContent = '📋 一键复制'; }, 1800);
        }).catch(() => {});
      }
    });

    dom.btnExportPng.addEventListener('click', () => {
      const ratio = appState.aspect === 'free' ? '3:4' : appState.aspect;
      recorder.exportPNG(ratio, `${appState.card.id}-${ratio.replace(':', 'x')}.png`);
      dom.recStatusMsg.textContent = `✅ 已保存 ${ratio} 高清科普封面图 (PNG)。`;
    });

    dom.btnManualRecord.addEventListener('click', () => {
      if (recorder.recording) {
        recorder.stopRecording();
      } else {
        const ratio = appState.aspect === 'free' ? '3:4' : appState.aspect;
        const q = getRecQualityOpts();
        recorder.startRecording(ratio, {
          autoLoop: false,
          fps: q.fps,
          bitrate: q.bitrate,
          forceMediaRecorder: q.forceMediaRecorder,
          includeAudio: q.includeAudio,
          filenameBase: appState.card.id
        });
      }
    });

    dom.btnAutoRecord.addEventListener('click', () => {
      if (recorder.recording) return;
      const ratio = appState.aspect === 'free' ? '3:4' : appState.aspect;
      if (appState.aspect === 'free') setAspectRatio('3:4');
      const q = getRecQualityOpts();
      scene3d._userInteractTimer = 0;

      // Orchestrate ultra-silky finale:
      // 1. Full Evolution -> 2. 1.0s gentle S-curve orbit ease-in -> 3. 1.25s Glowing Cyan Blueprint Scan-Wipe
      // -> 4. Calm regal Blueprint orbit + Smooth 3D Exploded Layer Disassembly & Reassembly -> Auto Export!
      appState.autoFinale = {
        active: true,
        phase: 'evolving',
        timer: 0,
        preHoldSec: 1.0,
        wipeSec: 1.25,
        blueprintSec: 6.4,
        doExplode: dom.ctrlAutoExplode ? dom.ctrlAutoExplode.checked : true,
        explodeTriggered: false,
        collapseTriggered: false,
        targetOrbitSpeed: 0.28,
        origTheme: appState.theme,
        origDirectorCam: scene3d.directorCamera,
        origAutoRotate: scene3d.autoRotate,
        origAutoRotateSpeed: scene3d.autoRotateSpeed
      };

      restartDemo(true);
      setTimeout(() => {
        recorder.startRecording(ratio, {
          autoLoop: false,
          fps: q.fps,
          bitrate: q.bitrate,
          forceMediaRecorder: q.forceMediaRecorder,
          includeAudio: q.includeAudio,
          filenameBase: appState.card.id
        });
      }, 300);
    });

    window.addEventListener('keydown', (e) => {
      if (appState.view !== 'studio') return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        dom.btnPlay.click();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        dom.btnStep.click();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        dom.btnReplay.click();
      }
    });

    window.addEventListener('resize', () => {
      if (appState.view === 'studio') scene3d.resize();
    });

    // ============ Main Animation Loop ============
    let lastTime = performance.now();
    const STEPS_PER_SECOND = 18;

    function animate(now) {
      requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Backpressure wait if hardware encoder queue is catching up -> guarantees ZERO dropped frames!
      if (recorder.isEncoderBusy()) return;

      // Use deterministic fixed-timestep dt during WebCodecs recording -> 100% butter-smooth 60fps with ZERO stutter!
      const fixedDt = recorder.getFixedFrameDt();
      const dt = fixedDt !== null ? fixedDt : rawDt;

      if (appState.view === 'studio' && appState.card) {
        if (appState.playing && appState.step < appState.card.maxSteps) {
          appState.stepAccum += dt * STEPS_PER_SECOND * appState.speed;
          if (appState.stepAccum >= 1) {
            const adv = Math.floor(appState.stepAccum);
            appState.stepAccum -= adv;
            appState.step = Math.min(appState.card.maxSteps, appState.step + adv);
            scene3d.setChoreographyProgress(appState.step / Math.max(1, appState.card.maxSteps));
            appState.card.onStep(appState.step, makeCardContext());
            if (appState.step >= appState.card.maxSteps) {
              appState.playing = false;
              updatePlayBtn();
              if (!appState.climaxPlayed && PCGLab.Audio) {
                appState.climaxPlayed = true;
                PCGLab.Audio.playClimaxChord();
              }
            }
          }
        }
        if (typeof appState.card.onFrame === 'function') {
          appState.card.onFrame(dt, makeCardContext());
        }

        // Ultra-silky Auto-Record Finale:
        // preHold (smooth orbit ease-in) -> Glowing Cyan Scan-Wipe to Blueprint -> Calm Regal Orbit with ease-out -> Export!
        if (appState.autoFinale && appState.autoFinale.active && recorder.recording) {
          const fin = appState.autoFinale;
          if (fin.phase === 'evolving' && appState.step >= appState.card.maxSteps) {
            fin.phase = 'preHold';
            fin.timer = 0;
            // Begin smoothly accelerating into gentle orbit right away (no sudden camera snap!)
            scene3d.directorCamera = false;
            scene3d.autoRotate = true;
            scene3d.autoRotateSpeed = 0;
          } else if (fin.phase === 'preHold') {
            fin.timer += dt;
            const k = Math.min(1, fin.timer / fin.preHoldSec);
            const easeIn = k * k * (3 - 2 * k); // smooth S-curve acceleration
            scene3d.autoRotateSpeed = fin.targetOrbitSpeed * easeIn;

            if (fin.timer >= fin.preHoldSec) {
              fin.phase = 'blueprintOrbit';
              fin.timer = 0;
              // Snapshot current bright frame and trigger silky 1.25s glowing cyan scan-wipe!
              recorder.beginThemeWipe(fin.wipeSec);
              if (appState.theme !== 'blueprint') {
                setTheme('blueprint');
              }
              scene3d.directorCamera = false;
              scene3d.autoRotate = true;
              scene3d.autoRotateSpeed = fin.targetOrbitSpeed;
              appState.hud = Object.assign({}, appState.hud, {
                narration: `工程蓝图全景环绕展示 · 透视【${appState.card.title}】三维结构与算法细节`
              });
              renderHUD();
              if (PCGLab.Audio) PCGLab.Audio.playSnapChime();
              dom.recStatusMsg.textContent = '💠 蓝图激光扫屏过渡中，即将平稳环绕展示并自动导出 60fps MP4…';
            }
          } else if (fin.phase === 'blueprintOrbit') {
            fin.timer += dt;
            const totalOrbit = fin.wipeSec + fin.blueprintSec;
            const remain = totalOrbit - fin.timer;

            // Choreograph smooth 3D Exploded Layer Disassembly right after scan-wipe completes!
            if (fin.doExplode) {
              if (!fin.explodeTriggered && fin.timer >= fin.wipeSec + 0.35) {
                fin.explodeTriggered = true;
                scene3d.setExplodeTarget(1.0, false);
                appState.hud = Object.assign({}, appState.hud, {
                  narration: `💥 3D 垂直爆炸分层拆解 · 悬浮透视【${appState.card.title}】每一层空间结构`
                });
                renderHUD();
                if (PCGLab.Audio) PCGLab.Audio.playSnapChime();
              } else if (!fin.collapseTriggered && fin.timer >= fin.wipeSec + fin.blueprintSec - 2.2) {
                fin.collapseTriggered = true;
                scene3d.setExplodeTarget(0.0, false);
                appState.hud = Object.assign({}, appState.hud, {
                  narration: `工程蓝图合拢定型 · 完整【${appState.card.title}】3D 模型呈现`
                });
                renderHUD();
              }
            }

            // Gentle 1.2s ease-out deceleration to a soft cinematic rest at the end
            if (remain < 1.2) {
              const outK = Math.max(0, remain / 1.2);
              scene3d.autoRotateSpeed = fin.targetOrbitSpeed * (outK * outK * (3 - 2 * outK));
            } else {
              scene3d.autoRotateSpeed = fin.targetOrbitSpeed;
            }
            if (fin.timer >= totalOrbit) {
              fin.phase = 'done';
              fin.active = false;
              recorder.stopRecording();
            }
          }
        }

        scene3d.updateAndRender(dt);
        const isComplete = appState.step >= appState.card.maxSteps;
        recorder.tick(dt, isComplete);
      }
    }

    // Boot directly into the Editorial 3D Science Poster Studio!
    populateCardSelector();
    buildModuleFilters();
    renderGalleryGrid();
    syncSoundUI(true);

    const hash = window.location.hash || '';
    const hashMatch = hash.match(/alg=([a-z0-9-]+)/i);
    if (hash === '#gallery') {
      loadCard(PCGLab.cards[0] && PCGLab.cards[0].id);
      switchView('gallery');
    } else if (hashMatch) {
      switchView('studio');
      loadCard(hashMatch[1]);
    } else {
      switchView('studio');
      loadCard(PCGLab.cards[0] && PCGLab.cards[0].id);
    }
    requestAnimationFrame(animate);
  });
})(window);
