/**
 * Lightweight zero-dependency static server + persistent Wishes API (/api/wishes)
 * Run: node server.js
 * Serves index.html, tao-link.html, loi-chuc.html on http://127.0.0.1:4173
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const WISHES_FILE = path.join(DATA_DIR, "wishes.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".ics": "text/calendar; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(WISHES_FILE)) {
    fs.writeFileSync(WISHES_FILE, "[]", "utf-8");
  }
}

function readWishes() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(WISHES_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeWishes(items) {
  ensureDataFile();
  fs.writeFileSync(WISHES_FILE, JSON.stringify(items.slice(0, 300), null, 2), "utf-8");
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || "/").split("?")[0];

  if (cleanUrl === "/api/wishes") {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      return res.end();
    }

    if (req.method === "GET") {
      return sendJson(res, 200, { wishes: readWishes() });
    }

    if (req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 8192) req.destroy();
      });
      req.on("end", () => {
        try {
          const payload = JSON.parse(body || "{}");
          const author = String(payload.author || "").trim().slice(0, 50);
          const text = String(payload.text || "").trim().slice(0, 240);
          if (!author || !text) {
            return sendJson(res, 400, { error: "Thiếu tên hoặc nội dung lời chúc." });
          }
          const entry = {
            id: String(payload.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
            author,
            text,
            at: Date.now()
          };
          const list = readWishes();
          const dupKey = `${author.toLowerCase()}__${text.toLowerCase()}`;
          if (!list.some((w) => `${String(w.author || "").toLowerCase()}__${String(w.text || "").toLowerCase()}` === dupKey)) {
            list.unshift(entry);
            writeWishes(list);
          }
          return sendJson(res, 201, { ok: true, wish: entry, total: list.length });
        } catch {
          return sendJson(res, 400, { error: "Dữ liệu không hợp lệ." });
        }
      });
      return;
    }

    return sendJson(res, 405, { error: "Method not allowed" });
  }

  let relPath = decodeURIComponent(cleanUrl);
  if (relPath === "/") relPath = "/index.html";
  const filePath = path.resolve(ROOT, "." + relPath);

  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not found");
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`SERVING http://127.0.0.1:${PORT}`);
  console.log(`WISH WALL http://127.0.0.1:${PORT}/loi-chuc.html`);
});
