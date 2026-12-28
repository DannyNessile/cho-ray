/**
 * Thư mời Tất niên - Xuân Đinh Mùi 2027 | Phòng Thiết Bị Y Tế — Bệnh viện Chợ Rẫy
 * Vanilla ES6 — zero dependencies, works via file:// or static hosting.
 */

const CONFIG = {
  eventTitle: "Họp mặt Tất niên - Xuân Đinh Mùi 2027 | Phòng Thiết Bị Y Tế",
  eventDescription:
    "Phòng Thiết bị Y tế Bệnh viện Chợ Rẫy trân trọng kính mời Quý vị đến dự buổi Họp mặt Tất niên, cùng đón chào Xuân Đinh Mùi 2027.",
  eventLocation:
    "Câu lạc bộ Cán bộ viên chức, Bệnh viện Chợ Rẫy, 201B Nguyễn Chí Thanh, TP.HCM",
  // 17:00 on 08/01/2027 in Asia/Ho_Chi_Minh (+07:00)
  eventStartISO: "2027-01-08T17:00:00+07:00",
  eventEndISO: "2027-01-08T22:00:00+07:00",
  // Giờ UTC cho Google Calendar; đổi giờ tiệc thì sửa cả assets/tat-nien-2027.ics (17:00 +07:00 => 10:00Z, 22:00 +07:00 => 15:00Z)
  icsStartUTC: "20270108T100000Z",
  icsEndUTC: "20270108T150000Z",
  defaultGuestName: "Quý Thầy/Cô, Anh/Chị",
  storageKeyWishes: "cr_tatnien_2026_wishes_v2",
  storageKeyMusicPref: "cr_tatnien_2026_music_muted",
  wishesApiUrl: (window.APP_CONFIG && window.APP_CONFIG.googleSheetApiUrl) || "/api/wishes"
};

