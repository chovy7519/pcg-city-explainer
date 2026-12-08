/* ==========================================================================
 * PCG Visual Lab — Miniature Tilt-Shift Photography & Selective Bloom 3D Engine
 * Combines:
 *  - Factory-Skill inspired 2-pass anti-bleed Tilt-Shift Miniature Lens + Warm Grade
 *  - Multi-pass custom WebGL Selective Bloom + ACES Filmic Tone Mapping
 *  - Procedural PMREM Studio Softbox HDRI Reflections
 *  - 4 curated themes: Studio Gallery, Golden Miniature, Engineering Blueprint, Obsidian Neon
 *  - Smooth spring-eased Exploded View state + Director Camera Choreography
 *  - Exact 1:1 native 1080P export resolution lock for StudioRecorder
 * ========================================================================== */
(function (global) {
  'use strict';
  const PCGLab = (global.PCGLab = global.PCGLab || {});

  const THEMES = {
    studio: {
      id: 'studio',
      name: '精装白模 · 移轴沙盘',
      isDark: false,
      bg: 0xede8df,        // warm gallery paper (avoids pure white ACES clip!)
      fog: 0xede8df,
      hemiSky: 0xf7f9fc,
      hemiGround: 0xb9aa96,
      hemiInt: 0.88,
      keyColor: 0xfff2dc,
      keyInt: 1.85,
      rimColor: 0x7cb3f5,
      rimInt: 0.62,
      fillColor: 0xfde0be,
      fillInt: 0.25,
      bloomThreshold: 0.98,
      bloomStrength: 0.14,
      vignette: 0.20,
      gradeSat: 1.20,
      gradeContrast: 1.07,
      gradeWarm: [1.018, 1.0, 0.972],
      gradeGrain: 0.014,
      dustColor: 0x94a3b8,
      dustOpacity: 0.06,
      exposure: 1.02,
      primary: 0xd93829,
      secondary: 0x1a56c4,
      accent: 0xd97706,
      plinth: 0x242830,
      water: 0x3b82f6
    },
    golden: {
      id: 'golden',
      name: '暖金微缩 · 落日沙盘',
      isDark: false,
      bg: 0xe8dfd2,
      fog: 0xe8dfd2,
      hemiSky: 0xfff1dc,
      hemiGround: 0xa89278,
      hemiInt: 0.86,
      keyColor: 0xffc985,
      keyInt: 2.05,
      rimColor: 0x60a5fa,
      rimInt: 0.72,
      fillColor: 0xfb923c,
      fillInt: 0.34,
      bloomThreshold: 0.88,
      bloomStrength: 0.34,
      vignette: 0.28,
      gradeSat: 1.28,
      gradeContrast: 1.11,
      gradeWarm: [1.032, 1.0, 0.955],
      gradeGrain: 0.017,
      dustColor: 0xf59e0b,
      dustOpacity: 0.22,
      exposure: 1.0,
      primary: 0xe04f2d,
      secondary: 0x1d4ed8,
      accent: 0xd97706,
      plinth: 0x2b2522,
      water: 0x3b82f6
    },
    blueprint: {
      id: 'blueprint',
      name: '工程蓝图 · 激光全息',
      isDark: true,
      bg: 0x081326,
      fog: 0x081326,
      hemiSky: 0x7dd3fc,
      hemiGround: 0x0a162b,
      hemiInt: 0.78,
      keyColor: 0xe0f2fe,
      keyInt: 1.44,
      rimColor: 0x38bdf8,
      rimInt: 1.05,
      fillColor: 0xf97316,
      fillInt: 0.52,
      bloomThreshold: 0.68,
      bloomStrength: 0.65,
      vignette: 0.30,
      gradeSat: 1.12,
      gradeContrast: 1.06,
      gradeWarm: [0.985, 1.0, 1.025],
      gradeGrain: 0.012,
      dustColor: 0x38bdf8,
      dustOpacity: 0.32,
      exposure: 1.08,
      primary: 0xf97316,
      secondary: 0x38bdf8,
      accent: 0x22d3ee,
      plinth: 0x071020,
      water: 0x0ea5e9
    },
    obsidian: {
      id: 'obsidian',
      name: '暗夜流光 · 赛博黑金',
      isDark: true,
      bg: 0x050812,
      fog: 0x050812,
      hemiSky: 0x3b82f6,
      hemiGround: 0x090d1a,
      hemiInt: 0.72,
      keyColor: 0xffd8a8,
      keyInt: 1.55,
      rimColor: 0x22d3ee,
      rimInt: 1.15,
      fillColor: 0xf43f5e,
      fillInt: 0.48,
      bloomThreshold: 0.68,
      bloomStrength: 0.70,
      vignette: 0.34,
      gradeSat: 1.15,
      gradeContrast: 1.08,
      gradeWarm: [1.0, 1.0, 1.0],
      gradeGrain: 0.012,
      dustColor: 0x7dd3fc,
      dustOpacity: 0.34,
      exposure: 1.12,
      primary: 0xff5a36,
      secondary: 0x38bdf8,
      accent: 0xfbbf24,
      plinth: 0x090e1c,
      water: 0x0284c7
    }
  };

  const QUAD_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  const BRIGHT_FRAG = `
    uniform sampler2D tDiffuse;
    uniform float uThreshold;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float knee = 0.24;
      float soft = clamp((luma - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
      float contrib = max(luma - uThreshold, 0.0) + soft * soft * knee * 0.5;
      vec3 bright = c * (contrib / max(luma, 0.0001));
      gl_FragColor = vec4(bright, 1.0);
    }
  `;

  const BLUR_FRAG = `
    uniform sampler2D tDiffuse;
    uniform vec2 uDirection;
    uniform vec2 uResolution;
    varying vec2 vUv;
    void main() {
      vec2 stepUv = uDirection / max(uResolution, vec2(1.0));
      vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
      sum += texture2D(tDiffuse, vUv + stepUv * 1.384615).rgb * 0.316216;
      sum += texture2D(tDiffuse, vUv - stepUv * 1.384615).rgb * 0.316216;
      sum += texture2D(tDiffuse, vUv + stepUv * 3.230769).rgb * 0.070270;
      sum += texture2D(tDiffuse, vUv - stepUv * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  // ACES Filmic Tone Mapping + Selective Bloom Composite (outputs display-ready sRGB into _rtTone)
  const TONE_FRAG = `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform float uBloomStrength;
    uniform float uExposure;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec3 sceneCol = texture2D(tScene, vUv).rgb;
      vec3 bloomCol = texture2D(tBloom, vUv).rgb;
      vec3 col = (sceneCol + bloomCol * uBloomStrength) * uExposure;
      col = acesFilm(col);
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // Separable Tilt-Shift Miniature Photography Blur (inspired by factory-skill/runtime/look.js!)
  // Anti-bleed weighting keeps sharp architecture inside the focus band razor-crisp!
  const TILT_H_FRAG = `
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uFocusY;
    uniform float uBand;
    uniform float uAmount;
    varying vec2 vUv;

    float coc(vec2 uv) {
      float d = abs(uv.y - uFocusY);
      float k = clamp((d - uBand) / max(0.06, 0.58 - uBand), 0.0, 1.0);
      return pow(k, 1.25) * uAmount;
    }

    void main() {
      float c = coc(vUv);
      if (c < 0.35) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec4 sum = vec4(0.0);
      float ws = 0.0;
      for (int i = -8; i <= 8; i++) {
        float x = float(i) / 8.0;
        vec2 uv = clamp(vUv + vec2(x * c / max(uRes.x, 1.0), 0.0), vec2(0.001), vec2(0.999));
        float w = exp(-x * x * 2.2) * clamp(coc(uv) / max(c, 0.001) * 1.5, 0.18, 1.0);
        sum += texture2D(tDiffuse, uv) * w;
        ws += w;
      }
      gl_FragColor = sum / max(ws, 0.0001);
    }
  `;

  // Pass 2: Vertical Tilt-Shift Blur + Miniature Photographic Warm Grade, Vignette & Fine Grain!
  const TILT_V_GRADE_FRAG = `
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uFocusY;
    uniform float uBand;
    uniform float uAmount;
    uniform float uSat;
    uniform float uContrast;
    uniform vec3 uWarm;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    float coc(vec2 uv) {
      float d = abs(uv.y - uFocusY);
      float k = clamp((d - uBand) / max(0.06, 0.58 - uBand), 0.0, 1.0);
      return pow(k, 1.25) * uAmount;
    }

    void main() {
      vec3 col;
      float c = coc(vUv);
      if (c < 0.35) {
        col = texture2D(tDiffuse, vUv).rgb;
      } else {
        vec3 sum = vec3(0.0);
        float ws = 0.0;
        for (int i = -8; i <= 8; i++) {
          float x = float(i) / 8.0;
          vec2 uv = clamp(vUv + vec2(0.0, x * c / max(uRes.y, 1.0)), vec2(0.001), vec2(0.999));
          float w = exp(-x * x * 2.2) * clamp(coc(uv) / max(c, 0.001) * 1.5, 0.18, 1.0);
          sum += texture2D(tDiffuse, uv).rgb * w;
          ws += w;
        }
        col = sum / max(ws, 0.0001);
      }

      // Photographic warm balance, saturation & contrast lift
      col *= uWarm;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;

      // Soft optical radial vignette
      vec2 q = (vUv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
      col *= 1.0 - uVignette * smoothstep(0.38, 1.12, length(q));

      // Ultra-fine photographic film grain
      col += (hash12(vUv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  class Scene3D {
    constructor(canvasEl) {
      if (!global.THREE) {
        throw new Error('Three.js bundle not loaded.');
      }
      this.canvas = canvasEl;
      this.theme = 'studio';
      this.autoRotate = true;
      this.autoRotateSpeed = 0.24;
      this.directorCamera = true;
      this.bloomMultiplier = 1.0;

      // Tilt-Shift Miniature Photography Lens settings (inspired by factory-skill!)
      this.tiltShiftEnabled = true;
      this.tiltShiftStrength = 1.0; // multiplier on base 13px blur at 1080p
      this.tiltFocusY = 0.47;       // focus band height (0=bottom, 1=top)
      this.tiltBand = 0.12;         // sharp center strip half-width

      // Smooth Exploded Urban Layers state (inspired by teardown & machine-skill!)
      this.explodeTarget = 0;
      this.explode = 0;
      this.onExplodeChange = null;

      this.onGroundClick = null;
      this._userInteracting = false;
      this._userInteractTimer = 0;
      this._elapsed = 0;
      this._pixelH = 720;

      this.renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        preserveDrawingBuffer: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.02;
      if (THREE.SRGBColorSpace) {
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      this._exportLock = null;
      this._usePostFx = true;

      this.scene = new THREE.Scene();

      // Slightly narrower architectural telephoto FOV (36°) amplifies the Tilt-Shift miniature diorama feel!
      this.camera = new THREE.PerspectiveCamera(36, 1, 0.2, 260);
      this.camera.position.set(23, 22, 24);

      this.controls = new THREE.OrbitControls(this.camera, canvasEl);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.065;
      this.controls.maxPolarAngle = Math.PI * 0.475;
      this.controls.minDistance = 8;
      this.controls.maxDistance = 80;
      this.controls.target.set(0, 0.6, 0);

      this.controls.addEventListener('start', () => {
        this._userInteracting = true;
        this._camAnim = null;
      });
      this.controls.addEventListener('end', () => {
        this._userInteracting = false;
        this._userInteractTimer = 4.0;
      });

      this._camAnim = null;
      this._choreography = null;
      this._choreoProgress = 0;

      this._buildStudioEnvMap();

      this.lightsGroup = new THREE.Group();
      this.scene.add(this.lightsGroup);
      this._buildLights();

      this._buildAtmosphericDust();

      this.stageGroup = new THREE.Group();
      this.scene.add(this.stageGroup);

      this._initPostPipeline();

      this._raycaster = new THREE.Raycaster();
      this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      this._pointerDown = null;
      this._bindPointer();

      this.setTheme('studio');
      this.resize();
    }

    _buildStudioEnvMap() {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x162033);

        const topBox = new THREE.Mesh(
          new THREE.PlaneGeometry(20, 20),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        );
        topBox.position.set(0, 12, 0);
        topBox.rotation.x = Math.PI / 2;
        envScene.add(topBox);

        const warmStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 8),
          new THREE.MeshBasicMaterial({ color: 0xffcb88, side: THREE.DoubleSide })
        );
        warmStrip.position.set(14, 5, 8);
        warmStrip.lookAt(0, 0, 0);
        envScene.add(warmStrip);

        const coolStrip = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 8),
          new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide })
        );
        coolStrip.position.set(-14, 5, -9);
        coolStrip.lookAt(0, 0, 0);
        envScene.add(coolStrip);

        const envRT = pmrem.fromScene(envScene, 0.04);
        this.scene.environment = envRT.texture;
        pmrem.dispose();
      } catch (err) {
        // fallback silently
      }
    }

    _buildLights() {
      this.hemiLight = new THREE.HemisphereLight(0xf7f9fc, 0xb9aa96, 0.88);
      this.hemiLight.position.set(0, 44, 0);
      this.lightsGroup.add(this.hemiLight);

      // Direct warm architectural sun from back-left (casts rich readable shadows like factory-skill!)
      this.keyLight = new THREE.DirectionalLight(0xfff2dc, 1.85);
      this.keyLight.position.set(19, 30, 14);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = 2048;
      this.keyLight.shadow.mapSize.height = 2048;
      this.keyLight.shadow.camera.near = 4;
      this.keyLight.shadow.camera.far = 96;
      const d = 24;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.00035;
      this.keyLight.shadow.normalBias = 0.025;
      this.lightsGroup.add(this.keyLight);

      this.rimLight = new THREE.DirectionalLight(0x7cb3f5, 0.62);
      this.rimLight.position.set(-22, 18, -18);
      this.lightsGroup.add(this.rimLight);

      this.fillLight = new THREE.DirectionalLight(0xfde0be, 0.25);
      this.fillLight.position.set(14, 9, -20);
      this.lightsGroup.add(this.fillLight);
    }

    _buildAtmosphericDust() {
      const count = 96;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 34;
        pos[i * 3 + 1] = 0.8 + Math.random() * 14;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 34;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.22,
        map: PCGLab.FX ? PCGLab.FX.getGlowTexture() : null,
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this._dustPoints = new THREE.Points(geo, mat);
      this._dustPoints.frustumCulled = false;
      this.scene.add(this._dustPoints);
    }

    _initPostPipeline() {
      try {
        const isWebGL2 = this.renderer.capabilities && this.renderer.capabilities.isWebGL2;
        const hdrOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.HalfFloatType || THREE.UnsignedByteType,
          depthBuffer: true,
          stencilBuffer: false
        };
        const ldrOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          depthBuffer: false,
          stencilBuffer: false
        };
        const sceneOpts = Object.assign({}, hdrOpts, isWebGL2 ? { samples: 4 } : {});

        this._rtScene = new THREE.WebGLRenderTarget(640, 480, sceneOpts);
        this._rtBright = new THREE.WebGLRenderTarget(320, 240, hdrOpts);
        this._rtBlurA = new THREE.WebGLRenderTarget(320, 240, hdrOpts);
        this._rtBlurB = new THREE.WebGLRenderTarget(320, 240, hdrOpts);
        this._rtTone = new THREE.WebGLRenderTarget(640, 480, ldrOpts);
        this._rtTiltH = new THREE.WebGLRenderTarget(640, 480, ldrOpts);

        this._quadScene = new THREE.Scene();
        this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quadGeo = new THREE.PlaneGeometry(2, 2);

        this._brightMat = new THREE.ShaderMaterial({
          vertexShader: QUAD_VERT,
          fragmentShader: BRIGHT_FRAG,
          uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.9 } },
          depthTest: false,
          depthWrite: false
        });

        this._blurMat = new THREE.ShaderMaterial({
          vertexShader: QUAD_VERT,
          fragmentShader: BLUR_FRAG,
          uniforms: {
            tDiffuse: { value: null },
            uDirection: { value: new THREE.Vector2(1, 0) },
            uResolution: { value: new THREE.Vector2(320, 240) }
          },
          depthTest: false,
          depthWrite: false
        });

        this._toneMat = new THREE.ShaderMaterial({
          vertexShader: QUAD_VERT,
          fragmentShader: TONE_FRAG,
          uniforms: {
            tScene: { value: null },
            tBloom: { value: null },
            uBloomStrength: { value: 0.2 },
            uExposure: { value: 1.02 }
          },
          depthTest: false,
          depthWrite: false
        });

        this._tiltHMat = new THREE.ShaderMaterial({
          vertexShader: QUAD_VERT,
          fragmentShader: TILT_H_FRAG,
          uniforms: {
            tDiffuse: { value: null },
            uRes: { value: new THREE.Vector2(640, 480) },
            uFocusY: { value: this.tiltFocusY },
            uBand: { value: this.tiltBand },
            uAmount: { value: 10.0 }
          },
          depthTest: false,
          depthWrite: false
        });

        this._tiltVGradeMat = new THREE.ShaderMaterial({
          vertexShader: QUAD_VERT,
          fragmentShader: TILT_V_GRADE_FRAG,
          uniforms: {
            tDiffuse: { value: null },
            uRes: { value: new THREE.Vector2(640, 480) },
            uFocusY: { value: this.tiltFocusY },
            uBand: { value: this.tiltBand },
            uAmount: { value: 10.0 },
            uSat: { value: 1.2 },
            uContrast: { value: 1.07 },
            uWarm: { value: new THREE.Vector3(1.018, 1.0, 0.972) },
            uVignette: { value: 0.2 },
            uGrain: { value: 0.014 },
            uTime: { value: 0 }
          },
          depthTest: false,
          depthWrite: false
        });

        this._quadMesh = new THREE.Mesh(quadGeo, this._toneMat);
        this._quadScene.add(this._quadMesh);
        this._usePostFx = true;
      } catch (err) {
        this._usePostFx = false;
      }
    }

    _syncTiltUniforms() {
      if (!this._usePostFx) return;
      const basePx = 14.0; // crisp miniature blur at 1080p
      const scaledAmount = this.tiltShiftEnabled
        ? basePx * this.tiltShiftStrength * (this._pixelH / 1080)
        : 0.0;
      for (const m of [this._tiltHMat, this._tiltVGradeMat]) {
        m.uniforms.uFocusY.value = this.tiltFocusY;
        m.uniforms.uBand.value = this.tiltBand;
        m.uniforms.uAmount.value = scaledAmount;
      }
    }

    _resizeTargets(pixelW, pixelH) {
      if (!this._usePostFx) return;
      const w = Math.max(64, Math.round(pixelW));
      const h = Math.max(64, Math.round(pixelH));
      const bw = Math.max(64, Math.round(w * 0.5));
      const bh = Math.max(64, Math.round(h * 0.5));
      this._pixelH = h;
      this._rtScene.setSize(w, h);
      this._rtBright.setSize(bw, bh);
      this._rtBlurA.setSize(bw, bh);
      this._rtBlurB.setSize(bw, bh);
      this._rtTone.setSize(w, h);
      this._rtTiltH.setSize(w, h);
      this._blurMat.uniforms.uResolution.value.set(bw, bh);
      this._tiltHMat.uniforms.uRes.value.set(w, h);
      this._tiltVGradeMat.uniforms.uRes.value.set(w, h);
      this._syncTiltUniforms();
    }

    setTiltShift(opts = {}) {
      if (opts.enabled != null) this.tiltShiftEnabled = !!opts.enabled;
      if (opts.strength != null) this.tiltShiftStrength = Math.max(0, Math.min(2.2, opts.strength));
      if (opts.focusY != null) this.tiltFocusY = Math.max(0.15, Math.min(0.85, opts.focusY));
      if (opts.band != null) this.tiltBand = Math.max(0.04, Math.min(0.35, opts.band));
      this._syncTiltUniforms();
    }

    setExplodeTarget(val, instant = false) {
      this.explodeTarget = Math.max(0, Math.min(1, val));
      if (instant) {
        this.explode = this.explodeTarget;
        if (typeof this.onExplodeChange === 'function') this.onExplodeChange(this.explode);
      }
    }

    isDarkTheme() {
      const cfg = THEMES[this.theme] || THEMES.studio;
      return !!cfg.isDark;
    }

    getThemeConfig() {
      return THEMES[this.theme] || THEMES.studio;
    }

    setTheme(theme) {
      const cfg = THEMES[theme] || THEMES.studio;
      this.theme = cfg.id;

      this.scene.background = new THREE.Color(cfg.bg);
      this.scene.fog = new THREE.Fog(cfg.fog, 54, 138);
      this.hemiLight.color.setHex(cfg.hemiSky);
      this.hemiLight.groundColor.setHex(cfg.hemiGround);
      this.hemiLight.intensity = cfg.hemiInt;
      this.keyLight.color.setHex(cfg.keyColor);
      this.keyLight.intensity = cfg.keyInt;
      this.rimLight.color.setHex(cfg.rimColor);
      this.rimLight.intensity = cfg.rimInt;
      this.fillLight.color.setHex(cfg.fillColor);
      this.fillLight.intensity = cfg.fillInt;
      this.renderer.toneMappingExposure = cfg.exposure;

      if (this._dustPoints) {
        this._dustPoints.material.color.setHex(cfg.dustColor);
        this._dustPoints.material.opacity = cfg.dustOpacity;
      }

      if (this._usePostFx) {
        this._brightMat.uniforms.uThreshold.value = cfg.bloomThreshold;
        this._toneMat.uniforms.uBloomStrength.value = cfg.bloomStrength * this.bloomMultiplier;
        this._toneMat.uniforms.uExposure.value = cfg.exposure;
        this._tiltVGradeMat.uniforms.uSat.value = cfg.gradeSat;
        this._tiltVGradeMat.uniforms.uContrast.value = cfg.gradeContrast;
        this._tiltVGradeMat.uniforms.uWarm.value.set(cfg.gradeWarm[0], cfg.gradeWarm[1], cfg.gradeWarm[2]);
        this._tiltVGradeMat.uniforms.uVignette.value = cfg.vignette;
        this._tiltVGradeMat.uniforms.uGrain.value = cfg.gradeGrain;
        this._syncTiltUniforms();
      }
    }

    setBloomMultiplier(mult) {
      this.bloomMultiplier = Math.max(0, Math.min(2.2, mult));
      const cfg = this.getThemeConfig();
      if (this._usePostFx) {
        this._toneMat.uniforms.uBloomStrength.value = cfg.bloomStrength * this.bloomMultiplier;
      }
    }

    setChoreography(shots) {
      this._choreography = Array.isArray(shots) && shots.length >= 2 ? shots : null;
      this._userInteractTimer = 0;
    }

    setChoreographyProgress(progress01) {
      this._choreoProgress = Math.max(0, Math.min(1, progress01));
    }

    setCameraPreset(preset, instant = false) {
      const presets = {
        hero: { pos: [23, 21.5, 24], target: [0, 0.8, 0] },
        top: { pos: [0.01, 37, 4.0], target: [0, 0, 0] },
        low: { pos: [17, 7.5, 19], target: [0, 2.0, 0] },
        iso: { pos: [-23, 20.5, 23], target: [0, 0.8, 0] }
      };
      const p = presets[preset] || presets.hero;
      if (instant) {
        this.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
        this.controls.target.set(p.target[0], p.target[1], p.target[2]);
        this.controls.update();
        this._camAnim = null;
        return;
      }
      this._camAnim = {
        startPos: this.camera.position.clone(),
        endPos: new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]),
        startTarget: this.controls.target.clone(),
        endTarget: new THREE.Vector3(p.target[0], p.target[1], p.target[2]),
        t: 0,
        duration: 0.72
      };
    }

    _bindPointer() {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this._pointerDown = { x: e.clientX, y: e.clientY, time: performance.now() };
      });
      this.canvas.addEventListener('pointerup', (e) => {
        if (!this._pointerDown || e.button !== 0) return;
        const dist = Math.hypot(e.clientX - this._pointerDown.x, e.clientY - this._pointerDown.y);
        const dt = performance.now() - this._pointerDown.time;
        this._pointerDown = null;
        if (dist < 6 && dt < 360 && typeof this.onGroundClick === 'function') {
          const rect = this.canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          this._raycaster.setFromCamera(ndc, this.camera);
          const hit = new THREE.Vector3();
          if (this._raycaster.ray.intersectPlane(this._groundPlane, hit)) {
            this.onGroundClick({ x: hit.x, z: hit.z, shiftKey: e.shiftKey });
          }
        }
      });
    }

    resize() {
      if (this._exportLock) return;
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const w = Math.max(200, Math.floor(parent.clientWidth));
      const h = Math.max(200, Math.floor(parent.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this._resizeTargets(w * dpr, h * dpr);
    }

    beginExportResolution(pixelW, pixelH) {
      this._exportLock = { pixelW, pixelH };
      const rw = Math.round(pixelW);
      const rh = Math.round(pixelH);
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(rw, rh, false);
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
      this._resizeTargets(rw, rh);
      this._renderFrame();
    }

    endExportResolution() {
      this._exportLock = null;
      this.resize();
    }

    clearStage() {
      const disposeObj = (obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m && m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      };
      this.stageGroup.traverse(disposeObj);
      while (this.stageGroup.children.length > 0) {
        this.stageGroup.remove(this.stageGroup.children[0]);
      }
    }

    _sampleChoreography(p) {
      const shots = this._choreography;
      if (!shots || shots.length < 2) return null;
      let a = shots[0];
      let b = shots[shots.length - 1];
      for (let i = 0; i < shots.length - 1; i++) {
        if (p >= shots[i].t && p <= shots[i + 1].t) {
          a = shots[i];
          b = shots[i + 1];
          break;
        }
      }
      const span = Math.max(0.0001, b.t - a.t);
      const raw = Math.max(0, Math.min(1, (p - a.t) / span));
      const k = raw * raw * (3 - 2 * raw);
      return {
        pos: new THREE.Vector3(
          a.pos[0] + (b.pos[0] - a.pos[0]) * k,
          a.pos[1] + (b.pos[1] - a.pos[1]) * k,
          a.pos[2] + (b.pos[2] - a.pos[2]) * k
        ),
        target: new THREE.Vector3(
          a.target[0] + (b.target[0] - a.target[0]) * k,
          a.target[1] + (b.target[1] - a.target[1]) * k,
          a.target[2] + (b.target[2] - a.target[2]) * k
        )
      };
    }

    _renderFrame() {
      if (!this._usePostFx) {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      const prevTone = this.renderer.toneMapping;
      this.renderer.toneMapping = THREE.NoToneMapping;

      // 1. Render 3D scene to HDR MSAA target
      this.renderer.setRenderTarget(this._rtScene);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);

      // 2. Selective Bloom (bright pass + 2x separable Gaussian blur)
      this._brightMat.uniforms.tDiffuse.value = this._rtScene.texture;
      this._quadMesh.material = this._brightMat;
      this.renderer.setRenderTarget(this._rtBright);
      this.renderer.render(this._quadScene, this._quadCam);

      this._quadMesh.material = this._blurMat;
      this._blurMat.uniforms.tDiffuse.value = this._rtBright.texture;
      this._blurMat.uniforms.uDirection.value.set(1.4, 0.0);
      this.renderer.setRenderTarget(this._rtBlurA);
      this.renderer.render(this._quadScene, this._quadCam);

      this._blurMat.uniforms.tDiffuse.value = this._rtBlurA.texture;
      this._blurMat.uniforms.uDirection.value.set(0.0, 1.4);
      this.renderer.setRenderTarget(this._rtBlurB);
      this.renderer.render(this._quadScene, this._quadCam);

      this._blurMat.uniforms.tDiffuse.value = this._rtBlurB.texture;
      this._blurMat.uniforms.uDirection.value.set(2.8, 0.0);
      this.renderer.setRenderTarget(this._rtBlurA);
      this.renderer.render(this._quadScene, this._quadCam);

      this._blurMat.uniforms.tDiffuse.value = this._rtBlurA.texture;
      this._blurMat.uniforms.uDirection.value.set(0.0, 2.8);
      this.renderer.setRenderTarget(this._rtBlurB);
      this.renderer.render(this._quadScene, this._quadCam);

      // 3. ACES Filmic Tone Mapping + Bloom -> _rtTone
      this._toneMat.uniforms.tScene.value = this._rtScene.texture;
      this._toneMat.uniforms.tBloom.value = this._rtBlurB.texture;
      this._quadMesh.material = this._toneMat;
      this.renderer.setRenderTarget(this._rtTone);
      this.renderer.render(this._quadScene, this._quadCam);

      // 4. Dual-Pass Anti-Bleed Tilt-Shift Miniature Lens + Photographic Warm Grade -> Screen!
      this._tiltHMat.uniforms.tDiffuse.value = this._rtTone.texture;
      this._quadMesh.material = this._tiltHMat;
      this.renderer.setRenderTarget(this._rtTiltH);
      this.renderer.render(this._quadScene, this._quadCam);

      this._tiltVGradeMat.uniforms.tDiffuse.value = this._rtTiltH.texture;
      this._tiltVGradeMat.uniforms.uTime.value = this._elapsed;
      this._quadMesh.material = this._tiltVGradeMat;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this._quadScene, this._quadCam);

      this.renderer.toneMapping = prevTone;
    }

    updateAndRender(dt) {
      this._elapsed += dt;

      // Smooth exponential follow for 3D Exploded Layers (velvety teardown glide!)
      if (Math.abs(this.explode - this.explodeTarget) > 0.0005) {
        const k = 1 - Math.exp(-dt * 4.5);
        this.explode += (this.explodeTarget - this.explode) * k;
        if (Math.abs(this.explode - this.explodeTarget) <= 0.001) {
          this.explode = this.explodeTarget;
        }
        if (typeof this.onExplodeChange === 'function') {
          this.onExplodeChange(this.explode);
        }
      }

      if (this._dustPoints) {
        this._dustPoints.rotation.y += dt * 0.032;
        this._dustPoints.position.y = Math.sin(this._elapsed * 0.5) * 0.35;
      }

      if (this._userInteractTimer > 0 && !this._userInteracting) {
        this._userInteractTimer = Math.max(0, this._userInteractTimer - dt);
      }

      // Gently lift camera target vertically when exploded so tall floating layers stay perfectly framed!
      const explodeLiftY = this.explode * 2.6;

      if (this._camAnim) {
        this._camAnim.t += dt / this._camAnim.duration;
        const k = Math.min(1, this._camAnim.t);
        const ease = 1 - Math.pow(1 - k, 3);
        this.camera.position.lerpVectors(this._camAnim.startPos, this._camAnim.endPos, ease);
        this.controls.target.lerpVectors(this._camAnim.startTarget, this._camAnim.endTarget, ease);
        if (k >= 1) this._camAnim = null;
      } else if (this.directorCamera && this._choreography && !this._userInteracting && this._userInteractTimer <= 0) {
        const goal = this._sampleChoreography(this._choreoProgress);
        if (goal) {
          const damp = 1 - Math.exp(-dt * 3.2);
          this.camera.position.lerp(
            new THREE.Vector3(goal.pos.x, goal.pos.y + explodeLiftY * 0.85, goal.pos.z),
            damp
          );
          this.controls.target.lerp(
            new THREE.Vector3(goal.target.x, goal.target.y + explodeLiftY, goal.target.z),
            damp
          );
        }
      } else if (this.autoRotate && !this._userInteracting) {
        const angle = dt * this.autoRotateSpeed;
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        this.camera.position.copy(this.controls.target).add(offset);
        // Smoothly track vertical center as layers explode/collapse
        const desiredY = 0.7 + explodeLiftY;
        this.controls.target.y += (desiredY - this.controls.target.y) * (1 - Math.exp(-dt * 4.0));
      }

      this.controls.update();
      this._renderFrame();
    }
  }

  PCGLab.THEMES = THEMES;
  PCGLab.Scene3D = Scene3D;
})(window);
