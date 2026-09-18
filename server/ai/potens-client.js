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

function callAI({ prompt, model, apiKey }) {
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

function callAIStream({ prompt, model, apiKey, onText }) {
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

module.exports = { callAI, callAIStream };
