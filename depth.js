/* TYROX depth layer: 3D brand mark, pointer tilt on cards, hero parallax.
   Loaded after script.js. Pure progressive enhancement: without it the page
   renders the same, just flat.

   Performance notes
   - Nothing is tied to scroll position: scrolling stays on the compositor,
     so JS can never make it lag a frame behind.
   - Hero pointer parallax writes `translate` straight onto the panel only.
   - Every loop animation (3D mark, hero Ken Burns) is paused while off-screen
     or while the tab is hidden.
   - The Google Maps embed is only mounted once the user pauses scrolling
     near it, so its heavy script never lands mid-scroll. */
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ---------- Extruded 3D TYROX mark ----------
     The logo is stacked as thin slices along Z: the back slices are darkened
     so the stack reads as a solid, bevelled object when it sways. */
  const SLICES = 7;
  document.querySelectorAll("[data-mark3d]").forEach((el) => {
    const src = el.getAttribute("data-mark3d");
    // Back slices use a pre-darkened copy: same look, no per-layer filters
    const side = src.replace(/\.webp$/, "-side.webp");
    let html = '<div class="mark3d__spin">';
    for (let i = 0; i < SLICES; i += 1) {
      const isFront = i === SLICES - 1;
      html += `<img class="mark3d__slice${isFront ? " mark3d__slice--front" : ""}" src="${isFront ? src : side}" alt="" width="320" height="320" decoding="async" loading="lazy" style="--i:${i}" />`;
    }
    el.innerHTML = `${html}</div>`;
    el.style.setProperty("--slices", String(SLICES));
  });

  /* ---------- Pause loop animations while off-screen ---------- */
  const loopers = document.querySelectorAll(".cross3d-stage, .hero");
  if ("IntersectionObserver" in window && loopers.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
        });
      },
      { rootMargin: "120px 0px" }
    );
    loopers.forEach((el) => io.observe(el));
  }
  document.addEventListener("visibilitychange", () => {
    document.documentElement.classList.toggle("is-tab-hidden", document.hidden);
  });

  /* ---------- Google Maps: mount when near the viewport and scrolling has paused ---------- */
  const mapFrame = document.querySelector(".map-frame iframe[data-src]");
  if (mapFrame && "IntersectionObserver" in window) {
    let near = false;
    let idleTimer = 0;
    const mount = () => {
      if (!near || !mapFrame.hasAttribute("data-src")) return;
      mapFrame.src = mapFrame.getAttribute("data-src");
      mapFrame.removeAttribute("data-src");
      window.removeEventListener("scroll", onScrollIdle);
      mapObserver.disconnect();
    };
    const onScrollIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(mount, 350);
    };
    const mapObserver = new IntersectionObserver(
      (entries) => {
        near = entries.some((entry) => entry.isIntersecting);
        if (near) onScrollIdle();
      },
      { rootMargin: "600px 0px" }
    );
    mapObserver.observe(mapFrame);
    window.addEventListener("scroll", onScrollIdle, { passive: true });
  } else if (mapFrame) {
    mapFrame.src = mapFrame.getAttribute("data-src");
  }

  if (reduceMotion) return;

  /* ---------- Pointer tilt on cards ---------- */
  if (finePointer) {
    document.querySelectorAll("[data-tilt]").forEach((el) => {
      const max = parseFloat(el.getAttribute("data-tilt-max") || "6");
      let frame = 0;
      let rect = null;
      let px = 0;
      let py = 0;

      const paint = () => {
        frame = 0;
        if (!rect) return;
        const x = (px - rect.left) / rect.width;
        const y = (py - rect.top) / rect.height;
        el.style.setProperty("--rx", `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
      };

      el.addEventListener("pointerenter", () => {
        // Measure once per hover instead of on every move (avoids layout thrash)
        rect = el.getBoundingClientRect();
        el.classList.add("is-tilting");
      });

      el.addEventListener("pointermove", (event) => {
        px = event.clientX;
        py = event.clientY;
        if (!frame) frame = requestAnimationFrame(paint);
      });

      el.addEventListener("pointerleave", () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        rect = null;
        el.classList.remove("is-tilting");
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      });
    });
  }

  /* ---------- Hero: pointer parallax (desktop) ---------- */
  const hero = document.querySelector(".hero");
  const heroPanel = hero?.querySelector(".hero-panel");
  if (!hero || !heroPanel || !finePointer) return;

  const desktop = window.matchMedia("(min-width: 768px)");
  let rect = null;
  let mx = 0;
  let my = 0;
  let frame = 0;

  const paint = () => {
    frame = 0;
    heroPanel.style.translate = desktop.matches
      ? `${(mx * -10).toFixed(1)}px ${(my * -8).toFixed(1)}px`
      : "";
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };

  hero.addEventListener("pointerenter", () => {
    rect = hero.getBoundingClientRect();
  });
  hero.addEventListener("pointermove", (event) => {
    if (!rect) rect = hero.getBoundingClientRect();
    mx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    my = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    schedule();
  });
  hero.addEventListener("pointerleave", () => {
    rect = null;
    mx = 0;
    my = 0;
    schedule();
  });
  // Page scroll moves the hero under a still pointer: re-measure lazily
  window.addEventListener("scroll", () => { rect = null; }, { passive: true });
})();
