/* ============================================================================
   EL RINCÓN DE CARLOTA — Interactive 360° First-Person 3D Room (Three.js)
   Faithful architectural recreation of the real room in C/ Juan Rabadán, 28
   - Physically based materials + CC0 Poly Haven textures (floor, walnut,
     plaster, marble, linen, indoor env map) + real cropped garden painting
   - Brushed steel tubular bunk bed (litera) with rounded corners, integrated
     ladder, sage-green fitted sheets & folded beige throw
   - Two white casement windows with roller shutters, curtains & wrought iron
   - Dark walnut desk, warm lamp, octagonal mirror, wall TV & arched chair
   - Double bed with carved lattice headboard, nightstands, bench & painting
   - Black-framed frosted glass bathroom with black rain shower, backlit mirror
   - Carved wooden entrance door nº 8, light switches, split AC & ceiling fan
   - Smooth 1:1 touch/mouse look-around with inertia, pinch/wheel zoom,
     demand-driven rendering, DPR <= 1.5 on mobile, zero iOS Safari jitter
   ============================================================================ */
(function () {
  "use strict";

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function shortestAngleDiff(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // Soft baked radial contact shadow texture (grounds furniture realistically)
  function makeContactShadowTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    g.addColorStop(0, "rgba(22, 18, 14, 0.42)");
    g.addColorStop(0.55, "rgba(22, 18, 14, 0.20)");
    g.addColorStop(1, "rgba(22, 18, 14, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Subtle mirror reflection texture (reflecting warm room + framed painting)
  function makeMirrorTexture(paintingImg) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 256, 384);
    g.addColorStop(0, "#E4E0D8");
    g.addColorStop(0.45, "#CFCBC2");
    g.addColorStop(1, "#B8B2A7");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 384);

    // Subtle reflected painting in the center of the mirror (just like the real room)
    if (paintingImg) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = "#525846";
      ctx.fillRect(62, 108, 132, 168);
      ctx.fillStyle = "#C9A55A";
      ctx.fillRect(70, 116, 116, 152);
      ctx.drawImage(paintingImg, 76, 122, 104, 140);
      ctx.restore();
    }
    // Diagonal glass specular sheen
    const sheen = ctx.createLinearGradient(0, 0, 256, 256);
    sheen.addColorStop(0.0, "rgba(255,255,255,0.22)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0.03)");
    sheen.addColorStop(0.55, "rgba(255,255,255,0.14)");
    sheen.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 384);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  // Subtle TV screen graphic (calm scenic nature image matching real room)
  function makeTvScreenTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 288;
    const ctx = c.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, 180);
    sky.addColorStop(0, "#4B6CB7");
    sky.addColorStop(0.55, "#8E7DBE");
    sky.addColorStop(1, "#F4A261");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 180);
    // Distant mountains
    ctx.fillStyle = "#3B526B";
    ctx.beginPath();
    ctx.moveTo(0, 175); ctx.lineTo(95, 102); ctx.lineTo(205, 145);
    ctx.lineTo(315, 78); ctx.lineTo(430, 130); ctx.lineTo(512, 95);
    ctx.lineTo(512, 185); ctx.lineTo(0, 185); ctx.closePath(); ctx.fill();
    // Lake reflection
    const water = ctx.createLinearGradient(0, 175, 0, 288);
    water.addColorStop(0, "#7E8BB6");
    water.addColorStop(0.5, "#4E6889");
    water.addColorStop(1, "#2A3E59");
    ctx.fillStyle = water;
    ctx.fillRect(0, 175, 512, 113);
    // Pine trees silhouette
    ctx.fillStyle = "#213B34";
    for (let i = 0; i < 14; i++) {
      const tx = 20 + i * 38;
      const th = 26 + (i % 3) * 14;
      ctx.beginPath();
      ctx.moveTo(tx, 180 - th); ctx.lineTo(tx - 14, 182); ctx.lineTo(tx + 14, 182);
      ctx.closePath(); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  // Carved metal number "8" plaque texture for entrance door
  function makeDoorNumberTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 160;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 128, 160);
    ctx.fillStyle = "#191716";
    ctx.strokeStyle = "#3A342E";
    ctx.lineWidth = 4;
    ctx.font = "700 116px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("8", 64, 84);
    ctx.strokeText("8", 64, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function initRoomScene(canvas, opts) {
    if (!canvas || typeof THREE === "undefined") return null;
    opts = opts || {};

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (window.matchMedia && window.matchMedia("(max-width: 820px)").matches);

    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: false,
      powerPreference: isMobile ? "default" : "high-performance",
      preserveDrawingBuffer: !!opts.preserveDrawingBuffer
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.physicallyCorrectLights = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xEDE8DF);

    const defaultFov = isMobile ? 74 : 62;
    const camera = new THREE.PerspectiveCamera(defaultFov, 16 / 9, 0.08, 30);

    // Locked viewport sizing (ignore iOS Safari height-only toolbar resizes)
    let lockedW = 0;
    let lockedH = 0;
    let needsRender = true;
    function resize(forceW, forceH) {
      const parent = canvas.parentElement;
      const w = forceW || (parent ? parent.clientWidth : window.innerWidth);
      const h = forceH || (parent ? parent.clientHeight : window.innerHeight);
      if (w <= 0 || h <= 0) return;
      if (lockedW > 0 && Math.abs(w - lockedW) < 2 && !forceH && isMobile) return;
      lockedW = w;
      lockedH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      needsRender = true;
    }
    resize();

    // =========================================================================
    // TEXTURES & ENVIRONMENT MAP (CC0 Poly Haven + Real Cropped Painting)
    // =========================================================================
    const texBase = "./assets/tex/";
    const manager = new THREE.LoadingManager();
    const loader = new THREE.TextureLoader(manager);
    let ready = false;

    function loadTex(file, isColor, rx, ry) {
      const t = loader.load(texBase + file, function () { needsRender = true; });
      if (isColor) t.encoding = THREE.sRGBEncoding;
      if (rx && ry) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
      }
      t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 8);
      return t;
    }

    // Environment map via PMREM for realistic metallic & glass reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    loader.load(texBase + "env_room.jpg", function (envTex) {
      envTex.mapping = THREE.EquirectangularReflectionMapping;
      envTex.encoding = THREE.sRGBEncoding;
      const rt = pmrem.fromEquirectangular(envTex);
      scene.environment = rt.texture;
      envTex.dispose();
      pmrem.dispose();
      needsRender = true;
    });

    const floorDiff = loadTex("floor_diff.jpg", true, 3.2, 3.6);
    const floorNor = loadTex("floor_nor.jpg", false, 3.2, 3.6);
    const floorRough = loadTex("floor_rough.jpg", false, 3.2, 3.6);

    const walnutDiff = loadTex("walnut_diff.jpg", true, 1.4, 1.4);
    const walnutNor = loadTex("walnut_nor.jpg", false, 1.4, 1.4);
    const walnutRough = loadTex("walnut_rough.jpg", false, 1.4, 1.4);

    const plasterNor = loadTex("plaster_nor.jpg", false, 3.0, 2.0);
    const plasterRough = loadTex("plaster_rough.jpg", false, 3.0, 2.0);

    const marbleDiff = loadTex("marble_diff.jpg", true, 2.2, 2.0);
    const marbleNor = loadTex("marble_nor.jpg", false, 2.2, 2.0);
    const marbleRough = loadTex("marble_rough.jpg", false, 2.2, 2.0);

    const fabricNor = loadTex("fabric_nor.jpg", false, 4.0, 4.0);
    const fabricRough = loadTex("fabric_rough.jpg", false, 4.0, 4.0);

    const paintingTex = loadTex("painting.jpg", true);
    const contactShadowTex = makeContactShadowTexture();

    // =========================================================================
    // MATERIALS (Physically Based)
    // =========================================================================
    const matWall = new THREE.MeshStandardMaterial({
      color: 0xEAE5DC,
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: plasterRough,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.35
    });

    const matCeiling = new THREE.MeshStandardMaterial({
      color: 0xF7F5F1,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.25
    });

    const matFloor = new THREE.MeshStandardMaterial({
      map: floorDiff,
      normalMap: floorNor,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: floorRough,
      roughness: 0.58,
      metalness: 0.02,
      envMapIntensity: 0.55
    });

    const matWalnut = new THREE.MeshStandardMaterial({
      map: walnutDiff,
      normalMap: walnutNor,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: walnutRough,
      roughness: 0.42,
      metalness: 0.04,
      envMapIntensity: 0.65
    });

    const matWalnutDark = new THREE.MeshStandardMaterial({
      color: 0x5B4333,
      map: walnutDiff,
      normalMap: walnutNor,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: walnutRough,
      roughness: 0.38,
      metalness: 0.05,
      envMapIntensity: 0.7
    });

    // Brushed satin silver-grey steel for the real tubular bunk bed (litera)
    const matSteel = new THREE.MeshStandardMaterial({
      color: 0xB8BDC2,
      roughness: 0.30,
      metalness: 0.80,
      envMapIntensity: 1.05
    });

    const matSteelDark = new THREE.MeshStandardMaterial({
      color: 0x5E646B,
      roughness: 0.42,
      metalness: 0.70,
      envMapIntensity: 0.85
    });

    // Matte black aluminum (bathroom enclosure & rain shower)
    const matBlackMetal = new THREE.MeshStandardMaterial({
      color: 0x1A1B1D,
      roughness: 0.36,
      metalness: 0.62,
      envMapIntensity: 0.95
    });

    const matChrome = new THREE.MeshStandardMaterial({
      color: 0xE2E5E8,
      roughness: 0.14,
      metalness: 0.95,
      envMapIntensity: 1.25
    });

    const matBrass = new THREE.MeshStandardMaterial({
      color: 0xA88A52,
      roughness: 0.32,
      metalness: 0.82,
      envMapIntensity: 1.0
    });

    const matGoldFrame = new THREE.MeshStandardMaterial({
      color: 0xC8A455,
      roughness: 0.28,
      metalness: 0.76,
      envMapIntensity: 1.0
    });

    const matOliveFrame = new THREE.MeshStandardMaterial({
      color: 0x4E5443,
      roughness: 0.52,
      metalness: 0.12,
      envMapIntensity: 0.5
    });

    const matWhitePVC = new THREE.MeshStandardMaterial({
      color: 0xF5F4F0,
      roughness: 0.32,
      metalness: 0.04,
      envMapIntensity: 0.5
    });

    const matWhiteBedding = new THREE.MeshStandardMaterial({
      color: 0xEAE6DE,
      normalMap: fabricNor,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: fabricRough,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.25
    });

    const matGreyPillow = new THREE.MeshStandardMaterial({
      color: 0xD8DADF,
      normalMap: fabricNor,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: fabricRough,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.25
    });

    // Sage-green fitted sheet for the steel bunk bed (matching ref photo!)
    const matSageSheet = new THREE.MeshStandardMaterial({
      color: 0x9BB0A1,
      normalMap: fabricNor,
      normalScale: new THREE.Vector2(0.30, 0.30),
      roughnessMap: fabricRough,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.28
    });

    // Warm folded beige throw blanket for bunk bed
    const matBeigeThrow = new THREE.MeshStandardMaterial({
      color: 0xB89A74,
      normalMap: fabricNor,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: fabricRough,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.22
    });

    const matCurtain = new THREE.MeshStandardMaterial({
      color: 0xF8F6F2,
      normalMap: fabricNor,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3
    });

    const matMarble = new THREE.MeshStandardMaterial({
      map: marbleDiff,
      normalMap: marbleNor,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: marbleRough,
      roughness: 0.24,
      metalness: 0.02,
      envMapIntensity: 0.8
    });

    const matCeramic = new THREE.MeshStandardMaterial({
      color: 0xF8F8F6,
      roughness: 0.15,
      metalness: 0.04,
      envMapIntensity: 0.85
    });

    // Translucent frosted bathroom glass panels
    const matFrostedGlass = new THREE.MeshPhysicalMaterial({
      color: 0xE6EEF0,
      roughness: 0.36,
      metalness: 0.02,
      transparent: true,
      opacity: 0.62,
      reflectivity: 0.6,
      envMapIntensity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    // Clear shower screen glass
    const matClearGlass = new THREE.MeshPhysicalMaterial({
      color: 0xDFECEE,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      envMapIntensity: 1.2,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const matWindowGlass = new THREE.MeshPhysicalMaterial({
      color: 0xEAF3F7,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    // Helper to add a box quickly
    function addBox(parent, w, h, d, mat, x, y, z, cast, recv) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (cast) m.castShadow = true;
      if (recv !== false) m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function addContactShadow(parent, w, d, x, z, opacity) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: opacity == null ? 0.85 : opacity,
          depthWrite: false
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.004, z);
      parent.add(m);
      return m;
    }

    // =========================================================================
    // 1. ARCHITECTURAL ROOM SHELL
    // X: -2.25 (West) .. +2.25 (East) = 4.50 m
    // Z: -2.40 (North/Windows) .. +2.50 (South/Door) = 4.90 m
    // Y: 0.00 (Floor) .. 2.82 (Ceiling)
    // =========================================================================
    const W = 4.50, D = 4.90, H = 2.82;
    const X_W = -2.25, X_E = 2.25, Z_N = -2.40, Z_S = 2.50;

    // Floor
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matFloor);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0.05);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Ceiling
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matCeiling);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, H, 0.05);
    scene.add(ceilMesh);

    // Architectural ceiling perimeter soffit step along West wall (as in real photos)
    addBox(scene, 0.42, 0.14, D, matCeiling, X_W + 0.21, H - 0.07, 0.05, false, true);
    // Warm subtle LED cove strip tucked along the soffit step
    const matCove = new THREE.MeshBasicMaterial({ color: 0xFFF2D6 });
    addBox(scene, 0.02, 0.02, D - 0.3, matCove, X_W + 0.425, H - 0.11, 0.05, false, false);

    // West wall (Desk + Mirror + TV + Steel Bunk Bed)
    const westWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), matWall);
    westWall.rotation.y = Math.PI / 2;
    westWall.position.set(X_W, H / 2, 0.05);
    westWall.receiveShadow = true;
    scene.add(westWall);

    // East wall (Double Bed + Bathroom back wall)
    const eastWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), matWall);
    eastWall.rotation.y = -Math.PI / 2;
    eastWall.position.set(X_E, H / 2, 0.05);
    eastWall.receiveShadow = true;
    scene.add(eastWall);

    // South wall (Entrance Door + Split AC + Bathroom South Wall)
    const southWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matWall);
    southWall.rotation.y = Math.PI;
    southWall.position.set(0, H / 2, Z_S);
    southWall.receiveShadow = true;
    scene.add(southWall);

    // North wall (with TWO real recessed window openings!)
    // Window 1 (left):  x in [-1.42, -0.34] (w=1.08), y in [0.92, 2.26] (h=1.34)
    // Window 2 (right): x in [0.18, 1.24]   (w=1.06), y in [0.92, 2.26] (h=1.34)
    const northWallGroup = new THREE.Group();
    scene.add(northWallGroup);
    // Below windows
    addBox(northWallGroup, W, 0.92, 0.22, matWall, 0, 0.46, Z_N - 0.11, false, true);
    // Above windows
    addBox(northWallGroup, W, H - 2.26, 0.22, matWall, 0, 2.26 + (H - 2.26) / 2, Z_N - 0.11, false, true);
    // Left pier [-2.25 .. -1.42]
    addBox(northWallGroup, 0.83, 1.34, 0.22, matWall, -2.25 + 0.415, 1.59, Z_N - 0.11, false, true);
    // Center pier [-0.34 .. +0.18]
    addBox(northWallGroup, 0.52, 1.34, 0.22, matWall, -0.08, 1.59, Z_N - 0.11, false, true);
    // Right pier [+1.24 .. +2.25]
    addBox(northWallGroup, 1.01, 1.34, 0.22, matWall, 1.24 + 0.505, 1.59, Z_N - 0.11, false, true);

    // Light wood-look baseboards around room perimeter
    const matBaseboard = new THREE.MeshStandardMaterial({ color: 0xC8C0B4, roughness: 0.55, metalness: 0.02 });
    addBox(scene, 0.018, 0.09, D, matBaseboard, X_W + 0.009, 0.045, 0.05, false, true);
    addBox(scene, 0.018, 0.09, 2.7, matBaseboard, X_E - 0.009, 0.045, -1.05, false, true);
    addBox(scene, W, 0.09, 0.018, matBaseboard, 0, 0.045, Z_N + 0.009, false, true);
    addBox(scene, 2.9, 0.09, 0.018, matBaseboard, -0.80, 0.045, Z_S - 0.009, false, true);

    // Sunny Sevilla courtyard backdrop outside windows
    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 4.5),
      new THREE.MeshBasicMaterial({ color: 0xF7F1E3 })
    );
    skyBackdrop.position.set(0, 1.75, Z_N - 1.35);
    scene.add(skyBackdrop);
    // Warm sunlit ochre neighbor facade visible outside (authentic Sevilla!)
    const neighborWall = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xEDE2CC })
    );
    neighborWall.position.set(0, 1.15, Z_N - 1.25);
    scene.add(neighborWall);

    // =========================================================================
    // 2. TWO WHITE CASEMENT WINDOWS + SHUTTERS + WROUGHT-IRON GRILLES + CURTAINS
    // =========================================================================
    function buildWindow(cx, width, openRightLeaf) {
      const g = new THREE.Group();
      g.position.set(cx, 1.59, Z_N - 0.06);
      scene.add(g);

      const winH = 1.34;
      const frameT = 0.05;
      // Outer PVC frame
      addBox(g, width, frameT, 0.08, matWhitePVC, 0, winH / 2 - frameT / 2, 0, false, true);
      addBox(g, width, frameT, 0.08, matWhitePVC, 0, -winH / 2 + frameT / 2, 0, false, true);
      addBox(g, frameT, winH, 0.08, matWhitePVC, -width / 2 + frameT / 2, 0, 0, false, true);
      addBox(g, frameT, winH, 0.08, matWhitePVC, width / 2 - frameT / 2, 0, 0, false, true);

      // Roller shutter box (persiana) at top + partially lowered slats
      const shutterH = 0.42;
      addBox(g, width - 0.08, 0.14, 0.12, matWhitePVC, 0, winH / 2 - 0.06, 0.03, false, true);
      const matSlat = new THREE.MeshStandardMaterial({ color: 0xDCDAD4, roughness: 0.55 });
      for (let i = 0; i < 9; i++) {
        addBox(g, width - 0.10, 0.036, 0.015, matSlat, 0, winH / 2 - 0.15 - i * 0.042, -0.05, false, false);
      }

      // Left casement leaf (closed)
      const leafW = (width - frameT * 2) / 2;
      const leafH = winH - frameT * 2;
      const leftLeaf = new THREE.Group();
      leftLeaf.position.set(-leafW / 2, 0, 0.01);
      g.add(leftLeaf);
      addBox(leftLeaf, leafW, 0.042, 0.045, matWhitePVC, 0, leafH / 2 - 0.021, 0, false, true);
      addBox(leftLeaf, leafW, 0.042, 0.045, matWhitePVC, 0, -leafH / 2 + 0.021, 0, false, true);
      addBox(leftLeaf, 0.042, leafH, 0.045, matWhitePVC, -leafW / 2 + 0.021, 0, 0, false, true);
      addBox(leftLeaf, 0.042, leafH, 0.045, matWhitePVC, leafW / 2 - 0.021, 0, 0, false, true);
      const lg = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.08, leafH - 0.08), matWindowGlass);
      leftLeaf.add(lg);

      // Right casement leaf (pivots open inward like real photos!)
      const rightPivot = new THREE.Group();
      rightPivot.position.set(width / 2 - frameT, 0, 0.03);
      rightPivot.rotation.y = openRightLeaf ? -0.95 : -0.15;
      g.add(rightPivot);
      const rl = new THREE.Group();
      rl.position.set(-leafW / 2, 0, 0);
      rightPivot.add(rl);
      addBox(rl, leafW, 0.042, 0.045, matWhitePVC, 0, leafH / 2 - 0.021, 0, true, true);
      addBox(rl, leafW, 0.042, 0.045, matWhitePVC, 0, -leafH / 2 + 0.021, 0, true, true);
      addBox(rl, 0.042, leafH, 0.045, matWhitePVC, -leafW / 2 + 0.021, 0, 0, true, true);
      addBox(rl, 0.042, leafH, 0.045, matWhitePVC, leafW / 2 - 0.021, 0, 0, true, true);
      const rg = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.08, leafH - 0.08), matWindowGlass);
      rl.add(rg);
      // Window handle
      addBox(rl, 0.018, 0.09, 0.03, matChrome, -leafW / 2 + 0.02, 0, 0.03, false, false);

      // Black wrought-iron exterior grille with vertical bars & scrollwork
      const grilleZ = -0.16;
      addBox(g, width + 0.04, 0.022, 0.022, matBlackMetal, 0, -winH / 2 + 0.14, grilleZ, false, false);
      addBox(g, width + 0.04, 0.022, 0.022, matBlackMetal, 0, -winH / 2 + 0.48, grilleZ, false, false);
      const nBars = 7;
      for (let b = 0; b < nBars; b++) {
        const bx = -width / 2 + 0.08 + b * ((width - 0.16) / (nBars - 1));
        addBox(g, 0.015, winH, 0.015, matBlackMetal, bx, 0, grilleZ, false, false);
      }
      // Decorative wrought-iron S-scroll rings between lower rails
      for (let s = 0; s < 3; s++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 8, 18), matBlackMetal);
        ring.position.set(-0.28 + s * 0.28, -winH / 2 + 0.31, grilleZ);
        g.add(ring);
      }

      // Metal curtain rod with finials
      const rodY = winH / 2 + 0.11;
      const rodW = width + 0.34;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, rodW, 12), matBrass);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, rodY, 0.16);
      g.add(rod);
      // Finials
      [-rodW / 2, rodW / 2].forEach(function (fx) {
        const fin = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), matBrass);
        fin.position.set(fx, rodY, 0.16);
        g.add(fin);
      });

      // Draped multi-fold white curtains on left & right of window
      function buildCurtainPanel(px, panelW, panelH) {
        const segX = 14, segY = 8;
        const geo = new THREE.PlaneGeometry(panelW, panelH, segX, segY);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const fold = Math.sin((vx / panelW) * Math.PI * 5.0) * 0.036;
          const drape = (1 - (vy + panelH / 2) / panelH) * 0.018;
          pos.setZ(i, fold + drape);
        }
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, matCurtain);
        mesh.position.set(px, rodY - panelH / 2 - 0.03, 0.16);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
      }
      buildCurtainPanel(-width / 2 - 0.02, 0.34, 1.56);
      buildCurtainPanel(width / 2 + 0.04, 0.30, 1.56);
    }

    buildWindow(-0.88, 1.08, true);
    buildWindow(0.71, 1.06, true);

    // =========================================================================
    // 3. WEST WALL — DARK WALNUT DESK, WARM LAMP, CHAIR, OCTAGONAL MIRROR & TV
    // =========================================================================
    const deskGroup = new THREE.Group();
    deskGroup.position.set(X_W + 0.28, 0, -1.25);
    scene.add(deskGroup);

    // Desk top (1.16m along Z, 0.54m deep along X, y=0.75m)
    addBox(deskGroup, 0.54, 0.038, 1.16, matWalnutDark, 0, 0.75, 0, true, true);
    // Apron & central drawer front
    addBox(deskGroup, 0.46, 0.10, 1.04, matWalnutDark, -0.02, 0.68, 0, true, true);
    addBox(deskGroup, 0.015, 0.075, 0.42, matWalnut, 0.215, 0.68, 0, false, true);
    // Small brass drawer knob
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), matBrass);
    knob.position.set(0.23, 0.68, 0);
    deskGroup.add(knob);
    // 4 tapered dark wood legs
    [[-0.22, -0.52], [-0.22, 0.52], [0.22, -0.52], [0.22, 0.52]].forEach(function (p) {
      addBox(deskGroup, 0.045, 0.73, 0.045, matWalnutDark, p[0], 0.365, p[1], true, true);
    });
    addContactShadow(scene, 0.85, 1.40, X_W + 0.32, -1.25, 0.75);

    // Warm Table Lamp on desk (back-left toward window)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-0.12, 0.77, -0.36);
    deskGroup.add(lampGroup);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.09, 16), matWalnutDark);
    lampBase.position.y = 0.045;
    lampGroup.add(lampBase);
    const matLampShade = new THREE.MeshStandardMaterial({
      color: 0xFFF3D6,
      emissive: 0xFFBC68,
      emissiveIntensity: 1.45,
      roughness: 0.75
    });
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.074, 0.16, 18), matLampShade);
    lampShade.position.y = 0.165;
    lampGroup.add(lampShade);

    // Small black TV remote on desk
    addBox(deskGroup, 0.045, 0.014, 0.16, matBlackMetal, 0.06, 0.776, -0.05, false, false);

    // Dark Wood Chair with Curved Arched Slatted Back (tucked at natural angle)
    const chair = new THREE.Group();
    chair.position.set(X_W + 0.76, 0, -1.10);
    chair.rotation.y = -0.32;
    scene.add(chair);
    addBox(chair, 0.44, 0.036, 0.44, matWalnutDark, 0, 0.46, 0, true, true);
    [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].forEach(function (p) {
      addBox(chair, 0.036, 0.46, 0.036, matWalnutDark, p[0], 0.23, p[1], true, true);
    });
    // Backrest uprights + curved top rail + 3 vertical slats
    addBox(chair, 0.036, 0.46, 0.036, matWalnutDark, 0.19, 0.69, -0.19, true, true);
    addBox(chair, 0.036, 0.46, 0.036, matWalnutDark, 0.19, 0.69, 0.19, true, true);
    const chairArch = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 16, Math.PI), matWalnutDark);
    chairArch.rotation.y = Math.PI / 2;
    chairArch.position.set(0.19, 0.86, 0);
    chair.add(chairArch);
    [-0.09, 0, 0.09].forEach(function (sz) {
      addBox(chair, 0.018, 0.40, 0.032, matWalnutDark, 0.19, 0.68, sz, true, true);
    });
    addContactShadow(scene, 0.68, 0.68, X_W + 0.76, -1.10, 0.7);

    // Tall Octagonal / Chamfered-Top Dark-Wood Framed Mirror above Desk
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(X_W + 0.025, 1.56, -1.25);
    mirrorGroup.rotation.y = Math.PI / 2;
    scene.add(mirrorGroup);

    const mShape = new THREE.Shape();
    const mw = 0.27, mh = 0.46, ch = 0.10;
    mShape.moveTo(-mw, -mh);
    mShape.lineTo(mw, -mh);
    mShape.lineTo(mw, mh - ch);
    mShape.lineTo(mw - ch, mh);
    mShape.lineTo(-mw + ch, mh);
    mShape.lineTo(-mw, mh - ch);
    mShape.closePath();

    const frameGeo = new THREE.ExtrudeGeometry(mShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    const mirrorFrame = new THREE.Mesh(frameGeo, matWalnutDark);
    mirrorFrame.castShadow = true;
    mirrorGroup.add(mirrorFrame);

    const innerShape = new THREE.Shape();
    const imw = mw - 0.042, imh = mh - 0.042, ich = ch - 0.018;
    innerShape.moveTo(-imw, -imh);
    innerShape.lineTo(imw, -imh);
    innerShape.lineTo(imw, imh - ich);
    innerShape.lineTo(imw - ich, imh);
    innerShape.lineTo(-imw + ich, imh);
    innerShape.lineTo(-imw, imh - ich);
    innerShape.closePath();
    const glassGeo = new THREE.ShapeGeometry(innerShape);
    // Normalize UVs 0..1 on mirror glass
    const gPos = glassGeo.attributes.position;
    const gUv = glassGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      gUv.setXY(i, (gPos.getX(i) + imw) / (imw * 2), (gPos.getY(i) + imh) / (imh * 2));
    }
    const matMirrorGlass = new THREE.MeshStandardMaterial({
      map: makeMirrorTexture(null),
      roughness: 0.08,
      metalness: 0.55,
      envMapIntensity: 1.25
    });
    const mirrorGlass = new THREE.Mesh(glassGeo, matMirrorGlass);
    mirrorGlass.position.z = 0.044;
    mirrorGroup.add(mirrorGlass);

    // Update mirror texture with real painting reflection once painting loads
    const paintImg = new Image();
    paintImg.onload = function () {
      matMirrorGlass.map = makeMirrorTexture(paintImg);
      matMirrorGlass.needsUpdate = true;
      needsRender = true;
    };
    paintImg.src = texBase + "painting.jpg";

    // Wall-mounted Flat-Screen TV high in NW corner (tilted slightly toward beds)
    const tvGroup = new THREE.Group();
    tvGroup.position.set(X_W + 0.14, 2.24, -1.96);
    tvGroup.rotation.y = Math.PI / 2 - 0.36;
    tvGroup.rotation.x = 0.14;
    scene.add(tvGroup);
    // Articulated wall bracket arm
    addBox(tvGroup, 0.12, 0.10, 0.14, matBlackMetal, 0, 0, -0.08, false, false);
    // Slim TV chassis
    addBox(tvGroup, 0.74, 0.44, 0.028, matBlackMetal, 0, 0, 0, true, false);
    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.70, 0.40),
      new THREE.MeshBasicMaterial({ map: loadTex('../img/sevilla-alameda-780.webp', true) })
    );
    tvScreen.position.z = 0.016;
    tvGroup.add(tvScreen);

    // =========================================================================
    // 4. BRUSHED STEEL TUBULAR BUNK BED (LITERA) — West Wall behind the door
    // Faithful to ref photo: satin silver-grey round steel tubes (~4.2cm),
    // bent rounded top corners, integrated metal ladder at the foot end,
    // upper safety guard rail, sage-green fitted sheets & folded beige throw
    // =========================================================================
    const bunk = new THREE.Group();
    // Placed along West wall: x in [-2.21 .. -1.25], z in [0.18 .. 2.12]
    bunk.position.set(X_W + 0.50, 0, 1.15);
    scene.add(bunk);

    const bW = 0.94;   // bed width (X)
    const bL = 1.94;   // bed length (Z)
    const bH = 1.88;   // total post height (Y)
    const rTube = 0.021; // 4.2 cm diameter round steel tube
    const rBend = 0.12;  // clean rounded top bend radius

    function buildEndFrame(zPos, withLadder) {
      const ef = new THREE.Group();
      ef.position.set(0, 0, zPos);
      bunk.add(ef);

      // Left & right vertical steel posts (up to bend start)
      const postH = bH - rBend;
      [-bW / 2, bW / 2].forEach(function (px) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(rTube, rTube, postH, 16), matSteel);
        post.position.set(px, postH / 2, 0);
        post.castShadow = true;
        ef.add(post);
        // Dark rubber floor cap
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(rTube * 1.12, rTube * 1.15, 0.025, 14), matBlackMetal);
        foot.position.set(px, 0.0125, 0);
        ef.add(foot);
      });

      // Rounded 90° top corners (Torus arcs) + top horizontal tube
      const leftBend = new THREE.Mesh(new THREE.TorusGeometry(rBend, rTube, 12, 18, Math.PI / 2), matSteel);
      leftBend.position.set(-bW / 2 + rBend, postH, 0);
      leftBend.rotation.z = Math.PI / 2;
      ef.add(leftBend);

      const rightBend = new THREE.Mesh(new THREE.TorusGeometry(rBend, rTube, 12, 18, Math.PI / 2), matSteel);
      rightBend.position.set(bW / 2 - rBend, postH, 0);
      rightBend.rotation.z = 0;
      ef.add(rightBend);

      const topBarW = bW - rBend * 2;
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(rTube, rTube, topBarW, 14), matSteel);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(0, bH, 0);
      ef.add(topBar);

      // Horizontal structural crossbars (and integrated ladder rungs on the front/foot end)
      const rungYs = withLadder ? [0.32, 0.66, 0.98, 1.30, 1.56] : [0.32, 0.80, 1.38, 1.62];
      rungYs.forEach(function (ry, idx) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, bW, 12), matSteel);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, ry, 0);
        bar.castShadow = true;
        ef.add(bar);
        // Subtle dark grip sleeve on ladder steps
        if (withLadder && idx >= 1 && idx <= 3) {
          const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.36, 10), matSteelDark);
          grip.rotation.z = Math.PI / 2;
          grip.position.set(0.16, ry, 0);
          ef.add(grip);
        }
      });

      // Vertical ladder stile on the open side of the foot end
      if (withLadder) {
        const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.48, 12), matSteel);
        stile.position.set(-0.04, 0.86, 0);
        ef.add(stile);
      }
    }

    buildEndFrame(-bL / 2, true);   // North end (facing desk): integrated steel ladder
    buildEndFrame(bL / 2, false);   // South end (near door)

    // Longitudinal steel side rails for lower & upper bunks
    [0.32, 1.38].forEach(function (ry) {
      [-bW / 2, bW / 2].forEach(function (px) {
        addBox(bunk, 0.032, 0.056, bL, matSteel, px, ry, 0, true, true);
      });
    });

    // Upper bunk safety guard rail (room-facing side +X, leaving ladder entry gap at North end)
    const guardLen = bL - 0.44;
    const guardZ = 0.20;
    const guardTop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, guardLen, 12), matSteel);
    guardTop.rotation.x = Math.PI / 2;
    guardTop.position.set(bW / 2, 1.74, guardZ);
    bunk.add(guardTop);
    const guardMid = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, guardLen, 10), matSteel);
    guardMid.rotation.x = Math.PI / 2;
    guardMid.position.set(bW / 2, 1.58, guardZ);
    bunk.add(guardMid);
    [-0.50, 0.16, 0.82].forEach(function (gz) {
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 10), matSteel);
      bal.position.set(bW / 2, 1.56, gz);
      bunk.add(bal);
    });

    // Well-made mattresses with sage-green fitted sheets, plump pillows & folded beige throw
    function buildBunkMattress(baseY, withThrow) {
      // Softly bevelled mattress dressed in sage-green fitted sheet
      const mW = bW - 0.05, mH = 0.19, mL = bL - 0.06;
      addBox(bunk, mW, mH, mL, matSageSheet, 0, baseY + mH / 2, 0, true, true);
      // Rounded top edge bolster feel
      const topPad = new THREE.Mesh(new THREE.BoxGeometry(mW - 0.02, 0.025, mL - 0.02), matSageSheet);
      topPad.position.set(0, baseY + mH + 0.008, 0);
      bunk.add(topPad);
      // Plump pillow at South end
      const pil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), matWhiteBedding);
      pil.scale.set(1.35, 0.36, 0.85);
      pil.position.set(0, baseY + mH + 0.075, bL / 2 - 0.28);
      pil.castShadow = true;
      bunk.add(pil);
      // Folded warm beige throw blanket (matching ref photo!)
      if (withThrow) {
        addBox(bunk, mW - 0.08, 0.055, 0.42, matBeigeThrow, 0.02, baseY + mH + 0.036, -0.30, true, true);
      } else {
        // Neat folded light throw at foot of lower bunk
        addBox(bunk, mW - 0.06, 0.045, 0.48, matBeigeThrow, 0.01, baseY + mH + 0.03, -0.58, true, true);
      }
    }
    buildBunkMattress(0.35, false);
    buildBunkMattress(1.41, true);
    addContactShadow(scene, 1.28, 2.25, X_W + 0.50, 1.15, 0.88);

    // Triple white wall switch plate between bunk bed & desk (seen in ref photo & hab-1)
    const switchPlate = new THREE.Group();
    switchPlate.position.set(X_W + 0.008, 1.10, -0.22);
    scene.add(switchPlate);
    addBox(switchPlate, 0.014, 0.082, 0.22, matWhitePVC, 0, 0, 0, false, false);
    [-0.068, 0, 0.068].forEach(function (sz) {
      addBox(switchPlate, 0.018, 0.048, 0.048, matCeiling, 0.004, 0, sz, false, false);
    });
    // Small beige electrical/panel box above bunk bed (seen in ref photo)
    addBox(scene, 0.025, 0.22, 0.28, new THREE.MeshStandardMaterial({ color: 0xDFD8C8, roughness: 0.65 }), X_W + 0.012, 1.78, 1.05, false, true);

    // =========================================================================
    // 5. DOUBLE BED AREA — East Wall (Carved Lattice Headboard, Painting, Bench)
    // =========================================================================
    const bedGroup = new THREE.Group();
    bedGroup.position.set(X_E - 1.02, 0, -1.20);
    scene.add(bedGroup);

    // Dark walnut bed base
    addBox(bedGroup, 1.98, 0.24, 1.54, matWalnutDark, 0, 0.14, 0, true, true);
    // Mattress + draped crisp white duvet
    addBox(bedGroup, 1.94, 0.26, 1.52, matWhiteBedding, -0.01, 0.39, 0, true, true);
    // Subtle folded top duvet cuff
    addBox(bedGroup, 1.48, 0.05, 1.56, matWhiteBedding, -0.24, 0.525, 0, true, true);
    // Side drape skirts
    addBox(bedGroup, 1.50, 0.24, 0.03, matWhiteBedding, -0.23, 0.38, 0.77, true, true);
    addBox(bedGroup, 1.50, 0.24, 0.03, matWhiteBedding, -0.23, 0.38, -0.77, true, true);

    // Two plump light-grey/white pillows
    [-0.36, 0.36].forEach(function (pz) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 12), matGreyPillow);
      p.scale.set(0.75, 0.42, 1.32);
      p.position.set(0.68, 0.58, pz);
      p.rotation.z = 0.22;
      p.castShadow = true;
      bedGroup.add(p);
    });

    // Dark Walnut Headboard with Signature Carved Geometric Lattice Strip
    const hbX = 0.99;
    addBox(bedGroup, 0.05, 0.94, 1.62, matWalnutDark, hbX, 0.76, 0, true, true);
    // Chamfered top crown molding
    addBox(bedGroup, 0.065, 0.045, 1.66, matWalnutDark, hbX - 0.005, 1.24, 0, true, true);
    // Carved geometric diamond lattice strip along upper headboard (matches hab-3 & hab-4!)
    const latticeBg = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.11, 1.48), matWall);
    latticeBg.position.set(hbX - 0.024, 1.12, 0);
    bedGroup.add(latticeBg);
    for (let i = 0; i < 16; i++) {
      const lz = -0.68 + i * 0.091;
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.072, 0.072), matWalnutDark);
      d.position.set(hbX - 0.026, 1.12, lz);
      d.rotation.x = Math.PI / 4;
      bedGroup.add(d);
    }

    // Two matching dark walnut nightstands (North & South of bed)
    [-1.02, 1.02].forEach(function (nz) {
      addBox(bedGroup, 0.38, 0.48, 0.42, matWalnutDark, 0.80, 0.24, nz, true, true);
      addBox(bedGroup, 0.015, 0.14, 0.36, matWalnut, 0.605, 0.34, nz, false, true);
      addBox(bedGroup, 0.015, 0.14, 0.36, matWalnut, 0.605, 0.16, nz, false, true);
      const nk = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), matBrass);
      nk.position.set(0.59, 0.34, nz);
      bedGroup.add(nk);
    });

    // Dark Wood Slatted Luggage Bench at Foot of Double Bed
    const bench = new THREE.Group();
    bench.position.set(-1.32, 0, 0);
    bedGroup.add(bench);
    [[-0.16, -0.34], [0.16, -0.34], [-0.16, 0.34], [0.16, 0.34]].forEach(function (p) {
      addBox(bench, 0.036, 0.42, 0.036, matWalnutDark, p[0], 0.21, p[1], true, true);
    });
    for (let s = 0; s < 5; s++) {
      addBox(bench, 0.052, 0.022, 0.72, matWalnutDark, -0.16 + s * 0.08, 0.42, 0, true, true);
    }
    addContactShadow(scene, 2.35, 2.55, X_E - 1.02, -1.20, 0.85);
    addContactShadow(scene, 0.56, 0.90, X_E - 2.34, -1.20, 0.7);

    // Gold-and-Olive Framed Sevilla Garden Landscape Painting (Real Cropped Texture!)
    const paintGroup = new THREE.Group();
    paintGroup.position.set(X_E - 0.024, 1.82, -1.20);
    paintGroup.rotation.y = -Math.PI / 2;
    scene.add(paintGroup);
    // Outer olive-dark frame
    addBox(paintGroup, 0.78, 0.96, 0.032, matOliveFrame, 0, 0, 0, true, false);
    // Inner gilded gold fillet
    addBox(paintGroup, 0.68, 0.86, 0.038, matGoldFrame, 0, 0, 0.002, false, false);
    // Real cropped painting canvas
    const paintCanvas = new THREE.Mesh(
      new THREE.PlaneGeometry(0.61, 0.79),
      new THREE.MeshStandardMaterial({ map: paintingTex, roughness: 0.55, metalness: 0.02 })
    );
    paintCanvas.position.z = 0.023;
    paintGroup.add(paintCanvas);

    // =========================================================================
    // 6. BLACK-FRAMED FROSTED GLASS BATHROOM — South-East Corner
    // X: +0.62 .. +2.25 (1.63m wide), Z: +0.28 .. +2.50 (2.22m deep)
    // =========================================================================
    const bath = new THREE.Group();
    scene.add(bath);
    const BX0 = 0.62, BZ0 = 0.28;
    const BW = X_E - BX0; // 1.63
    const BD = Z_S - BZ0; // 2.22

    // Bathroom interior white marble tiled walls (East, South, and lower North interior)
    const bathEast = new THREE.Mesh(new THREE.PlaneGeometry(BD, H), matMarble);
    bathEast.rotation.y = -Math.PI / 2;
    bathEast.position.set(X_E - 0.01, H / 2, BZ0 + BD / 2);
    bathEast.receiveShadow = true;
    bath.add(bathEast);

    const bathSouth = new THREE.Mesh(new THREE.PlaneGeometry(BW, H), matMarble);
    bathSouth.rotation.y = Math.PI;
    bathSouth.position.set(BX0 + BW / 2, H / 2, Z_S - 0.01);
    bathSouth.receiveShadow = true;
    bath.add(bathSouth);

    // Subtle tile floor step inside bathroom
    const bathFloor = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD), matMarble);
    bathFloor.rotation.x = -Math.PI / 2;
    bathFloor.position.set(BX0 + BW / 2, 0.008, BZ0 + BD / 2);
    bathFloor.receiveShadow = true;
    bath.add(bathFloor);

    // Matte Black Aluminum Enclosure Frame — North Face (Z = BZ0, solid frosted glass)
    const frameThick = 0.055;
    // Top & bottom perimeter tracks
    addBox(bath, BW, frameThick, frameThick, matBlackMetal, BX0 + BW / 2, H - frameThick / 2, BZ0, false, false);
    addBox(bath, BW, 0.04, frameThick, matBlackMetal, BX0 + BW / 2, 0.02, BZ0, false, false);
    // Vertical mullions on North face (3 panels)
    for (let i = 0; i <= 2; i++) {
      const mx = BX0 + i * (BW / 2);
      addBox(bath, frameThick, H, frameThick, matBlackMetal, mx, H / 2, BZ0, true, false);
    }
    const northGlass = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.06, H - 0.08), matFrostedGlass);
    northGlass.position.set(BX0 + BW / 2, H / 2, BZ0);
    bath.add(northGlass);

    // Matte Black Aluminum Enclosure Frame — West Face (X = BX0, facing room!)
    // 3 bays: North fixed frosted panel (0.28..0.98), Center OPEN sliding doorway (0.98..1.72), South fixed frosted panel (1.72..2.50)
    addBox(bath, frameThick, frameThick, BD, matBlackMetal, BX0, H - frameThick / 2, BZ0 + BD / 2, false, false);
    addBox(bath, frameThick, 0.032, BD, matBlackMetal, BX0, 0.016, BZ0 + BD / 2, false, false);
    [BZ0, 0.98, 1.74, Z_S - 0.02].forEach(function (mz) {
      addBox(bath, frameThick, H, frameThick, matBlackMetal, BX0, H / 2, mz, true, false);
    });
    // North frosted panel
    const westGlass1 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, H - 0.08), matFrostedGlass);
    westGlass1.rotation.y = -Math.PI / 2;
    westGlass1.position.set(BX0, H / 2, 0.63);
    bath.add(westGlass1);
    // South frosted panel + slid-open sliding door leaf overlapped cleanly behind it
    const westGlass3 = new THREE.Mesh(new THREE.PlaneGeometry(0.74, H - 0.08), matFrostedGlass);
    westGlass3.rotation.y = -Math.PI / 2;
    westGlass3.position.set(BX0, H / 2, 2.12);
    bath.add(westGlass3);
    // Vertical black door pull handle on open edge
    addBox(bath, 0.018, 0.34, 0.022, matBlackMetal, BX0 - 0.025, 1.12, 1.76, false, false);

    // Matte Black Rain Shower Set on East Bathroom Wall (X = X_E - 0.04, Z = 1.26)
    const shower = new THREE.Group();
    shower.position.set(X_E - 0.03, 0, 1.24);
    bath.add(shower);
    // Thermostatic mixer valve bar
    addBox(shower, 0.06, 0.055, 0.24, matBlackMetal, -0.03, 1.08, 0, false, false);
    // Tall vertical black riser pipe
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.16, 12), matBlackMetal);
    riser.position.set(-0.04, 1.66, 0);
    shower.add(riser);
    // Overhead horizontal shower arm
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 12), matBlackMetal);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-0.22, 2.22, 0);
    shower.add(arm);
    // Large round overhead matte-black rain showerhead!
    const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.016, 24), matBlackMetal);
    rainHead.position.set(-0.38, 2.19, 0);
    rainHead.castShadow = true;
    shower.add(rainHead);
    // Handheld shower wand on bracket
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.20, 10), matBlackMetal);
    wand.position.set(-0.08, 1.56, 0.12);
    wand.rotation.z = 0.28;
    shower.add(wand);
    const wandHead = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.018, 14), matBlackMetal);
    wandHead.position.set(-0.11, 1.66, 0.12);
    wandHead.rotation.z = 0.45;
    shower.add(wandHead);
    // Wall bracket & flexible black shower hose from mixer to handheld wand
    addBox(shower, 0.08, 0.025, 0.025, matBlackMetal, -0.04, 1.54, 0.12, false, false);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 1.06, 0.06),
      new THREE.Vector3(-0.06, 0.84, 0.10),
      new THREE.Vector3(-0.08, 1.02, 0.15),
      new THREE.Vector3(-0.07, 1.46, 0.12)
    ]);
    const hoseMesh = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 20, 0.007, 8, false), matBlackMetal);
    shower.add(hoseMesh);

    // Clear Glass Shower Partition Screen separating vanity & shower
    const showerScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 2.05), matClearGlass);
    showerScreen.position.set(X_E - 0.44, 1.04, 0.84);
    bath.add(showerScreen);
    addBox(bath, 0.84, 0.025, 0.025, matBlackMetal, X_E - 0.44, 2.06, 0.84, false, false);

    // Floating Dark-Wood Vanity + White Ceramic Basin + Backlit LED Mirror (North Interior Wall)
    const vanity = new THREE.Group();
    vanity.position.set(1.18, 0, BZ0 + 0.24);
    bath.add(vanity);
    addBox(vanity, 0.64, 0.36, 0.40, matWalnutDark, 0, 0.72, 0, true, true);
    // White ceramic countertop basin
    addBox(vanity, 0.66, 0.05, 0.42, matCeramic, 0, 0.92, 0, false, true);
    // Matte black basin mixer tap
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 10), matBlackMetal);
    tap.position.set(0, 1.02, -0.14);
    vanity.add(tap);
    // Warm Backlit LED Rectangular Mirror above vanity (matching hab-4!)
    const ledHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.86),
      new THREE.MeshBasicMaterial({ color: 0xFFF2D8 })
    );
    ledHalo.position.set(0, 1.56, -0.19);
    vanity.add(ledHalo);
    const bathMirror = new THREE.Mesh(
      new THREE.PlaneGeometry(0.60, 0.80),
      new THREE.MeshStandardMaterial({ color: 0xDCE3E8, roughness: 0.08, metalness: 0.75, envMapIntensity: 1.2 })
    );
    bathMirror.position.set(0, 1.56, -0.18);
    vanity.add(bathMirror);

    // White Wall-Hung Ceramic Toilet (South Bathroom Wall, Z = Z_S - 0.28)
    const toilet = new THREE.Group();
    toilet.position.set(1.38, 0, Z_S - 0.26);
    bath.add(toilet);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 18), matCeramic);
    bowl.scale.set(1.0, 1.0, 1.28);
    bowl.position.set(0, 0.32, 0);
    bowl.castShadow = true;
    toilet.add(bowl);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.032, 18), matCeramic);
    seat.scale.set(1.0, 1.0, 1.28);
    seat.position.set(0, 0.495, 0);
    toilet.add(seat);
    // Dual-flush chrome plate on South wall
    addBox(toilet, 0.20, 0.13, 0.014, matChrome, 0, 1.06, 0.24, false, false);

    // =========================================================================
    // 7. SOUTH WALL — CARVED DARK WOOD ENTRANCE DOOR Nº 8 + SPLIT AC + SWITCHES
    // =========================================================================
    const doorGroup = new THREE.Group();
    doorGroup.position.set(-0.34, 0, Z_S - 0.02);
    scene.add(doorGroup);
    // Door casing frame
    addBox(doorGroup, 0.98, 2.12, 0.06, matWalnutDark, 0, 1.06, 0, false, true);
    // Door leaf
    addBox(doorGroup, 0.86, 2.04, 0.045, matWalnut, 0, 1.02, -0.015, true, true);
    // 8 raised rectangular carved panels (4 rows x 2 cols, matching hab-1!)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        const px = c === 0 ? -0.19 : 0.19;
        const py = 0.34 + r * 0.44;
        addBox(doorGroup, 0.30, 0.34, 0.025, matWalnutDark, px, py, -0.038, false, true);
        addBox(doorGroup, 0.24, 0.28, 0.028, matWalnut, px, py, -0.044, false, true);
      }
    }
    // Matte black lever handle & lock escutcheon
    addBox(doorGroup, 0.045, 0.16, 0.018, matBlackMetal, 0.35, 0.98, -0.042, false, false);
    addBox(doorGroup, 0.12, 0.02, 0.02, matBlackMetal, 0.30, 1.01, -0.075, false, false);
    // Metal number "8" on upper door leaf
    const num8 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.14),
      new THREE.MeshBasicMaterial({ map: makeDoorNumberTexture(), transparent: true })
    );
    num8.rotation.y = Math.PI;
    num8.position.set(0, 1.68, -0.058);
    doorGroup.add(num8);

    // Light switches & keycard slot right beside entrance door
    addBox(scene, 0.08, 0.16, 0.016, matWhitePVC, 0.28, 1.15, Z_S - 0.008, false, false);
    addBox(scene, 0.05, 0.06, 0.022, matBlackMetal, 0.28, 1.29, Z_S - 0.011, false, false);

    // White Split Air-Conditioning Unit high above entrance door (matching hab-3!)
    const ac = new THREE.Group();
    ac.position.set(-0.28, 2.42, Z_S - 0.11);
    scene.add(ac);
    addBox(ac, 0.84, 0.25, 0.20, matWhitePVC, 0, 0, 0, true, true);
    // Dark air-outlet louver slot
    addBox(ac, 0.76, 0.04, 0.02, matBlackMetal, 0, -0.07, -0.095, false, false);
    // Subtle green power LED
    const acLed = new THREE.Mesh(new THREE.CircleGeometry(0.006, 8), new THREE.MeshBasicMaterial({ color: 0x4ADE80 }));
    acLed.rotation.y = Math.PI;
    acLed.position.set(-0.34, -0.02, -0.102);
    ac.add(acLed);

    // =========================================================================
    // 8. MODERN WHITE CEILING FAN WITH INTEGRATED LED LIGHT (matching hab-2!)
    // =========================================================================
    const fanGroup = new THREE.Group();
    fanGroup.position.set(-0.18, H - 0.02, -0.58);
    scene.add(fanGroup);
    // Canopy + downrod + motor housing
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.06, 16), matWhitePVC);
    canopy.position.y = -0.03;
    fanGroup.add(canopy);
    const downrod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 12), matWhitePVC);
    downrod.position.y = -0.14;
    fanGroup.add(downrod);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20), matWhitePVC);
    motor.position.y = -0.25;
    fanGroup.add(motor);
    // Glowing round central LED diffuser
    const fanLightMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.085, 0.03, 20),
      new THREE.MeshBasicMaterial({ color: 0xFFFBF0 })
    );
    fanLightMesh.position.y = -0.295;
    fanGroup.add(fanLightMesh);
    // 3 sleek white aerodynamic blades
    const fanBlades = new THREE.Group();
    fanBlades.position.y = -0.25;
    fanGroup.add(fanBlades);
    for (let b = 0; b < 3; b++) {
      const holder = new THREE.Group();
      holder.rotation.y = (b * Math.PI * 2) / 3 + 0.4;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.012, 0.11), matWhitePVC);
      blade.position.set(0.34, 0, 0);
      blade.rotation.x = 0.10;
      holder.add(blade);
      fanBlades.add(holder);
    }

    // =========================================================================
    // 9. PHYSICALLY BASED ARCHITECTURAL LIGHTING
    // =========================================================================
    // Soft ambient hemisphere bounce (cool Andalusian sky above, warm wood floor below)
    const hemi = new THREE.HemisphereLight(0xEEF2F7, 0xB8A386, 0.88);
    scene.add(hemi);

    // Primary window daylight (streaming through North windows, casting soft shadows)
    const sunKey = new THREE.DirectionalLight(0xFFF0D4, 1.65);
    sunKey.position.set(-0.3, 3.1, -4.2);
    sunKey.target.position.set(0.2, 0.5, 0.6);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.width = isMobile ? 1024 : 2048;
    sunKey.shadow.mapSize.height = isMobile ? 1024 : 2048;
    sunKey.shadow.camera.near = 0.5;
    sunKey.shadow.camera.far = 12;
    sunKey.shadow.camera.left = -3.2;
    sunKey.shadow.camera.right = 3.2;
    sunKey.shadow.camera.top = 3.0;
    sunKey.shadow.camera.bottom = -2.0;
    sunKey.shadow.bias = -0.0005;
    scene.add(sunKey);
    scene.add(sunKey.target);

    // Central ceiling fan light (soft warm-white room fill)
    const ceilLight = new THREE.PointLight(0xFFF4E0, 4.1, 9.0, 1.8);
    ceilLight.position.set(-0.18, 2.38, -0.58);
    scene.add(ceilLight);

    // Warm desk table lamp accent light
    const deskLampLight = new THREE.PointLight(0xFFB357, 3.2, 3.8, 1.9);
    deskLampLight.position.set(X_W + 0.20, 1.02, -1.61);
    scene.add(deskLampLight);

    // Bathroom crisp architectural lighting (illuminates marble tiles & black shower)
    const bathLight = new THREE.PointLight(0xFFF9EE, 3.8, 4.8, 1.8);
    bathLight.position.set(1.42, 2.45, 1.32);
    scene.add(bathLight);

    // Subtle warm fill near bunk bed & entrance door so dark walnut panels read clearly
    const southFill = new THREE.PointLight(0xFFEAD0, 2.0, 5.0, 1.9);
    southFill.position.set(-0.65, 2.25, 1.55);
    scene.add(southFill);

    // =========================================================================
    // 10. HOTSPOTS (3D -> 2D Screen Projection)
    // =========================================================================
    const HOTSPOTS = [
      {
        id: "escritorio",
        label: "Escritorio y TV",
        desc: "Escritorio de madera oscura con lámpara cálida, espejo octogonal y TV de pared.",
        pos: new THREE.Vector3(X_W + 0.36, 1.26, -1.25),
        targetYaw: 0.92,
        targetPitch: -0.04,
        view: "center"
      },
      {
        id: "litera",
        label: "Litera",
        desc: "Litera de acero cepillado con escalera integrada, barandilla superior y dos camas completas.",
        pos: new THREE.Vector3(X_W + 0.72, 1.32, 1.02),
        targetYaw: 2.32,
        targetPitch: -0.06,
        view: "center"
      },
      {
        id: "cama",
        label: "Cama de matrimonio",
        desc: "Cama doble con cabecero de madera calada, mesitas, banqueta y cuadro de Sevilla.",
        pos: new THREE.Vector3(X_E - 0.85, 1.15, -1.20),
        targetYaw: -1.04,
        targetPitch: -0.08,
        view: "center"
      },
      {
        id: "bano",
        label: "Baño · Ducha de lluvia",
        desc: "Cerramiento negro con vidrio traslúcido, ducha de lluvia negra y espejo retroiluminado.",
        pos: new THREE.Vector3(1.10, 1.36, 1.30),
        targetYaw: -1.62,
        targetPitch: -0.06,
        view: "bathroom"
      },
      {
        id: "aire",
        label: "Aire acondicionado",
        desc: "Climatización split instalada sobre la puerta de madera tallada nº 8.",
        pos: new THREE.Vector3(-0.28, 2.35, Z_S - 0.16),
        targetYaw: Math.PI - 0.04,
        targetPitch: 0.28,
        view: "center"
      }
    ];

    const projVec = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const toPoint = new THREE.Vector3();
    function projectHotspots() {
      if (typeof opts.onHotspots !== "function" || lockedW <= 0 || lockedH <= 0) return;
      camera.getWorldDirection(camDir);
      const out = [];
      for (let i = 0; i < HOTSPOTS.length; i++) {
        const hs = HOTSPOTS[i];
        toPoint.subVectors(hs.pos, camera.position).normalize();
        const inFront = camDir.dot(toPoint) > 0.42;
        projVec.copy(hs.pos).project(camera);
        const sx = (projVec.x * 0.5 + 0.5) * lockedW;
        const sy = (-projVec.y * 0.5 + 0.5) * lockedH;
        const onScreen = inFront && projVec.z < 1 && sx > 28 && sx < lockedW - 28 && sy > 58 && sy < lockedH - 58;
        out.push({ id: hs.id, label: hs.label, desc: hs.desc, x: sx, y: sy, visible: onScreen });
      }
      opts.onHotspots(out);
    }

    // =========================================================================
    // 11. FIRST-PERSON 360° LOOK-AROUND CONTROLS (1:1 Drag + Inertia + Pinch)
    // =========================================================================
    const VIEWS = {
      center:   { pos: new THREE.Vector3(-0.22, 1.58, -0.05), yaw: 0.12,  pitch: -0.05 },
      bathroom: { pos: new THREE.Vector3(0.14,  1.56,  1.22), yaw: -1.58, pitch: -0.06 }
    };

    let currentView = "center";
    const camPos = VIEWS.center.pos.clone();
    const targetPos = VIEWS.center.pos.clone();
    let yaw = VIEWS.center.yaw;
    let pitch = VIEWS.center.pitch;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let velYaw = 0;
    let velPitch = 0;
    let currentFov = defaultFov;
    let targetFov = defaultFov;
    let autoGliding = false;

    const MIN_PITCH = -0.74; // -42 deg
    const MAX_PITCH = 0.84;  // +48 deg
    const MIN_FOV = isMobile ? 54 : 46;
    const MAX_FOV = isMobile ? 84 : 74;

    let active = false;
    let inViewport = true;
    let rafId = 0;
    let hasInteracted = false;

    // Pointer / touch tracking (supports single-finger drag + two-finger pinch zoom)
    const activePointers = new Map();
    let isDragging = false;
    let lastX = 0, lastY = 0;
    let lastPinchDist = 0;

    function notifyFirstDrag() {
      if (!hasInteracted) {
        hasInteracted = true;
        if (typeof opts.onFirstDrag === "function") opts.onFirstDrag();
      }
    }

    function onPointerDown(e) {
      if (!active) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

      autoGliding = false;
      velYaw = 0;
      velPitch = 0;

      if (activePointers.size === 1) {
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.classList.add("is-dragging");
      } else if (activePointers.size === 2) {
        isDragging = false;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
      kickLoop();
    }

    function onPointerMove(e) {
      if (!active || !activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist > 0) {
          const delta = (lastPinchDist - dist) * 0.08;
          targetFov = clamp(targetFov + delta, MIN_FOV, MAX_FOV);
          needsRender = true;
        }
        lastPinchDist = dist;
        notifyFirstDrag();
        kickLoop();
        return;
      }

      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (Math.abs(dx) + Math.abs(dy) > 1.5) notifyFirstDrag();

      // Natural 1:1 drag-to-look sensitivity scaled to current FOV
      const sens = (currentFov / 62) * (isMobile ? 0.0048 : 0.0036);
      const dYaw = dx * sens;
      const dPitch = dy * sens;

      yaw += dYaw;
      pitch = clamp(pitch + dPitch, MIN_PITCH, MAX_PITCH);
      targetYaw = yaw;
      targetPitch = pitch;

      // Capture release velocity for smooth momentum inertia
      velYaw = lerp(velYaw, dYaw, 0.55);
      velPitch = lerp(velPitch, dPitch, 0.55);

      needsRender = true;
      kickLoop();
    }

    function onPointerUp(e) {
      activePointers.delete(e.pointerId);
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      if (activePointers.size < 2) lastPinchDist = 0;
      if (activePointers.size === 1) {
        const pt = Array.from(activePointers.values())[0];
        lastX = pt.x; lastY = pt.y;
        isDragging = true;
      } else if (activePointers.size === 0) {
        isDragging = false;
        canvas.classList.remove("is-dragging");
      }
      kickLoop();
    }

    function onWheel(e) {
      if (!active) return;
      // Only zoom when ctrl/meta or horizontal/small wheel, or zoom inside room cleanly
      e.preventDefault();
      targetFov = clamp(targetFov + e.deltaY * 0.025, MIN_FOV, MAX_FOV);
      notifyFirstDrag();
      needsRender = true;
      kickLoop();
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    // Apply camera orientation cleanly (YXZ Euler: yaw around world Y, pitch around local X)
    const camEuler = new THREE.Euler(0, 0, 0, "YXZ");
    function renderNow() {
      camera.position.copy(camPos);
      camEuler.set(pitch, yaw, 0, "YXZ");
      camera.quaternion.setFromEuler(camEuler);
      if (Math.abs(camera.fov - currentFov) > 0.01) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
      projectHotspots();
    }

    function tick() {
      rafId = 0;
      if (!active || !inViewport) return;

      let moving = false;

      if (autoGliding) {
        const dPos = camPos.distanceTo(targetPos);
        const dYaw = shortestAngleDiff(yaw, targetYaw);
        const dPitch = targetPitch - pitch;
        if (dPos > 0.002 || Math.abs(dYaw) > 0.0015 || Math.abs(dPitch) > 0.0015) {
          camPos.lerp(targetPos, 0.09);
          yaw += dYaw * 0.09;
          pitch = clamp(pitch + dPitch * 0.09, MIN_PITCH, MAX_PITCH);
          moving = true;
        } else {
          camPos.copy(targetPos);
          yaw = targetYaw;
          pitch = targetPitch;
          autoGliding = false;
        }
      } else if (!isDragging) {
        if (Math.abs(velYaw) > 0.00018 || Math.abs(velPitch) > 0.00018) {
          yaw += velYaw;
          pitch = clamp(pitch + velPitch, MIN_PITCH, MAX_PITCH);
          velYaw *= 0.91;
          velPitch *= 0.91;
          moving = true;
        } else {
          velYaw = 0;
          velPitch = 0;
        }
      }

      if (Math.abs(targetFov - currentFov) > 0.04) {
        currentFov = lerp(currentFov, targetFov, 0.14);
        moving = true;
      }

      if (moving || needsRender || isDragging) {
        needsRender = false;
        renderNow();
      }

      if (moving || isDragging) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function kickLoop() {
      if (!active || !inViewport) return;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    // Stop rendering completely when hero scrolls out of viewport
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(function (entries) {
        inViewport = entries[0] ? entries[0].isIntersecting : true;
        if (inViewport && active) {
          needsRender = true;
          kickLoop();
        } else if (!inViewport && rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }, { threshold: 0.02 });
      io.observe(canvas);
    }

    manager.onLoad = function () {
      ready = true;
      needsRender = true;
      if (active) kickLoop();
      else renderNow();
      if (typeof opts.onReady === "function") opts.onReady();
    };

    // Public API
    function setActive(flag) {
      active = !!flag;
      if (active) {
        resize();
        needsRender = true;
        renderNow();
        kickLoop();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function setView(mode, immediate) {
      const v = VIEWS[mode] || VIEWS.center;
      currentView = mode === "bathroom" ? "bathroom" : "center";
      targetPos.copy(v.pos);
      targetYaw = v.yaw;
      targetPitch = v.pitch;
      velYaw = 0;
      velPitch = 0;
      if (immediate) {
        camPos.copy(v.pos);
        yaw = v.yaw;
        pitch = v.pitch;
        autoGliding = false;
        needsRender = true;
        renderNow();
      } else {
        autoGliding = true;
        needsRender = true;
        kickLoop();
      }
      if (typeof opts.onViewChange === "function") opts.onViewChange(currentView);
    }

    function lookAtHotspot(id) {
      const hs = HOTSPOTS.find(function (h) { return h.id === id; });
      if (!hs) return null;
      const v = VIEWS[hs.view] || VIEWS.center;
      currentView = hs.view;
      targetPos.copy(v.pos);
      targetYaw = hs.targetYaw;
      targetPitch = hs.targetPitch;
      velYaw = 0;
      velPitch = 0;
      autoGliding = true;
      needsRender = true;
      kickLoop();
      if (typeof opts.onViewChange === "function") opts.onViewChange(currentView);
      return hs;
    }

    function setOrientation(newYaw, newPitch, newFov, viewMode) {
      if (viewMode && VIEWS[viewMode]) {
        currentView = viewMode;
        camPos.copy(VIEWS[viewMode].pos);
        targetPos.copy(VIEWS[viewMode].pos);
      }
      yaw = newYaw;
      pitch = clamp(newPitch, MIN_PITCH, MAX_PITCH);
      targetYaw = yaw;
      targetPitch = pitch;
      if (typeof newFov === "number") {
        currentFov = clamp(newFov, MIN_FOV, MAX_FOV);
        targetFov = currentFov;
      }
      autoGliding = false;
      velYaw = 0;
      velPitch = 0;
      needsRender = true;
      renderNow();
    }

    // Initial pre-render so first reveal is instant
    renderNow();

    return {
      renderNow: renderNow,
      setActive: setActive,
      setView: setView,
      lookAtHotspot: lookAtHotspot,
      setOrientation: setOrientation,
      resize: resize,
      getState: function () {
        return {
          ready: ready,
          active: active,
          view: currentView,
          yaw: yaw,
          pitch: pitch,
          fov: currentFov,
          hotspots: HOTSPOTS.map(function (h) { return { id: h.id, label: h.label, desc: h.desc }; })
        };
      }
    };
  }

  window.initCarlotaRoomScene = initRoomScene;
})();
