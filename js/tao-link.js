/**
 * Công cụ Ban Tổ Chức: Nhập danh sách khách mời từ file Excel (.xlsx / .xls / .csv)
 * và xuất đường dẫn cá nhân hóa (?ten=...) cho Thư mời Tất niên - Xuân Đinh Mùi 2027 — Phòng Thiết Bị Y Tế.
 */
(() => {
  const dropzone = document.getElementById("dropzone");
  const excelInput = document.getElementById("excel-input");
  const fileStatus = document.getElementById("file-status");
  const baseUrlInput = document.getElementById("base-url-input");
  const colSelectors = document.getElementById("col-selectors");
  const prefixColSelect = document.getElementById("prefix-col-select");
  const nameColSelect = document.getElementById("name-col-select");
  const roleColSelect = document.getElementById("role-col-select");
  const genderColSelect = document.getElementById("gender-col-select");
  const downloadTemplateBtn = document.getElementById("download-template-btn");
  const keyInput = document.getElementById("key-input");
  const shortenBtn = document.getElementById("shorten-btn");
  const copyAllBtn = document.getElementById("copy-all-btn");
  const exportExcelBtn = document.getElementById("export-excel-btn");
  const guestCountEl = document.getElementById("guest-count");
  const tableBody = document.getElementById("guest-table-body");
  const toastEl = document.getElementById("toast");

  let rawRows = [];
  let headers = [];
  let generatedGuests = [];
  let toastTimer = null;

  // Link gửi khách đi qua Cloudflare Worker (cloudflare/khung-ten.js) để khung xem trước trên Zalo hiện tên người nhận
  const GUEST_URL = "https://cho-ray.dannynessile.workers.dev/";

  function getDefaultBaseUrl() {
    return GUEST_URL;
  }

  baseUrlInput.value = getDefaultBaseUrl();

  // Nhớ mã ban tổ chức trên máy này để lần sau khỏi nhập
  const KEY_STORAGE = "cr_tatnien_link_key";
  try {
    keyInput.value = localStorage.getItem(KEY_STORAGE) || "";
  } catch {
    // Trình duyệt chặn lưu trữ: nhập tay mỗi lần
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fallback below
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

  // Giới tính trong Excel -> xưng hô trong câu mời trên khung Zalo. Ô trống hoặc lạ thì xem danh xưng
  // ở đầu tên, không có nữa thì mời chung "Anh/Chị" (cùng quy tắc với address() trong cloudflare/khung-ten.js).
  const XUNG_HO = { anh: "Anh", chi: "Chị", "": "Anh/Chị" };

  function getXungHo(rawGender, displayName) {
    const value = rawGender.normalize("NFC").toLowerCase().replace(/[.\s]+/g, " ").trim();
    if (/^(nam|anh|ông|m|male)$/.test(value)) return "anh";
    if (/^(nữ|nu|chị|bà|cô|f|female)$/.test(value)) return "chi";
    const prefix = displayName.normalize("NFC").toLowerCase().match(/^(anh|chị) \S+ \S/);
    return prefix ? (prefix[1] === "anh" ? "anh" : "chi") : "";
  }

  function buildGuestUrl(displayName, displayRole, xungho) {
    const rawBase = (baseUrlInput.value || getDefaultBaseUrl()).trim();
    const cleanBase = rawBase.split("?")[0].split("#")[0];
    let url = `${cleanBase}?ten=${encodeURIComponent(displayName)}`;
    if (displayRole) {
      url += `&chucvu=${encodeURIComponent(displayRole)}`;
    }
    if (xungho) url += `&xh=${xungho}`;
    return url;
  }

  // Tin nhắn kèm tên người nhận, để nhìn vào là biết chuyển tiếp cho ai
  function buildGuestMessage({ displayName, displayRole, url }) {
    return `Kính gửi: ${displayName}${displayRole ? ` - ${displayRole}` : ""}\n${url}`;
  }

  // Đổi link dài (?ten=...) thành link ngắn /nguyen-van-a, lưu trên Worker (cloudflare/khung-ten.js)
  async function shortenLinks() {
    const key = keyInput.value.trim();
    if (!key) {
      showToast("Vui lòng nhập mã ban tổ chức trước.");
      keyInput.focus();
      return;
    }
    const batch = generatedGuests;
    const base = (baseUrlInput.value || getDefaultBaseUrl()).trim();
    shortenBtn.disabled = true;
    shortenBtn.textContent = "Đang tạo...";
    try {
      const res = await fetch(new URL("/api/links", base), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ guests: batch.map((g) => ({ ten: g.displayName, chucvu: g.displayRole, xungho: g.xungho })) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.slugs) || data.slugs.length !== batch.length) {
        showToast(data.error || "Chưa tạo được link ngắn, link dài vẫn dùng được.");
        return;
      }
      try {
        localStorage.setItem(KEY_STORAGE, key);
      } catch {
        // Không lưu được thì thôi
      }
      batch.forEach((g, i) => {
        g.url = new URL(`/${data.slugs[i]}`, base).href;
      });
      if (batch === generatedGuests) {
        renderTable();
        showToast(`Đã tạo ${batch.length} link ngắn.`);
      }
    } catch {
      showToast("Không kết nối được máy chủ link, link dài vẫn dùng được.");
    } finally {
      shortenBtn.textContent = "Tạo link ngắn";
      shortenBtn.disabled = generatedGuests.length === 0;
    }
  }

  // Fallback CSV parser in case SheetJS CDN is unavailable offline
  function parseCsvFallback(text) {
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim());
    if (!lines.length) return [];
    const splitLine = (line) => {
      const out = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === "," && !inQuotes) {
          out.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };
    const cols = splitLine(lines[0]);
    return lines.slice(1).map((line) => {
      const vals = splitLine(line);
      const obj = {};
      cols.forEach((c, idx) => {
        obj[c || `Cột ${idx + 1}`] = vals[idx] || "";
      });
      return obj;
    });
  }

  function detectColumns(cols) {
    const lower = cols.map((c) => c.toLowerCase());
    let nameIdx = lower.findIndex((c) => /(họ\s*và\s*tên|họ\s*tên|tên\s*khách|khách\s*mời|full\s*name|name|tên)/.test(c));
    if (nameIdx === -1) nameIdx = 0;

    const prefixIdx = lower.findIndex(
      (c, idx) => idx !== nameIdx && /(danh\s*xưng|học\s*hàm|học\s*vị|xưng\s*hô|title|prefix)/.test(c)
    );

    const roleIdx = lower.findIndex(
      (c, idx) => idx !== nameIdx && idx !== prefixIdx && /(chức\s*vị|chức\s*vụ|chức\s*danh|vị\s*trí|đơn\s*vị|role|position)/.test(c)
    );

    const genderIdx = lower.findIndex((c) => /(giới\s*tính|phái|gender|sex|anh\s*\/\s*chị)/.test(c));

    genderColSelect.innerHTML = '<option value="">— Mời chung Anh/Chị —</option>';
    prefixColSelect.innerHTML = '<option value="">— Không ghép —</option>';
    nameColSelect.innerHTML = "";
    if (roleColSelect) {
      roleColSelect.innerHTML = '<option value="">— Không hiển thị —</option>';
    }

    cols.forEach((col) => {
      genderColSelect.appendChild(new Option(col, col));

      const optP = document.createElement("option");
      optP.value = col;
      optP.textContent = col;
      prefixColSelect.appendChild(optP);

      const optN = document.createElement("option");
      optN.value = col;
      optN.textContent = col;
      nameColSelect.appendChild(optN);

      if (roleColSelect) {
        const optR = document.createElement("option");
        optR.value = col;
        optR.textContent = col;
        roleColSelect.appendChild(optR);
      }
    });

    nameColSelect.value = cols[nameIdx] || "";
    prefixColSelect.value = prefixIdx >= 0 ? cols[prefixIdx] : "";
    if (roleColSelect) {
      roleColSelect.value = roleIdx >= 0 ? cols[roleIdx] : "";
    }
    genderColSelect.value = genderIdx >= 0 ? cols[genderIdx] : "";
    colSelectors.hidden = false;
  }

  function rebuildTable() {
    const nameCol = nameColSelect.value;
    const prefixCol = prefixColSelect.value;
    const roleCol = roleColSelect ? roleColSelect.value : "";
    const genderCol = genderColSelect.value;

    generatedGuests = [];
    rawRows.forEach((row) => {
      const rawName = String(row[nameCol] ?? "").trim();
      if (!rawName) return;
      const rawPrefix = prefixCol ? String(row[prefixCol] ?? "").trim() : "";
      const rawRole = roleCol ? String(row[roleCol] ?? "").trim() : "";
      const displayName = (rawPrefix ? `${rawPrefix} ${rawName}` : rawName).replace(/\s+/g, " ").slice(0, 60);
      const displayRole = rawRole.replace(/\s+/g, " ").slice(0, 120);
      const xungho = getXungHo(genderCol ? String(row[genderCol] ?? "") : "", displayName);
      const url = buildGuestUrl(displayName, displayRole, xungho);
      generatedGuests.push({ row, displayName, displayRole, xungho, url });
    });

    renderTable();
  }

  function renderTable() {
    guestCountEl.textContent = `${generatedGuests.length} khách mời`;
    shortenBtn.disabled = generatedGuests.length === 0;
    copyAllBtn.disabled = generatedGuests.length === 0;
    exportExcelBtn.disabled = generatedGuests.length === 0;

    tableBody.innerHTML = "";
    if (!generatedGuests.length) {
      const tr = document.createElement("tr");
      tr.innerHTML = '<td colspan="5" class="empty-state">Không tìm thấy tên khách mời nào trong cột đã chọn.</td>';
      tableBody.appendChild(tr);
      return;
    }

    generatedGuests.forEach((item, idx) => {
      const tr = document.createElement("tr");

      const tdIdx = document.createElement("td");
      tdIdx.textContent = String(idx + 1);

      const tdName = document.createElement("td");
      const strong = document.createElement("strong");
      strong.textContent = item.displayName;
      tdName.appendChild(strong);
      if (item.displayRole) {
        const br = document.createElement("br");
        const sub = document.createElement("small");
        sub.style.color = "#6A443E";
        sub.textContent = item.displayRole;
        tdName.appendChild(br);
        tdName.appendChild(sub);
      }

      const tdXungHo = document.createElement("td");
      tdXungHo.textContent = XUNG_HO[item.xungho];

      const tdUrl = document.createElement("td");
      tdUrl.className = "url-cell";
      tdUrl.textContent = item.url;

      const tdActions = document.createElement("td");
      const actions = document.createElement("div");
      actions.className = "row-actions";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-primary btn-sm";
      copyBtn.textContent = "Sao chép";
      copyBtn.addEventListener("click", async () => {
        // Chỉ chép link: khung xem trước trên Zalo đã có sẵn "Kính gửi ..."
        const ok = await copyText(item.url);
        showToast(ok ? `Đã sao chép link mời của ${item.displayName}` : "Không thể sao chép tự động.");
      });

      const previewLink = document.createElement("a");
      previewLink.href = item.url;
      previewLink.target = "_blank";
      previewLink.rel = "noopener noreferrer";
      previewLink.className = "btn btn-outline btn-sm";
      previewLink.textContent = "Xem thử";

      actions.appendChild(copyBtn);
      if (navigator.share) {
        const shareBtn = document.createElement("button");
        shareBtn.type = "button";
        shareBtn.className = "btn btn-gold btn-sm";
        shareBtn.textContent = "Chia sẻ";
        shareBtn.addEventListener("click", () => navigator.share({ url: item.url }).catch(() => {}));
        actions.appendChild(shareBtn);
      }
      actions.appendChild(previewLink);
      tdActions.appendChild(actions);

      tr.appendChild(tdIdx);
      tr.appendChild(tdName);
      tr.appendChild(tdXungHo);
      tr.appendChild(tdUrl);
      tr.appendChild(tdActions);
      tableBody.appendChild(tr);
    });
  }

  function handleFile(file) {
    if (!file) return;
    fileStatus.textContent = `Đã chọn: ${file.name}`;
    const ext = file.name.split(".").pop().toLowerCase();

    if (typeof window.XLSX === "undefined") {
      if (ext === "csv") {
        const reader = new FileReader();
        reader.onload = (e) => {
          rawRows = parseCsvFallback(String(e.target.result || ""));
          if (!rawRows.length) {
            showToast("File CSV trống hoặc không hợp lệ.");
            return;
          }
          headers = Object.keys(rawRows[0]);
          detectColumns(headers);
          rebuildTable();
          showToast(`Đã đọc ${generatedGuests.length} khách mời từ ${file.name}`);
        };
        reader.readAsText(file, "utf-8");
      } else {
        showToast("Không tải được thư viện đọc Excel (cần kết nối mạng cho .xlsx, hoặc dùng file .csv).");
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = window.XLSX.read(data, { type: "array" });
        const firstSheet = wb.SheetNames[0];
        const ws = wb.Sheets[firstSheet];
        const json = window.XLSX.utils.sheet_to_json(ws, { defval: "" });
        if (!json.length) {
          showToast("Sheet đầu tiên không có dữ liệu khách mời.");
          return;
        }
        rawRows = json;
        headers = Object.keys(json[0]);
        detectColumns(headers);
        rebuildTable();
        showToast(`Đã nhập ${generatedGuests.length} khách mời từ ${file.name}`);
      } catch (err) {
        console.error(err);
        showToast("Không thể đọc file Excel này. Vui lòng kiểm tra lại định dạng.");
      }
    };
    reader.readAsArrayBuffer(file);
  }

  // File input & Drag-and-Drop
  excelInput.addEventListener("change", (e) => {
    handleFile(e.target.files[0]);
    excelInput.value = "";
  });

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("is-dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("is-dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("is-dragover");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  baseUrlInput.addEventListener("input", () => {
    if (rawRows.length) rebuildTable();
  });
  nameColSelect.addEventListener("change", rebuildTable);
  prefixColSelect.addEventListener("change", rebuildTable);
  roleColSelect?.addEventListener("change", rebuildTable);
  genderColSelect.addEventListener("change", rebuildTable);

  // Download sample Excel template
  downloadTemplateBtn.addEventListener("click", () => {
    const sampleRows = [
      { "Danh xưng": "BSCK2.", "Họ và tên": "Phạm Thanh Việt", "Giới tính": "Nam", "Chức vị": "Giám đốc Bệnh viện" },
      { "Danh xưng": "ThS. KS.", "Họ và tên": "Trần Thị B", "Giới tính": "Nữ", "Chức vị": "Phòng Thiết Bị Y Tế" },
      { "Danh xưng": "Anh", "Họ và tên": "Lê Minh C", "Giới tính": "Nam", "Chức vị": "Đối tác Thiết bị Y tế" }
    ];

    if (typeof window.XLSX !== "undefined") {
      const ws = window.XLSX.utils.json_to_sheet(sampleRows);
      ws["!cols"] = [{ wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 26 }];
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, "DanhSachKhachMoi");
      window.XLSX.writeFile(wb, "Mau-Danh-Sach-Khach-Moi-Tat-Nien-2027.xlsx");
      showToast("Đã tải file Excel mẫu (.xlsx).");
      return;
    }

    // CSV fallback if offline
    const csv = "Danh xưng,Họ và tên,Giới tính,Đơn vị\nTS. BS.,Nguyễn Văn A,Nam,Ban Giám đốc\nThS. KS.,Trần Thị B,Nữ,Phòng Thiết Bị Y Tế\n";
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Mau-Danh-Sach-Khach-Moi-Tat-Nien-2027.csv";
    a.click();
    showToast("Đã tải file mẫu (.csv).");
  });

  shortenBtn.addEventListener("click", shortenLinks);

  // Copy all links
  copyAllBtn.addEventListener("click", async () => {
    const text = generatedGuests.map(buildGuestMessage).join("\n\n");
    const ok = await copyText(text);
    showToast(ok ? `Đã sao chép toàn bộ ${generatedGuests.length} link mời!` : "Không thể sao chép tự động.");
  });

  // Export Excel with generated links
  exportExcelBtn.addEventListener("click", () => {
    const outRows = generatedGuests.map((g, i) => ({
      STT: i + 1,
      ...g.row,
      "Tên hiển thị trên thiệp": g.displayName,
      "Xưng hô": XUNG_HO[g.xungho],
      "Link thiệp mời": g.url,
      "Tin nhắn gửi khách": buildGuestMessage(g)
    }));

    if (typeof window.XLSX !== "undefined") {
      const ws = window.XLSX.utils.json_to_sheet(outRows);
      const wide = { "Tên hiển thị trên thiệp": 28, "Link thiệp mời": 62, "Tin nhắn gửi khách": 62, STT: 6 };
      ws["!cols"] = Object.keys(outRows[0]).map((key) => ({ wch: wide[key] || 18 }));
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, "LinkThiepMoi");
      window.XLSX.writeFile(wb, "Danh-Sach-Link-Thiep-Moi-Tat-Nien-2027.xlsx");
      showToast("Đã xuất file Excel kèm link mời!");
      return;
    }

    const cols = Object.keys(outRows[0]);
    const csvLines = [
      cols.join(","),
      ...outRows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","))
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Danh-Sach-Link-Thiep-Moi-Tat-Nien-2027.csv";
    a.click();
    showToast("Đã xuất file CSV kèm link mời!");
  });
})();
