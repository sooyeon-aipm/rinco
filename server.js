const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { handleProjectChat } = require("./server/ai/project-chat-handler");
const { runFeature } = require("./server/ai/feature-handler");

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
const HOST = process.env.HOST || "127.0.0.1";
const ALLOW_LOCAL_GUEST_AI = process.env.ALLOW_LOCAL_GUEST_AI !== "false";
const ROOT = __dirname;
const POTENS_API_KEY = process.env.POTENS_API_KEY || "";
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const MIME_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".otf": "font/otf" };
const API_PATHS = new Set(["/api/chat", "/api/chat-stream", "/api/ai-feature"]);

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function isLoopbackRequest(req) {
  const address = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
  return address === "127.0.0.1" || address === "::1";
}

function applyApiCors(req, res) {
  const origin = req.headers.origin;
  const allowedOrigins = new Set([
    "null",
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`
  ]);
  const isVercelOrigin = typeof origin === "string" && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  if (origin && (allowedOrigins.has(origin) || isVercelOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Rinco-Diagnostic-Request-Id");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
}

function getAuthenticatedUser(authorization) {
  return new Promise((resolve) => {
    if (!authorization || !SUPABASE_URL || !SUPABASE_ANON_KEY) return resolve(null);
    const url = new URL("/auth/v1/user", SUPABASE_URL);
    const request = https.request({
      hostname: url.hostname,
      path: url.pathname,
      method: "GET",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization }
    }, (response) => {
      let raw = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { raw += chunk; });
      response.on("end", () => {
        try {
          const user = JSON.parse(raw);
          return resolve(response.statusCode === 200 && user?.id ? user : null);
        } catch (_) {
          return resolve(null);
        }
      });
    });
    request.setTimeout(5000, () => request.destroy());
    request.on("error", () => resolve(null));
    request.end();
  });
}

function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    try {
      if (Buffer.isBuffer(req.body)) return Promise.resolve(JSON.parse(req.body.toString("utf8") || "{}"));
      if (typeof req.body === "string") return Promise.resolve(JSON.parse(req.body || "{}"));
      if (typeof req.body === "object") return Promise.resolve(req.body);
    } catch (_) {
      const error = new Error("JSON 요청 본문이 올바르지 않습니다.");
      error.statusCode = 400;
      return Promise.reject(error);
    }
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    let tooLarge = false;
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      if (tooLarge) return;
      raw += chunk;
      if (raw.length > 1024 * 1024) tooLarge = true;
    });
    req.on("end", () => {
      if (tooLarge) {
        const error = new Error("요청 본문이 너무 큽니다.");
        error.statusCode = 413;
        return reject(error);
      }
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        const error = new Error("JSON 요청 본문이 올바르지 않습니다.");
        error.statusCode = 400;
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function proxyAi(req, res, body, pathname) {
  const payload = JSON.stringify(body || {});
  const headers = {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    Authorization: `Bearer ${POTENS_API_KEY}`
  };
  const proxyReq = https.request({ hostname: "ai.potens.ai", port: 443, path: pathname, method: "POST", headers }, (proxyRes) => {
    const resHeaders = { ...proxyRes.headers };
    delete resHeaders["transfer-encoding"];
    delete resHeaders["content-length"];
    delete resHeaders["access-control-allow-origin"];
    res.writeHead(proxyRes.statusCode, resHeaders);
    proxyRes.pipe(res, { end: true });
  });
  proxyReq.setTimeout(50000, () => proxyReq.destroy(new Error("AI service timeout")));
  proxyReq.on("error", (error) => {
    if (!res.headersSent) json(res, /timeout/i.test(error.message) ? 504 : 502, { error: "AI proxy request failed", details: error.message });
    else res.end();
  });
  proxyReq.end(payload);
}

async function handleRequest(req, res) {
  const requestUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(requestUrl.pathname);

  if ((pathname === "/env.js" || pathname === "/api/runtime-config") && (req.method === "GET" || req.method === "HEAD")) {
    const envScript = `window.ENV = ${JSON.stringify({
      SUPABASE_URL,
      SUPABASE_ANON_KEY
    })};`;
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
    if (req.method === "HEAD") return res.end();
    return res.end(envScript);
  }

  if (pathname === "/favicon.ico" && (req.method === "GET" || req.method === "HEAD")) {
    res.writeHead(302, { Location: "/assets/images/lingo-symbol.svg", "Cache-Control": "public, max-age=86400" });
    return res.end();
  }

  if (pathname.startsWith("/api/")) {
    applyApiCors(req, res);
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    if (!API_PATHS.has(pathname)) return json(res, 404, { error: "AI 서버 경로를 찾을 수 없습니다." });
    if (req.method !== "POST") return json(res, 405, { error: "허용되지 않은 요청 방식입니다." });
    if (!POTENS_API_KEY) return json(res, 500, { error: "POTENS_API_KEY is not configured on the server." });
    const authenticatedUser = await getAuthenticatedUser(req.headers.authorization);
    const guestAllowed = ALLOW_LOCAL_GUEST_AI && isLoopbackRequest(req);
    if (!authenticatedUser && !guestAllowed) return json(res, 401, { error: "로그인이 필요합니다." });
    const user = authenticatedUser || { id: "local-guest", isGuest: true };
    res.setHeader("X-Rinco-Auth-Mode", authenticatedUser ? "authenticated" : "local-guest");
    try {
      const body = await readJsonBody(req);
      if (pathname === "/api/chat-stream" && body.mode === "project_chat") {
        return await handleProjectChat({
          req,
          res,
          body,
          user,
          authorization: authenticatedUser ? req.headers.authorization : "",
          config: { potensApiKey: POTENS_API_KEY, supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY }
        });
      }
      if (pathname === "/api/ai-feature") {
        const result = await runFeature({
          body,
          user,
          authorization: authenticatedUser ? req.headers.authorization : "",
          diagnosticRequestId: req.headers["x-rinco-diagnostic-request-id"],
          config: { potensApiKey: POTENS_API_KEY, supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY }
        });
        return json(res, 200, result);
      }
      return proxyAi(req, res, body, pathname);
    } catch (error) {
      console.error("[AI Request] 처리 실패", {
        status: error.statusCode || 500,
        message: error.message
      });
      return json(res, error.statusCode || 500, { error: error.message || "AI 요청 처리에 실패했습니다." });
    }
  }
  const publicPath = pathname === "/" || pathname === "/index.html" || pathname === "/env.js" || pathname.startsWith("/assets/");
  if (!publicPath || (req.method !== "GET" && req.method !== "HEAD")) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 Not Found");
  }
  const filePath = path.resolve(ROOT, `.${pathname === "/" ? "/index.html" : pathname}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 Not Found");
  }
  res.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(filePath).pipe(res);
}

if (require.main === module) {
  const server = http.createServer(handleRequest);
  server.listen(PORT, HOST, () => console.log(`링코 서버: http://localhost:${PORT}`));
}

module.exports = { handleRequest };
