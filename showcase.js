(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // --- Pinned Horizontal Work Rail with damped scrub ---
  const showcase = document.querySelector(".work-showcase");
  if (showcase) {
    const stage = showcase.querySelector(".work-stage");
    const rail = stage?.querySelector(".work-rail");
    const controls = stage?.querySelector(".work-controls");
    const pinned = window.matchMedia(
      "(min-width: 1000px) and (min-height: 720px) and (prefers-reduced-motion: no-preference)"
    );

    if (stage && rail && controls) {
      let frame = null;
      let targetScroll = 0;
      let currentScroll = 0;

      function getTargetScroll() {
        const travel = Math.max(0, rail.scrollWidth - rail.clientWidth);
        const top = parseFloat(getComputedStyle(stage).top) || 90;
        return Math.max(0, Math.min(travel, top - showcase.getBoundingClientRect().top));
      }

      function tickRail() {
        frame = null;
        if (!pinned.matches) return;
        targetScroll = getTargetScroll();
        currentScroll += (targetScroll - currentScroll) * 0.14;
        if (Math.abs(targetScroll - currentScroll) < 0.5) {
          currentScroll = targetScroll;
          rail.scrollLeft = currentScroll;
          return;
        }
        rail.scrollLeft = currentScroll;
        frame = requestAnimationFrame(tickRail);
      }

      function scheduleRail() {
        if (frame === null && pinned.matches) {
          frame = requestAnimationFrame(tickRail);
        }
      }

      function layoutRail() {
        const travel = Math.max(0, rail.scrollWidth - rail.clientWidth);
        const pin = pinned.matches && travel > 0;
        showcase.classList.toggle("work-pinned", pin);
        showcase.style.setProperty("--work-travel", pin ? `${travel}px` : "0px");
        controls.hidden = travel === 0;
        if (pin) {
          currentScroll = rail.scrollLeft;
          scheduleRail();
        }
      }

      controls.addEventListener("click", event => {
        const button = event.target.closest("[data-work-direction]");
        if (!button) return;
        const firstCard = rail.querySelector(".work-card");
        const cardWidth = firstCard ? firstCard.offsetWidth : 380;
        const delta = Number(button.dataset.workDirection) * cardWidth;
        if (!showcase.classList.contains("work-pinned")) {
          rail.scrollBy({ left: delta, behavior: reducedMotion.matches ? "auto" : "smooth" });
          return;
        }
        const top = parseFloat(getComputedStyle(stage).top) || 90;
        const target = Math.max(
          0,
          Math.min(rail.scrollWidth - rail.clientWidth, getTargetScroll() + delta)
        );
        window.scrollTo({
          top: window.scrollY + showcase.getBoundingClientRect().top - top + target,
          behavior: "smooth"
        });
      });

      window.addEventListener("scroll", scheduleRail, { passive: true });
      pinned.addEventListener("change", layoutRail);
      new ResizeObserver(layoutRail).observe(rail);
      rail.querySelectorAll("img").forEach(img => {
        if (!img.complete) img.addEventListener("load", layoutRail, { once: true });
      });
      layoutRail();
    }
  }

  // --- Scroll-linked Experience Timeline ---
  const experience = document.querySelector(".experience-list");
  if (experience) {
    let timelineFrame = null;

    function updateTimeline() {
      timelineFrame = null;
      const bounds = experience.getBoundingClientRect();
      const travelled = window.innerHeight * 0.76 - bounds.top;
      const progress = reducedMotion.matches
        ? 1
        : Math.max(0, Math.min(1, travelled / Math.max(1, bounds.height)));
      experience.style.setProperty("--timeline-progress", String(progress));
    }

    function scheduleTimeline() {
      if (timelineFrame === null) timelineFrame = requestAnimationFrame(updateTimeline);
    }

    window.addEventListener("scroll", scheduleTimeline, { passive: true });
    window.addEventListener("resize", scheduleTimeline);
    reducedMotion.addEventListener("change", scheduleTimeline);
    scheduleTimeline();
  }

  // --- Staggered Section Scroll Reveals ---
  const revealItems = document.querySelectorAll("[data-reveal]");
  if (revealItems.length && "IntersectionObserver" in window && !reducedMotion.matches) {
    const revealObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-inview");
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.08 }
    );
    revealItems.forEach(el => {
      el.classList.add("reveal-ready");
      revealObserver.observe(el);
    });
  } else {
    revealItems.forEach(el => el.classList.add("is-inview"));
  }

  // --- Lazy Tech-Stack Background Video ---
  const stackVideo = document.querySelector(".stack-video");
  if (stackVideo && "IntersectionObserver" in window) {
    let stackNearby = false;

    function updateStackVideo() {
      if (stackNearby && !reducedMotion.matches && !document.hidden) {
        stackVideo.play().catch(() => {});
      } else {
        stackVideo.pause();
      }
    }

    new IntersectionObserver(
      ([entry]) => {
        stackNearby = entry.isIntersecting;
        updateStackVideo();
      },
      { rootMargin: "180px 0px" }
    ).observe(stackVideo.parentElement);

    reducedMotion.addEventListener("change", updateStackVideo);
    document.addEventListener("visibilitychange", updateStackVideo);
  }

  // --- Contact Footer Reveal ---
  const contact = document.querySelector("#contact");
  if (contact && "IntersectionObserver" in window && !reducedMotion.matches) {
    contact.classList.add("reveal-pending");
    const contactObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        contact.classList.remove("reveal-pending");
        contact.classList.add("is-revealed");
        contactObserver.disconnect();
      },
      { rootMargin: "0px 0px -18% 0px" }
    );
    contactObserver.observe(contact);
  }
})();