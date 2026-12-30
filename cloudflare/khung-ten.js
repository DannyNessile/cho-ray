/**
 * Cloudflare Worker "cho-ray": đứng trước trang thiệp trên GitHub Pages, điền tên khách vào
 * khung xem trước của Zalo/Facebook (thẻ og:*). Trang gốc lỗi thì chuyển thẳng sang GitHub Pages.
 *
 * Hai loại link, cùng chạy song song:
 *   /nguyen-van-a              link ngắn: thông tin khách nằm trong D1 (biến DB, bảng cloudflare/bang-link.sql)
 *   /?ten=...&chucvu=...&xh=... link dài, không lưu gì (xh=anh, chi hoặc chữ sửa tay như "Chú"; có thể thiếu)
 * Khách của công ty có thêm cty=tên công ty đầy đủ; mời chung cả công ty thì không có ten.
 * tao-link.html tạo link ngắn qua POST /api/links, kèm mã ban tổ chức (secret LINK_KEY).
 */
const ORIGIN = "https://dannynessile.github.io/cho-ray/";

const clean = (value, max) => {
  const text = (value || "").trim().replace(/\s+/g, " ").slice(0, max);
  return /^(null|undefined)$/i.test(text) ? "" : text;
};

// Ảnh, CSS, JS tải thẳng từ GitHub Pages để mỗi lần mở thiệp chỉ tốn một lượt gọi Worker
const toOrigin = (attr) => ({
  element(el) {
    const value = el.getAttribute(attr);
    if (value) el.setAttribute(attr, new URL(value, ORIGIN).href);
  }
});

// Xưng hô lấy từ cột giới tính trong Excel (xh), không có thì xem đầu tên ghi "Anh ..." hay "Chị ...",
// còn lại là "Anh/Chị": không đoán qua tên. Ban tổ chức sửa tay ở tao-link.html thì dùng đúng chữ đã gõ.
// Cần từ 3 chữ trở lên để khách tên "Anh Thư" không bị hiểu nhầm là "Anh".
const XUNG_HO = { anh: "Anh", chi: "Chị" };
const cleanXh = (value) => {
  const text = clean(String(value || "").normalize("NFC"), 30);
  return /^anh$/i.test(text) ? "anh" : /^ch[iị]$/i.test(text) ? "chi" : text;
};
const isCustomXh = (xh) => xh !== "" && !Object.hasOwn(XUNG_HO, xh);
const address = (name, xh) => (isCustomXh(xh) ? xh : XUNG_HO[xh]) || (name.match(/^(Anh|Chị) \S+ \S/i) ? (/^anh/i.test(name) ? "Anh" : "Chị") : "Anh/Chị");

// Câu chữ trên khung xem trước Zalo: sửa ở đây rồi triển khai lại Worker.
// Zalo chỉ hiện tiêu đề một hàng (khoảng 50 ký tự) nên không kèm chức vụ, chức vụ đã có trong thiệp.
// Khách công ty: có họ tên thì tiêu đề ghi tên người, mời chung thì ghi "Quý Công ty ...";
// câu mời là "Anh/Chị", trừ khi ban tổ chức sửa tay.
// Tên công ty dài quá một hàng thì viết gọn riêng ở tiêu đề này, trong thiệp vẫn ghi đủ.
// Chữ in hoa rộng hơn chữ thường nên ước theo bề ngang, không đếm số ký tự.
const TITLE_MAX = 53;
const titleWidth = (text) => [...text].reduce((sum, ch) => sum + (ch === ch.toLowerCase() ? 1 : 1.35), 0);
const SHORT_WORDS = [
  [/trách nhiệm hữu hạn/gi, "TNHH"],
  [/cổ phần/gi, "CP"],
  [/thương mại/gi, "TM"],
  [/trang thiết bị y tế/gi, "TTBYT"],
  [/thiết bị y tế/gi, "TBYT"]
];
// Vẫn còn dài thì gọn thêm từng cụm theo thứ tự này, vừa một hàng là dừng
const SHORTER_WORDS = [
  [/khoa học kỹ thuật/gi, "KHKT"],
  [/vật tư y tế/gi, "VTYT"],
  [/ và /gi, " & "],
  [/dịch vụ/gi, "DV"],
  [/TM - DV/g, "TM-DV"],
  [/sản xuất/gi, "SX"],
  [/việt nam/gi, "VN"],
  [/kỹ thuật/gi, "KT"],
  [/công nghệ/gi, "CN"],
  [/(dược) phẩm/gi, "$1"],
  [/thiết bị/gi, "TB"],
  [/môi trường/gi, "MT"],
  [/công ty/gi, "CTY"],
  [/tư vấn/gi, "TV"]
];
const companyTitle = (company) => {
  let title = "Kính gửi Quý " + company.normalize("NFC");
  if (titleWidth(title) <= TITLE_MAX) return title;
  for (const [words, short] of SHORT_WORDS) title = title.replace(words, short);
  for (const [words, short] of SHORTER_WORDS) {
    if (titleWidth(title) <= TITLE_MAX) break;
    title = title.replace(words, short);
  }
  return title;
};
const previewText = (name, xh, company) => ({
  title: name ? "Kính gửi " + name : companyTitle(company),
  detail: "Phòng Thiết bị y tế trân trọng kính mời " + (company && !xh ? "Anh/Chị" : address(name, xh)) + " tham dự buổi Họp mặt Tất niên ngày 08/01/2027."
});

