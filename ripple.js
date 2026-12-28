/* TYROX hero water ripple.
   The hero photo ripples like a puddle under the cursor (and where a phone
   is tapped). Pure progressive enhancement: without WebGL, or with
   "reduce motion" switched on, nothing is added and the hero looks the same.

   How it works
   - A small height field (one cell per ~6 CSS px) runs the classic two-buffer
     wave equation on the CPU. That is cheap (about 40k cells) and needs no
     float-texture extensions, so it works on every WebGL1 device.
   - The heights go to the GPU as an 8-bit texture. A fragment shader turns
     their slope into a refraction offset and a soft highlight, and samples
     the hero photo (or video) that is on screen at that moment.
   - The canvas is transparent wherever the water is calm, so the real
     <img>/<video> (with its Ken Burns zoom) shows through untouched.
   - Nothing runs while the water is still, while the hero is off-screen,
     or while the tab is hidden. */
(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const hero = document.querySelector(".hero");
  const media = hero?.querySelector(".hero-media");
  const slidesRoot = media?.querySelector(".hero-slides");
  if (!hero || !media || !slidesRoot) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-ripple";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return;
  slidesRoot.after(canvas);

  /* ---------- Tuning ---------- */
  const CELL = 6; // CSS px per simulation cell
  const MAX_COLS = 280;
  const DAMPING = 0.982; // per step; lower = water settles sooner
  const STEP_MS = 1000 / 60; // fixed timestep, so 120 Hz screens ripple at the same speed
  const TRAIL_RADIUS = 3.2; // cells
  const TAP_RADIUS = 6.5;
  const HEIGHT_SCALE = 54; // height -> 8-bit texture units
  const REFRACTION = 0.07;
  const MAX_DPR = 1.5;

  /* ---------- Shaders ---------- */
  const vertexSrc = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }`;
  const fragmentSrc = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uHeight;
    uniform sampler2D uImage;
    uniform vec2 uTexel;
    uniform vec4 uMap;
    uniform float uHasImage;
    uniform float uRefraction;
    void main() {
      float hL = texture2D(uHeight, vUv - vec2(uTexel.x, 0.0)).r;
      float hR = texture2D(uHeight, vUv + vec2(uTexel.x, 0.0)).r;
      float hU = texture2D(uHeight, vUv - vec2(0.0, uTexel.y)).r;
      float hD = texture2D(uHeight, vUv + vec2(0.0, uTexel.y)).r;
      vec2 grad = vec2(hR - hL, hD - hU);
      float mag = length(grad);
      float alpha = smoothstep(0.006, 0.035, mag);
      if (alpha <= 0.0) {
        gl_FragColor = vec4(0.0);
        return;
      }
      // Light from the top-left: slopes facing it brighten, the others dim
      float light = clamp(dot(grad, vec2(-0.72, -0.69)) * 9.0, -1.0, 1.0);
      float spec = pow(max(light, 0.0), 3.0);
      vec3 color;
      if (uHasImage > 0.5) {
        vec2 uv = uMap.xy + (vUv + grad * uRefraction) * uMap.zw;
        color = texture2D(uImage, clamp(uv, 0.0, 1.0)).rgb;
        color *= 1.0 + light * 0.16;
        color += spec * 0.22;
        gl_FragColor = vec4(color * alpha, alpha);
      } else {
        // Photo not decoded yet: draw the highlights and shadows only
        float a = alpha * abs(light) * 0.32;
        color = light > 0.0 ? vec3(1.0) : vec3(0.0);
        gl_FragColor = vec4(color * a, a);
      }
    }`;

  const compile = (type, src) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, vertexSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSrc);
  const program = gl.createProgram();
  if (!vs || !fs) {
    canvas.remove();
    return;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    canvas.remove();
    return;
  }
  gl.useProgram(program);

  // One triangle that covers the whole canvas
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uni = (name) => gl.getUniformLocation(program, name);
  const uTexel = uni("uTexel");
  const uMap = uni("uMap");
  const uHasImage = uni("uHasImage");
  gl.uniform1i(uni("uHeight"), 0);
  gl.uniform1i(uni("uImage"), 1);
  gl.uniform1f(uni("uRefraction"), REFRACTION);

  const makeTexture = (unit) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const heightTex = makeTexture(0);
  const imageTex = makeTexture(1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  /* ---------- Height field ---------- */
  let cols = 0;
  let rows = 0;
  let cur = new Float32Array(0);
  let prev = new Float32Array(0);
  let bytes = new Uint8Array(0);

  const resize = () => {
    const w = media.clientWidth;
    const h = media.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const nextCols = Math.min(MAX_COLS, Math.max(16, Math.round(w / CELL)));
    const nextRows = Math.max(16, Math.round((h / w) * nextCols));
    if (nextCols !== cols || nextRows !== rows) {
      cols = nextCols;
      rows = nextRows;
      cur = new Float32Array(cols * rows);
      prev = new Float32Array(cols * rows);
      bytes = new Uint8Array(cols * rows).fill(128);
      gl.uniform2f(uTexel, 1 / cols, 1 / rows);
    }
  };

  const step = () => {
    let energy = 0;
    for (let y = 1; y < rows - 1; y += 1) {
      const row = y * cols;
      for (let x = 1; x < cols - 1; x += 1) {
        const i = row + x;
        let v = (cur[i - 1] + cur[i + 1] + cur[i - cols] + cur[i + cols]) * 0.5 - prev[i];
        v *= DAMPING;
        prev[i] = v;
        energy += v < 0 ? -v : v;
      }
    }
    const swap = cur;
    cur = prev;
    prev = swap;
    return energy / (cols * rows);
  };

  const drop = (cx, cy, radius, strength) => {
    const r = Math.ceil(radius);
    const x0 = Math.max(1, Math.floor(cx - r));
    const x1 = Math.min(cols - 2, Math.ceil(cx + r));
    const y0 = Math.max(1, Math.floor(cy - r));
    const y1 = Math.min(rows - 2, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d < 1) cur[y * cols + x] -= strength * (0.5 + 0.5 * Math.cos(Math.PI * d));
      }
    }
  };

  /* ---------- Which photo is on screen ---------- */
  let imageKey = "";
  let hasImage = false;

  const activeSource = () => {
    const slide = media.querySelector(".hero-slide.is-active");
    if (!slide) return null;
    const video = slide.querySelector(".hero-video");
    if (video && slide.classList.contains("is-video-ready") && video.readyState >= 2 && video.videoWidth) {
      return { el: video, w: video.videoWidth, h: video.videoHeight, key: "video", live: true };
    }
    const img = slide.querySelector(".hero-photo");
    if (img && img.complete && img.naturalWidth && slide.classList.contains("is-loaded")) {
      return { el: img, w: img.naturalWidth, h: img.naturalHeight, key: img.currentSrc || img.src, live: false };
    }
    return null;
  };

  const updateImage = (canvasRect) => {
    const src = activeSource();
    if (!src) {
      hasImage = false;
      return;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, imageTex);
    if (src.live || src.key !== imageKey) {
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src.el);
        imageKey = src.key;
      } catch {
        hasImage = false;
        imageKey = "";
        return;
      }
    }
    // Map canvas UV -> photo UV, following object-fit: cover and the live
    // Ken Burns transform (getBoundingClientRect includes the scale).
    const r = src.el.getBoundingClientRect();
    if (!r.width || !r.height) {
      hasImage = false;
      return;
    }
    const cover = Math.max(r.width / src.w, r.height / src.h);
    const fx = r.width / (src.w * cover);
    const fy = r.height / (src.h * cover);
    gl.uniform4f(
      uMap,
      ((canvasRect.left - r.left) / r.width - 0.5) * fx + 0.5,
      ((canvasRect.top - r.top) / r.height - 0.5) * fy + 0.5,
      (canvasRect.width / r.width) * fx,
      (canvasRect.height / r.height) * fy
    );
    hasImage = true;
  };

  /* ---------- Render loop: runs only while the water moves ---------- */
  let raf = 0;
  let last = 0;
  let acc = 0;
  let calmFrames = 0;
  let visible = true;

  const clear = () => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const frame = (now) => {
    raf = 0;
    if (!visible || document.hidden) {
      clear();
      return;
    }
    acc += Math.min(now - (last || now), 100);
    last = now;
    let energy = 1;
    let steps = 0;
    while (acc >= STEP_MS && steps < 4) {
      energy = step();
      acc -= STEP_MS;
      steps += 1;
    }

    for (let i = 0; i < cur.length; i += 1) {
      const v = 128 + cur[i] * HEIGHT_SCALE;
      bytes[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, heightTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, cols, rows, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);

    updateImage(canvas.getBoundingClientRect());
    gl.uniform1f(uHasImage, hasImage ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    calmFrames = steps && energy < 0.0015 ? calmFrames + 1 : 0;
    if (calmFrames > 20) {
      // Settled: zero the field so no faint residue lingers, then sleep
      cur.fill(0);
      prev.fill(0);
      calmFrames = 0;
      last = 0;
      acc = 0;
      clear();
      return;
    }
    raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    calmFrames = 0;
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };

  /* ---------- Pointer input ---------- */
  let lastX = null;
  let lastY = null;

  const toCells = (event) => {
    const rect = canvas.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * cols,
      ((event.clientY - rect.top) / rect.height) * rows,
    ];
  };

  hero.addEventListener(
    "pointermove",
    (event) => {
      if (!cols) return;
      const [x, y] = toCells(event);
      if (lastX === null) {
        lastX = x;
        lastY = y;
        return;
      }
      const dist = Math.hypot(x - lastX, y - lastY);
      if (dist < 0.4) return;
      // Faster strokes make bigger waves; drops are spaced along the path
      const strength = Math.min(dist / 5, 1) * 0.55;
      const n = Math.min(12, Math.ceil(dist / 1.5));
      for (let i = 1; i <= n; i += 1) {
        const t = i / n;
        drop(lastX + (x - lastX) * t, lastY + (y - lastY) * t, TRAIL_RADIUS, strength / Math.sqrt(n));
      }
      lastX = x;
      lastY = y;
      wake();
    },
    { passive: true }
  );

  hero.addEventListener(
    "pointerdown",
    (event) => {
      if (!cols) return;
      const [x, y] = toCells(event);
      drop(x, y, TAP_RADIUS, 1.4);
      lastX = x;
      lastY = y;
      wake();
    },
    { passive: true }
  );

  const forget = () => {
    lastX = null;
    lastY = null;
  };
  hero.addEventListener("pointerleave", forget, { passive: true });
  hero.addEventListener("pointercancel", forget, { passive: true });
  window.addEventListener("scroll", forget, { passive: true });

  /* ---------- Lifecycle ---------- */
  resize();
  if ("ResizeObserver" in window) new ResizeObserver(() => { resize(); wake(); }).observe(media);
  else window.addEventListener("resize", resize);

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (!visible) forget();
    }).observe(hero);
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    canvas.remove();
  });
})();
