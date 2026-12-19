(() => {
  const stage = document.querySelector(".mascot-stage");
  const sceneElement = stage?.closest(".scene");
  const hero = stage?.closest(".hero");
  const sequence = hero?.parentElement;

  if (!stage || !sceneElement || !hero || !sequence) {
    console.error("[hero-mascot] Missing .mascot-stage / .scene / .hero markup.");
    return;
  }

  const isSafari =
    /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ||
    /iPad|iPhone|iPod/.test(navigator.userAgent);

  function buildCandidates(name) {
    const clips = {
      "mascot-hero": {
        webp: "mascot/Code_Generated_Image.webp",
        webm: "mascot/mascot-hero.webm",
        fallback: "assets/mascot-hero.png"
      },
      "mascot-desk": {
        webp: "mascot/Code_Generated_Image_1.webp",
        webm: "mascot/mascot-desk.webm",
        fallback: "assets/mascot-seated.png"
      }
    };
    const clip = clips[name];
    if (!clip) return [];
    return isSafari
      ? [clip.webp, clip.webm, clip.fallback]
      : [clip.webm, clip.webp, clip.fallback];
  }

  function loadClip(name, className, onReady) {
    const candidates = buildCandidates(name);
    let idx = 0;

    function tryNext() {
      if (idx >= candidates.length) {
        console.error(`[hero-mascot] Could not find ${name} in:`, candidates);
        return;
      }
      const src = candidates[idx++];
      const isWebm = src.endsWith(".webm");
      let el;

      if (isWebm) {
        el = document.createElement("video");
        el.autoplay = true;
        el.loop = true;
        el.muted = true;
        el.playsInline = true;
        el.preload = "auto";
        el.setAttribute("muted", "");
        el.setAttribute("playsinline", "");
        el.setAttribute("autoplay", "");
        el.setAttribute("loop", "");
        el.setAttribute("aria-hidden", "true");
        el.addEventListener(
          "loadeddata",
          () => {
            console.log(`[hero-mascot] Loaded ${src}`);
            el.play().catch(() => {});
            onReady(el);
          },
          { once: true }
        );
      } else {
        el = document.createElement("img");
        el.alt = "";
        el.decoding = "async";
        el.addEventListener(
          "load",
          () => {
            console.log(`[hero-mascot] Loaded ${src}`);
            onReady(el);
          },
          { once: true }
        );
      }

      el.className = className;
      el.addEventListener(
        "error",
        () => {
          el.remove();
          tryNext();
        },
        { once: true }
      );
      el.src = src;
      stage.appendChild(el);
    }

    tryNext();
  }

  let heroClip = null;
  let deskClip = null;
  let readyCount = 0;

  function markReady() {
    readyCount++;
    sceneElement.classList.add("is-3d-ready", "is-video-ready");
    sequence.classList.add("has-mascot", "mascot-ready");
    smoothProgress = scrollProgress();
    applyPose(smoothProgress, performance.now());
    schedule();
  }

  stage.innerHTML = "";
  loadClip("mascot-hero", "mascot-clip mascot-clip--hero", el => {
    heroClip = el;
    markReady();
  });
  loadClip("mascot-desk", "mascot-clip mascot-clip--desk", el => {
    deskClip = el;
    markReady();
  });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canPin = window.matchMedia("(min-width: 1025px) and (min-height: 640px)");
  const aboutLink = document.querySelector('nav a[href="#about"]');
  const siteHeader = document.querySelector(".site-header");

  let targetX = 0;
  let targetY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let targetProgress = 0;
  let smoothProgress = 0;
  let frame = 0;
  let lastTime = 0;

  function ease(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function damp(current, target, lambda, dt) {
    return current + (target - current) * (1 - Math.exp(-lambda * dt));
  }

  function scrollProgress() {
    const bounds = sequence.getBoundingClientRect();
    const distance = sequence.offsetHeight - hero.offsetHeight;
    const headerHeight = siteHeader ? siteHeader.offsetHeight : 76;
    const scrolled = headerHeight - bounds.top;
    return Math.max(0, Math.min(1, scrolled / Math.max(1, distance)));
  }

  function updateAboutLink() {
    if (!aboutLink) return;
    aboutLink.hash = canPin.matches && !reducedMotion.matches ? "#about-scene" : "#about";
  }

  function applyPose(progress, time) {
    const animateSequence = canPin.matches && !reducedMotion.matches;
    const value = animateSequence ? progress : 0;
    const t = time * 0.001;

    const lean = animateSequence ? ease(value / 0.28) : 0;
    const deskReveal = animateSequence ? ease((value - 0.34) / 0.24) : 0;
    const departure = animateSequence ? ease((value - 0.85) / 0.15) : 0;

    const tiltY = pointerX * 9;
    const tiltX = -pointerY * 5.5;
    const floatY = reducedMotion.matches ? 0 : Math.sin(t * 1.8) * 5;

    const heroOpacity = Math.max(0, (1 - ease((value - 0.30) / 0.18)) * (1 - departure));
    const heroX = -22 * lean + pointerX * 14;
    const heroY = floatY - 32 * deskReveal - 60 * departure + pointerY * 8;
    const heroScale = 1 - 0.06 * lean - 0.05 * deskReveal;

    if (heroClip) {
      heroClip.style.opacity = heroOpacity.toFixed(3);
      heroClip.style.transform = `translate3d(calc(-50% + ${heroX.toFixed(1)}%), ${heroY.toFixed(1)}px, 0) scale(${heroScale.toFixed(3)}) rotateY(${tiltY.toFixed(2)}deg) rotateX(${tiltX.toFixed(2)}deg)`;
    }

    const deskOpacity = Math.max(0, deskReveal);
    const deskX = 6 * (1 - deskReveal) + pointerX * 12;
    const deskY = 48 * (1 - deskReveal) + pointerY * 6;
    const deskScale = 1.02 + 0.12 * deskReveal;

    if (deskClip) {
      deskClip.style.opacity = deskOpacity.toFixed(3);
      deskClip.style.transform = `translate3d(calc(-50% + ${deskX.toFixed(1)}%), ${deskY.toFixed(1)}px, 0) scale(${deskScale.toFixed(3)}) rotateY(${(tiltY * 0.7).toFixed(2)}deg) rotateX(${(tiltX * 0.6).toFixed(2)}deg)`;
    }

    const glowX = heroOpacity * (-22 * lean * 4) + pointerX * 26;
    const glowY = -10 + pointerY * 18;
    sceneElement.style.setProperty("--mascot-glow-x", `${glowX.toFixed(1)}px`);
    sceneElement.style.setProperty("--mascot-glow-y", `${glowY.toFixed(1)}px`);
    sceneElement.style.setProperty("--mascot-glow-scale", String(0.95 + 0.14 * deskReveal));
    sceneElement.style.setProperty("--mascot-glow-opacity", String(0.92 * (1 - departure)));

    if (animateSequence) {
      const introOpacity = 1 - ease(value / 0.22);
      hero.style.setProperty("--intro-opacity", String(introOpacity));
      hero.style.setProperty("--intro-offset", `${lean * 64}px`);

      const aboutOpacity = ease((value - 0.14) / 0.16) * (1 - ease((value - 0.42) / 0.16));
      hero.style.setProperty("--about-opacity", String(aboutOpacity));
      hero.style.setProperty("--about-offset", `${(1 - aboutOpacity) * 36}px`);
    } else {
      hero.style.removeProperty("--intro-opacity");
      hero.style.removeProperty("--intro-offset");
      hero.style.removeProperty("--about-opacity");
      hero.style.removeProperty("--about-offset");
    }
  }

  function render(time) {
    frame = 0;
    if (document.hidden) return;

    const dt = lastTime ? Math.min(0.05, Math.max(0.001, (time - lastTime) / 1000)) : 1 / 60;
    lastTime = time;

    if (reducedMotion.matches) {
      smoothProgress = 0;
      pointerX = 0;
      pointerY = 0;
    } else {
      targetProgress = scrollProgress();
      smoothProgress = damp(smoothProgress, targetProgress, 8, dt);
      pointerX = damp(pointerX, targetX, 7, dt);
      pointerY = damp(pointerY, targetY, 7, dt);
    }

    applyPose(smoothProgress, time);

    if (!reducedMotion.matches) {
      frame = requestAnimationFrame(render);
    }
  }

  function schedule() {
    if (!frame && !document.hidden) {
      frame = requestAnimationFrame(render);
    }
  }

  hero.addEventListener(
    "pointermove",
    event => {
      if (event.pointerType === "touch") return;
      const bounds = hero.getBoundingClientRect();
      targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      targetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
      schedule();
    },
    { passive: true }
  );

  hero.addEventListener("pointerleave", () => {
    targetX = 0;
    targetY = 0;
    schedule();
  });

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      lastTime = 0;
    } else {
      if (heroClip?.tagName === "VIDEO") heroClip.play().catch(() => {});
      if (deskClip?.tagName === "VIDEO") deskClip.play().catch(() => {});
      schedule();
    }
  });

  canPin.addEventListener("change", () => {
    updateAboutLink();
    schedule();
  });
  reducedMotion.addEventListener("change", () => {
    updateAboutLink();
    schedule();
  });

  updateAboutLink();
})();