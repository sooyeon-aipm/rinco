const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { handleProjectChat } = require("./server/ai/project-chat-handler");
const { runFeature } = require("./server/ai/feature-handler");
const { callAI, callAIStream } = require("./server/ai/potens-client");
const { createSupabaseRestClient } = require("./server/ai/supabase-rest");
const { AI_TOKEN_LIMIT, getAiUsageStatus, addAiUsage, isAiUsageLimitReached, createAiUsageLimitError } = require("./server/ai/ai-usage");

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
const POTENS_API_KEYS = [POTENS_API_KEY, process.env.POTENS_API_KEY_FALLBACK || ""].filter(Boolean);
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

function writeSse(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function createAiUsageContext({ user, authorization }) {
  if (user.isGuest) return null;
  const supabase = createSupabaseRestClient({
    baseUrl: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    authorization
  });
  const usage = await getAiUsageStatus({ supabase, userId: user.id });
  if (isAiUsageLimitReached(usage.usedTokens, usage.isUnlimited)) {
    throw createAiUsageLimitError(usage.usedTokens);
  }
  return { supabase, userId: user.id };
}

async function recordAiUsage(usageContext, tokenUsage) {
  if (!usageContext) return null;
  return addAiUsage({ ...usageContext, tokenUsage });
}

async function handleDirectChat({ res, body, usageContext }) {
  const result = await callAI({
    prompt: body.prompt,
    model: body.model,
    apiKeys: POTENS_API_KEYS
  });
  await recordAiUsage(usageContext, result.tokenUsage);
  return json(res, 200, { message: result.message, token_usage: result.tokenUsage });
}

async function handleDirectChatStream({ res, body, usageContext }) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive"
  });
  try {
    const result = await callAIStream({
      prompt: body.prompt,
      model: body.model,
      apiKeys: POTENS_API_KEYS,
      onText(text) {
        writeSse(res, { type: "text", text });
      }
    });
    await recordAiUsage(usageContext, result.tokenUsage);
    writeSse(res, { type: "done", token_usage: result.tokenUsage });
  } catch (error) {
    writeSse(res, {
      type: "error",
      status: error.statusCode || 502,
      code: error.code || "ai_generation_failed",
      message: error.message || "AI 응답 생성에 실패했습니다."
    });
  }
  res.end();
}

async function handleRequest(req, res) {
  const requestUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(requestUrl.pathname);

  if ((pathname === "/env.js" || pathname === "/api/runtime-config") && (req.method === "GET" || req.method === "HEAD")) {
    const envScript = `window.ENV = ${JSON.stringify({
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      AI_TOKEN_LIMIT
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
    if (!POTENS_API_KEYS.length) return json(res, 500, { error: "POTENS_API_KEY is not configured on the server." });
    const authenticatedUser = await getAuthenticatedUser(req.headers.authorization);
    const guestAllowed = ALLOW_LOCAL_GUEST_AI && isLoopbackRequest(req);
    if (!authenticatedUser && !guestAllowed) return json(res, 401, { error: "로그인이 필요합니다." });
    const user = authenticatedUser || { id: "local-guest", isGuest: true };
    res.setHeader("X-Rinco-Auth-Mode", authenticatedUser ? "authenticated" : "local-guest");
    try {
      const body = await readJsonBody(req);
      const usageContext = await createAiUsageContext({
        user,
        authorization: authenticatedUser ? req.headers.authorization : ""
      });
      if (pathname === "/api/chat-stream" && body.mode === "project_chat") {
        return await handleProjectChat({
          req,
          res,
          body,
          user,
          authorization: authenticatedUser ? req.headers.authorization : "",
          config: { potensApiKeys: POTENS_API_KEYS, supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY },
          onTokenUsage: (tokenUsage) => recordAiUsage(usageContext, tokenUsage)
        });
      }
      if (pathname === "/api/ai-feature") {
        const result = await runFeature({
          body,
          user,
          authorization: authenticatedUser ? req.headers.authorization : "",
          diagnosticRequestId: req.headers["x-rinco-diagnostic-request-id"],
          config: { potensApiKeys: POTENS_API_KEYS, supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY },
          onTokenUsage: (tokenUsage) => recordAiUsage(usageContext, tokenUsage)
        });
        return json(res, 200, result);
      }
      if (pathname === "/api/chat") return handleDirectChat({ res, body, usageContext });
      return handleDirectChatStream({ res, body, usageContext });
    } catch (error) {
      console.error("[AI Request] 처리 실패", {
        status: error.statusCode || 500,
        message: error.message
      });
      const errorBody = { error: error.message || "AI 요청 처리에 실패했습니다." };
      if (error.code) errorBody.code = error.code;
      if (typeof error.usedTokens === "number") errorBody.used_tokens = error.usedTokens;
      if (typeof error.limitTokens === "number") errorBody.limit_tokens = error.limitTokens;
      return json(res, error.statusCode || 500, errorBody);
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
