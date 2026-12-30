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
  const companyColSelect = document.getElementById("company-col-select");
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
  let skippedRows = 0;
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
  const showXungHo = (xungho) => (Object.hasOwn(XUNG_HO, xungho) ? XUNG_HO[xungho] : xungho);

  // Xưng hô sửa tay trên bảng, nhớ trên máy này để lần sau tải lại Excel khỏi sửa lại
  const EDITS_STORAGE = "cr_tatnien_xung_ho";
  let xungHoEdits = {};
  try {
    xungHoEdits = JSON.parse(localStorage.getItem(EDITS_STORAGE)) || {};
  } catch {
    // Không đọc được thì coi như chưa sửa gì
  }
  // Kèm xưng hô trong Excel để phân biệt hai khách trùng cả tên lẫn chức vụ
  const editKey = (g) => JSON.stringify([g.displayName, g.displayRole, g.company, g.xunghoExcel]);

  function editXungHo(guest, text) {
    const typed = tidy(text).slice(0, 30);
    const xungho = /^anh$/i.test(typed) ? "anh" : /^ch[iị]$/i.test(typed) ? "chi" : typed;
    if (!typed || typed === showXungHo(guest.xungho) || xungho === guest.xungho) return false;
    guest.xungho = xungho;
    guest.edited = true;
    guest.url = buildGuestUrl(guest);
    if (xungho === guest.xunghoExcel) delete xungHoEdits[editKey(guest)];
    else xungHoEdits[editKey(guest)] = xungho;
    try {
      localStorage.setItem(EDITS_STORAGE, JSON.stringify(xungHoEdits));
    } catch {
      // Không lưu được thì chỉ nhớ đến khi đóng trang
    }
    return true;
  }

  function getXungHo(rawGender, displayName) {
    const value = rawGender.normalize("NFC").toLowerCase().replace(/[.\s]+/g, " ").trim();
    if (/^(nam|anh|ông|m|male)$/.test(value)) return "anh";
    if (/^(nữ|nu|chị|bà|cô|f|female)$/.test(value)) return "chi";
    const prefix = displayName.normalize("NFC").toLowerCase().match(/^(anh|chị) \S+ \S/);
    return prefix ? (prefix[1] === "anh" ? "anh" : "chi") : "";
  }

  // Hai nhóm khách: người bệnh viện và công ty. Là khách công ty khi cột "Công ty" có chữ, hoặc cột khoa/phòng,
  // chức vị hay cột tên bắt đầu bằng "Công ty...", "Đại diện hãng...". Không ghi tên người, hoặc ghi "Anh/Chị", thì thiệp mời chung "Quý Anh/Chị".
  const COMPANY_START = /^(quý\s+)?((tổng\s+)?công\s*ty|c\.?ty|tập\s*đoàn|chi\s*nhánh|(đại\s*diện\s+)?hãng|đại\s*diện\s+công\s*ty|văn\s*phòng\s*đại\s*diện|vpđd|doanh\s*nghiệp)(?=[\s.:]|$)/i;
  const COMPANY_HEADER = /(công\s*ty|doanh\s*nghiệp|company)/i;
  const UNIT_HEADER = /(công\s*ty|doanh\s*nghiệp|company|khoa|phòng|đơn\s*vị)/i;
  const NOT_COMPANY = /^(bệnh\s*viện|bv\.?)\s*chợ\s*rẫy|^(khoa|phòng)\s(?!khám)/i;
  const OTHER_ORG = /^(viện|bệnh\s*viện|trung\s*tâm|trường|sở|hội|hiệp\s*hội|liên\s*danh|ngân\s*hàng|văn\s*phòng|cửa\s*hàng|nhà\s)/i;
  const GENERIC_NAME = /^(kính\s*mời\s*)?(quý\s*)?(anh\s*[\/,&-]?\s*(và\s*)?chị|anh|chị|công\s*ty|khách(\s*mời|\s*hàng)?|đối\s*tác|đại\s*diện|vị)?$/i;

  const tidy = (value) => String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

  // Tên công ty đầy đủ để ghi lên thiệp: "Quý Cty TNHH A" -> "Công ty TNHH A", "TNHH A" -> "Công ty TNHH A"
  function companyName(raw) {
    const name = raw.replace(/^quý\s+/i, "").replace(/^c\.?ty\.?\s+/i, "Công ty ");
    return (COMPANY_START.test(name) || OTHER_ORG.test(name) ? name : `Công ty ${name}`).slice(0, 150);
  }

  // Cột gộp "Khoa/phòng/Công ty" thì phải xem từng ô, không coi mọi ô là công ty
  const isCompanyColumn = (header) => COMPANY_HEADER.test(header) && !/(khoa|phòng)/i.test(header);

  function readGuest(row, cols) {
    let name = tidy(row[cols.name]);
    // Ngoài cột đã chọn, xem cả các cột "Công ty", "Khoa/phòng" khác và cột chức vị của dòng đó
    const unitCols = cols.company ? [cols.company, ...Object.keys(row).filter((c) => UNIT_HEADER.test(c)), cols.role] : [cols.role];
    const companyCol = unitCols.find((c) => {
      const unit = tidy(row[c]);
      return unit && (COMPANY_START.test(unit) || (isCompanyColumn(c) && !NOT_COMPANY.test(unit)));
    });
    let company = "";
    if (companyCol) {
      company = companyName(tidy(row[companyCol]));
    } else if (COMPANY_START.test(name) && !GENERIC_NAME.test(name)) {
      company = companyName(name);
      name = "";
    }
    if (company && GENERIC_NAME.test(name)) name = "";
    if (!name && !company) return null;

    // "TS.BSCKII." -> "TS. BSCKII."
    const prefix = tidy(row[cols.prefix]).replace(/\.(?=[^\s.])/g, ". ");
    const displayName = name ? (prefix ? `${prefix} ${name}` : name).slice(0, 60) : "";
    return {
      row,
      displayName,
      displayRole: company ? "" : tidy(row[cols.role]).slice(0, 120),
      company,
      xungho: company ? "" : getXungHo(tidy(row[cols.gender]), displayName)
    };
  }

  function buildGuestUrl({ displayName, displayRole, xungho, company }) {
    const rawBase = (baseUrlInput.value || getDefaultBaseUrl()).trim();
    const cleanBase = rawBase.split("?")[0].split("#")[0];
    const parts = Object.entries({ ten: displayName, chucvu: displayRole, cty: company, xh: xungho });
    return `${cleanBase}?${parts.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
  }

  // Tin nhắn kèm tên người nhận, để nhìn vào là biết chuyển tiếp cho ai
  function buildGuestMessage({ displayName, displayRole, company, url }) {
    const to = company ? [`Quý ${company}`, displayName] : [displayName, displayRole];
    return `Kính gửi: ${to.filter(Boolean).join(" - ")}\n${url}`;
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
    const sent = batch.map((g) => g.xungho);
    const base = (baseUrlInput.value || getDefaultBaseUrl()).trim();
    shortenBtn.disabled = true;
    shortenBtn.textContent = "Đang lưu...";
    try {
      const res = await fetch(new URL("/api/links", base), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          guests: batch.map((g) => ({
            ten: g.displayName, chucvu: g.displayRole, xungho: g.xungho, congty: g.company,
            ...(g.edited && { sua: true, goc: g.xunghoSaved })
          }))
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.slugs) || data.slugs.length !== batch.length) {
        showToast(data.error || "Chưa tạo được link ngắn, link dài vẫn dùng được.");
        return;
      }
      if (!Array.isArray(data.xungho) && batch.some((g) => g.edited)) {
        showToast("Chưa lưu được xưng hô sửa tay: cần triển khai lại Worker trên Cloudflare.");
        return;
      }
      try {
        localStorage.setItem(KEY_STORAGE, key);
      } catch {
        // Không lưu được thì thôi
      }
      batch.forEach((g, i) => {
        // Sửa tiếp trong lúc đang lưu: giữ chữ mới, chờ lần bấm sau
        if (g.xungho !== sent[i]) {
          g.xunghoSaved = sent[i];
          return;
        }
        g.url = new URL(`/${data.slugs[i]}`, base).href;
        if (data.xungho) g.xungho = data.xungho[i];
        g.xunghoSaved = g.xungho;
        g.edited = false;
      });
      if (batch === generatedGuests) {
        renderTable();
        showToast(`Đã lưu ${batch.length} link ngắn.`);
      }
    } catch {
      showToast("Không kết nối được máy chủ link, link dài vẫn dùng được.");
    } finally {
      shortenBtn.textContent = "Lưu link ngắn";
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

  // Cột không có tiêu đề (Excel hay gặp): toàn Anh/Chị, Nam/Nữ thì là cột xưng hô, trống thì bỏ
  function fixHeaders(rows) {
    const unnamed = Object.keys(rows[0] || {}).filter((key) => /^(__EMPTY(_\d+)?|Cột \d+)$/.test(key));
    for (const key of unnamed) {
      const values = rows.map((row) => tidy(row[key])).filter(Boolean);
      const isGender = values.length > 0 && values.every((v) => /^(anh|chị|ông|bà|cô|nam|nữ|anh\s*\/\s*chị)$/i.test(v));
      if (values.length && !isGender) continue;
      rows.forEach((row) => {
        if (isGender && !("Anh/Chị" in row)) row["Anh/Chị"] = row[key];
        delete row[key];
      });
    }
    return rows;
  }

  function useRows(rows, fileName) {
    rawRows = rows;
    headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    detectColumns(headers);
    rebuildTable();
    showToast(`Đã đọc ${generatedGuests.length} khách mời từ ${fileName}`);
  }

  // Đoán cột theo tiêu đề; cột nào không có thì để trống
  function findColumns(cols) {
    const lower = cols.map((c) => c.normalize("NFC").toLowerCase());
    const find = (pattern, ...used) => lower.findIndex((c, idx) => !used.includes(idx) && pattern.test(c));
    let company = find(COMPANY_HEADER);
    if (company === -1) company = find(UNIT_HEADER);
    let name = find(/(họ\s*và\s*tên|họ\s*tên|tên\s*khách|khách\s*mời|full\s*name|name|tên)/, company);
    // Danh sách chỉ có tên công ty thì để trống cột tên người
    if (name === -1 && company === -1) name = 0;
    const prefix = find(/(danh\s*xưng|học\s*hàm|học\s*vị|xưng\s*hô|title|prefix)/, name);
    const role = find(/(chức\s*vị|chức\s*vụ|chức\s*danh|vị\s*trí|đơn\s*vị|role|position)/, name, prefix);
    const gender = find(/(giới\s*tính|phái|gender|sex|anh\s*\/\s*chị)/);
    const at = (idx) => cols[idx] || "";
    return { prefix: at(prefix), name: at(name), role: at(role), company: at(company), gender: at(gender) };
  }

  function detectColumns(cols) {
    const found = findColumns(cols);
    genderColSelect.innerHTML = '<option value="">— Mời chung Anh/Chị —</option>';
    prefixColSelect.innerHTML = '<option value="">— Không ghép —</option>';
    nameColSelect.innerHTML = '<option value="">— Không có, mời chung —</option>';
    companyColSelect.innerHTML = '<option value="">— Không có khách công ty —</option>';
    if (roleColSelect) {
      roleColSelect.innerHTML = '<option value="">— Không hiển thị —</option>';
    }

    cols.forEach((col) => {
      genderColSelect.appendChild(new Option(col, col));
      companyColSelect.appendChild(new Option(col, col));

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

    nameColSelect.value = found.name;
    prefixColSelect.value = found.prefix;
    if (roleColSelect) roleColSelect.value = found.role;
    companyColSelect.value = found.company;
    genderColSelect.value = found.gender;
    colSelectors.hidden = false;
  }

  function rebuildTable() {
    const cols = {
      prefix: prefixColSelect.value,
      name: nameColSelect.value,
      role: roleColSelect ? roleColSelect.value : "",
      company: companyColSelect.value,
      gender: genderColSelect.value
    };
    generatedGuests = [];
    skippedRows = 0;
    for (const row of rawRows) {
      const guest = readGuest(row, cols);
      if (guest) {
        guest.xunghoExcel = guest.xunghoSaved = guest.xungho;
        guest.url = buildGuestUrl(guest);
        const edit = xungHoEdits[editKey(guest)];
        if (edit) editXungHo(guest, edit);
        generatedGuests.push(guest);
      }
      else if ([cols.prefix, cols.role, cols.company].some((c) => tidy(row[c]))) skippedRows++;
    }

    renderTable();
  }

  function renderTable() {
    const companies = generatedGuests.filter((g) => g.company).length;
    guestCountEl.textContent =
      `${generatedGuests.length} khách mời: ${generatedGuests.length - companies} bệnh viện, ${companies} công ty` +
      (skippedRows ? ` (bỏ qua ${skippedRows} dòng thiếu tên)` : "");
    shortenBtn.disabled = generatedGuests.length === 0;
    copyAllBtn.disabled = generatedGuests.length === 0;
    exportExcelBtn.disabled = generatedGuests.length === 0;

    tableBody.innerHTML = "";
    if (!generatedGuests.length) {
      const tr = document.createElement("tr");
      tr.innerHTML = '<td colspan="6" class="empty-state">Không tìm thấy tên khách mời nào trong cột đã chọn.</td>';
      tableBody.appendChild(tr);
      return;
    }

    generatedGuests.forEach((item, idx) => {
      const tr = document.createElement("tr");

      const tdIdx = document.createElement("td");
      tdIdx.textContent = String(idx + 1);

      const tdName = document.createElement("td");
      const strong = document.createElement("strong");
      strong.textContent = item.displayName || "Quý Anh/Chị";
      tdName.appendChild(strong);
      const line2 = item.company || item.displayRole;
      if (line2) {
        const br = document.createElement("br");
        const sub = document.createElement("small");
        sub.style.color = "#6A443E";
        sub.textContent = line2;
        tdName.appendChild(br);
        tdName.appendChild(sub);
      }

      const tdGroup = document.createElement("td");
      tdGroup.textContent = item.company ? "Công ty" : "Bệnh viện";

      const tdXungHo = document.createElement("td");
      const xungHoInput = document.createElement("input");
      xungHoInput.className = "xung-ho-input";
      xungHoInput.setAttribute("list", "xung-ho-goi-y");
      xungHoInput.setAttribute("aria-label", `Xưng hô với ${item.displayName || item.company}`);
      xungHoInput.maxLength = 30;
      xungHoInput.value = showXungHo(item.xungho);
      xungHoInput.classList.toggle("is-edited", Boolean(item.edited));
      // Bấm vào là ẩn chữ cũ để hiện đủ gợi ý; không gõ gì thì trả lại như trước
      xungHoInput.addEventListener("focus", () => {
        xungHoInput.placeholder = xungHoInput.value;
        xungHoInput.value = "";
      });
      xungHoInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") xungHoInput.blur();
      });
      xungHoInput.addEventListener("blur", () => {
        const changed = editXungHo(item, xungHoInput.value);
        xungHoInput.value = showXungHo(item.xungho);
        if (!changed) return;
        xungHoInput.classList.add("is-edited");
        tdUrl.textContent = item.url;
        previewLink.href = item.url;
        showToast("Đã đổi xưng hô. Bấm “Lưu link ngắn” để lưu vào link của khách.");
      });
      tdXungHo.appendChild(xungHoInput);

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
        showToast(ok ? `Đã sao chép link mời của ${item.displayName || item.company}` : "Không thể sao chép tự động.");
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
      tr.appendChild(tdGroup);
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
          const rows = fixHeaders(parseCsvFallback(String(e.target.result || "").replace(/^\uFEFF/, "")));
          if (!rows.length) {
            showToast("File CSV trống hoặc không hợp lệ.");
            return;
          }
          useRows(rows, file.name);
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
        // Đọc sheet đầu tiên và mọi sheet đang hiện có cột họ tên hoặc công ty (ví dụ tách "Bệnh viện", "Công ty")
        const sheets = wb.SheetNames.flatMap((sheet, i) => {
          if (i > 0 && wb.Workbook?.Sheets?.[i]?.Hidden) return [];
          const json = fixHeaders(window.XLSX.utils.sheet_to_json(wb.Sheets[sheet], { defval: "" }));
          const isGuestList = Object.keys(json[0] || {}).some((c) => COMPANY_HEADER.test(c) || /(họ\s*và\s*tên|họ\s*tên)/i.test(c));
          return i === 0 || isGuestList ? [json] : [];
        });
        // Tiêu đề các sheet có thể khác nhau ("Học hàm/ học vị", "Danh xưng"): quy về tên cột của sheet đầu
        const main = findColumns(Object.keys(sheets[0][0] || {}));
        const rows = sheets.flatMap((json, i) => {
          if (i === 0 || !json.length || !sheets[0].length) return json;
          const own = findColumns(Object.keys(json[0]));
          const rename = Object.fromEntries(
            ["prefix", "name", "role", "gender"].filter((k) => own[k] && main[k]).map((k) => [own[k], main[k]])
          );
          return json.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [rename[key] || key, value])));
        });
        if (!rows.length) {
          showToast("File không có dữ liệu khách mời.");
          return;
        }
        useRows(rows, file.name);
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
  companyColSelect.addEventListener("change", rebuildTable);
  genderColSelect.addEventListener("change", rebuildTable);

  // Download sample Excel template
  downloadTemplateBtn.addEventListener("click", () => {
    const cols = ["STT", "Học hàm/ học vị", "Họ và tên", "Chức vị", "Khoa/phòng", "Anh/Chị"];
    const sample = [
      cols,
      [1, "BSCKII.", "Nguyễn Văn A", "Trưởng khoa Khám bệnh", "Khoa Khám bệnh", "Anh"],
      [2, "ThS. ĐD.", "Trần Thị B", "Phó trưởng phòng Điều dưỡng", "Phòng Điều dưỡng", "Chị"],
      [3, "", "Quý Anh/Chị", "Công ty TNHH Thiết bị Y tế ABC", "", ""],
      [4, "Ông", "Lê Văn C", "Công ty Cổ phần Dược phẩm XYZ", "", "Anh"]
    ];

    if (typeof window.XLSX !== "undefined") {
      const ws = window.XLSX.utils.aoa_to_sheet(sample);
      ws["!cols"] = [6, 16, 24, 40, 24, 10].map((wch) => ({ wch }));
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, "DanhSachKhachMoi");
      window.XLSX.writeFile(wb, "Mau-Danh-Sach-Khach-Moi-Tat-Nien-2027.xlsx");
      showToast("Đã tải file Excel mẫu (.xlsx).");
      return;
    }

    // CSV fallback if offline
    const csv = sample.map((r) => r.join(",")).join("\n");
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
      "Nhóm khách": g.company ? "Công ty" : "Bệnh viện",
      "Tên hiển thị trên thiệp": g.displayName || "Quý Anh/Chị",
      "Xưng hô": showXungHo(g.xungho),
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