const SLUG_PATH = /^\/([a-z0-9-]{1,80})$/;
const MAX_GUESTS = 1000;

const toSlug = (name) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 70).replace(/^-+|-+$/g, "") || "khach-moi";

const json = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type"
    }
  });

async function sameKey(given, expected) {
  const hash = (text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

// Cùng tên, chức vụ và công ty thì trả lại link cũ; trùng tên nhưng khác phần còn lại thì thêm -2, -3...
// Link đã tạo không bị đổi nội dung, chỉ được điền thêm xưng hô nếu trước đó còn trống.
// Khách có sua = true (sửa tay xưng hô ở tao-link.html): ghi đè xưng hô vào link cũ, link giữ nguyên;
// goc là xưng hô trước khi sửa, để chọn đúng người khi trùng cả tên lẫn chức vụ.
async function createLinks(request, env) {
  if (request.method === "OPTIONS") return json(200, {});
  if (request.method !== "POST") return json(405, { error: "Method Not Allowed" });
  if (!env.DB || !env.LINK_KEY) return json(503, { error: "Worker chưa cài DB hoặc LINK_KEY." });

  const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  if (!(await sameKey(given, env.LINK_KEY))) return json(401, { error: "Sai mã ban tổ chức." });

  const body = await request.json().catch(() => null);
  const guests = body && Array.isArray(body.guests) ? body.guests : [];
  if (!guests.length || guests.length > MAX_GUESTS) return json(400, { error: `Cần từ 1 đến ${MAX_GUESTS} khách.` });

  const { results } = await env.DB.prepare("SELECT slug, ten, chucvu, xungho, congty FROM links").all();
  const taken = new Map(results.map((r) => [r.slug, r]));
  const added = [];
  const filled = new Map();
  const slugs = [];
  for (const guest of guests) {
    const ten = clean(String((guest && guest.ten) || ""), 60);
    const chucvu = clean(String((guest && guest.chucvu) || ""), 120);
    const xungho = cleanXh(guest && guest.xungho);
    const congty = clean(String((guest && guest.congty) || ""), 150);
    if (!ten && !congty) return json(400, { error: "Có khách thiếu tên." });
    const sua = guest.sua === true;
    const goc = cleanXh(guest.goc);
    const base = toSlug(ten || congty);
    let slug = base;
    let same = "";
    for (let n = 2; taken.has(slug); n++) {
      const row = taken.get(slug);
      if (row.ten === ten && row.chucvu === chucvu && row.congty === congty) {
        if (sua ? row.xungho === goc : !row.xungho || !xungho || row.xungho === xungho || isCustomXh(row.xungho)) break;
        if (sua) same = same || slug;
      }
      slug = `${base}-${n}`;
    }
    if (!taken.has(slug) && same) slug = same;
    if (!taken.has(slug)) {
      const row = { ten, chucvu, xungho, congty };
      taken.set(slug, row);
      added.push([slug, row]);
    } else if (sua ? taken.get(slug).xungho !== xungho : xungho && !taken.get(slug).xungho) {
      taken.get(slug).xungho = xungho;
      filled.set(slug, xungho);
    }
    slugs.push(slug);
  }

  if (added.length || filled.size) {
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO links (slug, ten, chucvu, xungho, congty) " +
          "SELECT value->>0, value->>'$[1].ten', value->>'$[1].chucvu', value->>'$[1].xungho', value->>'$[1].congty' FROM json_each(?1)"
        ).bind(JSON.stringify(added)),
        env.DB.prepare(
          "UPDATE links SET xungho = (SELECT value->>1 FROM json_each(?1) WHERE value->>0 = links.slug) " +
          "WHERE slug IN (SELECT value->>0 FROM json_each(?1))"
        ).bind(JSON.stringify([...filled]))
      ]);
    } catch {
      return json(409, { error: "Có người khác vừa tạo link cùng lúc, vui lòng bấm lại." });
    }
  }
  return json(200, { slugs, xungho: slugs.map((slug) => taken.get(slug).xungho) });
}

