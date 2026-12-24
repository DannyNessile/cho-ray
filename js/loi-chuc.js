/**
 * Tường Lời Chúc Xuân Đinh Mùi 2027 — Thiệp chúc trôi tự do có tương tác vật lý 2D
 * - ~10 cards on desktop screen with varied sizes, depths, and speeds
 * - 2D elastic collision & momentum transfer: a faster card bumping a slower card ahead
 *   accelerates the front card forward and naturally separates them without overlapping
 * - Real-time sync via /api/wishes + localStorage + BroadcastChannel
 */
(() => {
  const STORAGE_KEY = "cr_tatnien_2026_wishes_v2";
  const CHANNEL_NAME = "cr_tatnien_2026_wishes";
  const API_URL = (window.APP_CONFIG && window.APP_CONFIG.googleSheetApiUrl) || "/api/wishes";

  // Clean up old v1 test wishes from browser localStorage
  try {
    localStorage.removeItem("cr_tatnien_2026_wishes_v1");
  } catch {
    // Ignore storage errors
  }

  const DEFAULT_SAMPLE_WISHES = [
    {
      id: "sample-1",
      author: "Ban Tổ Chức",
      text: "Kính chúc Quý Thầy/Cô, Anh/Chị cùng gia đình năm mới Xuân Đinh Mùi 2027 an khang, thịnh vượng và thật nhiều sức khỏe!",
      at: Date.now()
    },
    {
      id: "sample-2",
      author: "Phòng Thiết Bị Y Tế",
      text: "Tất niên sum họp, năm mới an vui — Cảm ơn sự gắn bó và đồng hành của toàn thể Quý Đồng nghiệp trong năm 2026!",
      at: Date.now()
    },
    {
      id: "sample-3",
      author: "Bệnh viện Chợ Rẫy",
      text: "Chúc mừng năm mới Đinh Mùi 2027 — Gắn kết bền lâu, vững bước phát triển và gặt hái nhiều thành công mới!",
      at: Date.now()
    },
    {
      id: "sample-4",
      author: "Tập thể Phòng TBYT",
      text: "Chúc một năm mới bình an, công việc hanh thông, vạn sự như ý và tràn ngập niềm vui bên gia đình thân yêu!",
      at: Date.now()
    },
    {
      id: "sample-5",
      author: "Xuân Đinh Mùi 2027",
      text: "Khép lại năm 2026 đầy nỗ lực, chúc tập thể chúng ta đón xuân mới rực rỡ, vững vàng và thật nhiều thắng lợi mới!",
      at: Date.now()
    },
    {
      id: "sample-6",
      author: "Lời chúc Đầu Xuân",
      text: "Kính chúc Quý Đại biểu và Quý Quan khách năm mới dồi dào sức khỏe, hạnh phúc viên mãn và tài lộc dồi dào!",
      at: Date.now()
    },
    {
      id: "sample-7",
      author: "Đội ngũ Kỹ sư Y sinh",
      text: "Chúc anh chị em luôn giữ vững ngọn lửa nhiệt huyết, đoàn kết một lòng và hoàn thành xuất sắc mọi nhiệm vụ năm 2027!",
      at: Date.now()
    },
    {
      id: "sample-8",
      author: "Họp mặt Tất niên 2026",
      text: "Chúc buổi tiệc Tất niên thật ấm cúng, ngập tràn tiếng cười và lưu giữ thật nhiều khoảnh khắc đáng nhớ cùng đồng nghiệp!",
      at: Date.now()
    },
    {
      id: "sample-9",
      author: "Chúc Mừng Năm Mới",
      text: "Xuân sang chúc mọi nhà bình an, mọi người mạnh khỏe, nụ cười luôn rạng rỡ trên môi mỗi ngày mới!",
      at: Date.now()
    },
    {
      id: "sample-10",
      author: "Gắn Kết & Phát Triển",
      text: "Cảm ơn những đóng góp thầm lặng của toàn thể thành viên Phòng Thiết Bị Y Tế — Chúc Xuân Đinh Mùi 2027 thật trọn vẹn!",
      at: Date.now()
    }
  ];

  const stageEl = document.getElementById("wall-stage");

  let allWishes = [];
  let wishCursor = 0;
  let priorityQueue = [];
  let knownIds = new Set();
  let totalSpawned = 0;

  const activeCards = [];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  // Content-based key so the same wish from localStorage & server is never duplicated
  function wishKey(w) {
    return `${String(w.author || "").trim().toLowerCase()}__${String(w.text || "").trim().toLowerCase()}`;
  }

  function loadLocalWishes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function mergeWishes(incomingList, highlightNew = false) {
    const merged = [];
    const seen = new Set();
    for (const item of incomingList) {
      if (!item || !item.author || !item.text) continue;
      const k = wishKey(item);
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(item);

      if (highlightNew && !knownIds.has(k)) {
        priorityQueue.push({ ...item, isNew: true });
      }
      knownIds.add(k);
    }
    allWishes = merged;
  }

  async function fetchServerWishes(highlightNew = false) {
    try {
      const res = await fetch(API_URL, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.wishes)) {
          // Google Sheets / server is the single source of truth so deleting rows in Sheets removes them everywhere
          mergeWishes(data.wishes, highlightNew);
          return;
        }
      }
    } catch {
      // Offline / static fallback
    }
    mergeWishes(loadLocalWishes(), highlightNew);
  }

  function getCombinedPool() {
    const combined = [];
    const seen = new Set();
    for (const item of [...allWishes, ...DEFAULT_SAMPLE_WISHES]) {
      const k = wishKey(item);
      if (seen.has(k)) continue;
      seen.add(k);
      combined.push(item);
    }
    return combined;
  }

  function isKeyCurrentlyOnScreen(key) {
    return activeCards.some((c) => c.wishKey === key);
  }

  function nextWishToDisplay() {
    // Check live priority queue first (skip if already visible on screen)
    while (priorityQueue.length > 0) {
      const candidate = priorityQueue.shift();
      if (!isKeyCurrentlyOnScreen(wishKey(candidate))) {
        return candidate;
      }
    }

    const pool = getCombinedPool();
    if (!pool.length) return null;

    // Pick next wish in rotation that is NOT currently visible on screen
    for (let tried = 0; tried < pool.length; tried++) {
      const item = pool[wishCursor % pool.length];
      wishCursor = (wishCursor + 1) % pool.length;
      if (!isKeyCurrentlyOnScreen(wishKey(item))) {
        return item;
      }
    }
    return null;
  }

  function getTargetCardCount() {
    const w = window.innerWidth;
    const desired = w < 680 ? 4 : w < 1100 ? 7 : 10;
    return Math.min(desired, getCombinedPool().length);
  }

  function createCardElement(wish, cardIndex, depth) {
    const card = document.createElement("article");
    const isNavy = cardIndex % 3 === 1;
    const isFar = depth < 0.3 && !wish.isNew;
    card.className = `floating-card${isNavy ? " floating-card--navy" : ""}${isFar ? " floating-card--far" : ""}${wish.isNew ? " floating-card--new" : ""}`;

    const qm = document.createElement("span");
    qm.className = "floating-card__quote-mark";
    qm.setAttribute("aria-hidden", "true");
    qm.textContent = "“";

    const p = document.createElement("p");
    p.className = "floating-card__text";
    p.textContent = wish.text;

    const footer = document.createElement("div");
    footer.className = "floating-card__footer";

    const author = document.createElement("span");
    author.className = "floating-card__author";
    author.textContent = `— ${wish.author}`;

    const tag = document.createElement("span");
    tag.className = "floating-card__tag";
    tag.textContent = "Xuân Đinh Mùi";

    footer.appendChild(author);
    footer.appendChild(tag);
    card.appendChild(qm);
    card.appendChild(p);
    card.appendChild(footer);

    return card;
  }

  function pickCleanSpawnY(stageH, scaledH, x0, scaledW, isHero) {
    const minY = isHero ? stageH * 0.16 : 14;
    const maxY = Math.max(minY + 12, (isHero ? stageH * 0.65 : stageH - scaledH - 16));
    let bestY = rand(minY, maxY);
    let bestPenalty = Infinity;

    for (let i = 0; i < 16; i++) {
      const cy = rand(minY, maxY);
      let penalty = 0;
      for (const c of activeCards) {
        const cw = c.width * c.scale;
        const ch = c.height * c.scale;
        const overlapX = (scaledW + cw) * 0.5 + 16 - Math.abs((x0 + scaledW * 0.5) - (c.x + cw * 0.5));
        const overlapY = (scaledH + ch) * 0.5 + 16 - Math.abs((cy + scaledH * 0.5) - (c.y + ch * 0.5));
        if (overlapX > 0 && overlapY > 0) {
          penalty += overlapX * overlapY;
        }
      }
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestY = cy;
        if (penalty === 0) break;
      }
    }
    return bestY;
  }

  // Thiệp phóng quanh tâm, còn x/y là góc trái trên của thiệp sau khi phóng: bù phần lệch để không đè nhau
  function placeCard(c, y) {
    const offX = (c.width * (c.scale - 1)) / 2;
    const offY = (c.height * (c.scale - 1)) / 2;
    c.el.style.transform = `translate3d(${(c.x + offX).toFixed(1)}px, ${(y + offY).toFixed(1)}px, 0) scale(${c.scale.toFixed(3)}) rotate(${c.tilt.toFixed(2)}deg)`;
  }

  function spawnCard(initialX = null) {
    const stageW = stageEl.clientWidth || window.innerWidth;
    const stageH = stageEl.clientHeight || window.innerHeight * 0.8;
    const wish = nextWishToDisplay();
    if (!wish) return null;
    const isHero = Boolean(wish.isNew);

    const depth = isHero ? rand(0.88, 1.0) : Math.random();
    const scale = isHero ? rand(1.04, 1.12) : 0.74 + depth * 0.36; // 0.74 -> 1.10
    const zIndex = isHero ? 99 : Math.round(10 + depth * 82);

    // Varied horizontal velocities (negative = moving right to left)
    const speedMag = (36 + depth * 64) * rand(0.85, 1.18); // ~31 -> 118 px/s
    const baseVx = -speedMag;

    const el = createCardElement(wish, totalSpawned++, depth);
    el.style.zIndex = String(zIndex);
    stageEl.appendChild(el);

    const width = el.offsetWidth || 390;
    const height = el.offsetHeight || 205;
    const scaledW = width * scale;
    const scaledH = height * scale;

    const x = initialX !== null ? initialX : stageW + rand(24, 140);
    const y = pickCleanSpawnY(stageH, scaledH, x, scaledW, isHero);

    const cardObj = {
      wishKey: wishKey(wish),
      el,
      x,
      y,
      vx: baseVx,
      vy: rand(-6, 6),
      baseVx,
      width,
      height,
      scale,
      mass: scale * scale,
      baseTilt: isHero ? rand(-1.0, 1.0) : rand(-2.0, 2.0),
      tilt: 0,
      tiltVel: 0,
      bobPhase: rand(0, Math.PI * 2),
      bobSpeed: rand(0.9, 1.5),
      bobAmp: 3 + depth * 3.5,
      bumpGlowTimer: 0
    };
    cardObj.tilt = cardObj.baseTilt;

    placeCard(cardObj, cardObj.y);
    activeCards.push(cardObj);
    return cardObj;
  }

  function seedField() {
    const stageW = stageEl.clientWidth || window.innerWidth;
    const count = getTargetCardCount();
    for (let i = 0; i < count; i++) {
      const slotX = ((stageW * 1.15) / count) * i + rand(-25, 45);
      spawnCard(slotX);
    }
  }

  function triggerBumpFeedback(card, tiltKick) {
    card.tiltVel += tiltKick;
    card.bumpGlowTimer = 0.45;
    card.el.classList.add("floating-card--bumped");
  }

  // 2D Elastic Collision & Momentum Transfer between cards
  function resolvePhysicsCollisions() {
    const PAD = 10;
    const RESTITUTION = 0.88; // lively elastic transfer so a faster rear card boosts the front card

    for (let i = 0; i < activeCards.length; i++) {
      const a = activeCards[i];
      const aw = a.width * a.scale;
      const ah = a.height * a.scale;

      for (let j = i + 1; j < activeCards.length; j++) {
        const b = activeCards[j];
        const bw = b.width * b.scale;
        const bh = b.height * b.scale;

        const dx = (b.x + bw * 0.5) - (a.x + aw * 0.5);
        const dy = (b.y + bh * 0.5) - (a.y + ah * 0.5);

        const overlapX = (aw + bw) * 0.5 + PAD - Math.abs(dx);
        if (overlapX <= 0) continue;

        const overlapY = (ah + bh) * 0.5 + PAD - Math.abs(dy);
        if (overlapY <= 0) continue;

        const invMassA = 1 / a.mass;
        const invMassB = 1 / b.mass;
        const invMassSum = invMassA + invMassB;

        // Resolve along minimum penetration axis
        if (overlapX < overlapY) {
          // Horizontal rear-end bump!
          const nx = dx >= 0 ? 1 : -1; // points from A -> B
          const sep = overlapX + 0.5;
          a.x -= nx * sep * (invMassA / invMassSum);
          b.x += nx * sep * (invMassB / invMassSum);

          const relVx = b.vx - a.vx;
          const velAlongNormal = relVx * nx;

          if (velAlongNormal < 0) {
            const impulse = (-(1 + RESTITUTION) * velAlongNormal) / invMassSum;
            a.vx -= impulse * invMassA * nx;
            b.vx += impulse * invMassB * nx;

            // Keep both moving right-to-left (never reverse off-screen right)
            a.vx = Math.max(-195, Math.min(-26, a.vx));
            b.vx = Math.max(-195, Math.min(-26, b.vx));

            // Add slight vertical deflection & playful tilt kick on impact
            const nudgeY = (dy >= 0 ? 1 : -1) * Math.min(28, Math.abs(velAlongNormal) * 0.25);
            a.vy -= nudgeY * (invMassA / invMassSum);
            b.vy += nudgeY * (invMassB / invMassSum);

            triggerBumpFeedback(a, -nx * 14);
            triggerBumpFeedback(b, nx * 10);
          }
        } else {
          // Vertical glancing bump
          const ny = dy >= 0 ? 1 : -1;
          const sep = overlapY + 0.5;
          a.y -= ny * sep * (invMassA / invMassSum);
          b.y += ny * sep * (invMassB / invMassSum);

          const relVy = b.vy - a.vy;
          const velAlongNormal = relVy * ny;
          if (velAlongNormal < 0) {
            const impulse = (-(1 + 0.72) * velAlongNormal) / invMassSum;
            a.vy -= impulse * invMassA * ny;
            b.vy += impulse * invMassB * ny;
          }
        }
      }
    }
  }

  let lastFrameTime = performance.now();
  let spawnCooldown = 0;

  function animate(now) {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    const stageH = stageEl.clientHeight || window.innerHeight * 0.8;

    for (let i = activeCards.length - 1; i >= 0; i--) {
      const c = activeCards[i];
      const scaledW = c.width * c.scale;
      const scaledH = c.height * c.scale;

      // Integrate velocity
      c.x += c.vx * dt;
      c.y += c.vy * dt;

      // Gently damp vertical velocity and slowly relax horizontal velocity back toward baseVx
      // (slow relaxation keeps a bumped card visibly boosted for several seconds!)
      c.vy *= Math.exp(-1.9 * dt);
      c.vx += (c.baseVx - c.vx) * Math.min(1, 0.22 * dt);

      // Soft top/bottom stage wall bounce
      const minY = 10;
      const maxY = Math.max(minY + 10, stageH - scaledH - 12);
      if (c.y < minY) {
        c.y = minY;
        if (c.vy < 0) c.vy = -c.vy * 0.55;
      } else if (c.y > maxY) {
        c.y = maxY;
        if (c.vy > 0) c.vy = -c.vy * 0.55;
      }

      // Spring-damper for playful bump tilt
      const tiltForce = (c.baseTilt - c.tilt) * 14 - c.tiltVel * 4.5;
      c.tiltVel += tiltForce * dt;
      c.tilt += c.tiltVel * dt;

      // Bump glow timer
      if (c.bumpGlowTimer > 0) {
        c.bumpGlowTimer -= dt;
        if (c.bumpGlowTimer <= 0) {
          c.el.classList.remove("floating-card--bumped");
        }
      }

      c.bobPhase += dt * c.bobSpeed;

      if (c.x + scaledW < -90) {
        c.el.remove();
        activeCards.splice(i, 1);
      }
    }

    // Run 2 collision iterations for rock-solid separation with ~10 cards
    resolvePhysicsCollisions();
    resolvePhysicsCollisions();

    for (const c of activeCards) {
      placeCard(c, c.y + Math.sin(c.bobPhase) * c.bobAmp);
    }

    spawnCooldown -= dt;
    const target = getTargetCardCount();
    if (priorityQueue.length > 0 && spawnCooldown <= 0) {
      spawnCard(null);
      spawnCooldown = 0.55;
    } else if (activeCards.length < target && spawnCooldown <= 0) {
      spawnCard(null);
      spawnCooldown = rand(0.45, 0.95);
    }

    requestAnimationFrame(animate);
  }

  // Keep floating cards inside bounds when screen is resized or rotated
  window.addEventListener("resize", () => {
    const stageH = stageEl.clientHeight || window.innerHeight * 0.8;
    for (const c of activeCards) {
      c.width = c.el.offsetWidth || c.width;
      c.height = c.el.offsetHeight || c.height;
      const maxY = Math.max(12, stageH - c.height * c.scale - 14);
      if (c.y > maxY) c.y = maxY;
    }
  });

  // Real-time listeners (cross-tab & BroadcastChannel)
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      fetchServerWishes(true);
    }
  });

  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel(CHANNEL_NAME);
    bc.addEventListener("message", (e) => {
      if (e.data && e.data.type === "NEW_WISH" && e.data.wish) {
        mergeWishes([e.data.wish, ...allWishes], true);
      }
    });
  }

  // Subtle ambient gold petals
  function initPetals() {
    // Cùng điều kiện với css/loi-chuc.css
    if (window.matchMedia("(prefers-reduced-motion: reduce) and (hover: none), (prefers-reduced-motion: reduce) and (pointer: coarse)").matches) return;
    const canvas = document.getElementById("wall-petals");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    window.addEventListener("resize", () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    });

    const petals = Array.from({ length: 20 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 2.2 + Math.random() * 3.2,
      vy: 0.28 + Math.random() * 0.45,
      vx: -0.45 - Math.random() * 0.6,
      a: Math.random() * Math.PI * 2,
      s: (Math.random() - 0.5) * 0.02,
      alpha: 0.22 + Math.random() * 0.36
    }));

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (const p of petals) {
        p.x += p.vx;
        p.y += p.vy;
        p.a += p.s;
        if (p.y > h + 12) p.y = -12;
        if (p.x < -12) p.x = w + 12;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = "#F2D788";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // Boot
  fetchServerWishes(false).then(() => {
    seedField();
    requestAnimationFrame(animate);
    setInterval(() => fetchServerWishes(true), 6000);
  });
  initPetals();
})();
