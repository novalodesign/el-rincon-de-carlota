/* ==========================================================================
   EL RINCÓN DE CARLOTA — Walkthrough Scroll Engine & Interactions
   ========================================================================== */

(function () {
  "use strict";

  const PHONE_WA = "34609470591";

  // 1. Header scroll state
  const header = document.getElementById("site-header");
  function updateHeader() {
    if (!header) return;
    if (window.scrollY > 40) header.classList.add("is-scrolled");
    else header.classList.remove("is-scrolled");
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

  // 3. Init Three.js 3D Sevillian Portada + GSAP ScrollTrigger Pinned Walkthrough
  const doorScene = typeof window.initSevillaDoorScene === "function" ? window.initSevillaDoorScene() : null;
  const doorLayer = document.getElementById("door-canvas-layer");
  const heroOverlay = document.getElementById("hero-intro-overlay");
  const scrollCue = document.getElementById("scroll-cue");
  const topBadge = document.getElementById("stage-top-badge");
  const topBadgeLabel = document.getElementById("stage-badge-label");
  const progressFill = document.getElementById("progress-fill");
  const progressKnob = document.getElementById("progress-knob");
  const chapterBtns = Array.from(document.querySelectorAll(".progress-chapter-btn"));
  const slides = Array.from(document.querySelectorAll(".stage-slide"));
  const callouts = Array.from(document.querySelectorAll(".callout-item"));

  const CHAPTER_LABELS = [
    "PORTADA · C/ JUAN RABADÁN, 28",
    "ACCESO · PUERTA N.º 8",
    "LUZ NATURAL · VENTANALES",
    "DORMITORIO · CAMA DOBLE",
    "BAÑO PRIVADO · DUCHA NEGRA",
    "HABITACIÓN FORJA · DOS CAMAS",
    "CONFORT · CLIMATIZACIÓN"
  ];

  // Deterministic walkthrough state updater for progress p in [0, 1]
  // 7 chapters across [0..1]:
  // Ch 0 (0.00 - 0.18): 3D Portada + Doors Swing Open + Camera Walks Through into Slide 0 (03.jpg)
  // Ch 1 (0.18 - 0.32): Slide 0 (03.jpg) Puerta nº 8 + Callout 0
  // Ch 2 (0.32 - 0.46): Slide 1 (04.jpg) Ventanas y Ventilador + Callout 1
  // Ch 3 (0.46 - 0.60): Slide 2 (01.jpg) Dormitorio Principal + Callout 2
  // Ch 4 (0.60 - 0.74): Slide 3 (08.jpg) Baño de Diseño + Callout 3
  // Ch 5 (0.74 - 0.87): Slide 4 (05.jpg) Habitación Forja + Callout 4
  // Ch 6 (0.87 - 1.00): Slide 5 (07.jpg) Climatización y Privacidad + Callout 5

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }

  function updateWalkthrough(p) {
    p = clamp01(p);

    // 3D Portada walk-in happens across p in [0, 0.20]
    const doorP = seg(p, 0.0, 0.19);
    if (doorScene) {
      doorScene.renderAt(doorP);
    }
    if (doorLayer) {
      // Fade 3D doorway smoothly right as camera clears the threshold
      const fadeOut = 1 - seg(p, 0.155, 0.20);
      doorLayer.style.opacity = fadeOut.toFixed(4);
      doorLayer.style.visibility = fadeOut <= 0.005 ? "hidden" : "visible";
    }

    // Hero headline fades out smoothly as doors start opening
    if (heroOverlay) {
      const hOp = 1 - seg(p, 0.004, window.innerWidth < 900 ? 0.045 : 0.10);
      heroOverlay.style.opacity = hOp.toFixed(4);
      heroOverlay.style.transform = "translate3d(0," + (-(1 - hOp) * 28).toFixed(1) + "px,0)";
      heroOverlay.style.pointerEvents = hOp > 0.2 ? "auto" : "none";
    }
    if (scrollCue) {
      scrollCue.style.opacity = (1 - seg(p, 0.01, 0.07)).toFixed(4);
    }

    // Top architectural pill badge fades in once inside
    if (topBadge) {
      const bOp = seg(p, 0.13, 0.19);
      topBadge.style.opacity = bOp.toFixed(4);
      topBadge.style.transform = "translate3d(0," + ((1 - bOp) * -8).toFixed(1) + "px,0)";
    }

    // Photo slide transitions (6 real interior slides)
    // Slide index i is active in [starts[i], ends[i]]
    const starts = [0.00, 0.30, 0.44, 0.58, 0.72, 0.85];
    const ends   = [0.34, 0.48, 0.62, 0.76, 0.89, 1.01];

    slides.forEach((slide, i) => {
      const img = slide.querySelector(".stage-slide__img");
      let op = 0;
      if (i === 0) {
        op = 1 - seg(p, 0.30, 0.34);
      } else {
        const fadeIn = seg(p, starts[i], starts[i] + 0.04);
        const fadeOut = i === slides.length - 1 ? 1 : (1 - seg(p, ends[i] - 0.04, ends[i]));
        op = Math.min(fadeIn, fadeOut);
      }
      slide.style.opacity = op.toFixed(4);

      if (img) {
        const localT = seg(p, i === 0 ? 0.10 : starts[i], ends[i]);
        // Subtle editorial camera push-in & gentle pan unique to each photo
        const scaleFrom = i === 0 ? 1.02 : 1.04;
        const scaleTo = i === 3 ? 1.13 : 1.10; // extra zoom on bathroom shower detail
        const sc = scaleFrom + localT * (scaleTo - scaleFrom);
        const panX = (i % 2 === 0 ? -1 : 1) * (localT - 0.5) * 18;
        const panY = (localT - 0.5) * -10;
        img.style.transform = "translate3d(" + panX.toFixed(1) + "px," + panY.toFixed(1) + "px,0) scale(" + sc.toFixed(4) + ")";
      }
    });

    // Callout annotations (6 callouts for the 6 interior chapters)
    const calloutRanges = [
      [0.18, 0.31], // Ch 1: Puerta 8
      [0.33, 0.45], // Ch 2: Ventanas y luz
      [0.47, 0.59], // Ch 3: Dormitorio principal
      [0.61, 0.73], // Ch 4: Baño de diseño
      [0.75, 0.86], // Ch 5: Habitación forja
      [0.88, 0.99]  // Ch 6: Climatización y acceso
    ];

    callouts.forEach((el, idx) => {
      const [a, b] = calloutRanges[idx];
      const enter = seg(p, a, a + 0.032);
      const exit = idx === callouts.length - 1 ? 1 : (1 - seg(p, b - 0.025, b));
      const vis = Math.min(enter, exit);
      el.style.opacity = vis.toFixed(4);
      el.style.transform = "translate3d(0," + ((1 - enter) * 14).toFixed(1) + "px,0)";
    });

    // Progress bar & active chapter
    const pct = (p * 100).toFixed(2) + "%";
    if (progressFill) progressFill.style.width = pct;
    if (progressKnob) progressKnob.style.left = pct;

    const chapterThresholds = [0, 0.18, 0.32, 0.46, 0.60, 0.74, 0.87];
    let activeIdx = 0;
    for (let i = chapterThresholds.length - 1; i >= 0; i--) {
      if (p >= chapterThresholds[i]) { activeIdx = i; break; }
    }
    chapterBtns.forEach((btn, i) => btn.classList.toggle("is-active", i === activeIdx));
    if (topBadgeLabel) topBadgeLabel.textContent = CHAPTER_LABELS[activeIdx];
  }

  // Register GSAP ScrollTrigger
  let mainST = null;
  if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    // Lock the pinned stage to the first measured height so the iOS address bar
    // showing or hiding does not resize it mid-scroll.
    const stageEl = document.querySelector(".walkthrough-stage");
    function lockStageHeight() {
      if (!stageEl) return;
      const h = Math.round(stageEl.getBoundingClientRect().height || window.innerHeight);
      document.documentElement.style.setProperty("--stage-h", h + "px");
    }
    lockStageHeight();
    let lastW = window.innerWidth;
    window.addEventListener("orientationchange", () => {
      setTimeout(() => {
        document.documentElement.style.removeProperty("--stage-h");
        lockStageHeight();
        ScrollTrigger.refresh();
      }, 350);
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth === lastW) return; // ignore height-only changes (address bar)
      lastW = window.innerWidth;
      document.documentElement.style.removeProperty("--stage-h");
      lockStageHeight();
    });

    const isTouch = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.matchMedia("(pointer: coarse)").matches;
    mainST = ScrollTrigger.create({
      trigger: "#recorrido",
      start: "top top",
      end: "+=620%",
      pin: ".walkthrough-stage",
      pinType: isTouch ? "transform" : "fixed",
      anticipatePin: 1,
      scrub: false,
      onUpdate: (self) => {
        updateWalkthrough(self.progress);
      }
    });

    // Clickable chapter scrub buttons
    const chapterTargets = [0.0, 0.23, 0.38, 0.52, 0.66, 0.80, 0.93];
    chapterBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        if (!mainST) return;
        const targetY = mainST.start + (mainST.end - mainST.start) * chapterTargets[idx];
        window.scrollTo({ top: targetY, behavior: "smooth" });
      });
    });

    // Editorial section reveals
    gsap.utils.toArray("[data-reveal]").forEach((el) => {
      gsap.fromTo(
        el,
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.52,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            once: true
          }
        }
      );
    });
  } else {
    updateWalkthrough(0);
  }

  // Expose deterministic scroll/frame helper for video recording
  window.__walkthrough = {
    setScrollY: function (y) {
      window.scrollTo(0, y);
      updateHeader();
      if (typeof ScrollTrigger !== "undefined") {
        ScrollTrigger.update();
      }
      if (mainST) {
        const p = Math.max(0, Math.min(1, (y - mainST.start) / (mainST.end - mainST.start)));
        updateWalkthrough(p);
      }
      document.querySelectorAll("[data-reveal]").forEach(function (el) {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.96) {
          if (typeof gsap !== "undefined") gsap.killTweensOf(el);
          el.style.opacity = "1";
          el.style.transform = "translate3d(0,0,0)";
        }
      });
    },
    getMetrics: function () {
      return {
        docHeight: document.documentElement.scrollHeight,
        viewHeight: window.innerHeight,
        stStart: mainST ? mainST.start : 0,
        stEnd: mainST ? mainST.end : 0
      };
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
