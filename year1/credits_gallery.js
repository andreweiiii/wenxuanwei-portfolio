(() => {
  "use strict";

  const LIKES_KEY = "anniv-roll-likes";
  const MODES = [
    { id: "nebula", label: "星云" },
    { id: "arc", label: "时光弧" },
    { id: "flat", label: "Flat" },
    { id: "tilt", label: "Tilt" },
    { id: "ring", label: "Ring" },
  ];

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function loadLikes() {
    try {
      const raw = localStorage.getItem(LIKES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveLikes(set) {
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify([...set]));
    } catch {}
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapMod(v, n) {
    return ((v % n) + n) % n;
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  let state = null;

  function buildCards(acts) {
    const all = [];
    const storyMap = window.STORY_THUMBS || null;
    acts.forEach((act, actIndex) => {
      (act.photos || []).forEach((p, inActIdx) => {
        all.push({
          globalIdx: all.length,
          src: p.src,
          thumb: p.thumb || (storyMap && storyMap[p.src]) || p.src,
          cap: p.cap || "",
          actId: act.id,
          actIndex,
          inActIdx,
          actTab: act.tab || "",
          actTag: act.tag || "",
          actTitle: act.title || "",
          dateLabel: p.dateLabel || act.dateLabel || act.tag || "",
        });
      });
    });
    return all;
  }

  function getStageMetrics() {
    const W = window.innerWidth || 1280;
    const H = window.innerHeight || 800;
    const mobile = W <= 640;
    const short = H <= 500;
    const baseW = short ? 110 : mobile ? 125 : 180;
    const baseH = short ? 140 : mobile ? 168 : 230;
    const centerOffsetY = short ? -6 : mobile ? -14 : 0;
    return { W, H, mobile, short, baseW, baseH, centerOffsetY };
  }

  function updateLikeUI() {
    if (!state) return;
    for (let s = 0; s < state.slots.length; s++) {
      const slot = state.slots[s];
      if (slot.assignedIdx >= 0) {
        const p = state.allPhotos[slot.assignedIdx];
        if (p) slot.el.classList.toggle("liked", state.likes.has(p.src));
      }
    }
    if (state.likeBtn) {
      state.likeBtn.textContent = `♥ ${state.likes.size}`;
    }
    if (state.focusEl && !state.focusEl.hidden && state.focusedIdx >= 0) {
      const item = state.allPhotos[state.focusedIdx];
      if (item && state.focusLikeBtn) {
        const liked = state.likes.has(item.src);
        state.focusLikeBtn.textContent = liked ? "♥ 已收藏心动" : "♡ 收藏心动";
        state.focusLikeBtn.classList.toggle("is-active", liked);
      }
    }
  }

  function toggleLike(globalIdx, burstX, burstY) {
    if (!state) return;
    const item = state.allPhotos[globalIdx];
    if (!item) return;
    const adding = !state.likes.has(item.src);
    if (adding) state.likes.add(item.src);
    else state.likes.delete(item.src);
    saveLikes(state.likes);
    updateLikeUI();
    if (adding) {
      if (state.sfxChime) state.sfxChime(state.likes.size);
      if (state.spawnUiBurst) {
        state.spawnUiBurst(
          burstX ?? window.innerWidth / 2,
          burstY ?? window.innerHeight / 2,
          10,
          ["♥", "✨", "🌸"]
        );
      }
    } else if (state.sfx) {
      state.sfx("click1");
    }
  }

  function updateHud() {
    if (!state) return;
    const list = state.allPhotos;
    const total = list.length;
    const idx = clamp(state.activeIdx, 0, Math.max(0, total - 1));
    const item = list[idx];
    if (item) {
      state.kickerEl.textContent = item.dateLabel || "ALL THE DAYS";
      state.titleEl.textContent = item.cap || item.actTitle || "";
      state.centerCapEl.textContent = item.cap || "";
    } else {
      state.kickerEl.textContent = "ALL THE DAYS";
      state.titleEl.textContent = "";
      state.centerCapEl.textContent = "";
    }
    state.counterEl.textContent = total ? `${idx + 1} / ${total}` : "0 / 0";
    state.autoBtn.textContent = state.autoPlay ? "暂停" : "漫游";
    state.autoBtn.classList.toggle("is-active", state.autoPlay);
    state.root.dataset.mode = state.mode;
    state.root.dataset.arcPhase = state.arcPhase;
    if (state.fanToggleBtn) {
      state.fanToggleBtn.textContent =
        state.arcPhase === "fan" ? "收起回弧线" : "展开立体卡叠";
    }
    if (state.nextGroupBtn) {
      const pageSize = state.mode === "flat" ? 18 : 20;
      const showGroup = (state.mode === "flat" || state.mode === "ring") && total > pageSize;
      state.nextGroupBtn.hidden = !showGroup;
    }
    state.modeBtns.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.mode === state.mode);
    });
  }

  function setMode(mode) {
    if (!state) return;
    if (!MODES.some((m) => m.id === mode)) return;
    if (state.mode === mode) return;
    state.mode = mode;
    state.vel = 0;
    state.modeEnteredAt = performance.now();
    if (mode === "arc") {
      state.arcPhase = "arc";
    }
    updateHud();
  }

  function setArcPhase(phase) {
    if (!state || state.mode !== "arc") return;
    if (state.arcPhase === phase) return;
    state.arcPhase = phase;
    state.arcPhaseAt = performance.now();
    updateHud();
  }

  function openFocus(globalIdx) {
    if (!state) return;
    const item = state.allPhotos[globalIdx];
    if (!item) return;
    state.focusedIdx = globalIdx;
    state.activeIdx = globalIdx;
    state.targetScrollPos = globalIdx;
    state.scrollPos = globalIdx;
    updateHud();
    state.focusImg.src = item.src;
    state.focusImg.alt = item.cap || "";
    state.focusTitle.textContent = item.cap || item.actTitle || "我们的回忆";
    state.focusMeta.textContent = `${item.actTag || item.dateLabel} · ${item.actTitle}`;
    state.focusEl.hidden = false;
    updateLikeUI();
    if (state.sfx) state.sfx("switch2");
  }

  function closeFocus() {
    if (!state || !state.focusEl) return;
    state.focusEl.hidden = true;
    state.focusedIdx = -1;
    state.focusImg.removeAttribute("src");
  }

  function stepFocus(dir) {
    if (!state || state.focusedIdx < 0 || !state.allPhotos.length) return;
    const next = wrapMod(state.focusedIdx + dir, state.allPhotos.length);
    openFocus(next);
  }

  function openCreditsModal() {
    if (!state || !state.creditsEl) return;
    if (state.creditsLikeEl) {
      state.creditsLikeEl.textContent = `已收藏心动瞬间 ${state.likes.size} 张`;
    }
    state.creditsEl.hidden = false;
    if (state.sfx) state.sfx("switch2");
  }

  function closeCreditsModal() {
    if (!state || !state.creditsEl) return;
    state.creditsEl.hidden = true;
  }

  function stepMain(dir) {
    if (!state || !state.allPhotos.length) return;
    if (state.focusEl && !state.focusEl.hidden) {
      stepFocus(dir);
      return;
    }
    const n = state.allPhotos.length;
    if (state.mode === "nebula") {
      state.targetNebulaZ += dir * 240;
      state.activeIdx = wrapMod(state.activeIdx + dir, n);
    } else if (state.mode === "flat" || state.mode === "ring") {
      state.targetOrbitAngle += dir * ((Math.PI * 2) / Math.min(n, 18));
      state.activeIdx = wrapMod(state.activeIdx + dir, n);
    } else {
      state.targetScrollPos = clamp(Math.round(state.targetScrollPos) + dir, 0, n - 1);
      state.activeIdx = Math.round(state.targetScrollPos);
    }
    updateHud();
    if (state.sfx) state.sfx("rollover2");
  }

  function computeCardTarget(listIdx, total, now) {
    const { W, H, mobile, short, centerOffsetY } = getStageMetrics();
    const mode = state.mode;

    if (mode === "nebula") {
      const span = 2600;
      const zMin = -2150;
      const spacing = span / Math.max(1, total);
      const rawZ = listIdx * spacing + state.nebulaZ;
      const z = wrapMod(rawZ - zMin, span) + zMin;
      if (z < -1700 || z > 340) {
        return { x: 0, y: 0, z: z < -1700 ? zMin : 340, rx: 0, ry: 0, rz: 0, scale: 0.35, opacity: 0 };
      }
      const angle = listIdx * 1.18 + z * 0.0022;
      const radiusBase = Math.min(W, H) * (short ? 0.36 : mobile ? 0.38 : 0.42);
      const r = radiusBase * (0.54 + ((listIdx * 37) % 10) * 0.072);
      const px = (state.ptrX - 0.5) * 120;
      const py = (state.ptrY - 0.5) * 80;
      const depthNorm = clamp((z - zMin) / span, 0, 1);
      const x = Math.cos(angle) * r - px * depthNorm;
      const y = Math.sin(angle) * r * (short ? 0.68 : 0.78) - py * depthNorm + centerOffsetY;
      const nearFade = z > 200 ? clamp(1 - (z - 200) / 140, 0, 1) : 1;
      const farFade = z < -1350 ? clamp((z + 1700) / 350, 0, 1) : 1;
      return {
        x,
        y,
        z,
        rx: (state.ptrY - 0.5) * -7,
        ry: (state.ptrX - 0.5) * 9,
        rz: Math.sin(listIdx * 1.7) * 5,
        scale: (short ? 0.36 : 0.40) + depthNorm * 0.46,
        opacity: nearFade * farFade * (0.28 + depthNorm * 0.72),
      };
    }

    if (mode === "arc") {
      const d = listIdx - state.scrollPos;
      if (state.arcPhase === "fan") {
        const sinceFan = now - state.arcPhaseAt;
        const fanScale = short ? 1.0 : mobile ? 1.12 : 1.18;
        if (sinceFan < 340) {
          const stackOrder = clamp(Math.abs(d), 0, 18);
          return {
            x: stackOrder * 3.5,
            y: stackOrder * 1.8 + centerOffsetY,
            z: -stackOrder * 18,
            rx: 0,
            ry: -10,
            rz: 0,
            scale: (d === 0 ? 1.12 : clamp(1 - stackOrder * 0.015, 0.75, 1)) * fanScale,
            opacity: stackOrder > 14 ? 0 : 1,
          };
        }
        const fanStep = mobile ? 50 : 82;
        const startX = mobile ? -W * 0.14 : -W * 0.22;
        const x = startX + d * fanStep;
        const offscreen = x < -W * 0.65 || x > W * 0.65;
        return {
          x,
          y: (mobile ? -10 : -14) + centerOffsetY,
          z: -Math.abs(d) * 28 + (d === 0 ? 45 : 0),
          rx: 0,
          ry: -32,
          rz: 0,
          scale: (Math.abs(d) < 0.5 ? 1.08 : 0.96) * fanScale,
          opacity: offscreen ? 0 : clamp(1 - Math.max(0, Math.abs(d) - 7) * 0.18, 0, 1),
        };
      }
      const arcR = mobile ? W * 0.76 : Math.min(W * 0.52, 680);
      const theta = d * (mobile ? 0.34 : 0.24);
      const x = Math.sin(theta) * arcR;
      const y = (1 - Math.cos(theta)) * arcR * 0.88 - (short ? 20 : mobile ? 42 : 54) + centerOffsetY;
      const visible = Math.abs(theta) < 1.38;
      const isCenter = Math.abs(d) < 0.5;
      return {
        x,
        y,
        z: isCenter ? 70 : -Math.abs(d) * 36,
        rx: 0,
        ry: 0,
        rz: (theta * 180) / Math.PI * 0.55,
        scale: isCenter ? 1.12 : 0.86,
        opacity: visible ? clamp(1 - Math.max(0, Math.abs(theta) - 0.9) * 1.9, 0, 1) : 0,
      };
    }

    if (mode === "flat") {
      const pageSize = 18;
      const offset = total > pageSize ? state.ringOffset % total : 0;
      const localIdx = total > pageSize ? wrapMod(listIdx - offset, total) : listIdx;
      const visibleCount = Math.min(total, pageSize);
      if (localIdx >= visibleCount) {
        return { x: 0, y: 0, z: -700, rx: 0, ry: 0, rz: 0, scale: 0.2, opacity: 0 };
      }
      const bloom = clamp((now - state.modeEnteredAt) / 720, 0, 1);
      const ease = 1 - Math.pow(1 - bloom, 3);
      const R = Math.min(W, H) * (short ? 0.29 : mobile ? 0.31 : 0.33) * (0.25 + 0.75 * ease);
      const angle = (localIdx / visibleCount) * Math.PI * 2 + state.orbitAngle + (1 - ease) * 1.6;
      const x = Math.cos(angle) * R;
      const y = Math.sin(angle) * R - (mobile ? 6 : 4) + centerOffsetY;
      const isFront = Math.sin(angle) > 0.85;
      return {
        x,
        y,
        z: isFront ? 35 : 0,
        rx: 0,
        ry: 0,
        rz: 0,
        scale: (short ? 0.44 : mobile ? 0.48 : 0.54) + (isFront ? 0.14 : 0),
        opacity: ease,
      };
    }

    if (mode === "tilt") {
      const d = listIdx - state.scrollPos;
      const stepX = mobile ? 96 : 168;
      const x = d * stepX;
      const y = Math.pow(Math.abs(d), 1.45) * 10 - (mobile ? 12 : 16) + centerOffsetY;
      const z = -Math.abs(d) * 75 + (Math.abs(d) < 0.5 ? 40 : 0);
      const ry = clamp(-d * 13, -46, 46);
      const rz = clamp(d * 2.4, -10, 10);
      const tiltScale = short ? 1.0 : mobile ? 1.14 : 1.18;
      return {
        x,
        y,
        z,
        rx: 4,
        ry,
        rz,
        scale: (Math.abs(d) < 0.5 ? 1.06 : clamp(0.95 - Math.abs(d) * 0.04, 0.72, 1)) * tiltScale,
        opacity: Math.abs(d) > 5.2 ? 0 : clamp(1 - Math.max(0, Math.abs(d) - 3.6) * 0.55, 0, 1),
      };
    }

    if (mode === "ring") {
      const pageSize = 20;
      const offset = total > pageSize ? state.ringOffset % total : 0;
      const localIdx = total > pageSize ? wrapMod(listIdx - offset, total) : listIdx;
      const visibleCount = Math.min(total, pageSize);
      if (localIdx >= visibleCount) {
        return { x: 0, y: 0, z: -900, rx: 0, ry: 0, rz: 0, scale: 0.2, opacity: 0 };
      }
      const R = Math.min(W, H) * (short ? 0.30 : mobile ? 0.34 : 0.37);
      const theta = (localIdx / visibleCount) * Math.PI * 2 + state.orbitAngle;
      const ox = Math.cos(theta) * R;
      const oz = Math.sin(theta) * R;
      const tiltX = 0.42;
      const tiltZ = -0.18;
      const y1 = -oz * Math.sin(tiltX);
      const z1 = oz * Math.cos(tiltX);
      const x = ox * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
      const y = ox * Math.sin(tiltZ) + y1 * Math.cos(tiltZ) - 8 + centerOffsetY;
      const depth = clamp((z1 + R) / (2 * R), 0, 1);
      return {
        x,
        y,
        z: z1,
        rx: 0,
        ry: 0,
        rz: 0,
        scale: (short ? 0.38 : mobile ? 0.42 : 0.48) + depth * 0.38,
        opacity: 0.34 + depth * 0.66,
      };
    }

    return { x: 0, y: 0, z: -800, rx: 0, ry: 0, rz: 0, scale: 0.2, opacity: 0 };
  }

  function getDesiredIndices(total, poolSize) {
    const out = [];
    if (!total) return out;
    const mode = state.mode;
    if (mode === "nebula") {
      const span = 2600;
      const zMin = -2150;
      const spacing = span / total;
      const cand = [];
      for (let i = 0; i < total; i++) {
        const rawZ = i * spacing + state.nebulaZ;
        const z = wrapMod(rawZ - zMin, span) + zMin;
        if (z <= 340 && z >= -1700) cand.push({ i, z });
      }
      cand.sort((a, b) => b.z - a.z);
      const lim = Math.min(poolSize, cand.length);
      for (let k = 0; k < lim; k++) out.push(cand[k].i);
      return out;
    }
    if (mode === "arc") {
      const c = clamp(Math.round(state.scrollPos), 0, total - 1);
      const lo = Math.max(0, c - 8);
      const hi = Math.min(total - 1, c + 11);
      for (let i = lo; i <= hi && out.length < poolSize; i++) out.push(i);
      return out;
    }
    if (mode === "tilt") {
      const c = clamp(Math.round(state.scrollPos), 0, total - 1);
      const lo = Math.max(0, c - 6);
      const hi = Math.min(total - 1, c + 6);
      for (let i = lo; i <= hi && out.length < poolSize; i++) out.push(i);
      return out;
    }
    const pageSize = mode === "flat" ? 18 : 20;
    const count = Math.min(total, pageSize, poolSize);
    const offset = total > pageSize ? state.ringOffset % total : 0;
    for (let k = 0; k < count; k++) out.push((offset + k) % total);
    return out;
  }

  function tick(now) {
    if (!state || !state.running) return;
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0.016);
    state.lastTime = now;

    const list = state.allPhotos;
    const n = list.length;
    const rm = reducedMotion();

    if (state.autoPlay && !rm && n > 0 && (!state.focusEl || state.focusEl.hidden) && (!state.creditsEl || state.creditsEl.hidden)) {
      if (state.mode === "nebula") {
        state.targetNebulaZ += 72 * dt;
      } else if (state.mode === "ring" || state.mode === "flat") {
        state.targetOrbitAngle += (state.mode === "ring" ? 0.22 : 0.14) * dt;
      } else if ((state.mode === "arc" || state.mode === "tilt") && !state.dragging) {
        if (now - state.lastAutoStep > 3200) {
          state.lastAutoStep = now;
          const next = state.activeIdx >= n - 1 ? 0 : state.activeIdx + 1;
          state.targetScrollPos = next;
          state.activeIdx = next;
          updateHud();
        }
      }
    }

    if (!state.dragging && Math.abs(state.vel) > 0.01) {
      if (state.mode === "nebula") {
        state.targetNebulaZ += state.vel * dt * 16;
      } else if (state.mode === "flat" || state.mode === "ring") {
        state.targetOrbitAngle += state.vel * dt * 0.025;
      } else {
        state.targetScrollPos = clamp(state.targetScrollPos - state.vel * dt * 0.05, 0, Math.max(0, n - 1));
      }
      state.vel *= Math.exp(-6 * dt);
      if ((state.mode === "arc" || state.mode === "tilt") && Math.abs(state.vel) <= 0.08) {
        state.vel = 0;
        state.targetScrollPos = clamp(Math.round(state.targetScrollPos), 0, Math.max(0, n - 1));
      }
    }

    const camEase = rm ? 1 : 1 - Math.exp(-11 * dt);
    state.nebulaZ += (state.targetNebulaZ - state.nebulaZ) * camEase;
    state.orbitAngle += (state.targetOrbitAngle - state.orbitAngle) * camEase;
    state.scrollPos += (state.targetScrollPos - state.scrollPos) * camEase;

    const lerpSpeed = rm ? 28 : 9.5;
    const alpha = 1 - Math.exp(-lerpSpeed * dt);

    const desired = getDesiredIndices(n, state.slots.length);
    const desiredSet = new Set(desired);
    const assignedMap = new Map();
    const freeSlots = [];

    for (let s = 0; s < state.slots.length; s++) {
      const slot = state.slots[s];
      if (slot.assignedIdx >= 0 && desiredSet.has(slot.assignedIdx)) {
        assignedMap.set(slot.assignedIdx, slot);
      } else {
        slot.assignedIdx = -1;
        freeSlots.push(slot);
      }
    }

    for (let k = 0; k < desired.length; k++) {
      const gIdx = desired[k];
      if (!assignedMap.has(gIdx) && freeSlots.length) {
        const slot = freeSlots.pop();
        slot.assignedIdx = gIdx;
        const item = list[gIdx];
        const t0 = computeCardTarget(gIdx, n, now);
        slot.phys.x = t0.x;
        slot.phys.y = t0.y;
        slot.phys.z = t0.z;
        slot.phys.rx = t0.rx;
        slot.phys.ry = t0.ry;
        slot.phys.rz = t0.rz;
        slot.phys.scale = t0.scale;
        slot.phys.opacity = 0;
        slot.phys.lastOpacity = -1;
        slot.phys.lastZBucket = -99999;
        slot.el.dataset.globalIdx = String(gIdx);
        slot.el.classList.toggle("liked", state.likes.has(item.src));
        slot.img.alt = item.cap || "";
        slot.img.src = item.thumb;
        assignedMap.set(gIdx, slot);
      }
    }

    for (let s = 0; s < freeSlots.length; s++) {
      const slot = freeSlots[s];
      if (!slot.phys.hidden) {
        slot.el.style.visibility = "hidden";
        slot.el.style.opacity = "0";
        slot.el.style.pointerEvents = "none";
        slot.img.removeAttribute("src");
        slot.phys.hidden = true;
        slot.phys.lastOpacity = 0;
      }
    }

    let bestFrontIdx = state.activeIdx;
    let bestFrontScore = -Infinity;

    for (let k = 0; k < desired.length; k++) {
      const gIdx = desired[k];
      const slot = assignedMap.get(gIdx);
      if (!slot) continue;
      const phys = slot.phys;
      const card = slot.el;
      const target = computeCardTarget(gIdx, n, now);

      if (state.mode === "ring" || state.mode === "flat") {
        const pageSize = state.mode === "flat" ? 18 : 20;
        const offset = n > pageSize ? state.ringOffset % n : 0;
        const localIdx = n > pageSize ? wrapMod(gIdx - offset, n) : gIdx;
        const score = state.mode === "ring"
          ? target.z
          : Math.sin((localIdx / Math.min(n, pageSize)) * Math.PI * 2 + state.orbitAngle);
        if (score > bestFrontScore) {
          bestFrontScore = score;
          bestFrontIdx = gIdx;
        }
      } else if (state.mode === "nebula") {
        const score = target.z <= 120 ? target.z : -9999;
        if (score > bestFrontScore) {
          bestFrontScore = score;
          bestFrontIdx = gIdx;
        }
      }

      if (state.mode === "nebula" && Math.abs(target.z - phys.z) > 900) {
        phys.x = target.x;
        phys.y = target.y;
        phys.z = target.z;
        phys.rx = target.rx;
        phys.ry = target.ry;
        phys.rz = target.rz;
        phys.scale = target.scale;
        phys.opacity = 0;
      } else {
        phys.x += (target.x - phys.x) * alpha;
        phys.y += (target.y - phys.y) * alpha;
        phys.z += (target.z - phys.z) * alpha;
        phys.rx += (target.rx - phys.rx) * alpha;
        phys.ry += (target.ry - phys.ry) * alpha;
        phys.rz += (target.rz - phys.rz) * alpha;
        phys.scale += (target.scale - phys.scale) * alpha;
        phys.opacity += (target.opacity - phys.opacity) * alpha;
      }

      if (phys.opacity < 0.015 && target.opacity === 0) {
        if (!phys.hidden) {
          card.style.visibility = "hidden";
          card.style.opacity = "0";
          card.style.pointerEvents = "none";
          phys.hidden = true;
          phys.lastOpacity = 0;
        }
        continue;
      }

      if (phys.hidden) {
        card.style.visibility = "visible";
        card.style.pointerEvents = "auto";
        phys.hidden = false;
      }

      if (Math.abs(phys.opacity - phys.lastOpacity) >= 0.005) {
        card.style.opacity = phys.opacity.toFixed(3);
        phys.lastOpacity = phys.opacity;
      }

      const zBucket = Math.round(phys.z / 6);
      if (zBucket !== phys.lastZBucket) {
        card.style.zIndex = String(1000 + zBucket * 6);
        phys.lastZBucket = zBucket;
      }

      card.style.transform =
        `translate3d(${phys.x.toFixed(1)}px,${phys.y.toFixed(1)}px,${phys.z.toFixed(1)}px) ` +
        `rotateX(${phys.rx.toFixed(2)}deg) rotateY(${phys.ry.toFixed(2)}deg) rotateZ(${phys.rz.toFixed(2)}deg) ` +
        `scale(${phys.scale.toFixed(3)})`;
    }

    if ((state.mode === "ring" || state.mode === "flat" || state.mode === "nebula") && bestFrontIdx !== state.activeIdx && n > 0) {
      state.activeIdx = bestFrontIdx;
      const item = list[bestFrontIdx];
      if (item) {
        state.kickerEl.textContent = item.dateLabel || "ALL THE DAYS";
        state.titleEl.textContent = item.cap || item.actTitle || "";
        state.counterEl.textContent = `${bestFrontIdx + 1} / ${n}`;
      }
    } else if (state.mode === "arc" || state.mode === "tilt") {
      const snapped = clamp(Math.round(state.scrollPos), 0, Math.max(0, n - 1));
      if (snapped !== state.activeIdx) {
        state.activeIdx = snapped;
        updateHud();
      }
    }

    state.rafId = requestAnimationFrame(tick);
  }

  function open(opts) {
    close();
    const {
      root,
      acts = [],
      meta = {},
      hasBanner = false,
      sfx,
      sfxChime,
      spawnUiBurst,
      onFinish,
    } = opts || {};
    if (!root) return;

    const allPhotos = buildCards(acts);
    const likes = loadLikes();
    root.innerHTML = "";
    root.classList.add("show");
    root.classList.toggle("has-banner", !!hasBanner);

    const top = el("div", "ml-top");
    const brand = el("div", "ml-brand");
    brand.append(
      el("div", "ml-brand-title", meta.title || "我们的第一年"),
      el("div", "ml-brand-sub", `${meta.dates || "2025.12.10 — 2026.12.10"} · ${meta.her || ""} ♥ ${meta.me || ""}`)
    );

    const tools = el("div", "ml-tools");
    const modesWrap = el("div", "ml-modes");
    const modeBtns = MODES.map((m) => {
      const b = el("button", "ml-pill", m.label);
      b.dataset.mode = m.id;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (sfx) sfx("switch2");
        setMode(m.id);
      });
      modesWrap.appendChild(b);
      return b;
    });

    const actionsWrap = el("div", "ml-actions");
    const creditsBtn = el("button", "ml-pill", "演职表");
    creditsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCreditsModal();
    });
    const finishBtn = el("button", "ml-pill ml-rose", "💌 去看结局");
    finishBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (sfx) sfx("switch2");
      if (onFinish) onFinish();
    });
    actionsWrap.append(creditsBtn, finishBtn);
    tools.append(modesWrap, actionsWrap);
    top.append(brand, tools);

    const fanToggleBtn = el("button", "ml-pill ml-fan-toggle", "展开立体卡叠");
    fanToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (sfx) sfx("switch2");
      setArcPhase(state.arcPhase === "fan" ? "arc" : "fan");
    });

    const stage = el("div", "ml-stage");
    const isCoarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const poolSize = (window.innerWidth || 1280) <= 768 || isCoarse ? 24 : 40;
    const slots = [];
    for (let i = 0; i < poolSize; i++) {
      const card = el("div", "ml-card");
      card.style.visibility = "hidden";
      card.style.opacity = "0";
      card.style.pointerEvents = "none";
      const im = new Image();
      im.decoding = "async";
      const badge = el("span", "ml-like-badge", "♥");
      card.append(im, badge);
      stage.appendChild(card);
      slots.push({
        el: card,
        img: im,
        assignedIdx: -1,
        phys: {
          x: 0,
          y: 0,
          z: -900,
          rx: 0,
          ry: 0,
          rz: 0,
          scale: 0.4,
          opacity: 0,
          lastOpacity: 0,
          lastZBucket: -99999,
          hidden: true,
        },
      });
    }

    const centerLabel = el("div", "ml-center-label");
    const centerKicker = el("b", "", "THE QUIET MOMENTS");
    const centerCap = el("span", "", "");
    centerLabel.append(centerKicker, centerCap);

    const caption = el("div", "ml-caption");
    const kickerEl = el("div", "ml-caption-kicker", "ALL THE DAYS");
    const titleEl = el("div", "ml-caption-title", "");
    caption.append(kickerEl, titleEl);

    const right = el("div", "ml-right");
    const likeBtn = el("button", "ml-pill ml-rose", `♥ ${likes.size}`);
    likeBtn.title = "跳转到已收藏的心动照片";
    likeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const likedList = state.allPhotos.filter((p) => state.likes.has(p.src));
      if (!likedList.length) {
        if (sfx) sfx("click1");
        return;
      }
      const target = likedList[state.likeCycle % likedList.length];
      state.likeCycle++;
      if (sfxChime) sfxChime(state.likeCycle);
      openFocus(target.globalIdx);
    });
    const autoBtn = el("button", "ml-pill", "暂停");
    autoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.autoPlay = !state.autoPlay;
      updateHud();
      if (sfx) sfx("click1");
    });
    const prevBtn = el("button", "ml-pill", "←");
    prevBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stepMain(-1);
    });
    const counterEl = el("span", "ml-counter", `1 / ${allPhotos.length}`);
    const nextBtn = el("button", "ml-pill", "→");
    nextBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stepMain(1);
    });
    const nextGroupBtn = el("button", "ml-pill ml-next-group", "下一组");
    nextGroupBtn.hidden = true;
    nextGroupBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!state || !state.allPhotos.length) return;
      const pageSize = state.mode === "flat" ? 18 : 20;
      state.ringOffset = (state.ringOffset + pageSize) % state.allPhotos.length;
      state.targetOrbitAngle += 0.55;
      if (sfx) sfx("switch2");
      updateHud();
    });
    right.append(likeBtn, autoBtn, prevBtn, counterEl, nextBtn, nextGroupBtn);

    const focusEl = el("div", "ml-overlay");
    focusEl.hidden = true;
    const focusDlg = el("div", "ml-dialog");
    const focusClose = el("button", "ml-close", "✕");
    focusClose.addEventListener("click", closeFocus);
    const focusImg = el("img", "ml-focus-img");
    {
      let fsx = 0, fsy = 0;
      focusImg.addEventListener("pointerdown", (e) => {
        fsx = e.clientX;
        fsy = e.clientY;
      });
      focusImg.addEventListener("pointerup", (e) => {
        const dx = e.clientX - fsx;
        const dy = e.clientY - fsy;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          stepFocus(dx < 0 ? 1 : -1);
        }
      });
    }
    const focusCopy = el("div", "ml-focus-copy");
    const focusText = el("div");
    const focusTitle = el("div", "ml-focus-title");
    const focusMeta = el("div", "ml-focus-meta");
    focusText.append(focusTitle, focusMeta);
    const focusControls = el("div", "ml-focus-controls");
    const focusPrev = el("button", "ml-pill", "←");
    focusPrev.addEventListener("click", () => stepFocus(-1));
    const focusNext = el("button", "ml-pill", "→");
    focusNext.addEventListener("click", () => stepFocus(1));
    const focusLikeBtn = el("button", "ml-pill ml-rose", "♡ 收藏心动");
    focusLikeBtn.addEventListener("click", () => {
      const r = focusLikeBtn.getBoundingClientRect();
      toggleLike(state.focusedIdx, r.left + r.width / 2, r.top);
    });
    focusControls.append(focusPrev, focusNext, focusLikeBtn);
    focusCopy.append(focusText, focusControls);
    focusDlg.append(focusClose, focusImg, focusCopy);
    focusEl.appendChild(focusDlg);
    focusEl.addEventListener("click", (e) => {
      if (e.target === focusEl) closeFocus();
    });

    const creditsEl = el("div", "ml-overlay");
    creditsEl.hidden = true;
    const cDlg = el("div", "ml-dialog ml-credit-dialog");
    const cClose = el("button", "ml-close", "✕");
    cClose.addEventListener("click", closeCreditsModal);
    const cTitle = el("h2", "ml-credit-title", meta.title || "我们的第一年");
    const cSub = el("div", "ml-credit-sub", meta.dates || "2025.12.10 — 2026.12.10");
    const cGrid = el("div", "ml-credit-grid");
    [
      ["主演", `${meta.her || ""} ♥ ${meta.me || ""}`],
      ["拍摄", meta.camera || "两部手机、一台大疆、一台拍立得"],
      ["取景地", meta.locations || "高一的教室 · 南宁 · 北海 · 柳州 · 马尼拉"],
      ["特别感谢", `${meta.thanks1 || "每一通没舍得挂的电话"} · ${meta.thanks2 || "每一局一起打的无畏契约"}`],
    ].forEach(([k, v]) => {
      const cell = el("div", "ml-credit-item");
      cell.append(el("small", "", k), el("div", "", v));
      cGrid.appendChild(cell);
    });
    const cEnd = el("div", "ml-credit-end");
    const cEndH = el("h2", "", meta.endTitle || "第一年 · 完");
    const cEndP = el("div", "ml-focus-meta", meta.endSub || "第二年，待续 ♥");
    const creditsLikeEl = el("div", "ml-focus-meta", `已收藏心动瞬间 ${likes.size} 张`);
    creditsLikeEl.style.marginTop = "6px";
    const cEndBtn = el("button", "ml-pill ml-rose", "💌 打开写给你的信");
    cEndBtn.style.marginTop = "14px";
    cEndBtn.addEventListener("click", () => {
      closeCreditsModal();
      if (onFinish) onFinish();
    });
    cEnd.append(cEndH, cEndP, creditsLikeEl, cEndBtn);
    cDlg.append(cClose, cTitle, cSub, cGrid, cEnd);
    creditsEl.appendChild(cDlg);
    creditsEl.addEventListener("click", (e) => {
      if (e.target === creditsEl) closeCreditsModal();
    });

    const shimmer = el("div", "ml-shimmer");
    shimmer.appendChild(el("span", "", `${meta.title || "我们的第一年"} · 生命图书馆`));

    root.append(
      stage,
      top,
      fanToggleBtn,
      centerLabel,
      caption,
      right,
      focusEl,
      creditsEl,
      shimmer
    );

    const shimmerTimer = setTimeout(() => {
      shimmer.remove();
    }, 2350);

    state = {
      root,
      acts,
      meta,
      allPhotos,
      likes,
      mode: "nebula",
      arcPhase: "arc",
      activeIdx: 0,
      ringOffset: 0,
      focusedIdx: -1,
      likeCycle: 0,
      autoPlay: true,
      nebulaZ: 0,
      targetNebulaZ: 0,
      scrollPos: 0,
      targetScrollPos: 0,
      orbitAngle: 0,
      targetOrbitAngle: 0,
      ptrX: 0.5,
      ptrY: 0.5,
      vel: 0,
      dragging: false,
      dragMoved: false,
      modeEnteredAt: performance.now(),
      arcPhaseAt: performance.now(),
      lastAutoStep: performance.now(),
      lastTime: performance.now(),
      running: true,
      rafId: null,
      shimmerTimer,
      sfx,
      sfxChime,
      spawnUiBurst,
      onFinish,
      stageEl: stage,
      slots,
      modeBtns,
      fanToggleBtn,
      kickerEl,
      titleEl,
      centerCapEl: centerCap,
      counterEl,
      likeBtn,
      autoBtn,
      nextGroupBtn,
      focusEl,
      focusImg,
      focusTitle,
      focusMeta,
      focusLikeBtn,
      creditsEl,
      creditsLikeEl,
      cleanups: [],
    };

    let sx = 0,
      sy = 0,
      lx = 0,
      ly = 0,
      lt = 0;

    const onPointerDown = (e) => {
      if (!state) return;
      state.dragging = true;
      state.dragMoved = false;
      sx = lx = e.clientX;
      sy = ly = e.clientY;
      lt = performance.now();
      state.vel = 0;
    };
    const onPointerMove = (e) => {
      if (!state) return;
      state.ptrX = e.clientX / (window.innerWidth || 1);
      state.ptrY = e.clientY / (window.innerHeight || 1);
      if (!state.dragging) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      const now = performance.now();
      const dt = Math.max(8, now - lt);
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) state.dragMoved = true;
      lx = e.clientX;
      ly = e.clientY;
      lt = now;
      if (!state.dragMoved) return;

      const n = state.allPhotos.length;
      if (state.mode === "nebula") {
        state.targetNebulaZ += dy * 2.4 + dx * 0.8;
        state.vel = (dy * 2.2) / (dt / 16);
      } else if (state.mode === "flat" || state.mode === "ring") {
        state.targetOrbitAngle += dx * 0.006;
        state.vel = (dx * 0.22) / (dt / 16);
      } else {
        state.targetScrollPos = clamp(state.targetScrollPos - dx * 0.0085, 0, Math.max(0, n - 1));
        state.vel = (dx * 0.16) / (dt / 16);
      }
    };
    const onPointerUp = (e) => {
      if (!state || !state.dragging) return;
      const wasMoved = state.dragMoved;
      state.dragging = false;
      if (!wasMoved) {
        const card = e.target.closest && e.target.closest(".ml-card");
        if (card) {
          const gIdx = Number(card.dataset.globalIdx);
          if (state.mode === "arc" && state.arcPhase === "arc" && gIdx === state.activeIdx) {
            if (sfx) sfx("switch2");
            setArcPhase("fan");
            return;
          }
          openFocus(gIdx);
        }
      } else if ((state.mode === "arc" || state.mode === "tilt") && Math.abs(state.vel) < 0.35) {
        state.targetScrollPos = clamp(Math.round(state.targetScrollPos), 0, Math.max(0, state.allPhotos.length - 1));
      }
    };
    const onWheel = (e) => {
      if (!state) return;
      if (!state.focusEl.hidden || !state.creditsEl.hidden) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const n = state.allPhotos.length;
      if (state.mode === "nebula") {
        state.targetNebulaZ += d * 1.35;
      } else if (state.mode === "flat" || state.mode === "ring") {
        state.targetOrbitAngle += d * 0.0028;
      } else {
        state.targetScrollPos = clamp(state.targetScrollPos + d * 0.0042, 0, Math.max(0, n - 1));
      }
    };

    stage.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    stage.addEventListener("wheel", onWheel, { passive: true });

    state.cleanups.push(() => {
      stage.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      stage.removeEventListener("wheel", onWheel);
    });

    updateHud();
    state.rafId = requestAnimationFrame(tick);
  }

  function close() {
    if (!state) return;
    state.running = false;
    cancelAnimationFrame(state.rafId);
    clearTimeout(state.shimmerTimer);
    state.cleanups.forEach((fn) => fn());
    for (let s = 0; s < state.slots.length; s++) {
      state.slots[s].img.removeAttribute("src");
    }
    if (state.focusImg) state.focusImg.removeAttribute("src");
    state.root.classList.remove("show", "has-banner");
    delete state.root.dataset.mode;
    delete state.root.dataset.arcPhase;
    state.root.innerHTML = "";
    state = null;
  }

  function handleKey(e) {
    if (!state) return false;
    if (e.key === "Escape") {
      if (!state.focusEl.hidden) {
        e.preventDefault();
        closeFocus();
        return true;
      }
      if (!state.creditsEl.hidden) {
        e.preventDefault();
        closeCreditsModal();
        return true;
      }
      if (state.mode === "arc" && state.arcPhase === "fan") {
        e.preventDefault();
        setArcPhase("arc");
        return true;
      }
      e.preventDefault();
      return true;
    }
    if (!state.creditsEl.hidden) return true;
    if (e.key >= "1" && e.key <= String(MODES.length)) {
      e.preventDefault();
      setMode(MODES[Number(e.key) - 1].id);
      return true;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepMain(-1);
      return true;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepMain(1);
      return true;
    }
    if (e.key === " ") {
      e.preventDefault();
      state.autoPlay = !state.autoPlay;
      updateHud();
      return true;
    }
    if (e.key === "h" || e.key === "H" || e.key === "l" || e.key === "L") {
      e.preventDefault();
      const targetIdx =
        state.focusedIdx >= 0 ? state.focusedIdx : state.activeIdx;
      if (targetIdx >= 0 && targetIdx < state.allPhotos.length) toggleLike(targetIdx);
      return true;
    }
    return false;
  }

  window.CreditsGallery = {
    open,
    close,
    handleKey,
    isRunning: () => !!(state && state.running),
    setMode,
    getState: () =>
      state
        ? {
            mode: state.mode,
            arcPhase: state.arcPhase,
            activeIdx: state.activeIdx,
            total: state.allPhotos.length,
            poolSize: state.slots.length,
            focusedIdx: state.focusedIdx,
            likedCount: state.likes.size,
          }
        : null,
  };
})();
