/* SceneTrace photo atlas. Layout and hit-testing use the same CSS-pixel coordinates. */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const isCamera = item => item.source === "raise" || item.source === "RAISE";

  function hash(text) {
    let value = 2166136261;
    for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return value >>> 0;
  }

  function randomSequence(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function pack(items, width, height, core) {
    if (!items.length || width < 1 || height < 1) return [];
    const cx = width / 2, cy = height / 2;
    const n = items.length;
    const random = randomSequence(602);
    const spacing = Math.sqrt(width * height / Math.max(n, 18));
    const points = [];
    // A staggered, jittered set of candidates follows five curved currents.
    // The allowed radius is progressively constrained by each placed neighbour.
    const step = Math.max(3.5, Math.sqrt(width * height / Math.max(1600, n * 27)));
    for (let row = 0; row * step < height; row++) {
      for (let col = 0; col * step < width; col++) {
        const x = (col + .25 + (row % 2) * .43 + .24 * random()) * step;
        const y = (row + .25 + .25 * random()) * step;
        const dx = x - cx, dy = y - cy;
        const clearance = Math.min(x, width - x, y, height - y,
          Math.hypot(dx, dy) - core - 2);
        if (clearance < 2) continue;
        const d = Math.hypot(dx / (width * .51), dy / (height * .80));
        const a = Math.atan2(dy / (height * .55), dx / (width * .43));
        const current = (1 + Math.cos(5 * (a - 1.82 * d))) * .5;
        const taper = Math.pow(Math.max(0, 1 - d / 1.16), 1.13);
        const target = spacing * (.32 + 1.15 * taper) * (.77 + .38 * current)
          * (.88 + random() * .23);
        points.push({x, y, cap: Math.min(clearance, target), weight: .87 + .23 * random()});
      }
    }
    const slots = [];
    for (let i = 0; i < n && points.length; i++) {
      let winner = 0, best = -Infinity;
      for (let j = 0; j < points.length; j++) {
        const score = points[j].cap * points[j].weight;
        if (score > best) { best = score; winner = j; }
      }
      const p = points[winner];
      points[winner] = points[points.length - 1];
      points.pop();
      const r = Math.max(1, p.cap);
      slots.push({x: p.x, y: p.y, r, distance: Math.hypot(p.x - cx, p.y - cy)});
      // Give the smaller circle up to 38% peripheral overlap.
      for (const q of points) {
        const dx = p.x - q.x, dy = p.y - q.y;
        if (Math.abs(dx) > r + q.cap || Math.abs(dy) > r + q.cap) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        q.cap = Math.min(q.cap, (d - r) / .62, d - .62 * r);
      }
    }

    const ranked = items.map(item => ({item, rank: hash(String(item.id) + "/atlas")}))
      .sort((a,b) => a.rank - b.rank).map(v => v.item);
    const focal = ranked.filter(isCamera).slice(0, Math.min(6, Math.ceil(n / 36)));
    const focalSet = new Set(focal);
    const rest = ranked.filter(item => !focalSet.has(item));
    const ordered = [];
    for (let i = 0; ordered.length < n; i++) {
      if ((i % 3 === 0 || !rest.length) && focal.length) ordered.push(focal.shift());
      else ordered.push(rest.shift());
    }
    slots.sort((a,b) => b.r - a.r).forEach((s,i) => {
      s.item = ordered[i];
      s.phase = random() * TAU;
      s.speed = .32 + random() * .32;
      s.drift = clamp(s.r * .24, 2, 13);
      s.xx = s.x; s.yy = s.y; s.rr = s.r;
    });
    // Outermost photos paint first so close neighbours win the overlap.
    return slots.sort((a,b) => b.distance - a.distance);
  }

  function mount(host, options = {}) {
    if (!host) throw new Error("The photo atlas needs a host element.");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {alpha: true});
    if (!context) throw new Error("Canvas drawing is unavailable.");
    const instructions = "Use the arrow keys to explore photographs. Enter opens the selected scene.";
    canvas.setAttribute("role", "button");
    canvas.setAttribute("aria-label", "Interactive scene photographs. " + instructions);
    canvas.tabIndex = 0;
    canvas.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:pan-y;outline-offset:-2px";
    const status = document.createElement("span");
    status.setAttribute("aria-live", "polite");
    status.style.cssText = "position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0";
    // Let the CSS engine resolve clamp(), vw, and inherited custom-property values.
    const coreMeasure = document.createElement("span");
    coreMeasure.setAttribute("aria-hidden", "true");
    coreMeasure.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:0;width:var(--core-size,0px)";
    host.append(canvas, status, coreMeasure);
    const cache = new Map();
    const listeners = [];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0, height = 0, ratio = 1, core = 0, items = [], slots = [];
    let hovered = null, keyboard = null, pointer = null, frame = 0, lastTime = 0;
    let visible = false, covered = false, clock = 0;
    let queue = [], pending = 0, disposed = false, notified = false;
    const preview = options.preview;
    let previewImage = null, previewFailed = false;

    function listen(element, name, fn, opts) {
      element.addEventListener(name, fn, opts);
      listeners.push(() => element.removeEventListener(name, fn, opts));
    }
    function invalidate() {
      if (!frame && !disposed && visible && !covered && !document.hidden)
        frame = requestAnimationFrame(paint);
    }
    function syncPlayback() {
      if (visible && !covered && !document.hidden) {
        invalidate();
      } else {
        cancelAnimationFrame(frame);
        frame = 0; lastTime = 0; pointer = null;
        setHover(null);
      }
    }

    function schedulePhotos() {
      // Load the largest, most legible photos first. Reuse decoded circular sprites
      // across filter changes; drawing an atlas frame then needs one blit per photo.
      const available = slots.filter(s => !preview || previewFailed || s.r * 2 * ratio > preview.tile)
        .sort((a,b) => b.r - a.r);
      queue = [...new Set(available.map(s => s.item.src))].filter(src => !cache.has(src));
      pump();
    }
    function pump() {
      if (disposed) return;
      while (pending < 12 && queue.length) {
        const src = queue.shift();
        if (cache.has(src)) continue;
        cache.set(src, {state: "loading"});
        pending++;
        const image = new Image();
        image.decoding = "async";
        image.onload = () => {
          if (!disposed) {
            const side = Math.min(224, image.naturalWidth, image.naturalHeight);
            const sprite = document.createElement("canvas");
            sprite.width = sprite.height = side;
            const ctx = sprite.getContext("2d");
            const crop = Math.min(image.naturalWidth, image.naturalHeight);
            ctx.beginPath(); ctx.arc(side / 2, side / 2, side / 2, 0, TAU); ctx.clip();
            ctx.drawImage(image, (image.naturalWidth - crop) / 2,
              (image.naturalHeight - crop) / 2, crop, crop, 0, 0, side, side);
            cache.set(src, {state: "ready", sprite});
            pending--; invalidate(); pump();
          }
        };
        image.onerror = () => {
          if (!disposed) {
            cache.set(src, {state: "failed"}); pending--; invalidate(); pump();
          }
        };
        image.src = src;
      }
    }
    function resize(force = false) {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const w = Math.round(rect.width), h = Math.round(rect.height);
      // Keep the full-window canvas within a modest pixel budget on high-DPI displays.
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3600000 / (w * h)));
      const raw = coreMeasure.getBoundingClientRect().width;
      const c = Math.min(Math.min(w,h) * .36, (raw || clamp(w * .14, 94, 148)) / 2);
      if (!force && width === w && height === h && ratio === dpr && core === c) return;
      width = w; height = h; ratio = dpr; core = c;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      slots = pack(items, width, height, core);
      hovered = null; keyboard = null; pointer = null;
      schedulePhotos(); invalidate();
    }

    function constrain(x, y, r) {
      x = clamp(x, r + .3, width - r - .3); y = clamp(y, r + .3, height - r - .3);
      const dx = x - width / 2, dy = y - height / 2, d = Math.hypot(dx, dy);
      if (d && d < core + r + 1) {
        const factor = (core + r + 1) / d;
        x = width / 2 + dx * factor; y = height / 2 + dy * factor;
      }
      return [clamp(x, r, width - r), clamp(y, r, height - r)];
    }

    function drawSlot(s, active) {
      const {xx: x, yy: y, rr: r} = s, entry = cache.get(s.item.src);
      if (entry?.sprite) {
        context.drawImage(entry.sprite, x - r, y - r, r * 2, r * 2);
      } else if (previewImage && Number.isInteger(s.item.tileIndex)) {
        const index = s.item.tileIndex, tile = preview.tile;
        context.drawImage(previewImage, index % preview.columns * tile,
          Math.floor(index / preview.columns) * tile, tile, tile, x-r, y-r, 2*r, 2*r);
      } else {
        context.beginPath(); context.arc(x, y, r, 0, TAU);
        context.fillStyle = entry?.state === "failed" ? "#3d4146" : "#31343a";
        context.fill();
      }
      context.beginPath(); context.arc(x, y, Math.max(.2, r - .5), 0, TAU);
      context.lineWidth = active ? 2.1 : isCamera(s.item) ? 1.3 : .75;
      context.strokeStyle = active ? "#e8f6ff" : isCamera(s.item) ? "#e8b17d" : "#cce5ff45";
      context.stroke();
    }

    function drawFocus(s) {
      const {xx:x, yy:y, rr:r} = s;
      const spread = clamp(r * .6, 15, 40);
      const halo = context.createRadialGradient(x,y,Math.max(0,r-1),x,y,r+spread);
      halo.addColorStop(0, "#b5dafa70");
      halo.addColorStop(.25, "#add1fd35");
      halo.addColorStop(1, "#a4bfff00");
      context.fillStyle = halo;
      context.fillRect(x-r-spread,y-r-spread,2*(r+spread),2*(r+spread));
      drawSlot(s, true);
      context.beginPath();
      context.arc(x, y, Math.max(1, r-3.5), 3.65, 4.95);
      context.lineWidth = 1.4;
      context.strokeStyle = "#ffffffac";
      context.stroke();
    }

    function paint(now) {
      frame = 0;
      if (disposed || !visible || covered || document.hidden || !width) return;
      const focus = hovered || keyboard;
      // Ambient movement is slow; reserve the higher frame rate for the local lens.
      const interval = pointer || focus ? 1000 / 55 : 1000 / 28;
      if (!motion.matches && lastTime && now-lastTime < interval-1) { invalidate(); return; }
      const dt = Math.min(75, lastTime ? now - lastTime : 16);
      lastTime = now;
      if (!motion.matches) clock += dt * .001;
      const ease = motion.matches ? 1 : 1 - Math.exp(-dt / 100);
      const reach = clamp(Math.min(width,height) * .32, 95, 245);
      const envelope = focus ? Math.min(Math.min(width,height) * .29,
        Math.max(focus.r * 2.18, Math.min(reach * .42, 53))) : 0;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      for (const s of slots) {
        let x = s.x, y = s.y, r = s.r;
        if (!motion.matches) {
          const wave = clock * s.speed + s.phase;
          x += s.drift * (Math.sin(wave) + .38*Math.sin(clock*.47 + s.y/112));
          y += s.drift * (.94*Math.cos(wave*.91 + s.phase) + .39*Math.sin(clock*.39 + s.x/127));
          r *= 1 + .024*Math.sin(wave*.75);
        }
        if (pointer && !motion.matches) {
          const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx,dy);
          const amount = Math.max(0, 1 - d / reach);
          if (amount && d && s !== focus) {
            const push = amount * amount * Math.max(reach * .26, envelope * .86);
            const sweep = Math.sin(amount * Math.PI) * amount * reach * .065;
            x += (dx*push - dy*sweep) / d;
            y += (dy*push + dx*sweep) / d;
            r *= 1 + .40 * amount * amount;
          }
        }
        if (s === focus && !motion.matches) {
          r = envelope;
          // Ease toward the cursor without pulling the photo from its scene neighbourhood.
          if (pointer) { x += (pointer.x-x)*.22; y += (pointer.y-y)*.22; }
        }
        [x,y] = constrain(x,y,r);
        s.xx += (x - s.xx)*ease; s.yy += (y - s.yy)*ease; s.rr += (r - s.rr)*ease;
        if (s !== focus) drawSlot(s, false);
      }
      if (focus) drawFocus(focus);
      if (!notified && slots.length && (previewImage || slots.some(s => cache.get(s.item.src)?.state === "ready"))) {
        notified = true; options.onReady?.();
      }
      if (slots.length && !motion.matches) invalidate();
    }
    function local(e) {
      const b = canvas.getBoundingClientRect();
      return {x: e.clientX - b.left, y: e.clientY - b.top};
    }
    function hit(p) {
      if (Math.hypot(p.x - width / 2, p.y - height / 2) <= core) return null;
      const inside = s => (p.x - s.xx) ** 2 + (p.y - s.yy) ** 2 < s.rr ** 2;
      if (hovered && inside(hovered)) return hovered;
      for (let i = slots.length - 1; i >= 0; i--) if (inside(slots[i])) return slots[i];
      return null;
    }
    function lensHit(p) {
      const picked = hit(p);
      if (picked || Math.hypot(p.x-width/2,p.y-height/2) <= core) return picked;
      // Neighbours move away from the lens, so also consider their resting positions.
      let best = null, gap = 14;
      for (const s of slots) {
        const edge = Math.hypot(p.x-s.x,p.y-s.y) - s.r;
        if (edge < gap) { gap = edge; best = s; }
      }
      return best;
    }
    function setHover(s, event) {
      if (hovered !== s) {
        hovered = s;
        requestDetail(s);
        options.onHover?.(s?.item || null, event);
      }
      canvas.style.cursor = s ? "pointer" : "default";
      invalidate();
    }
    function requestDetail(s) {
      if (!s || cache.has(s.item.src)) return;
      queue.unshift(s.item.src);
      pump();
    }
    function focusOn(s) {
      if (!s) return;
      pointer = null; setHover(null); keyboard = s;
      requestDetail(s);
      const message = [s.item.title, s.item.label].filter(Boolean).join(" — ");
      status.textContent = message;
      canvas.setAttribute("aria-label", message + ". " + instructions);
      invalidate();
    }

    listen(canvas, "pointermove", e => {
      if (e.pointerType === "touch") return;
      keyboard = null; pointer = local(e); setHover(lensHit(pointer), e);
    });
    listen(canvas, "pointerleave", e => { pointer = null; setHover(null, e); });
    listen(canvas, "click", e => {
      const s = e.detail === 0 ? keyboard : hit(local(e));
      if (s) options.onPick?.(s.item);
    });
    listen(canvas, "focus", () => {
      if (!pointer && !keyboard && slots.length) focusOn(slots.reduce((a,b) => a.r > b.r ? a : b));
    });
    listen(canvas, "blur", () => {
      keyboard = null; canvas.setAttribute("aria-label", "Interactive scene photographs. " + instructions); invalidate();
    });
    listen(canvas, "keydown", e => {
      if (!slots.length) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault(); const s = keyboard || hovered || slots[0]; options.onPick?.(s.item); return;
      }
      if (!["ArrowRight","ArrowLeft","ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
      e.preventDefault();
      // Row-major order makes every photo reachable with Left/Right, even on a dense canvas.
      const order = [...slots].sort((a,b) => Math.floor(a.y / 16) - Math.floor(b.y / 16) || a.x - b.x);
      const current = keyboard || hovered || order[0];
      let next;
      if (e.key === "Home" || e.key === "End") next = e.key === "Home" ? order[0] : order.at(-1);
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const sign = e.key === "ArrowDown" ? 1 : -1;
        const choices = order.filter(s => (s.y - current.y) * sign > 5);
        const distance = s => Math.hypot((s.x - current.x) * 1.8, s.y - current.y);
        next = choices.sort((a,b) => distance(a) - distance(b))[0] || current;
      } else {
        const delta = e.key === "ArrowRight" ? 1 : -1;
        next = order[(order.indexOf(current) + delta + order.length) % order.length];
      }
      focusOn(next);
    });
    listen(motion, "change", () => { lastTime=0; invalidate(); });
    listen(document, "visibilitychange", syncPlayback);
    const visibility = new IntersectionObserver(entries => {
      const entry = entries[entries.length-1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .002;
      syncPlayback();
    }, {threshold: [0, .002]});
    visibility.observe(host);
    const dialogs = new MutationObserver(() => {
      covered = !!document.querySelector("dialog[open]");
      syncPlayback();
    });
    dialogs.observe(document.body, {attributes:true, subtree:true, attributeFilter:["open"]});
    covered = !!document.querySelector("dialog[open]");
    const observer = new ResizeObserver(() => resize());
    observer.observe(host);
    if (preview) {
      const image = new Image();
      image.onload = () => {
        if (disposed) return;
        previewImage = image;
        invalidate();
      };
      image.onerror = () => {
        if (disposed) return;
        previewFailed = true;
        schedulePhotos();
      };
      image.src = new URL(preview.src, document.baseURI).href;
    }
    resize(true);
    return {
      setItems(next) {
        setHover(null); keyboard = null;
        items = Array.isArray(next) ? [...next] : [];
        resize(true);
      },
      focusItem(id) {
        const s = slots.find(v => v.item.id === id);
        if (s) { canvas.focus({preventScroll:true}); focusOn(s); }
      },
      getLayout() { return slots.map(s => ({id:s.item.id, x:s.xx, y:s.yy, r:s.rr})); },
      destroy() {
        disposed = true; observer.disconnect(); visibility.disconnect(); dialogs.disconnect(); cancelAnimationFrame(frame);
        listeners.forEach(remove => remove());
        queue = []; slots = []; previewImage = null; cache.clear(); canvas.remove(); status.remove(); coreMeasure.remove();
      }
    };
  }
  window.SceneBubbles = {mount};
})();
