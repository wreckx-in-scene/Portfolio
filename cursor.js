(() => {
  // 1. Soft lavender custom cursor orb with hover expansion
  const cursor = document.querySelector(".portfolio-cursor");
  if (cursor) {
    const enabled = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
    );
    let frame = null;
    let x, y, targetX, targetY;

    function animate() {
      frame = null;
      x += (targetX - x) * 0.19;
      y += (targetY - y) * 0.19;
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      if (Math.hypot(targetX - x, targetY - y) > 0.25) {
        frame = requestAnimationFrame(animate);
      }
    }

    function hide() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      x = y = undefined;
      cursor.classList.remove("is-visible", "is-hovering");
    }

    window.addEventListener("pointermove", event => {
      if (!enabled.matches || event.pointerType !== "mouse") return;
      targetX = event.clientX;
      targetY = event.clientY;
      x ??= targetX;
      y ??= targetY;
      const interactive = Boolean(
        event.target.closest("a, button, input, textarea, select, [contenteditable]")
      );
      cursor.classList.add("is-visible");
      cursor.classList.toggle("is-hovering", interactive);
      if (frame === null) frame = requestAnimationFrame(animate);
    }, { passive: true });

    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);
    enabled.addEventListener("change", hide);
  }

  // 2. Vertical rolling text-swap hover animation on navbar & resume links
  document.querySelectorAll(".site-header nav a, .profile-resume").forEach(link => {
    if (link.classList.contains("roll-link")) return;
    const html = link.innerHTML.trim();
    if (!html) return;
    link.classList.add("roll-link");
    link.innerHTML = `<span class="roll-orig">${html}</span><span class="roll-clone" aria-hidden="true">${html}</span>`;
  });

  // 3. Subtle magnetic pull on lower-left social dock icons
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  document.querySelectorAll(".profile-socials a").forEach(icon => {
    icon.addEventListener("pointermove", event => {
      if (!finePointer.matches || event.pointerType !== "mouse") return;
      const rect = icon.getBoundingClientRect();
      const dx = (event.clientX - (rect.left + rect.width / 2)) * 0.28;
      const dy = (event.clientY - (rect.top + rect.height / 2)) * 0.28;
      icon.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.08)`;
    }, { passive: true });
    icon.addEventListener("pointerleave", () => {
      icon.style.transform = "";
    });
  });

  // 4. Viewport lavender edge polish & ambient fillers
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Top glowing scroll progress bar
  const scrollBar = document.createElement("div");
  scrollBar.className = "scroll-rail-top";
  scrollBar.setAttribute("aria-hidden", "true");
  document.body.appendChild(scrollBar);

  function updateScrollBar() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / max));
    scrollBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
  window.addEventListener("scroll", updateScrollBar, { passive: true });
  window.addEventListener("resize", updateScrollBar, { passive: true });
  updateScrollBar();

  // Soft floating lavender dust motes across the dark viewport
  if (!reduceMotion.matches) {
    const motesWrap = document.createElement("div");
    motesWrap.className = "ambient-motes";
    motesWrap.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 18; i++) {
      const m = document.createElement("span");
      m.className = "ambient-mote";
      const size = (1.8 + Math.random() * 2.6).toFixed(1);
      m.style.width = `${size}px`;
      m.style.height = `${size}px`;
      m.style.left = `${(Math.random() * 100).toFixed(1)}%`;
      m.style.animationDuration = `${(16 + Math.random() * 18).toFixed(1)}s`;
      m.style.animationDelay = `${(-Math.random() * 24).toFixed(1)}s`;
      m.style.setProperty("--mote-alpha", (0.2 + Math.random() * 0.34).toFixed(2));
      m.style.setProperty("--mote-drift", `${(-36 + Math.random() * 72).toFixed(0)}px`);
      motesWrap.appendChild(m);
    }
    document.body.appendChild(motesWrap);
  }

  // Kinetic monospace systems marquee between Hero/About & Capabilities
  const capabilities = document.querySelector("#capabilities");
  if (capabilities && !document.querySelector(".ambient-marquee")) {
    const marquee = document.createElement("div");
    marquee.className = "ambient-marquee";
    marquee.setAttribute("aria-hidden", "true");
    const items = [
      "Backend Systems",
      "Distributed Infra",
      "Go",
      "C++17",
      "gRPC",
      "Kafka",
      "PostgreSQL",
      "OIDC + PKCE",
      "libpcap",
      "HNSW Vector Search",
      "Zero-Downtime APIs"
    ];
    const row = items.map(t => `<span>${t}<i>◆</i></span>`).join("");
    marquee.innerHTML = `<div class="ambient-marquee__track">${row}${row}</div>`;
    capabilities.before(marquee);
  }

  // Glowing hairline diamond dividers before Work & Tech Stack
  ["#experience", "#projects", "#skills"].forEach(sel => {
    const el = document.querySelector(sel);
    if (el && !el.previousElementSibling?.classList.contains("ambient-divider")) {
      const div = document.createElement("div");
      div.className = "ambient-divider";
      div.setAttribute("aria-hidden", "true");
      el.before(div);
    }
  });

  // Right-edge minimal scroll-spy section rail
  const spySections = [
    { id: "home", label: "01" },
    { id: "capabilities", label: "02" },
    { id: "experience", label: "03" },
    { id: "projects", label: "04" },
    { id: "skills", label: "05" },
    { id: "contact", label: "06" }
  ].filter(s => document.getElementById(s.id));

  if (spySections.length >= 3 && !document.querySelector(".section-spy")) {
    const spy = document.createElement("nav");
    spy.className = "section-spy";
    spy.setAttribute("aria-label", "Section navigation");
    spy.innerHTML = spySections
      .map(s => `<a href="#${s.id}" data-spy="${s.id}">${s.label}</a>`)
      .join("");
    document.body.appendChild(spy);

    const links = Array.from(spy.querySelectorAll("a"));
    const io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            links.forEach(a =>
              a.classList.toggle("is-active", a.dataset.spy === entry.target.id)
            );
          }
        }
      },
      { rootMargin: "-38% 0px -52% 0px" }
    );
    spySections.forEach(s => {
      const target = document.getElementById(s.id);
      if (target) io.observe(target);
    });
  }
})();