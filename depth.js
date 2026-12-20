/* TYROX depth layer: 3D brand mark, pointer tilt on cards, hero parallax.
   Loaded after script.js. Pure progressive enhancement: without it the page
   renders the same, just flat.

   Performance notes
   - Hero parallax writes `translate` / `scale` straight onto the two elements
     it moves, never a custom property on .hero (that would restyle the whole
     hero subtree on every scroll frame).
   - Every loop animation (3D mark, hero Ken Burns) is paused while off-screen
     or while the tab is hidden.
   - All pointer / scroll work is coalesced into one rAF per frame. */
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ---------- Extruded 3D TYROX mark ----------
     The logo is stacked as thin slices along Z: the back slices are darkened
     so the stack reads as a solid, bevelled object when it sways. */
  const SLICES = 9;
  document.querySelectorAll("[data-mark3d]").forEach((el) => {
    const src = el.getAttribute("data-mark3d");
    let html = '<div class="mark3d__spin">';
    for (let i = 0; i < SLICES; i += 1) {
      const isFront = i === SLICES - 1;
      html += `<img class="mark3d__slice${isFront ? " mark3d__slice--front" : ""}" src="${src}" alt="" width="320" height="320" decoding="async" loading="lazy" style="--i:${i}" />`;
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

  /* ---------- Hero: pointer parallax + scroll depth ---------- */
  const hero = document.querySelector(".hero");
  const heroMedia = hero?.querySelector(".hero-media");
  const heroPanel = hero?.querySelector(".hero-panel");
  if (!hero || !heroMedia || !heroPanel) return;

  const desktop = window.matchMedia("(min-width: 768px)");
  let mx = 0;
  let my = 0;
  let scrollProgress = 0;
  let heroHeight = hero.offsetHeight || 1;
  let frame = 0;
  let lastMedia = "";
  let lastPanel = "";

  const paintHero = () => {
    frame = 0;
    const media = `${(1 + scrollProgress * 0.06).toFixed(4)}`;
    if (media !== lastMedia) {
      heroMedia.style.scale = media;
      lastMedia = media;
    }
    if (!desktop.matches) return;
    const panel = `${(mx * -10).toFixed(1)}px ${(my * -8 + scrollProgress * -50).toFixed(1)}px`;
    if (panel !== lastPanel) {
      heroPanel.style.translate = panel;
      lastPanel = panel;
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paintHero);
  };

  if (finePointer) {
    let rect = null;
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
  }

  const onScroll = () => {
    const next = Math.min(1, Math.max(0, window.scrollY / heroHeight));
    // Once the hero is fully scrolled past, stop doing work
    if (next === scrollProgress) return;
    scrollProgress = next;
    schedule();
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener(
    "resize",
    () => {
      heroHeight = hero.offsetHeight || 1;
      if (!desktop.matches) {
        heroPanel.style.translate = "";
        lastPanel = "";
      }
      onScroll();
    },
    { passive: true }
  );
  onScroll();
})();
