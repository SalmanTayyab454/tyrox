(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Non-blocking web fonts: the stylesheet loads as media="print", then switches on here
     (done in this file rather than an inline onload="" so the CSP can forbid inline script). */
  document.querySelectorAll("link[data-async-css]").forEach((link) => {
    link.media = "all";
  });

  /* ---------- Scroll reveals ---------- */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const delay = Number(el.getAttribute("data-reveal-delay") || 0);
        window.setTimeout(() => {
          el.classList.add("is-visible");
          if (el.classList.contains("media-reveal")) el.classList.add("is-revealed");
          el.querySelectorAll(".media-reveal").forEach((media) => media.classList.add("is-revealed"));
        }, reduceMotion ? 0 : delay);
        revealObserver.unobserve(el);
      });
    },
    /* Avoid a large bottom rootMargin — short last sections (esp. footer) never
       intersect on tall 27–32" viewports and stay invisible forever. */
    { threshold: 0.06, rootMargin: "0px 0px -24px 0px" }
  );

  document.querySelectorAll("[data-reveal]").forEach((el) => {
    if (el.classList.contains("footer")) {
      el.classList.add("is-visible");
      return;
    }
    revealObserver.observe(el);
  });

  /* ---------- Sticky header ---------- */
  const topbar = document.querySelector(".topbar");
  const menuToggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".nav");
  const headerCta = document.querySelector(".header-cta");

  const onScroll = () => {
    topbar?.classList.toggle("scrolled", window.scrollY > 10);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  menuToggle?.addEventListener("click", () => {
    const open = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!open));
    nav?.classList.toggle("is-open", !open);
    headerCta?.classList.toggle("is-open", !open);
    document.body.classList.toggle("menu-open", !open);
  });

  const closeMobileNav = () => {
    menuToggle?.setAttribute("aria-expanded", "false");
    nav?.classList.remove("is-open");
    headerCta?.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  };

  nav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      closeMobileNav();
      document.querySelectorAll("[data-nav-dropdown].is-open").forEach((dd) => {
        dd.classList.remove("is-open");
        const btn = dd.querySelector(".nav-dropdown__toggle");
        const menu = dd.querySelector(".nav-dropdown__menu");
        btn?.setAttribute("aria-expanded", "false");
        menu?.setAttribute("hidden", "");
      });
    });
  });

  /* ---------- Our Doctors dropdown ---------- */
  document.querySelectorAll("[data-nav-dropdown]").forEach((dropdown) => {
    const toggle = dropdown.querySelector(".nav-dropdown__toggle");
    const menu = dropdown.querySelector(".nav-dropdown__menu");
    if (!toggle || !menu) return;

    const setOpen = (open) => {
      dropdown.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (open) menu.removeAttribute("hidden");
      else menu.setAttribute("hidden", "");
    };

    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = toggle.getAttribute("aria-expanded") !== "true";
      document.querySelectorAll("[data-nav-dropdown].is-open").forEach((other) => {
        if (other === dropdown) return;
        other.classList.remove("is-open");
        other.querySelector(".nav-dropdown__toggle")?.setAttribute("aria-expanded", "false");
        other.querySelector(".nav-dropdown__menu")?.setAttribute("hidden", "");
      });
      setOpen(willOpen);
    });
  });

  document.addEventListener("click", () => {
    document.querySelectorAll("[data-nav-dropdown].is-open").forEach((dropdown) => {
      dropdown.classList.remove("is-open");
      dropdown.querySelector(".nav-dropdown__toggle")?.setAttribute("aria-expanded", "false");
      dropdown.querySelector(".nav-dropdown__menu")?.setAttribute("hidden", "");
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll("[data-nav-dropdown].is-open").forEach((dropdown) => {
      dropdown.classList.remove("is-open");
      dropdown.querySelector(".nav-dropdown__toggle")?.setAttribute("aria-expanded", "false");
      dropdown.querySelector(".nav-dropdown__menu")?.setAttribute("hidden", "");
    });
  });

  /* ---------- Live Google stats + one-shot counters ---------- */
  const statsSection = document.querySelector("[data-stats-section]");
  let statsReady = false;
  let statsAnimated = false;

  const formatCount = (value, decimals) => {
    if (decimals > 0) return Number(value).toFixed(decimals);
    const rounded = Math.round(Number(value));
    return rounded >= 1000 ? rounded.toLocaleString("en-US") : String(rounded);
  };

  const animateCount = (el) => {
    if (el.dataset.counted === "true") return;
    el.dataset.counted = "true";
    const target = Number(el.getAttribute("data-count") || 0);
    const decimals = Number(el.getAttribute("data-decimals") || 0);
    const from = Number(el.getAttribute("data-start") || 0);
    if (reduceMotion) {
      el.textContent = formatCount(target, decimals);
      return;
    }
    // Fast snappy count — shorter for small numbers, still quick for large ones
    const span = Math.abs(target - from);
    const duration = span >= 1000 ? 1100 : span >= 20 ? 900 : 700;
    const startTime = performance.now();
    el.textContent = formatCount(from, decimals);
    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Ease-out expo: races up early, settles on the final number
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const current = from + (target - from) * eased;
      el.textContent = formatCount(current, decimals);
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = formatCount(target, decimals);
      }
    };
    requestAnimationFrame(tick);
  };

  const runStatsAnimation = () => {
    if (statsAnimated || !statsReady) return;
    statsAnimated = true;
    statsSection
      ?.querySelectorAll("[data-count]")
      .forEach((el, index) => {
        window.setTimeout(() => animateCount(el), index * 90);
      });
  };

  const applyGoogleStats = (data) => {
    const rating = Number(data.rating || 0);
    const reviews = Number(data.reviews || 0);

    document.querySelectorAll('[data-google="rating"]').forEach((el) => {
      el.setAttribute("data-count", String(rating));
      el.setAttribute("data-decimals", "1");
      if (!statsAnimated) el.textContent = "0.0";
    });
    document.querySelectorAll('[data-google="reviews"]').forEach((el) => {
      el.setAttribute("data-count", String(reviews));
      el.removeAttribute("data-decimals");
      if (!statsAnimated) el.textContent = "0";
    });
    document.querySelectorAll('[data-google-display="rating"]').forEach((el) => {
      el.textContent = rating.toFixed(1);
    });
    document.querySelectorAll('[data-google-display="reviews"]').forEach((el) => {
      el.textContent = String(reviews);
    });

    const stars = document.querySelector("#reviews .stars");
    if (stars) {
      const filled = Math.round(rating);
      stars.textContent = "★".repeat(filled) + "☆".repeat(Math.max(0, 5 - filled));
      stars.setAttribute("aria-label", `${rating.toFixed(1)} out of 5 stars`);
    }
  };

  // The site is static (GitHub Pages), so there is no live stats endpoint: the
  // rating and review count written in the HTML are used. To show live numbers
  // later, fetch them here and pass them to applyGoogleStats().
  const loadGoogleStats = () => {
    statsReady = true;
    if (statsSection?.classList.contains("is-in-view")) runStatsAnimation();
  };

  if (statsSection) {
    const statsObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          statsSection.classList.add("is-in-view");
          runStatsAnimation();
          statsObserver.unobserve(statsSection);
        });
      },
      { threshold: 0.35 }
    );
    statsObserver.observe(statsSection);
  }

  loadGoogleStats();

  /* ---------- Hero HQ lazy load + slider (+ deferred video) ---------- */
  const heroRoot = document.querySelector("[data-hero-slider]");
  const markReady = () => {
    document.body.classList.remove("is-booting");
    document.body.classList.add("is-ready");
  };

  const heroAssetExists = (url) =>
    new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = url;
      window.setTimeout(() => done(false), 2000);
    });

  /** Prefer data-hero-images="1,4,5,6"; otherwise probe hero1.jpg … heroN.jpg */
  const discoverHeroImages = async (max = 12) => {
    const slidesRoot = heroRoot?.querySelector("[data-hero-slides]");
    const declared = (slidesRoot?.getAttribute("data-hero-images") || "")
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (declared.length) return declared.map((n) => ({ n, ext: ".jpg" }));

    const found = await Promise.all(
      Array.from({ length: max }, async (_, i) => {
        const n = i + 1;
        return (await heroAssetExists(`images/hero${n}.jpg`)) ? { n, ext: ".jpg" } : null;
      })
    );
    return found.filter(Boolean);
  };

  const buildHeroImageSlides = (entries) => {
    const slidesRoot = heroRoot?.querySelector("[data-hero-slides]");
    const videoSlide = heroRoot?.querySelector("[data-hero-video]");
    if (!slidesRoot || !entries.length) return;

    // The first slide may already be in the HTML (data-hero-static) so it paints
    // before this script runs; keep it when it matches the first entry.
    let staticSlide = slidesRoot.querySelector("[data-hero-static]");
    const firstN = entries.length ? (typeof entries[0] === "number" ? entries[0] : entries[0].n) : null;
    if (staticSlide && String(firstN) !== staticSlide.getAttribute("data-hero-static")) {
      staticSlide.remove();
      staticSlide = null;
    }

    // Clear any previously injected image slides (keep video and static slides)
    [
      ...slidesRoot.querySelectorAll("[data-hero-slide]:not([data-hero-video]):not([data-hero-static])"),
    ].forEach((el) => el.remove());

    entries.forEach((entry, i) => {
      if (i === 0 && staticSlide) return;
      const n = typeof entry === "number" ? entry : entry.n;
      const ext = typeof entry === "number" ? ".jpg" : entry.ext;
      // Optimised WebP renditions (1280w / 2560w); originals stay as the probe fallback
      const src = ext === ".jpg" ? `images/hero${n}-2560.webp` : `images/hero${n}${ext}`;
      const srcset = ext === ".jpg" ? `images/hero${n}-1280.webp 1280w, images/hero${n}-2560.webp 2560w` : "";
      const figure = document.createElement("figure");
      figure.className = `hero-slide${i === 0 ? " is-active" : ""}`;
      figure.setAttribute("data-hero-slide", "");
      figure.innerHTML = `
        <img class="hero-lqip" src="images/hero${n}-lqip.webp" alt="" width="48" height="27" />
        <img class="hero-photo" data-src="${src}"${srcset ? ` data-srcset="${srcset}" sizes="100vw"` : ""} alt="" width="2560" height="1440" decoding="async"${
          i > 0 ? ' loading="lazy"' : ""
        } />
      `;
      const lqip = figure.querySelector(".hero-lqip");
      lqip?.addEventListener("error", () => lqip.remove(), { once: true });
      if (videoSlide) slidesRoot.insertBefore(figure, videoSlide);
      else slidesRoot.appendChild(figure);
    });
  };

  const loadHeroSlide = (slide) =>
    new Promise((resolve) => {
      if (!slide || slide.classList.contains("is-loaded")) {
        resolve(slide);
        return;
      }
      if (slide.hasAttribute("data-hero-video")) {
        slide.classList.add("is-loaded");
        resolve(slide);
        return;
      }
      const photo = slide.querySelector(".hero-photo");
      const src = photo?.getAttribute("data-src");
      if (!photo || !src) {
        slide.classList.add("is-loaded");
        resolve(slide);
        return;
      }
      const finish = () => {
        requestAnimationFrame(() => {
          slide.classList.add("is-loaded");
          resolve(slide);
        });
      };
      photo.addEventListener("load", finish, { once: true });
      photo.addEventListener("error", finish, { once: true });
      const srcset = photo.getAttribute("data-srcset");
      if (srcset) {
        photo.srcset = srcset;
        photo.removeAttribute("data-srcset");
      }
      photo.src = src;
      photo.removeAttribute("data-src");
      if (photo.complete) finish();
    });

  if (heroRoot) {
    const dotsWrap = heroRoot.querySelector("[data-hero-dots]");
    const prev = heroRoot.querySelector(".hero-prev");
    const next = heroRoot.querySelector(".hero-next");
    const videoSlide = heroRoot.querySelector("[data-hero-video]");
    let index = 0;
    let timer;
    let started = false;
    let videoReady = false;

    const getSlides = () =>
      [...heroRoot.querySelectorAll("[data-hero-slide]")].filter(
        (slide) => !slide.hasAttribute("hidden")
      );

    const pauseAllHeroVideos = () => {
      heroRoot.querySelectorAll(".hero-video").forEach((video) => {
        try {
          video.pause();
        } catch (_) {
          /* ignore */
        }
      });
    };

    const playActiveVideo = () => {
      const active = getSlides()[index];
      if (!active?.hasAttribute("data-hero-video") || !videoReady || reduceMotion) return;
      const video = active.querySelector(".hero-video");
      if (!video) return;
      const play = video.play();
      if (play?.catch) play.catch(() => {});
    };

    const renderDots = () => {
      if (!dotsWrap) return;
      const slides = getSlides();
      dotsWrap.innerHTML = slides
        .map((_, i) => {
          const isVideo = slides[i].hasAttribute("data-hero-video");
          const label = isVideo ? "Show hero video" : `Show hero image ${i + 1}`;
          return `<button type="button" aria-label="${label}" ${
            i === index ? 'class="is-active"' : ""
          }></button>`;
        })
        .join("");
      [...dotsWrap.children].forEach((dot, i) => {
        dot.addEventListener("click", () => go(i));
      });
    };

    const go = async (nextIndex) => {
      const slides = getSlides();
      if (!slides.length) return;
      pauseAllHeroVideos();
      const next = ((nextIndex % slides.length) + slides.length) % slides.length;
      if (next === index && slides[next]?.classList.contains("is-active")) {
        restart();
        return;
      }

      // Prefetch next image fully before crossfading so the fade never hits a blank frame
      await loadHeroSlide(slides[next]);
      loadHeroSlide(slides[(next + 1) % slides.length]);

      const prev = slides[index];
      index = next;
      slides.forEach((slide, i) => {
        slide.classList.toggle("is-active", i === index);
        slide.classList.toggle("is-leaving", slide === prev && i !== index);
      });
      window.setTimeout(() => {
        prev?.classList.remove("is-leaving");
      }, 1900);

      renderDots();
      playActiveVideo();
      restart();
    };

    const restart = () => {
      clearInterval(timer);
      if (reduceMotion || !started) return;
      const active = getSlides()[index];
      const dwell = active?.hasAttribute("data-hero-video") ? 12000 : 7000;
      timer = setInterval(() => go(index + 1), dwell);
    };

    const enableHeroVideo = () => {
      if (!videoSlide || reduceMotion || videoReady) return;
      // The clip is about 5 MB: skip it on phones, Data Saver and slow connections
      const conn = navigator.connection;
      if (conn?.saveData || /(^|-)2g$|^3g$/.test(conn?.effectiveType || "")) return;
      if (window.matchMedia("(max-width: 720px)").matches) return;
      const video = videoSlide.querySelector(".hero-video");
      if (!video) return;

      const mp4 = video.getAttribute("data-src-mp4");
      const webm = video.getAttribute("data-src-webm");
      if (!mp4 && !webm) return;

      // Probe the preferred file first so a missing optional .webm doesn't block .mp4
      const candidates = [mp4, webm].filter(Boolean);

      const tryEnable = async () => {
        let chosen = null;
        for (const url of candidates) {
          try {
            const res = await fetch(url, { method: "HEAD", cache: "no-store" });
            if (res.ok) {
              chosen = url;
              break;
            }
          } catch (_) {
            /* try next */
          }
        }
        if (!chosen) return;

        video.textContent = "";
        const source = document.createElement("source");
        source.src = chosen;
        source.type = chosen.endsWith(".webm") ? "video/webm" : "video/mp4";
        video.appendChild(source);

        const markVideoReady = () => {
          if (videoReady) return;
          videoReady = true;
          videoSlide.removeAttribute("hidden");
          videoSlide.classList.add("is-loaded", "is-video-ready");
          renderDots();
          if (started) restart();
        };

        video.addEventListener("loadeddata", markVideoReady, { once: true });
        video.addEventListener("canplay", markVideoReady, { once: true });
        video.load();
      };

      tryEnable();
    };

    prev?.addEventListener("click", () => go(index - 1));
    next?.addEventListener("click", () => go(index + 1));

    const startHero = async () => {
      const heroEntries = await discoverHeroImages(40);
      buildHeroImageSlides(heroEntries.length ? heroEntries : [1]);

      // LQIP first → HQ blur-up → elegant text cascade
      const slides = getSlides();
      await loadHeroSlide(slides[0]);
      renderDots();
      // Only warm the next slide, and only once the page has finished loading;
      // go() prefetches one slide ahead from then on, so we never pull all
      // slides up front and compete with above-the-fold content.
      const warmNext = () => {
        const idle = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 600));
        idle(() => loadHeroSlide(slides[1]));
      };
      if (document.readyState === "complete") warmNext();
      else window.addEventListener("load", warmNext, { once: true });
      if (reduceMotion) {
        markReady();
        started = true;
        go(0);
        return;
      }
      window.setTimeout(() => {
        markReady();
        started = true;
        restart();
      }, 280);
    };

    startHero();

    // Video only mounts after the full page (images, CSS, fonts) has loaded
    const onSiteFullyLoaded = () => {
      window.setTimeout(enableHeroVideo, 250);
    };
    if (document.readyState === "complete") onSiteFullyLoaded();
    else window.addEventListener("load", onSiteFullyLoaded, { once: true });
  } else {
    markReady();
  }

  /* ---------- Lazy-load below-fold images with reveal ---------- */
  document.querySelectorAll("img[loading='lazy']").forEach((img) => {
    if (img.closest(".hero-slide")) return;
    // Doctor profile thumbs/cards: skip blur fade (hurts LCP/CLS diagnostics)
    if (img.closest(".doc-other, .doc-hero")) return;
    img.classList.add("lazy-img");
    const reveal = () => img.classList.add("is-lazy-shown");
    if (img.complete) {
      reveal();
      return;
    }
    img.addEventListener("load", reveal, { once: true });
  });

  /* ---------- Shared carousel helper (native swipe + snap) ---------- */
  const createCarousel = ({
    trackSelector,
    sliderSelector,
    dotsSelector,
    prevSelector,
    nextSelector,
    cardSelector,
  }) => {
    const track = document.querySelector(trackSelector);
    const slider = document.querySelector(sliderSelector);
    const dots = document.querySelector(dotsSelector);
    const prev = document.querySelector(prevSelector);
    const next = document.querySelector(nextSelector);
    if (!track || !slider) return;

    let page = 0;
    let dotCount = -1;
    let scrollLock = false;
    const cards = () => [...track.querySelectorAll(cardSelector)];

    const gapPx = () => {
      const style = getComputedStyle(track);
      return parseFloat(style.columnGap || style.gap) || 20;
    };

    const stepSize = () => {
      const first = cards()[0];
      if (!first) return slider.clientWidth;
      return first.getBoundingClientRect().width + gapPx();
    };

    const perPage = () => {
      const first = cards()[0];
      if (!first) return 1;
      return Math.max(1, Math.round((slider.clientWidth + gapPx()) / stepSize()));
    };

    const pageCount = () => Math.max(1, Math.ceil(cards().length / perPage()));

    const maxScroll = () => Math.max(0, slider.scrollWidth - slider.clientWidth);

    // The last page can't scroll a full page width (e.g. 4 cards, 3 per view),
    // so clamp every page's offset to the end of the track.
    const offsetFor = (p) => Math.min(p * stepSize() * perPage(), maxScroll());

    const updateArrows = () => {
      const total = pageCount();
      const atStart = page <= 0;
      const atEnd = page >= total - 1;
      if (prev) {
        prev.hidden = atStart;
        prev.setAttribute("aria-disabled", String(atStart));
      }
      if (next) {
        next.hidden = atEnd;
        next.setAttribute("aria-disabled", String(atEnd));
      }
    };

    const syncDots = () => {
      if (!dots) return;
      const total = pageCount();
      if (total !== dotCount) {
        dotCount = total;
        dots.innerHTML = Array.from({ length: total }, (_, i) => {
          return `<button type="button" aria-label="Go to slide ${i + 1}"></button>`;
        }).join("");
        [...dots.children].forEach((dot, i) => {
          dot.addEventListener("click", () => go(i));
        });
      }
      [...dots.children].forEach((dot, i) => {
        dot.classList.toggle("is-active", i === page);
        dot.setAttribute("aria-current", i === page ? "true" : "false");
      });
    };

    const go = (nextPage, behavior = "smooth") => {
      const total = pageCount();
      page = Math.max(0, Math.min(total - 1, nextPage));
      scrollLock = true;
      slider.scrollTo({ left: offsetFor(page), behavior });
      syncDots();
      updateArrows();
      window.setTimeout(() => {
        scrollLock = false;
      }, behavior === "smooth" ? 450 : 0);
    };

    const syncFromScroll = () => {
      if (scrollLock) return;
      if (stepSize() <= 0) return;
      // Pick the page whose (clamped) offset is closest to where we are
      const total = pageCount();
      const left = slider.scrollLeft;
      let nextPage = 0;
      let best = Infinity;
      for (let p = 0; p < total; p += 1) {
        const dist = Math.abs(offsetFor(p) - left);
        if (dist < best) {
          best = dist;
          nextPage = p;
        }
      }
      if (nextPage === page) return;
      page = nextPage;
      syncDots();
      updateArrows();
    };

    prev?.addEventListener("click", () => {
      if (page > 0) go(page - 1);
    });
    next?.addEventListener("click", () => {
      if (page < pageCount() - 1) go(page + 1);
    });
    slider.addEventListener("scroll", syncFromScroll, { passive: true });
    window.addEventListener("resize", () => go(Math.min(page, pageCount() - 1), "auto"));
    go(0, "auto");
  };

  createCarousel({
    trackSelector: "[data-doctor-track]",
    sliderSelector: "[data-doctor-slider]",
    dotsSelector: "[data-doctor-dots]",
    prevSelector: "[data-doctor-prev]",
    nextSelector: "[data-doctor-next]",
    cardSelector: ".doctor-card",
  });

  createCarousel({
    trackSelector: "[data-review-track]",
    sliderSelector: "[data-review-slider]",
    dotsSelector: "[data-review-dots]",
    prevSelector: "[data-review-prev]",
    nextSelector: "[data-review-next]",
    cardSelector: ".review-card",
  });

  /* ---------- Doctor card flip (tap on touch devices; ignore swipes) ---------- */
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const doctorSliderEl = document.querySelector("[data-doctor-slider]");
  let doctorSliderScrolling = false;
  let doctorScrollTimer = 0;
  doctorSliderEl?.addEventListener(
    "scroll",
    () => {
      doctorSliderScrolling = true;
      window.clearTimeout(doctorScrollTimer);
      doctorScrollTimer = window.setTimeout(() => {
        doctorSliderScrolling = false;
      }, 180);
    },
    { passive: true }
  );

  document.querySelectorAll(".doctor-card").forEach((card) => {
    let pointerX = 0;
    let pointerY = 0;
    let moved = false;

    card.addEventListener("pointerdown", (event) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      moved = false;
    });
    card.addEventListener("pointermove", (event) => {
      if (Math.abs(event.clientX - pointerX) > 10 || Math.abs(event.clientY - pointerY) > 10) {
        moved = true;
      }
    });
    card.addEventListener("click", (event) => {
      if (moved || doctorSliderScrolling) return;
      if (event.target.closest("a, button")) return;
      if (canHover.matches) return;
      card.classList.toggle("is-flipped");
    });
  });
})();
