/**
 * Cloudflare Worker "cho-ray": đứng trước trang thiệp trên GitHub Pages, điền tên khách vào
 * khung xem trước của Zalo/Facebook (thẻ og:*) theo ?ten=...&chucvu=... trên link.
 * Không lưu và không ghi log tên khách. Trang gốc lỗi thì chuyển thẳng sang GitHub Pages.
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

const setContent = (text) => ({
  element(el) {
    el.setAttribute("content", text);
  }
});

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const url = new URL(request.url);
    const target = new URL("." + url.pathname, ORIGIN);
    const isCard = url.pathname === "/" || url.pathname === "/index.html";
    const fallback = Response.redirect(target.href + url.search, 302);

    if (!isCard) return fallback;

    let page;
    try {
      page = await fetch(ORIGIN, { cf: { cacheTtl: 60, cacheEverything: true } });
    } catch {
      return fallback;
    }
    if (!page.ok) return fallback;

    const name = clean(url.searchParams.get("ten"), 60);
    const role = clean(
      url.searchParams.get("chucvu") || url.searchParams.get("chucvi") || url.searchParams.get("cv"),
      120
    );

    const rewriter = new HTMLRewriter()
      .on("img[src], script[src], audio[src], source[src]", toOrigin("src"))
      .on("link[href]", toOrigin("href"))
      .on('meta[property="og:url"]', setContent(url.href));

    if (name) {
      const title = "Kính gửi " + name;
      const detail = (role ? role + " - " : "") + "Thư mời Tất niên, 17 giờ thứ Sáu 08/01/2027";
      rewriter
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
