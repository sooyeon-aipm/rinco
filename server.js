const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  fs.readFileSync(envPath, "utf8").split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  });
}

loadEnv();
const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;
const POTENS_API_KEY = process.env.POTENS_API_KEY || "";
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const MIME_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".otf": "font/otf" };

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function verifyUser(authorization) {
  return new Promise((resolve) => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !authorization) return resolve(false);
    const url = new URL("/auth/v1/user", SUPABASE_URL);
    const request = https.request({ hostname: url.hostname, path: url.pathname, method: "GET", headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization } }, (response) => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.on("error", () => resolve(false));
    request.end();
  });
}

function proxyAi(req, res) {
  const proxyReq = https.request({ hostname: "ai.potens.ai", port: 443, path: req.url, method: req.method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${POTENS_API_KEY}` } }, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });
  proxyReq.on("error", (error) => json(res, 502, { error: "AI proxy request failed", details: error.message }));
  req.pipe(proxyReq, { end: true });
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    if (!POTENS_API_KEY) return json(res, 500, { error: "POTENS_API_KEY is not configured on the server." });
    if (!(await verifyUser(req.headers.authorization))) return json(res, 401, { error: "로그인이 필요합니다." });
    return proxyAi(req, res);
  }
  const pathname = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname);
  const filePath = path.resolve(ROOT, `.${pathname === "/" ? "/index.html" : pathname}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 Not Found");
  }
  res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => console.log(`링코 서버: http://localhost:${PORT}`));
