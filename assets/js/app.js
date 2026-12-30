/* ==========================================================================
   EL RINCÓN DE CARLOTA — Autoplay Tour Engine & Interactions (iOS Safari Safe)
   ========================================================================== */

(function () {
  "use strict";

  const PHONE_WA = "34609470591";
  const isTouchOrMobile = () =>
    window.innerWidth < 900 ||
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);

  // 1. Header scroll state (only mutate DOM when crossing threshold)
  const header = document.getElementById("site-header");
  let headerScrolled = null;
  function updateHeader() {
    if (!header) return;
    const scrolled = window.scrollY > 40;
    if (scrolled === headerScrolled) return;
    headerScrolled = scrolled;
    header.classList.toggle("is-scrolled", scrolled);
  }
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  // 2. Mobile Menu Drawer
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const menuClose = document.getElementById("menu-close");
  function setDrawer(open) {
    if (!mobileDrawer) return;
    mobileDrawer.classList.toggle("is-open", open);
    mobileDrawer.setAttribute("aria-hidden", open ? "false" : "true");
    document.body.style.overflow = open ? "hidden" : "";
  }
  if (menuToggle) menuToggle.addEventListener("click", () => setDrawer(true));
  if (menuClose) menuClose.addEventListener("click", () => setDrawer(false));
  if (mobileDrawer) {
    mobileDrawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => setDrawer(false));
    });
  }

  // 3. Autoplay cinematic tour: 3D façade -> doors open -> warm-light blend -> rooms -> finale.
  //    Time-driven (never scroll-driven): native scroll only, locked stage height, GPU-only updates.
  const stage = document.querySelector(".walkthrough-stage");
  const wrap = document.getElementById("recorrido");
  const doorLayer = document.getElementById("door-canvas-layer");
  const heroOverlay = document.getElementById("hero-intro-overlay");
  const warm = document.getElementById("tour-warm");
  const topBadge = document.getElementById("stage-top-badge");
  const topBadgeLabel = document.getElementById("stage-badge-label");
  const finale = document.getElementById("stage-finale");
  const pauseBtn = document.getElementById("tour-pause");
  const skipBtn = document.getElementById("tour-skip");
  const replayBtn = document.getElementById("tour-replay");
  const liveRegion = document.getElementById("tour-live");
  const segs = Array.from(document.querySelectorAll(".tour-seg"));
  const segFills = segs.map((s) => s.querySelector("i"));
  const slides = Array.from(document.querySelectorAll(".stage-slide"));
  const slideImgs = slides.map((s) => s.querySelector(".stage-slide__img"));
  const callouts = Array.from(document.querySelectorAll(".callout-item"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Lock stage height ONCE before initializing Three.js so canvas & stage never resize on Safari toolbar toggle.
  function lockStageHeight() {
    if (!stage) return;
    if (window.innerWidth >= 900) {
      document.documentElement.style.removeProperty("--stage-h");
      return;
    }
    document.documentElement.style.setProperty("--stage-h", Math.round(window.innerHeight) + "px");
  }
  lockStageHeight();

  const doorScene = typeof window.initSevillaDoorScene === "function" ? window.initSevillaDoorScene() : null;

  const CHAPTER_LABELS = [
    "PORTADA · C/ JUAN RABADÁN, 28",
    "ACCESO · PUERTA N.º 8",
    "LUZ NATURAL · VENTANALES",
    "DORMITORIO · CAMA DOBLE",
    "BAÑO PRIVADO · DUCHA",
    "HABITACIÓN FORJA · DOS CAMAS",
    "CONFORT · CLIMATIZACIÓN",
    "EL RINCÓN DE CARLOTA"
  ];

  // Timeline (seconds). Chapter 0 = façade + walk-in, 1..6 = rooms, 7 = finale.
  const T_HOLD = 1.8;          // façade establishing moment
  const T_WALK = 4.4;          // doors open + camera walks in
  const T_IN = T_HOLD + T_WALK; // 6.2 — inside, first photo fully revealed
  const ROOM = 4.8;            // each room stop
  const N_ROOMS = slides.length; // 6
  const T_FIN = T_IN + N_ROOMS * ROOM; // 35.0 — finale begins
  const XF = 0.9;              // crossfade duration between rooms
  const chapters = [{ start: 0, end: T_IN }];
  for (let i = 0; i < N_ROOMS; i++) chapters.push({ start: T_IN + i * ROOM, end: T_IN + (i + 1) * ROOM });
  chapters.push({ start: T_FIN, end: T_FIN + 4 });
  const LAST = chapters.length - 1;

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }
  function ease(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }

  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    // Strictly ignore height-only resizes (iOS Safari toolbar show/hide)
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    lockStageHeight();
    if (doorScene && doorScene.resize) doorScene.resize();
    render(tour.t, true);
  });
  window.addEventListener("orientationchange", () => setTimeout(() => {
    lastW = window.innerWidth;
    lockStageHeight();
    if (doorScene && doorScene.resize) doorScene.resize();
    render(tour.t, true);
  }, 350));

  const tour = {
    t: 0,
    playing: false,
    userPaused: false,
    autoPaused: false,
    manual: false,      // deterministic mode for video recording
    finished: false,
    lastTs: null,
    chapter: 0,
    inView: true
  };

  // State caches to prevent redundant per-frame style thrashing on iOS Safari
  let prevWarmOp = -1;
  let prevDoorFade = -1;
  let prevHeroOp = -1;
  let prevFinOp = -1;
  let prevBadgeOp = -1;
  let prevPauseHidden = null;
  const prevSlideOp = slides.map(() => -1);
  const prevCalloutVis = callouts.map(() => -1);
  const prevSegFill = segs.map(() => -1);
  let prevActiveSeg = -1;

  function chapterAt(t) {
    for (let i = LAST; i >= 0; i--) if (t >= chapters[i].start - 0.0001) return i;
    return 0;
  }

  function preloadAround(ch) {
    const idx = Math.min(N_ROOMS - 1, Math.max(0, ch));
    [idx, idx + 1].forEach((i) => {
      const img = slideImgs[i];
      if (img && !img.__preloaded) {
        img.__preloaded = true;
        img.loading = "eager";
        if (img.decode) img.decode().catch(() => {});
      }
    });
  }

  function render(t, force) {
    t = Math.max(0, t);
    tour.t = t;
    const mobile = isTouchOrMobile();

    // --- 3D façade + walk-in (stop rendering completely once doors have faded out) ---
    const doorFade = 1 - smooth(seg(t, T_IN - 0.75, T_IN - 0.5));
    const doorVisible = doorFade > 0.002;
    if (doorScene && doorVisible) {
      const doorP = ease(seg(t, T_HOLD * 0.55, T_IN - 0.5));
      doorScene.renderAt(doorP, force);
    }

    if (doorLayer && (force || Math.abs(doorFade - prevDoorFade) > 0.0005)) {
      prevDoorFade = doorFade;
      doorLayer.style.opacity = doorFade.toFixed(4);
      doorLayer.style.visibility = doorVisible ? "visible" : "hidden";
    }

    // Warm-light veil: rises while the camera crosses the threshold, clears onto photo 1
    const warmIn = smooth(seg(t, T_IN - 1.25, T_IN - 0.55));
    const warmOut = 1 - smooth(seg(t, T_IN - 0.35, T_IN + 0.75));
    const warmOp = Math.min(warmIn, warmOut) * 0.92;
    if (warm && (force || Math.abs(warmOp - prevWarmOp) > 0.0005)) {
      prevWarmOp = warmOp;
      warm.style.opacity = warmOp.toFixed(4);
    }

    // Hero headline fades as the doors begin to open
    if (heroOverlay) {
      const hOp = 1 - smooth(seg(t, 0.7, mobile ? 2.3 : 2.8));
      if (force || Math.abs(hOp - prevHeroOp) > 0.0005) {
        prevHeroOp = hOp;
        heroOverlay.style.opacity = hOp.toFixed(4);
        heroOverlay.style.transform = "translate3d(0," + (-(1 - hOp) * 26).toFixed(2) + "px,0)";
        heroOverlay.style.pointerEvents = hOp > 0.2 ? "auto" : "none";
      }
    }

    // Finale
    const finOp = smooth(seg(t, T_FIN, T_FIN + 1.1));
    if (finale && (force || Math.abs(finOp - prevFinOp) > 0.0005)) {
      prevFinOp = finOp;
      finale.style.opacity = finOp.toFixed(4);
      finale.style.visibility = finOp <= 0.002 ? "hidden" : "visible";
      finale.classList.toggle("is-on", finOp > 0.6);
      finale.setAttribute("aria-hidden", finOp > 0.6 ? "false" : "true");
      const inner = finale.firstElementChild;
      if (inner) inner.style.transform = "translate3d(0," + ((1 - finOp) * 22).toFixed(2) + "px,0)";
    }

    // --- Room photos with smooth GPU-only Ken Burns (only update visible slides) ---
    for (let i = 0; i < N_ROOMS; i++) {
      const slide = slides[i];
      const s = T_IN + i * ROOM;
      const e = s + ROOM;
      let op;
      if (i === 0) {
        op = 1 - smooth(seg(t, e - XF * 0.5, e + XF * 0.5));
      } else {
        const fin = seg(t, s - XF * 0.5, s + XF * 0.5);
        const fout = i === N_ROOMS - 1 ? 0 : seg(t, e - XF * 0.5, e + XF * 0.5);
        op = smooth(fin) * (1 - smooth(fout));
      }
      const hidden = op <= 0.002 && i !== 0;
      if (force || Math.abs(op - prevSlideOp[i]) > 0.0005) {
        prevSlideOp[i] = op;
        slide.style.opacity = op.toFixed(4);
        slide.style.visibility = hidden ? "hidden" : "visible";
      }
      // Only animate Ken Burns on currently visible slides (and skip slide 0 while 3D façade covers it)
      const img = slideImgs[i];
      if (img && (!hidden || force) && !(i === 0 && t < T_IN - 1.3 && !force)) {
        const lt = seg(t, i === 0 ? T_IN - 1.2 : s - XF * 0.5, e + XF * 0.5);
        if (mobile) {
          // Pure centered scale on iOS Safari: eliminates sub-pixel translate snapping/jitter
          const sc = i === 0
            ? 1.08 - 0.05 * smooth(lt)
            : 1.03 + 0.06 * smooth(lt);
          img.style.transform = "translate3d(0,0,0) scale(" + sc.toFixed(5) + ")";
        } else {
          const zoomBase = i === 0 ? 1.10 : 1.05;
          const zoomAmt = i === 3 ? 0.11 : 0.085;
          const sc = i === 0 ? zoomBase - 0.06 * smooth(lt) + 0.03 * lt : zoomBase + zoomAmt * lt;
          const dir = i % 2 === 0 ? -1 : 1;
          const panX = dir * (lt - 0.5) * 22;
          const panY = (lt - 0.5) * -12;
          img.style.transform = "translate3d(" + panX.toFixed(3) + "px," + panY.toFixed(3) + "px,0) scale(" + sc.toFixed(5) + ")";
        }
      }
    }

    // --- Callouts (only touch DOM when visibility changes) ---
    for (let i = 0; i < callouts.length; i++) {
      const el = callouts[i];
      const s = T_IN + i * ROOM;
      const e = s + ROOM;
      const enter = smooth(seg(t, s + (i === 0 ? 0.35 : 0.55), s + (i === 0 ? 1.25 : 1.45)));
      const exit = i === N_ROOMS - 1 ? (1 - smooth(seg(t, T_FIN - 0.2, T_FIN + 0.6))) : (1 - smooth(seg(t, e - 0.55, e - 0.05)));
      const vis = Math.min(enter, exit);
      if (force || Math.abs(vis - prevCalloutVis[i]) > 0.0005) {
        prevCalloutVis[i] = vis;
        el.style.opacity = vis.toFixed(4);
        el.style.transform = "translate3d(0," + ((1 - enter) * 16).toFixed(2) + "px,0)";
      }
    }

    // --- Story bars (GPU transform: scaleX — zero width layout thrashing!) ---
    const ch = chapterAt(t);
    for (let i = 0; i < chapters.length; i++) {
      const c = chapters[i];
      const f = i === LAST ? (t >= T_FIN ? 1 : 0) : seg(t, c.start, c.end);
      if (segFills[i] && (force || Math.abs(f - prevSegFill[i]) > 0.0005)) {
        prevSegFill[i] = f;
        segFills[i].style.transform = "scaleX(" + f.toFixed(4) + ")";
      }
    }
    if (ch !== prevActiveSeg) {
      if (prevActiveSeg >= 0 && segs[prevActiveSeg]) segs[prevActiveSeg].classList.remove("is-active");
      if (segs[ch]) segs[ch].classList.add("is-active");
      prevActiveSeg = ch;
    }

    // Chapter badge (visible once inside, hidden on the finale)
    if (topBadge) {
      const bOp = Math.min(smooth(seg(t, T_IN - 0.4, T_IN + 0.5)), 1 - smooth(seg(t, T_FIN - 0.3, T_FIN + 0.5)));
      if (force || Math.abs(bOp - prevBadgeOp) > 0.0005) {
        prevBadgeOp = bOp;
        topBadge.style.opacity = bOp.toFixed(4);
        topBadge.style.transform = "translate3d(0," + ((1 - bOp) * -8).toFixed(2) + "px,0)";
      }
      if (topBadgeLabel && topBadgeLabel.textContent !== CHAPTER_LABELS[ch]) {
        topBadgeLabel.textContent = CHAPTER_LABELS[ch];
      }
    }
    if (pauseBtn) {
      const hide = t >= T_FIN + 0.6;
      if (force || hide !== prevPauseHidden) {
        prevPauseHidden = hide;
        pauseBtn.style.opacity = hide ? "0" : "1";
        pauseBtn.style.pointerEvents = hide ? "none" : "auto";
      }
    }

    if (ch !== tour.chapter) {
      tour.chapter = ch;
      preloadAround(ch + 1);
      if (liveRegion) liveRegion.textContent = CHAPTER_LABELS[ch];
    }
    if (t >= T_FIN + 1.2) tour.finished = true;
  }

  function setPausedUI(paused) {
    if (!pauseBtn) return;
    pauseBtn.classList.toggle("is-paused", paused);
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseBtn.setAttribute("aria-label", paused ? "Reanudar el recorrido" : "Pausar el recorrido");
  }

  function tick(ts) {
    if (!tour.playing || tour.manual) return;
    if (tour.lastTs == null) tour.lastTs = ts;
    const dt = Math.min(0.5, (ts - tour.lastTs) / 1000);
    tour.lastTs = ts;
    render(tour.t + dt);
    if (tour.t >= T_FIN + 1.4) { tour.playing = false; return; }
    requestAnimationFrame(tick);
  }
  function play() {
    if (tour.manual || reduceMotion) return;
    if (tour.t >= T_FIN + 1.4) return;
    if (tour.playing) return;
    tour.playing = true;
    tour.lastTs = null;
    requestAnimationFrame(tick);
  }
  function pause() { tour.playing = false; tour.lastTs = null; }

  function goToChapter(i, opts) {
    i = Math.max(0, Math.min(LAST, i));
    const c = chapters[i];
    const target = i === 0 ? 0 : (i === LAST ? T_FIN + 1.2 : c.start + 1.5);
    tour.finished = i === LAST;
    render(target, true);
    if (!(opts && opts.keepPaused) && !tour.userPaused) play();
  }
  function next() { const ch = chapterAt(tour.t); if (ch < LAST) goToChapter(ch + 1); }
  function prev() {
    const ch = chapterAt(tour.t);
    if (ch > 0 && ch < LAST && tour.t - chapters[ch].start > 2.6) goToChapter(ch);
    else goToChapter(ch - 1);
  }

  if (reduceMotion) {
    document.documentElement.classList.add("tour-reduced");
    render(0, true);
  } else {
    render(0, true);
    preloadAround(0);
    const first = slideImgs[0];
    const begin = () => { if (!tour.userPaused && tour.inView && !document.hidden) play(); };
    if (first && first.decode) {
      Promise.race([first.decode().catch(() => {}), new Promise((r) => setTimeout(r, 900))]).then(() => setTimeout(begin, 250));
    } else setTimeout(begin, 400);
  }

  // Pause / play
  if (pauseBtn) {
    pauseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (tour.playing) { tour.userPaused = true; pause(); setPausedUI(true); }
      else { tour.userPaused = false; tour.autoPaused = false; setPausedUI(false); if (tour.t >= T_FIN + 1.4) return; play(); }
    });
  }

  // Story segments jump to a chapter
  segs.forEach((b, i) => b.addEventListener("click", (e) => { e.stopPropagation(); goToChapter(i); }));

  // Replay
  if (replayBtn) replayBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    tour.userPaused = false; tour.finished = false; setPausedUI(false);
    render(0, true);
    play();
  });

  // Skip: continue to the rest of the page
  if (skipBtn) skipBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const nextEl = wrap && wrap.nextElementSibling ? wrap.nextElementSibling : null;
    const y = wrap ? wrap.offsetTop + wrap.offsetHeight : window.innerHeight;
    window.scrollTo({ top: nextEl ? nextEl.offsetTop - 8 : y, behavior: reduceMotion ? "auto" : "smooth" });
  });

  // Tap left / right + horizontal swipe (vertical scroll stays 100% native)
  if (stage) {
    let sx = 0, sy = 0, st = 0, tracking = false;
    const interactive = (el) => !!(el && el.closest && el.closest("a, button, input, select, textarea"));
    stage.addEventListener("pointerdown", (e) => {
      if (interactive(e.target)) { tracking = false; return; }
      tracking = true; sx = e.clientX; sy = e.clientY; st = Date.now();
    }, { passive: true });
    stage.addEventListener("pointerup", (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) next(); else prev();
        return;
      }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - st < 450) {
        const r = stage.getBoundingClientRect();
        if (e.clientX - r.left < r.width * 0.3) prev(); else next();
      }
    }, { passive: true });
    stage.addEventListener("pointercancel", () => { tracking = false; }, { passive: true });
    stage.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    });
  }

  // Pause when stage leaves viewport using IntersectionObserver (zero scroll-thread layout reads!)
  if (stage && typeof IntersectionObserver !== "undefined") {
    const stageIO = new IntersectionObserver((entries) => {
      const entry = entries[0];
      tour.inView = !!(entry && entry.isIntersecting && entry.intersectionRatio >= 0.2);
      if (tour.manual || reduceMotion) return;
      if (tour.inView) {
        if (tour.autoPaused && !tour.userPaused && !document.hidden) {
          tour.autoPaused = false;
          play();
        }
      } else if (tour.playing) {
        tour.autoPaused = true;
        pause();
      }
    }, { threshold: [0, 0.2, 0.5] });
    stageIO.observe(stage);
  }
  document.addEventListener("visibilitychange", () => {
    if (tour.manual) return;
    if (document.hidden) { if (tour.playing) { tour.autoPaused = true; pause(); } }
    else if (tour.inView && tour.autoPaused && !tour.userPaused) { tour.autoPaused = false; play(); }
  });

  // Editorial section reveals:
  // - On mobile/touch: pure IntersectionObserver + CSS class (ZERO ScrollTrigger on mobile!)
  // - On desktop: GSAP ScrollTrigger (never pinned)
  const revealEls = Array.from(document.querySelectorAll("[data-reveal]"));
  if (isTouchOrMobile() || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
    if (!reduceMotion && typeof IntersectionObserver !== "undefined") {
      revealEls.forEach((el) => el.classList.add("reveal-mobile-init"));
      const revIO = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            revIO.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.01 });
      revealEls.forEach((el) => revIO.observe(el));
    }
  } else {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    revealEls.forEach((el) => {
      gsap.fromTo(el, { y: 26, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.52, ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 92%", once: true }
      });
    });
  }

  // Deterministic helpers for video recording
  window.__tour = {
    seek: function (t) { tour.manual = true; pause(); render(t, true); },
    next: next, prev: prev, goToChapter: goToChapter,
    state: function () { return { t: tour.t, chapter: chapterAt(tour.t), playing: tour.playing, finished: tour.finished }; },
    finaleAt: T_FIN + 1.2
  };
  window.__walkthrough = {
    setScrollY: function (y) {
      window.scrollTo(0, y);
      updateHeader();
      revealEls.forEach(function (el) {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.96) {
          if (typeof gsap !== "undefined") gsap.killTweensOf(el);
          el.classList.add("is-revealed");
          el.style.opacity = "1";
          el.style.transform = "translate3d(0,0,0)";
        }
      });
    },
    getMetrics: function () {
      return { docHeight: document.documentElement.scrollHeight, viewHeight: window.innerHeight, stStart: 0, stEnd: 0 };
    }
  };

  // 4. Magnetic Buttons (desktop pointer only)
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll("[data-magnetic]").forEach((btn) => {
      btn.addEventListener("mousemove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.18;
        const y = (e.clientY - r.top - r.height / 2) * 0.18;
        btn.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.transform = "translate3d(0,0,0)";
      });
    });
  }

  // 5. Gallery Lightbox
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lightbox-img");
  const lbCap = document.getElementById("lightbox-caption");
  const lbTriggers = Array.from(document.querySelectorAll("[data-lightbox-src]"));
  let lbIndex = 0;

  function openLightbox(idx) {
    if (!lightbox || !lbTriggers[idx]) return;
    lbIndex = idx;
    const el = lbTriggers[idx];
    lbImg.src = el.getAttribute("data-lightbox-src");
    lbImg.alt = el.getAttribute("data-lightbox-caption") || "";
    lbCap.textContent = el.getAttribute("data-lightbox-caption") || "";
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }
  function stepLightbox(delta) {
    openLightbox((lbIndex + delta + lbTriggers.length) % lbTriggers.length);
  }

  lbTriggers.forEach((el, idx) => {
    el.addEventListener("click", () => openLightbox(idx));
  });
  const lbClose = document.getElementById("lightbox-close");
  const lbPrev = document.getElementById("lightbox-prev");
  const lbNext = document.getElementById("lightbox-next");
  if (lbClose) lbClose.addEventListener("click", closeLightbox);
  if (lbPrev) lbPrev.addEventListener("click", () => stepLightbox(-1));
  if (lbNext) lbNext.addEventListener("click", () => stepLightbox(1));
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }
  window.addEventListener("keydown", (e) => {
    if (!lightbox || !lightbox.classList.contains("is-open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") stepLightbox(-1);
    if (e.key === "ArrowRight") stepLightbox(1);
  });


  // Lightbox swipe on touch screens
  if (lightbox) {
    let sx = 0, sy = 0, tracking = false;
    lightbox.addEventListener("touchstart", (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    lightbox.addEventListener("touchend", (e) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepLightbox(dx < 0 ? 1 : -1);
      } else if (dy > 80 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        closeLightbox();
      }
    }, { passive: true });
  }

  // 6. Interactive 3-Step Booking Request Card -> WhatsApp
  const state = {
    step: 1,
    room: "Habitación Doble (cama de matrimonio)",
    checkin: "",
    checkout: "",
    guests: "2 personas",
    name: "",
    notes: ""
  };

  const panes = Array.from(document.querySelectorAll(".booking-step-pane"));
  const progBars = Array.from(document.querySelectorAll(".booking-progress__bar"));
  const choiceCards = Array.from(document.querySelectorAll(".choice-card"));
  const summaryBox = document.getElementById("booking-summary");
  const waSendBtn = document.getElementById("booking-wa-submit");

  function renderBookingStep() {
    panes.forEach((p, i) => p.classList.toggle("is-active", i + 1 === state.step));
    progBars.forEach((b, i) => {
      b.classList.toggle("is-done", i + 1 < state.step);
      b.classList.toggle("is-active", i + 1 === state.step);
    });
    if (state.step === 3 && summaryBox) {
      const fIn = state.checkin || "Por concretar";
      const fOut = state.checkout || "Por concretar";
      summaryBox.innerHTML =
        "<strong>Resumen de tu consulta:</strong><br>" +
        "Estancia: " + state.room + "<br>" +
        "Fechas: " + fIn + " → " + fOut + " · " + state.guests;
    }
  }

  choiceCards.forEach((card) => {
    card.addEventListener("click", () => {
      choiceCards.forEach((c) => c.classList.remove("is-selected"));
      card.classList.add("is-selected");
      state.room = card.getAttribute("data-room") || state.room;
    });
  });

  // Room card "Consultar esta estancia" shortcuts jump to booking & preselect room
  document.querySelectorAll("[data-select-room]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-select-room");
      state.room = val;
      choiceCards.forEach((c) => c.classList.toggle("is-selected", c.getAttribute("data-room") === val));
      state.step = 2;
      renderBookingStep();
    });
  });

  document.querySelectorAll("[data-booking-next]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.step === 2) {
        state.checkin = (document.getElementById("bk-checkin") || {}).value || "";
        state.checkout = (document.getElementById("bk-checkout") || {}).value || "";
        state.guests = (document.getElementById("bk-guests") || {}).value || "2 personas";
      }
      if (state.step < 3) {
        state.step += 1;
        renderBookingStep();
      }
    });
  });

  document.querySelectorAll("[data-booking-prev]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.step > 1) {
        state.step -= 1;
        renderBookingStep();
      }
    });
  });

  if (waSendBtn) {
    waSendBtn.addEventListener("click", () => {
      state.name = ((document.getElementById("bk-name") || {}).value || "").trim();
      state.notes = ((document.getElementById("bk-notes") || {}).value || "").trim();
      const lines = [
        "Hola, escribo para consultar disponibilidad en El Rincón de Carlota (Sevilla).",
        "• Tipo de estancia: " + state.room,
        "• Huéspedes: " + state.guests
      ];
      if (state.checkin || state.checkout) {
        lines.push("• Fechas: " + (state.checkin || "sin concretar") + " a " + (state.checkout || "sin concretar"));
      }
      if (state.name) lines.push("• Nombre: " + state.name);
      if (state.notes) lines.push("• Comentario: " + state.notes);

      const url = "https://wa.me/" + PHONE_WA + "?text=" + encodeURIComponent(lines.join("\n"));
      window.open(url, "_blank", "noopener,noreferrer");
    });
  }

  // 7. FAQ Accordion
  document.querySelectorAll(".faq-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".faq-item");
      const panel = item.querySelector(".faq-panel");
      const isOpen = item.classList.contains("is-open");
      document.querySelectorAll(".faq-item").forEach((other) => {
        other.classList.remove("is-open");
        other.querySelector(".faq-panel").style.maxHeight = null;
        other.querySelector(".faq-trigger").setAttribute("aria-expanded", "false");
      });
      if (!isOpen) {
        item.classList.add("is-open");
        panel.style.maxHeight = panel.scrollHeight + "px";
        btn.setAttribute("aria-expanded", "true");
      }
    });
  });
})();