(() => {
  // Chỉ xét trên điện thoại, máy tính bảng: xem giải thích ở mục Reduced Motion trong css/style.css
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce) and (hover: none), (prefers-reduced-motion: reduce) and (pointer: coarse)"
  ).matches;

  // DOM References
  const body = document.body;
  const cardStage = document.getElementById("card-stage");
  const invitationSheet = document.getElementById("invitation-sheet");
  const sealBtn = document.getElementById("seal-btn");
  const letterPreviewBtn = document.getElementById("letter-preview-btn");
  const envelopeStage = document.getElementById("envelope-stage");
  const envelope = document.getElementById("envelope");
  const giftCard = document.getElementById("gift-card");
  const giftBurst = document.getElementById("gift-burst");
  const closeBtn = document.getElementById("close-btn");
  const navCloseBtn = document.getElementById("nav-close-btn");
  const musicButtons = [
    document.getElementById("music-toggle"),
    document.getElementById("nav-music-toggle")
  ].filter(Boolean);
  const bgMusic = document.getElementById("bg-music");
  const srStatus = document.getElementById("sr-status");
  const toastEl = document.getElementById("toast");

  const guestNameNodes = document.querySelectorAll(".js-guest-name");
  const guestRoleNodes = document.querySelectorAll(".js-guest-role");
  const calendarLink = document.getElementById("calendar-link");
  const rsvpLink = document.getElementById("rsvp-link");
  const shareBtn = document.getElementById("share-btn");

  const wishForm = document.getElementById("wish-form");
  const wishAuthor = document.getElementById("wish-author");
  const wishText = document.getElementById("wish-text");
  const wishesList = document.getElementById("wishes-list");
  const wishChips = document.querySelectorAll(".wish-chip");

  const linkHelperDrawer = document.getElementById("link-helper-drawer");
  const guestNameInput = document.getElementById("guest-name-input");
  const copyGuestLinkBtn = document.getElementById("copy-guest-link-btn");
  const linkPreview = document.getElementById("link-preview");

  // State
  let toastTimer = null;

  /* =========================================================================
     Helpers: Toast, Clipboard & Screen Reader Announcements
     ========================================================================= */
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  function announce(message) {
    if (srStatus) {
      srStatus.textContent = message;
    }
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  /* =========================================================================
     1. Guest Personalization (?ten=...) & Organizer Mode (?btc=1)
        - Strictly textContent (XSS-safe)
        - Organizer link-builder box is HIDDEN for all guests by default,
          and ONLY visible when ?btc=1 (or ?admin=1) is present without ?ten=.
     ========================================================================= */
  function getUrlContext() {
    try {
      const params = new URLSearchParams(window.location.search);
      // Link ngắn: Worker ghi thông tin khách vào <body data-ten data-chucvu data-congty>
      const rawName = params.get("ten") || document.body.dataset.ten;
      const cleanedName = rawName ? rawName.trim().replace(/\s+/g, " ").slice(0, 60) : null;
      const isInvalidName = !cleanedName || /^(null|undefined)$/i.test(cleanedName);

      const rawRole = params.get("chucvu") || params.get("chucvi") || params.get("cv") || document.body.dataset.chucvu;
      const cleanedRole = rawRole ? rawRole.trim().replace(/\s+/g, " ").slice(0, 120) : null;
      const isInvalidRole = !cleanedRole || /^(null|undefined)$/i.test(cleanedRole);

      // Khách của công ty: link có thêm cty, tên người có thể để trống (mời chung)
      const rawCompany = params.get("cty") || document.body.dataset.congty;
      const guestCompany = rawCompany ? rawCompany.trim().replace(/\s+/g, " ").slice(0, 150) : null;

      const isOrganizer = params.get("btc") === "1" || params.get("admin") === "1";
      return {
        guestName: isInvalidName ? null : cleanedName,
        guestRole: isInvalidRole ? null : cleanedRole,
        guestCompany,
        isOrganizer: isOrganizer && isInvalidName && !guestCompany
      };
    } catch {
      return { guestName: null, guestRole: null, guestCompany: null, isOrganizer: false };
    }
  }

  // Tách chức danh ở đầu ("TS. BSCKII.") khỏi họ tên: không vừa một hàng thì họ tên xuống hàng dưới,
  // không bị cắt giữa chừng (xem .guest-part trong css/style.css)
  const TITLE_WORD = /\.|^(GS|PGS|TSKH|TS|Th[sS]|BS|BSNT|(BS|DS)?CK(I{1,2}|[12])|DS|KS|CN|CNĐD|ĐD|KTV|TTND|TTƯT|NGND|NGƯT)$/;

  function splitTitle(display) {
    const words = display.normalize("NFC").split(" ");
    let n = 0;
    while (n < words.length - 1 && TITLE_WORD.test(words[n])) n++;
    // Từ 3 chữ trở lên để khách tên "Anh Thư" không bị tách
    if (!n && words.length > 2 && /^(Anh|Chị|Ông|Bà|Thầy|Cô)$/.test(words[0])) n = 1;
    return [words.slice(0, n).join(" "), words.slice(n).join(" ")];
  }

  function namePart(text) {
    const span = document.createElement("span");
    span.className = "guest-part";
    span.textContent = text;
    return span;
  }

  // Giữ các cụm từ hay gặp trong tên công ty không bị ngắt đôi khi xuống dòng ("CỔ / PHẦN")
  const COMPANY_WORDS = /(công ty|cổ phần|thương mại|dịch vụ|kỹ thuật|thiết bị|vật tư|y tế|dược phẩm|tổng hợp|đầu tư|việt nam)(?![\p{L}])/giu;
  const keepWords = (text) => text.normalize("NFC").replace(COMPANY_WORDS, (words) => words.replace(/\s/g, "\u00a0"));

  // Người bệnh viện: phong bì và ruột thiệp đều ghi tên, dưới là chức vụ.
  // Khách công ty có họ tên: phong bì và ruột đều ghi tên người, dưới là công ty.
  // Mời chung công ty: phong bì chỉ ghi tên công ty; ruột ghi "Quý Anh/Chị", dưới là công ty.
  function applyGuestContext({ guestName, guestRole, guestCompany, isOrganizer }) {
    const insideName = guestName || (guestCompany ? "Quý Anh/Chị" : CONFIG.defaultGuestName);
    const companyText = keepWords(guestCompany || "");
    const insideRole = companyText || guestRole;
    const companyOnly = guestCompany && !guestName;
    guestNameNodes.forEach((node) => {
      const display = companyOnly && node.closest(".envelope") ? companyText : insideName;
      const [title, name] = splitTitle(display);
      node.textContent = title ? "" : display;
      if (title) node.append(namePart(title), " ", namePart(name));
    });
    guestRoleNodes.forEach((node) => {
      const role = companyOnly && node.closest(".envelope") ? "" : insideRole;
      node.textContent = role || "";
      node.hidden = !role;
    });
    document.body.classList.toggle("has-guest-role", Boolean(insideRole));
    // Ô tên trong lời chúc chỉ nhận 60 ký tự: tên công ty dài hơn thì để khách tự ghi
    const author = guestName || guestCompany;
    if (author && author.length <= 60 && wishAuthor) {
      wishAuthor.value = author;
      wishAuthor.defaultValue = author;
      wishAuthor.placeholder = author;
    }
    if (linkHelperDrawer) {
      linkHelperDrawer.hidden = !isOrganizer;
    }
  }

  /* Co chữ trên phong bì khi tên/chức vụ dài, để không chạm nút "Mở" và không tràn khung */
  function fitEnvelopeText() {
    const frame = document.querySelector(".envelope__frame");
    if (!frame || !frame.clientHeight) return;
    const style = getComputedStyle(frame);
    const room = frame.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const items = Array.from(frame.children).filter((el) => el.offsetHeight);
    if (!items.length) return;
    const last = items[items.length - 1];
    for (let fit = 1; fit >= 0.6; fit -= 0.04) {
      frame.style.setProperty("--env-fit", fit.toFixed(2));
      if (last.offsetTop + last.offsetHeight - items[0].offsetTop <= room) break;
    }
  }

  /* =========================================================================
     2. Background Music Controller (Local MP3 — synced across envelope & nav)
     ========================================================================= */
  function setMusicUI(playing) {
    musicButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(playing));
      btn.setAttribute("aria-label", playing ? "Tắt nhạc nền" : "Bật nhạc nền");
    });
  }

  function isMusicMutedByUser() {
    try {
      return localStorage.getItem(CONFIG.storageKeyMusicPref) === "1";
    } catch {
      return false;
    }
  }

  function saveMusicMutedPref(muted) {
    try {
      localStorage.setItem(CONFIG.storageKeyMusicPref, muted ? "1" : "0");
    } catch {
      // Ignore storage restrictions
    }
  }

  async function tryPlayMusic() {
    if (!bgMusic || isMusicMutedByUser()) return;
    try {
      bgMusic.volume = 0.6;
      await bgMusic.play();
      setMusicUI(true);
    } catch {
      setMusicUI(false);
    }
  }

  async function toggleMusic() {
    if (!bgMusic) return;
    if (bgMusic.paused) {
      saveMusicMutedPref(false);
      try {
        bgMusic.volume = 0.6;
        await bgMusic.play();
        setMusicUI(true);
        announce("Đã bật nhạc nền");
      } catch {
        setMusicUI(false);
        showToast("Không thể phát nhạc nền trên trình duyệt này.");
      }
    } else {
      bgMusic.pause();
      saveMusicMutedPref(true);
      setMusicUI(false);
      announce("Đã tắt nhạc nền");
    }
  }

  /* =========================================================================
     3. Mở thiệp hai lần lật: closed -> lift -> fly -> hold -> unfold -> open
        (mô tả từng bước ở css/style.css). Máy bật "giảm chuyển động" hoặc quá cũ thì mở thẳng.
     ========================================================================= */
  const HOLD_MS = 3200; // thời gian dừng khoe thiệp nếu khách không chạm
  let motions = [];
  let openNow = null;
  let fx = null;

  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function animate(el, frames, options) {
    const motion = el.animate(frames, { fill: "forwards", ...options });
    motions.push(motion);
    return motion;
  }

  const finished = (motion) => new Promise((resolve) => { motion.onfinish = resolve; });

  function showInvitation() {
    body.dataset.state = "open";
    cardStage.hidden = false;
    motions.forEach((motion) => motion.cancel());
    motions = [];
    cardStage.style.transformOrigin = "";
    openNow = null;
    if (fx) fx.finish();
    fx = null;
    if (letterPreviewBtn) letterPreviewBtn.tabIndex = -1;
    window.scrollTo({ top: 0, behavior: "instant" });
    invitationSheet.focus({ preventScroll: true });
    announce("Đã mở thiệp Tất niên");
  }

  /* Cỡ thiệp và các điểm trên đường bay, tính theo màn hình của khách (gốc tọa độ: tâm phong bì) */
  function planFlight() {
    const vw = envelopeStage.clientWidth;
    const vh = envelopeStage.clientHeight;
    const env = envelope.getBoundingClientRect();
    const cx = env.left + env.width / 2;
    const cy = env.top + env.height / 2;

    const gw = 2 * Math.round(Math.min(vw * 0.84, 440, vh * 0.54) / 2);
    const gh = 2 * Math.round(Math.min(gw * 1.46, vh * 0.8) / 2);
    const inside = Math.min((env.width * 0.88) / gw, (env.height * 0.9) / gh);
    const away = inside * 0.86; // rút ra xong thì ở phía sau, nhỏ hơn một chút
    const outY = -env.height / 2 - (gh * away) / 2 - 8; // mép dưới thiệp cao hơn miệng phong bì: rút hẳn 100%
    const drop = Math.max(36, 14 - (cy + outY - (gh * away) / 2)); // hạ phong bì xuống để đủ chỗ rút

    return { vw, vh, cx, cy, gw, gh, inside, away, outY, drop, endX: vw / 2 - cx, endY: vh / 2 - cy - drop };
  }

  /* Đường bay cầu vồng: vồng lên và lượn sang phải ở phía sau, rồi hạ xuống phía trước, to dần */
  function flightAt(p, t) {
    const k = easeInOut(t);
    const arch = Math.sin(Math.PI * k);
    const near = k * k * (1.12 - 0.12 * k);
    const scale = lerp(p.away * (1 - 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.6))), 1, near);
    const room = Math.max(0, (p.vw - p.gw * scale * 1.12) / 2); // lượn rộng hết mức mà không ra ngoài màn hình
    return {
      x: lerp(0, p.endX, k) + arch * Math.min(room, 330),
      y: lerp(p.outY, p.endY, k * k * (3 - 2 * k)) - arch * p.vh * 0.07,
      scale,
      turn: arch * 13,
      tilt: arch * 24
    };
  }

  const cardTransform = ({ x, y, scale, turn = 0, tilt = 0 }) =>
    `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(1400px) rotateX(${tilt.toFixed(2)}deg) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

  async function openEnvelope() {
    if (body.dataset.state !== "closed") return;
    tryPlayMusic();
    if (prefersReducedMotion || !giftCard || !giftCard.animate) {
      showInvitation();
      return;
    }

    const p = planFlight();
    giftCard.style.setProperty("--gw", `${p.gw}px`);
    giftCard.style.setProperty("--gh", `${p.gh}px`);
    fx = createFx();

    // Lần lật 1: nắp mở chậm (CSS), tay kéo thiệp lên một nhịp, ngừng lấy đà rồi rút hẳn ra
    body.dataset.state = "lift";
    announce("Đang mở phong bì");
    animate(envelope, [{ transform: "none" }, { transform: `translateY(${p.drop}px)` }], {
      duration: 1500, delay: 250, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "both"
    });
    const pull = (part, turn) => cardTransform({ x: 0, y: p.outY * part, scale: lerp(p.inside, p.away, part), turn });
    await finished(animate(giftCard, [
      { transform: pull(0, 0), easing: "cubic-bezier(0.4, 0, 0.3, 1)" },
      { transform: pull(0.3, -1.4), offset: 0.36, easing: "cubic-bezier(0.5, 0, 0.6, 1)" },
      { transform: pull(0.36, -0.8), offset: 0.5, easing: "cubic-bezier(0.45, 0, 0.2, 1)" },
      { transform: pull(1, 0) }
    ], { duration: 2100, delay: 1000, fill: "both" }));

    // Bay cầu vồng từ sau ra trước, phong bì mờ đi, để lại vệt bụi bảy màu
    body.dataset.state = "fly";
    const STEPS = 30;
    const flight = animate(giftCard, Array.from({ length: STEPS + 1 }, (_, i) => ({ transform: cardTransform(flightAt(p, i / STEPS)) })), { duration: 1700 });
    fx.follow(() => {
      const t = Math.min(1, (flight.currentTime || 0) / 1700);
      const at = flightAt(p, t);
      return { x: p.cx + at.x, y: p.cy + p.drop + at.y, width: p.gw * at.scale, height: p.gh * at.scale, turn: (at.turn * Math.PI) / 180 };
    });
    await finished(flight);

    // Dừng giữa màn hình: lấp lánh và pháo hoa hai bên, chờ khách chạm hoặc tự mở
    body.dataset.state = "hold";
    letterPreviewBtn.tabIndex = 0;
    letterPreviewBtn.focus({ preventScroll: true });
    announce("Thiệp đã ra khỏi phong bì. Chạm để mở thiệp, hoặc chờ vài giây để tự mở.");
    const rest = { x: p.endX, y: p.endY, scale: 1 };
    animate(giftCard, [
      { transform: cardTransform(rest) },
      { transform: cardTransform({ ...rest, y: p.endY - 7 }) },
      { transform: cardTransform(rest) }
    ], { duration: 2600, iterations: Infinity, easing: "ease-in-out" });
    fx.celebrate({ left: (p.vw - p.gw) / 2, top: (p.vh - p.gh) / 2, width: p.gw, height: p.gh });
    await new Promise((resolve) => {
      openNow = resolve;
      setTimeout(resolve, HOLD_MS);
    });
    if (body.dataset.state !== "hold") return;

    // Lần lật 2: hai cánh mở từ giữa sang hai bên, thấy ruột là trang thiệp thật thu nhỏ trong khung
    body.dataset.state = "unfold";
    fx.calm();
    animate(giftCard, [{ transform: cardTransform(rest) }], { duration: 1 });
    cardStage.hidden = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    p.vw = cardStage.clientWidth; // máy tính: thanh cuộn vừa hiện ra làm trang hẹp lại một chút
    const k = Math.max(p.gw / p.vw, p.gh / p.vh);
    const height = cardStage.offsetHeight;
    const holeX = (p.vw - p.gw / k) / 2;
    const holeY = (p.vh - p.gh / k) / 2;
    cardStage.style.transformOrigin = `50% ${p.vh / 2}px`;
    const small = { transform: `scale(${k})`, clipPath: `inset(${holeY}px ${holeX}px ${height - p.vh + holeY}px ${holeX}px round ${12 / k}px)` };
    const full = { transform: "scale(1)", clipPath: `inset(0px 0px ${height - p.vh}px 0px round 0px)` };
    animate(cardStage, [small, small], { duration: 1 });

    const [clasp, left, right, glow] = [".gift-card__clasp", ".gift-door--left", ".gift-door--right", ".gift-card__glow"].map((q) => giftCard.querySelector(q));
    animate(clasp, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 320, easing: "ease-out" });
    const SWING_MS = 1500;
    const swing = { duration: SWING_MS, delay: 160, easing: "cubic-bezier(0.5, 0.05, 0.3, 1)" };
    animate(left, [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-164deg)" }], swing);
    animate(right, [{ transform: "rotateY(0deg)" }, { transform: "rotateY(164deg)" }], swing);
    await new Promise((resolve) => setTimeout(resolve, 160 + SWING_MS * 0.62)); // hai cánh đã mở gần hết
    if (body.dataset.state !== "unfold") return;

    // Bùng sáng nhẹ như khui quà, ruột thiệp giãn ra kín màn hình
    fx.pop(p.vw / 2, p.vh / 2);
    animate(giftBurst, [
      { transform: "scale(0.12) rotate(0deg)", opacity: 0 },
      { transform: "scale(0.62) rotate(8deg)", opacity: 0.92, offset: 0.3 },
      { transform: "scale(1) rotate(16deg)", opacity: 0 }
    ], { duration: 1350, easing: "ease-out" });
    // Làm mờ mặt trong chứ không làm mờ cả cánh: opacity trên cánh sẽ làm phẳng 3D và lộ mặt trước bị soi ngược
    giftCard.querySelectorAll(".gift-door__back").forEach((back) => {
      animate(back, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, delay: 120, easing: "ease-in", fill: "both" });
    });
    animate(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    await finished(animate(cardStage, [small, full], { duration: 950, easing: "cubic-bezier(0.5, 0, 0.15, 1)" }));
    await new Promise((resolve) => setTimeout(resolve, 380)); // để quầng sáng tan hết rồi mới gỡ lớp phong bì
    if (body.dataset.state === "unfold") showInvitation();
  }

  function closeInvitation() {
    body.dataset.state = "closed";
    cardStage.hidden = true;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (sealBtn) sealBtn.focus({ preventScroll: true });
    announce("Đã quay lại phong bì thư mời");
  }

  /* Lớp vẽ pháo hoa, bụi vàng, sao lấp lánh. Chỉ tồn tại trong lúc mở thiệp */
  function createFx() {
    const canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    const vw = window.innerWidth;
    const vh = envelopeStage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = vw * dpr;
    canvas.height = vh * dpr;
    canvas.style.height = `${vh}px`;
    document.body.appendChild(canvas);
    ctx.scale(dpr, dpr);

    const PALETTES = [["#FFE58F", "#FFC02E"], ["#FF6B4A", "#FFD27A"], ["#FFFFFF", "#FFDD66"], ["#FF7FA8", "#FFE9A6"]];
    const RAINBOW = ["#FF6A5A", "#FFA040", "#FFDD55", "#7FE07A", "#66CDF2", "#8C9BFF", "#DE8CF5"];
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const span = Math.min(vw, vh);
    let dots = [];
    let source = null;
    let card = null;
    let ending = false;
    let nextRocket = 0;
    let side = 0;
    let last = 0;
    let previous = null;
    let dustDebt = 0;

    const add = (dot) => { if (dots.length < 1200) dots.push({ age: 0, vx: 0, vy: 0, g: 0, drag: 1, size: 2, ...dot }); };

    function explode(x, y) {
      const colors = pick(PALETTES);
      const count = vw < 600 ? 42 : 60;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.12;
        const speed = span * (i % 3 ? 0.74 : 0.42) * (0.85 + Math.random() * 0.3);
        add({ kind: "streak", x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: span * 0.32, drag: 0.14, life: 1.05 + Math.random() * 0.55, color: pick(colors), size: 2.7 });
      }
      add({ kind: "flash", x, y, life: 0.32, size: span * 0.26 });
    }

    // Quả pháo bay từ mép dưới lên rồi nổ ở hai bên thiệp, phải trái xen kẽ
    function launch() {
      side = 1 - side;
      const edge = card ? Math.max(card.left * 0.55, vw * 0.09) : vw * 0.12;
      const x = side ? vw - edge : edge;
      const rise = 0.55 + Math.random() * 0.12;
      const top = vh * (0.08 + Math.random() * 0.34);
      add({ kind: "streak", x: x + (side ? 1 : -1) * 8, y: vh, vy: (top - vh) / rise, vx: (side ? -1 : 1) * 14, life: rise, color: "#FFE9A6", size: 2.6, onEnd: explode });
    }

    function star(x, y, size, color, alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? size * 0.2 : size;
        ctx.lineTo(x + Math.cos((i * Math.PI) / 4) * r, y + Math.sin((i * Math.PI) / 4) * r);
      }
      ctx.fill();
    }

    function frame(now) {
      const dt = Math.min(0.04, (now - (last || now)) / 1000);
      last = now;
      ctx.clearRect(0, 0, vw, vh);

      // Bụi bảy màu rải đều theo quãng đường, nên máy nhanh hay chậm đều ra cùng một dải
      const at = source && source();
      if (at && previous) {
        const dx = at.x - previous.x;
        const dy = at.y - previous.y;
        const length = Math.hypot(dx, dy);
        const STEP = 5;
        for (dustDebt += length; dustDebt >= STEP && length; dustDebt -= STEP) {
          const back = (dustDebt - STEP) / length;
          RAINBOW.forEach((color, i) => {
            const offset = (i / 6 - 0.5) * at.width * 0.8 + (Math.random() - 0.5) * 6;
            add({ kind: "dust", x: at.x - dx * back - (dy / length) * offset, y: at.y - dy * back + (dx / length) * offset, vx: (Math.random() - 0.5) * 16, vy: 6 + Math.random() * 16, life: 1.2 + Math.random() * 0.7, color, size: 2.6 + Math.random() * 3.2 });
          });
        }
      }
      previous = at;

      if (card && !ending) {
        if (now > nextRocket) {
          launch();
          nextRocket = now + 330 + Math.random() * 180;
        }
        if (Math.random() < dt * 26) {
          const onEdge = Math.random() < 0.6;
          const x = card.left + (onEdge && Math.random() < 0.5 ? Math.round(Math.random()) : Math.random()) * card.width;
          const y = card.top + Math.random() * card.height;
          add({ kind: "star", x, y, life: 0.6 + Math.random() * 0.6, color: pick(["#FFFFFF", "#FFF0BE", "#FFD977"]), size: 5 + Math.random() * 9 });
        }
      }

      ctx.globalCompositeOperation = "lighter";
      ctx.save();
      const mask = at || (card && { x: card.left + card.width / 2, y: card.top + card.height / 2, width: card.width, height: card.height, turn: 0 });
      if (mask) {
        // Chừa mặt thiệp ra để dải bụi luôn nằm phía sau thiệp
        ctx.beginPath();
        ctx.rect(0, 0, vw, vh);
        const cos = Math.cos(mask.turn);
        const sin = Math.sin(mask.turn);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
          const px = (sx * mask.width) / 2;
          const py = (sy * mask.height) / 2;
          ctx[i ? "lineTo" : "moveTo"](mask.x + px * cos - py * sin, mask.y + px * sin + py * cos);
        });
        ctx.closePath();
        ctx.clip("evenodd");
      }
      const alive = [];
      const done = [];
      // Vẽ bụi trước (phía sau thiệp), pháo hoa và sao sau (phía trước thiệp)
      let behind = true;
      for (const d of [...dots.filter((dot) => dot.kind === "dust"), ...dots.filter((dot) => dot.kind !== "dust")]) {
        if (behind && d.kind !== "dust") {
          ctx.restore();
          behind = false;
        }
        d.age += dt;
        const t = d.age / d.life;
        if (t >= 1) {
          if (d.onEnd) done.push(d);
          continue;
        }
        const slow = Math.pow(d.drag, dt);
        d.vx *= slow;
        d.vy = d.vy * slow + d.g * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.kind === "streak") {
          ctx.globalAlpha = d.onEnd ? 0.9 : 1 - t * t;
          ctx.strokeStyle = d.color;
          ctx.lineWidth = d.size * (1 - t * 0.6);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.vx * 0.085, d.y - d.vy * 0.085);
          ctx.stroke();
        } else if (d.kind === "star") {
          star(d.x, d.y, d.size * Math.sin(Math.PI * t), d.color, 0.95);
        } else if (d.kind === "flash") {
          const light = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.size);
          light.addColorStop(0, "rgba(255, 240, 196, 0.75)");
          light.addColorStop(1, "rgba(255, 190, 90, 0)");
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = light;
          ctx.fillRect(d.x - d.size, d.y - d.size, d.size * 2, d.size * 2);
        } else {
          ctx.globalAlpha = 0.85 * (1 - t);
          ctx.fillStyle = d.color;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.size * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        alive.push(d);
      }
      if (behind) ctx.restore();
      ctx.globalCompositeOperation = "source-over";
      dots = alive;
      done.forEach((d) => { if (!ending) d.onEnd(d.x, d.y); });

      if (ending && !dots.length) canvas.remove();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    return {
      follow(fn) { source = fn; },
      celebrate(rect) { card = rect; source = null; },
      calm() { card = null; }, // ngừng bắn thêm, quả đang bay vẫn nổ
      pop(x, y) {
        const count = vw < 600 ? 46 : 80;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = span * (0.5 + Math.random() * 1.1);
          add({ kind: i % 3 ? "dust" : "star", x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: span * 0.25, drag: 0.12, life: 0.8 + Math.random() * 0.7, color: pick(["#FFF6D8", "#FFE08A", "#FFC95E"]), size: i % 3 ? 2 + Math.random() * 2 : 6 + Math.random() * 6 });
        }
      },
      finish() { ending = true; }
    };
  }

  /* =========================================================================
     4. Live Countdown (+07:00)
     ========================================================================= */
  // Tiệc kết thúc: thiệp mời thành thư cảm ơn. Câu chữ nằm trong thuộc tính data-sau ở index.html
  let thanksShown = false;
  function showThanks() {
    if (thanksShown) return;
    thanksShown = true;
    document.querySelectorAll("[data-sau]").forEach((el) => {
      el.textContent = el.dataset.sau;
    });
    for (const id of ["map-link", "calendar-link"]) document.getElementById(id).hidden = true;
    const albumUrl = (window.APP_CONFIG && window.APP_CONFIG.albumUrl) || "";
    if (/^https?:\/\//.test(albumUrl)) {
      const albumLink = document.getElementById("album-link");
      albumLink.href = albumUrl;
      albumLink.hidden = false;
    }
  }

  function initCountdown() {
    const startMs = new Date(CONFIG.eventStartISO).getTime();
    const endMs = new Date(CONFIG.eventEndISO).getTime();
    const digitsEl = document.getElementById("countdown-digits");
    if (!digitsEl) return; // cam-on.html không có đồng hồ
    const labelEl = document.getElementById("countdown-label");
    const statusEl = document.getElementById("countdown-status");
    const dEl = document.getElementById("cd-days");
    const hEl = document.getElementById("cd-hours");
    const mEl = document.getElementById("cd-mins");
    const sEl = document.getElementById("cd-secs");

    function pad(n) {
      return String(n).padStart(2, "0");
    }

    // Xem trước lời cảm ơn: thêm ?xem=cam-on vào đường dẫn
    const previewThanks = new URLSearchParams(window.location.search).get("xem") === "cam-on";

    function tick() {
      const now = previewThanks ? Infinity : Date.now();
      if (now < startMs) {
        const diff = startMs - now;
        const days = Math.floor(diff / 86400000);
        const hours = Math.floor((diff % 86400000) / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        const secs = Math.floor((diff % 60000) / 1000);

        dEl.textContent = pad(days);
        hEl.textContent = pad(hours);
        mEl.textContent = pad(mins);
        sEl.textContent = pad(secs);
        digitsEl.hidden = false;
        labelEl.hidden = false;
        statusEl.hidden = true;
      } else if (now <= endMs) {
        digitsEl.hidden = true;
        labelEl.hidden = true;
        statusEl.hidden = false;
        statusEl.textContent = "Buổi tiệc Tất niên - Xuân Đinh Mùi 2027 đang diễn ra!";
      } else {
        digitsEl.hidden = true;
        labelEl.hidden = true;
        statusEl.hidden = false;
        showThanks();
        statusEl.textContent = "Buổi tiệc đã khép lại. Chúc mừng Xuân Đinh Mùi 2027!";
      }
    }

    tick();
    setInterval(tick, 1000);
  }

  /* =========================================================================
     5. Thêm vào lịch (máy Apple mở tệp .ics có sẵn, máy khác mở Google Calendar) & RSVP
     ========================================================================= */
  function setupCalendarAndRsvp() {
    if (calendarLink && !/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) {
      const gcalParams = new URLSearchParams({
        action: "TEMPLATE",
        text: CONFIG.eventTitle,
        dates: `${CONFIG.icsStartUTC}/${CONFIG.icsEndUTC}`,
        details: CONFIG.eventDescription,
        location: CONFIG.eventLocation
      });
      calendarLink.href = `https://calendar.google.com/calendar/render?${gcalParams.toString()}`;
    }

    if (rsvpLink) {
      rsvpLink.addEventListener("click", (e) => {
        const wishesDrawer = document.getElementById("wishes-drawer");
        if (!wishesDrawer) return;
        e.preventDefault();
        wishesDrawer.open = true;
        wishesDrawer.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "end"
        });
      });
    }
  }

  /* =========================================================================
     6. Share & Organizer Guest Link Builder (strips ?btc=1 automatically)
     ========================================================================= */
  function buildGuestUrl(name) {
    const base = window.location.href.split("?")[0].split("#")[0];
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return base;
    return `${base}?ten=${encodeURIComponent(trimmed)}`;
  }

  function getCleanShareUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete("btc");
    url.searchParams.delete("admin");
    return url.toString();
  }

  function setupShareAndLinkBuilder() {
    if (shareBtn) {
      shareBtn.addEventListener("click", async () => {
        const cleanUrl = getCleanShareUrl();
        const shareData = {
          title: CONFIG.eventTitle,
          text: CONFIG.eventDescription,
          url: cleanUrl
        };
        if (navigator.share) {
          try {
            await navigator.share(shareData);
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }
        const ok = await copyToClipboard(cleanUrl);
        showToast(ok ? "Đã sao chép đường dẫn thiệp mời." : "Hãy sao chép đường dẫn trên thanh địa chỉ.");
      });
    }

    if (guestNameInput && copyGuestLinkBtn) {
      guestNameInput.addEventListener("input", () => {
        const val = guestNameInput.value.trim();
        linkPreview.textContent = val ? buildGuestUrl(val) : "";
      });

      copyGuestLinkBtn.addEventListener("click", async () => {
        const val = guestNameInput.value.trim();
        if (!val) {
          showToast("Vui lòng nhập tên khách mời trước.");
          guestNameInput.focus();
          return;
        }
        const url = buildGuestUrl(val);
        linkPreview.textContent = url;
        const ok = await copyToClipboard(url);
        showToast(ok ? "Đã sao chép link mời cá nhân hóa!" : "Không thể tự sao chép, bạn hãy chọn link bên dưới.");
      });
    }
  }

  /* =========================================================================
     7. Lightweight Spring Wishes (localStorage)
     ========================================================================= */
  function loadWishes() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKeyWishes);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveWishes(items) {
    try {
      localStorage.setItem(CONFIG.storageKeyWishes, JSON.stringify(items.slice(0, 15)));
    } catch {
      // Ignore quota issues
    }
  }

  function renderWishes() {
    if (!wishesList) return;
    const wishes = loadWishes();
    wishesList.innerHTML = "";

    wishes.forEach((item) => {
      const li = document.createElement("li");
      li.className = "wish-card";

      const p = document.createElement("p");
      p.className = "wish-card__text";
      p.textContent = item.text;

      const meta = document.createElement("div");
      meta.className = "wish-card__meta";

      const authorSpan = document.createElement("span");
      authorSpan.textContent = `— ${item.author}`;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "wish-card__copy";
      copyBtn.textContent = "Sao chép";
      copyBtn.addEventListener("click", async () => {
        const ok = await copyToClipboard(`${item.text} (${item.author})`);
        showToast(ok ? "Đã sao chép lời chúc." : "Không thể sao chép lời chúc.");
      });

      meta.appendChild(authorSpan);
      meta.appendChild(copyBtn);
      li.appendChild(p);
      li.appendChild(meta);
      wishesList.appendChild(li);
    });
  }

  // Gọi API lời chúc, trả về JSON; quá thời gian, mất mạng hoặc phản hồi lạ thì trả về null
  function callWishesApi(options, timeoutMs) {
    const request = fetch(CONFIG.wishesApiUrl, options)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return Promise.race([request, timeout]);
  }

  // Chỉ coi là đã lưu khi Google Sheets trả về ok: true
  async function postWish(entry) {
    // text/plain;charset=utf-8 tránh CORS preflight với Google Apps Script
    const data = await callWishesApi({
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ id: entry.id, author: entry.author, text: entry.text })
    }, 20000);
    return Boolean(data && data.ok === true);
  }

  async function isWishSaved(id) {
    const data = await callWishesApi({ cache: "no-store" }, 10000);
    return Boolean(data && Array.isArray(data.wishes) && data.wishes.some((w) => String(w.id) === id));
  }

  function setupWishes() {
    wishChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        if (wishText) {
          wishText.value = chip.dataset.wish || "";
          wishText.focus();
        }
      });
    });

    if (wishForm) {
      const submitBtn = wishForm.querySelector('button[type="submit"]');
      const statusEl = document.getElementById("wish-status");
      const submitLabel = submitBtn.textContent;
      let sending = false;
      let unsent = null; // lời chúc gửi lỗi, giữ nguyên id để gửi lại không bị trùng dòng

      const setSending = (on) => {
        sending = on;
        submitBtn.disabled = on;
        wishAuthor.readOnly = on;
        wishText.readOnly = on;
      };

      wishForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (sending) return;
        const author = wishAuthor.value.trim().slice(0, 60);
        const text = wishText.value.trim().slice(0, 240);
        if (!author || !text) return;

        const isRetry = Boolean(unsent && unsent.author === author && unsent.text === text);
        const entry = isRetry ? unsent : {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          author,
          text,
          at: Date.now()
        };

        setSending(true);
        submitBtn.textContent = "Đang gửi...";
        if (statusEl) statusEl.hidden = true;

        // Lần gửi trước có thể đã vào Sheet dù mạng rớt trước khi nhận phản hồi
        let saved = isRetry && (await isWishSaved(entry.id));
        if (!saved) saved = (await postWish(entry)) || (await isWishSaved(entry.id));

        setSending(false);

        if (!saved) {
          unsent = entry;
          submitBtn.textContent = "Gửi lại";
          if (statusEl) {
            statusEl.textContent = "Chưa gửi được lời chúc. Nội dung vẫn còn ở trên, vui lòng kiểm tra mạng rồi bấm “Gửi lại”.";
            statusEl.hidden = false;
          }
          return;
        }

        unsent = null;
        submitBtn.textContent = submitLabel;
        wishText.value = "";
        const current = loadWishes();
        current.unshift(entry);
        saveWishes(current);
        showToast("Đã gửi lời chúc Xuân Đinh Mùi lên tường chúc!");

        // Broadcast immediately to any open loi-chuc.html tab
        if (typeof BroadcastChannel !== "undefined") {
          try {
            const bc = new BroadcastChannel("cr_tatnien_2026_wishes");
            bc.postMessage({ type: "NEW_WISH", wish: entry });
            bc.close();
          } catch {
            // Ignore channel errors
          }
        }
      });
    }

    renderWishes();
  }

  /* =========================================================================
     8. Subtle Ambient Gold / Apricot Petals Canvas (<= 16 particles)
     ========================================================================= */
  function initPetalsCanvas() {
    if (prefersReducedMotion) return;
    const canvas = document.getElementById("petals-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const COUNT = 16;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const petals = Array.from({ length: COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 2.2 + Math.random() * 3.4,
      vy: 0.35 + Math.random() * 0.55,
      vx: (Math.random() - 0.5) * 0.35,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.018,
      alpha: 0.25 + Math.random() * 0.4
    }));

    window.addEventListener("resize", () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    function draw() {
      ctx.clearRect(0, 0, width, height);
      for (const p of petals) {
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.angle) * 0.25;
        p.angle += p.spin;

        if (p.y > height + 12) {
          p.y = -12;
          p.x = Math.random() * width;
        }
        if (p.x > width + 12) p.x = -12;
        if (p.x < -12) p.x = width + 12;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = "#F0D388";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  }

  /* =========================================================================
     9. Tia vàng bắn ra từ "Mừng Xuân Đinh Mùi 2027", chạy theo vệt sáng quét (CSS .festive)
     ========================================================================= */
  function initFestiveSparks() {
    if (prefersReducedMotion) return;
    document.querySelectorAll(".festive").forEach((title) => {
      const COUNT = 22;
      for (let i = 0; i < COUNT; i++) {
        const pos = (i + Math.random()) / COUNT;
        const angle = -Math.PI * (0.12 + Math.random() * 0.76); // hướng lên, xoè hai bên
        const dist = 34 + Math.random() * 46;
        const spark = document.createElement("span");
        spark.className = "festive__spark";
        spark.setAttribute("aria-hidden", "true");
        spark.style.left = `${(pos * 100).toFixed(1)}%`;
        spark.style.setProperty("--dx", `${(Math.cos(angle) * dist).toFixed(0)}px`);
        spark.style.setProperty("--dy", `${((i % 3 ? 1 : -0.8) * Math.sin(angle) * dist).toFixed(0)}px`);
        spark.style.animationDelay = `${(0.5 + pos * 1.3).toFixed(2)}s`;
        title.appendChild(spark);
      }
    });
  }

  /* =========================================================================
     Init
     ========================================================================= */
  applyGuestContext(getUrlContext());
  fitEnvelopeText();
  window.addEventListener("resize", fitEnvelopeText);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitEnvelopeText);
  initCountdown();
  setupCalendarAndRsvp();
  setupShareAndLinkBuilder();
  setupWishes();
  initPetalsCanvas();
  initFestiveSparks();

  if (sealBtn) sealBtn.addEventListener("click", openEnvelope);
  if (letterPreviewBtn) letterPreviewBtn.addEventListener("click", () => openNow && openNow());
  // Xoay máy giữa chừng thì các vị trí đã tính không còn đúng: mở thẳng thiệp
  let lastWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    if (!["closed", "open"].includes(body.dataset.state)) showInvitation();
  });
  if (giftCard) {
    // Mặt trước nằm vắt qua hai cánh: cánh phải dùng bản sao của mặt trước
    giftCard.querySelector(".gift-door--right .gift-door__front").appendChild(giftCard.querySelector(".gift-face").cloneNode(true));
  }
  if (closeBtn) closeBtn.addEventListener("click", closeInvitation);
  if (navCloseBtn) navCloseBtn.addEventListener("click", closeInvitation);
  musicButtons.forEach((btn) => btn.addEventListener("click", toggleMusic));
})();
