const https = require("https");
const { parsePotensEvent, parsePotensResponse } = require("./response-parser");
// Leave a small response/serialization buffer before Vercel's 60 second function limit.
const UPSTREAM_TIMEOUT_MS = 110000;

function upstreamTimeoutError() {
  const error = new Error("AI 서비스 응답 시간이 초과되었습니다.");
  error.statusCode = 504;
  error.code = "upstream_timeout";
  return error;
}

function processSseLine(line, onEvent) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data: ")) return;
  const event = parsePotensEvent(trimmed.slice(6).trim());
  if (event) onEvent(event);
}

function normalizeApiKeys(apiKey, apiKeys) {
  return [...new Set([...(Array.isArray(apiKeys) ? apiKeys : []), apiKey]
    .map((value) => String(value || "").trim())
    .filter(Boolean))];
}

function isQuotaExceededError(error) {
  return error?.statusCode === 429 || [
    "quota_exceeded",
    "usage_limit_exceeded",
    "insufficient_quota"
  ].includes(error?.code);
}

async function withApiKeyFallback({ apiKey, apiKeys, request }) {
  const keys = normalizeApiKeys(apiKey, apiKeys);
  if (!keys.length) {
    const error = new Error("POTENS_API_KEY is not configured on the server.");
    error.statusCode = 500;
    error.code = "potens_api_key_missing";
    throw error;
  }

  for (let index = 0; index < keys.length; index += 1) {
    try {
      return await request(keys[index]);
    } catch (error) {
      if (!isQuotaExceededError(error) || index === keys.length - 1) throw error;
      console.warn(`[Potens] API key ${index + 1} quota exceeded; retrying with fallback key ${index + 2}.`);
    }
  }
}

function callAIOnce({ prompt, model, apiKey }) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ prompt, model });
    const request = https.request({
      hostname: "ai.potens.ai",
      port: 443,
      path: "/api/chat",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
        Authorization: `Bearer ${apiKey}`
      }
    }, (response) => {
      let raw = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { raw += chunk; });
      response.on("end", () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const error = new Error("AI 서비스 요청에 실패했습니다.");
          error.statusCode = response.statusCode;
          return reject(error);
        }
        try {
          resolve(parsePotensResponse(JSON.parse(raw)));
        } catch (error) {
          reject(error);
        }
      });
    });
    request.setTimeout(UPSTREAM_TIMEOUT_MS, () => request.destroy(upstreamTimeoutError()));
    request.on("error", reject);
    request.end(payload);
  });
}

function callAI({ prompt, model, apiKey, apiKeys }) {
  return withApiKeyFallback({
    apiKey,
    apiKeys,
    request: (selectedApiKey) => callAIOnce({ prompt, model, apiKey: selectedApiKey })
  });
}

function callAIStreamOnce({ prompt, model, apiKey, onText }) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ prompt, model });
    const request = https.request({
      hostname: "ai.potens.ai",
      port: 443,
      path: "/api/chat-stream",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
        Authorization: `Bearer ${apiKey}`
      }
    }, (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        const error = new Error("AI 서비스 요청에 실패했습니다.");
        error.statusCode = response.statusCode;
        return reject(error);
      }

      let buffer = "";
      let tokenUsage = null;
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        if (settled) return;
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        lines.forEach((line) => processSseLine(line, (event) => {
          if (event.type === "text") onText(event.text);
          if (event.type === "done") tokenUsage = event.tokenUsage;
          if (event.type === "error") fail(new Error(event.message));
        }));
      });
      response.on("end", () => {
        if (settled) return;
        if (buffer) processSseLine(buffer, (event) => {
          if (event.type === "text") onText(event.text);
          if (event.type === "done") tokenUsage = event.tokenUsage;
        });
        settled = true;
        resolve({ tokenUsage });
      });
      response.on("error", fail);
    });
    request.setTimeout(UPSTREAM_TIMEOUT_MS, () => request.destroy(upstreamTimeoutError()));
    request.on("error", reject);
    request.write(payload);
    request.end();
  });
}

function callAIStream({ prompt, model, apiKey, apiKeys, onText }) {
  return withApiKeyFallback({
    apiKey,
    apiKeys,
    request: (selectedApiKey) => callAIStreamOnce({ prompt, model, apiKey: selectedApiKey, onText })
  });
}

module.exports = { callAI, callAIStream, isQuotaExceededError, withApiKeyFallback };