const setContent = (text) => ({
  element(el) {
    el.setAttribute("content", text);
  }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/links") return createLinks(request, env);

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const target = new URL("." + url.pathname, ORIGIN);
    const slug = (url.pathname.match(SLUG_PATH) || [])[1];
    const isCard = slug || url.pathname === "/" || url.pathname === "/index.html";
    const fallback = Response.redirect(target.href + url.search, 302);

    if (!isCard) return fallback;

    let guest = {
      ten: url.searchParams.get("ten"),
      chucvu: url.searchParams.get("chucvu") || url.searchParams.get("chucvi") || url.searchParams.get("cv"),
      xungho: url.searchParams.get("xh"),
      congty: url.searchParams.get("cty")
    };
    if (slug) {
      // Không tìm thấy hoặc D1 lỗi: vẫn mở thiệp chung, không để khách gặp trang lỗi
      guest = (env.DB && (await env.DB.prepare("SELECT ten, chucvu, xungho, congty FROM links WHERE slug = ?1").bind(slug).first().catch(() => null))) || {};
    }
    const name = clean(guest.ten, 60);
    const role = clean(guest.chucvu, 120);
    const xh = cleanXh(guest.xungho);
    const company = clean(guest.congty, 150);

    const originUrl = new URL(ORIGIN);
    if (name) originUrl.searchParams.set("ten", name);
    if (role) originUrl.searchParams.set("chucvu", role);
    if (company) originUrl.searchParams.set("cty", company);
    const originCard = Response.redirect(originUrl.href, 302);

    let page;
    try {
      page = await fetch(ORIGIN, { cf: { cacheTtl: 60, cacheEverything: true } });
    } catch {
      return originCard;
    }
    if (!page.ok) return originCard;

    const rewriter = new HTMLRewriter()
      .on("img[src], script[src], audio[src], source[src]", toOrigin("src"))
      .on("link[href]", toOrigin("href"))
      .on('meta[property="og:url"]', setContent(url.href));

    if (name || company) {
      const { title, detail } = previewText(name, xh, company);
      rewriter
        .on("body", {
          element(el) {
            if (name) el.setAttribute("data-ten", name);
            if (role) el.setAttribute("data-chucvu", role);
            if (company) el.setAttribute("data-congty", company);
          }
        })
        .on("title", {
          element(el) {
            el.setInnerContent(title);
          }
        })
        .on('meta[property="og:title"], meta[name="twitter:title"]', setContent(title))
        .on('meta[property="og:description"], meta[name="twitter:description"], meta[name="description"]', setContent(detail));
    }

    return rewriter.transform(
      new Response(page.body, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, max-age=60",
          "X-Robots-Tag": "noindex",
          "Referrer-Policy": "strict-origin-when-cross-origin"
        }
      })
    );
  }
};
