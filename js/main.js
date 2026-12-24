/**
 * Thư mời Tất niên 2026 | Phòng Thiết Bị Y Tế — Bệnh viện Chợ Rẫy
 * Vanilla ES6 — zero dependencies, works via file:// or static hosting.
 */

const CONFIG = {
  eventTitle: "Họp mặt Tất niên 2026 — Phòng Thiết Bị Y Tế",
  eventDescription:
    "Phòng Thiết bị Y tế Bệnh viện Chợ Rẫy trân trọng kính mời Quý vị đến dự buổi Họp mặt Tất niên năm 2026 và đón chào Xuân Đinh Mùi 2027.",
  eventLocation:
    "Câu lạc bộ Cán bộ viên chức, Bệnh viện Chợ Rẫy, 201B Nguyễn Chí Thanh, Quận 5, TP.HCM",
  // 17:00 on 08/01/2027 in Asia/Ho_Chi_Minh (+07:00)
  eventStartISO: "2027-01-08T17:00:00+07:00",
  eventEndISO: "2027-01-08T21:00:00+07:00",
  // UTC format for .ics and Google Calendar (17:00 +07:00 => 10:00Z, 21:00 +07:00 => 14:00Z)
  icsStartUTC: "20270108T100000Z",
  icsEndUTC: "20270108T140000Z",
  defaultGuestName: "Quý Thầy/Cô, Anh/Chị",
  // Replace with your Google Form / Zalo group / RSVP endpoint when ready
  rsvpUrl:
    "mailto:phongthietbiyte@choray.vn?subject=X%C3%A1c%20nh%E1%BA%ADn%20tham%20d%E1%BB%B1%20T%E1%BA%A5t%20ni%C3%AAn%202026&body=K%C3%ADnh%20g%E1%BB%ADi%20Ph%C3%B2ng%20Thi%E1%BA%BFt%20b%E1%BB%8B%20Y%20t%E1%BA%BF%2C%0AT%C3%B4i%20xin%20x%C3%A1c%20nh%E1%BA%ADn%20tham%20d%E1%BB%B1%20bu%E1%BB%95i%20H%E1%BB%8Dp%20m%E1%BA%B7t%20T%E1%BA%A5t%20ni%C3%AAn%202026%20v%C3%A0o%20l%C3%BAc%2017%20gi%E1%BB%9D%20ng%C3%A0y%2008%2F01%2F2027.",
  storageKeyWishes: "cr_tatnien_2026_wishes_v2",
  storageKeyMusicPref: "cr_tatnien_2026_music_muted",
  wishesApiUrl: (window.APP_CONFIG && window.APP_CONFIG.googleSheetApiUrl) || "/api/wishes"
};

(() => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // DOM References
  const body = document.body;
  const cardStage = document.getElementById("card-stage");
  const invitationSheet = document.getElementById("invitation-sheet");
  const sealBtn = document.getElementById("seal-btn");
  const letterPreviewBtn = document.getElementById("letter-preview-btn");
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
  const downloadIcsBtn = document.getElementById("download-ics-btn");
  const gcalLink = document.getElementById("gcal-link");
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
  let initialAutoOpenTimer = null;
  let autoOpenTimer = null;
  let enterTimer = null;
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
      const rawName = params.get("ten");
      const cleanedName = rawName ? rawName.trim().replace(/\s+/g, " ").slice(0, 60) : null;
      const isInvalidName = !cleanedName || /^(null|undefined)$/i.test(cleanedName);

      const rawRole = params.get("chucvu") || params.get("chucvi") || params.get("cv");
      const cleanedRole = rawRole ? rawRole.trim().replace(/\s+/g, " ").slice(0, 120) : null;
      const isInvalidRole = !cleanedRole || /^(null|undefined)$/i.test(cleanedRole);

      const isOrganizer = params.get("btc") === "1" || params.get("admin") === "1";
      return {
        guestName: isInvalidName ? null : cleanedName,
        guestRole: isInvalidRole ? null : cleanedRole,
        isOrganizer: isOrganizer && isInvalidName
      };
    } catch {
      return { guestName: null, guestRole: null, isOrganizer: false };
    }
  }

  function applyGuestContext({ guestName, guestRole, isOrganizer }) {
    const display = guestName || CONFIG.defaultGuestName;
    guestNameNodes.forEach((node) => {
      node.textContent = display;
    });
    guestRoleNodes.forEach((node) => {
      if (guestRole) {
        node.textContent = guestRole;
        node.hidden = false;
      } else {
        node.textContent = "";
        node.hidden = true;
      }
    });
    document.body.classList.toggle("has-guest-role", Boolean(guestRole));
    if (guestName && wishAuthor) {
      wishAuthor.value = guestName;
      wishAuthor.defaultValue = guestName;
      wishAuthor.placeholder = guestName;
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
     3. Envelope State Machine (closed -> peek [click or 10s auto] -> entering -> open -> closed)
     ========================================================================= */
  function revealFullInvitation() {
    if (body.dataset.state !== "peek") return;
    clearTimeout(autoOpenTimer);
    clearTimeout(enterTimer);

    if (prefersReducedMotion) {
      body.dataset.state = "open";
      cardStage.hidden = false;
      window.scrollTo(0, 0);
      invitationSheet.focus({ preventScroll: true });
      announce("Đã mở thiệp mời Tất niên 2026");
      return;
    }

    body.dataset.state = "entering";
    enterTimer = setTimeout(() => {
      body.dataset.state = "open";
      cardStage.hidden = false;
      window.scrollTo({ top: 0, behavior: "instant" });
      invitationSheet.focus({ preventScroll: true });
      announce("Đã mở thiệp mời Tất niên 2026");
    }, 480);
  }

  function openEnvelopeToPeek() {
    if (body.dataset.state !== "closed") return;
    clearTimeout(initialAutoOpenTimer);
    tryPlayMusic();

    if (prefersReducedMotion) {
      body.dataset.state = "open";
      cardStage.hidden = false;
      window.scrollTo(0, 0);
      invitationSheet.focus({ preventScroll: true });
      announce("Đã mở thiệp mời Tất niên 2026");
      return;
    }

    body.dataset.state = "peek";
    if (letterPreviewBtn) {
      letterPreviewBtn.tabIndex = 0;
    }
    announce("Phong bì đã mở. Nhấn vào tờ thiệp để đọc chi tiết, hoặc đợi 2 giây để tự động mở.");

    clearTimeout(autoOpenTimer);
    autoOpenTimer = setTimeout(() => {
      revealFullInvitation();
    }, 2000);
  }

  function closeInvitation() {
    clearTimeout(initialAutoOpenTimer);
    clearTimeout(autoOpenTimer);
    clearTimeout(enterTimer);
    body.dataset.state = "closed";
    cardStage.hidden = true;
    if (letterPreviewBtn) {
      letterPreviewBtn.tabIndex = -1;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    if (sealBtn) sealBtn.focus({ preventScroll: true });
    announce("Đã quay lại phong bì thư mời");
  }

  /* =========================================================================
     4. Live Countdown (+07:00)
     ========================================================================= */
  function initCountdown() {
    const startMs = new Date(CONFIG.eventStartISO).getTime();
    const endMs = new Date(CONFIG.eventEndISO).getTime();
    const digitsEl = document.getElementById("countdown-digits");
    const labelEl = document.getElementById("countdown-label");
    const statusEl = document.getElementById("countdown-status");
    const dEl = document.getElementById("cd-days");
    const hEl = document.getElementById("cd-hours");
    const mEl = document.getElementById("cd-mins");
    const sEl = document.getElementById("cd-secs");

    function pad(n) {
      return String(n).padStart(2, "0");
    }

    function tick() {
      const now = Date.now();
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
        statusEl.textContent = "Buổi tiệc Tất niên 2026 đang diễn ra!";
      } else {
        digitsEl.hidden = true;
        labelEl.hidden = true;
        statusEl.hidden = false;
        statusEl.textContent = "Buổi tiệc Tất niên 2026 đã khép lại — Chúc mừng Xuân Đinh Mùi 2027!";
      }
    }

    tick();
    setInterval(tick, 1000);
  }

  /* =========================================================================
     5. Calendar (.ics Download + Google Calendar Link) & RSVP
     ========================================================================= */
  function setupCalendarAndRsvp() {
    if (gcalLink) {
      const gcalParams = new URLSearchParams({
        action: "TEMPLATE",
        text: CONFIG.eventTitle,
        dates: `${CONFIG.icsStartUTC}/${CONFIG.icsEndUTC}`,
        details: CONFIG.eventDescription,
        location: CONFIG.eventLocation
      });
      gcalLink.href = `https://calendar.google.com/calendar/render?${gcalParams.toString()}`;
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

    if (downloadIcsBtn) {
      downloadIcsBtn.addEventListener("click", () => {
        const icsLines = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//Cho Ray Hospital//Tat Nien 2026//VI",
          "CALSCALE:GREGORIAN",
          "METHOD:PUBLISH",
          "BEGIN:VEVENT",
          "UID:tat-nien-2026-tbyt-choray@choray.vn",
          `DTSTAMP:${CONFIG.icsStartUTC}`,
          `DTSTART:${CONFIG.icsStartUTC}`,
          `DTEND:${CONFIG.icsEndUTC}`,
          `SUMMARY:${CONFIG.eventTitle}`,
          `LOCATION:${CONFIG.eventLocation}`,
          `DESCRIPTION:${CONFIG.eventDescription}`,
          "END:VEVENT",
          "END:VCALENDAR"
        ];
        const blob = new Blob([icsLines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "Thu-moi-Tat-nien-2026-Phong-TBYT.ics";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("Đã tải tệp lịch (.ics) xuống thiết bị.");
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

  if (sealBtn) sealBtn.addEventListener("click", openEnvelopeToPeek);
  if (letterPreviewBtn) letterPreviewBtn.addEventListener("click", revealFullInvitation);
  if (closeBtn) closeBtn.addEventListener("click", closeInvitation);
  if (navCloseBtn) navCloseBtn.addEventListener("click", closeInvitation);
  musicButtons.forEach((btn) => btn.addEventListener("click", toggleMusic));

  // Auto-open the closed envelope after 5s on initial load if the guest hasn't tapped "Mở" yet
  initialAutoOpenTimer = setTimeout(() => {
    if (body.dataset.state === "closed") {
      openEnvelopeToPeek();
    }
  }, 5000);
})();
