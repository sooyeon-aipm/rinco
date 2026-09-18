(function () {
  function getApiBaseUrl() {
    if (window.ENV?.API_BASE_URL) return String(window.ENV.API_BASE_URL).replace(/\/$/, "");
    return location.protocol === "file:" ? "http://localhost:8080" : "";
  }
  const DEFAULT_MODEL = "claude-4-6-sonnet";
  // Keep a small client-side buffer above the Vercel function limit so a valid late response can arrive.
  // buffer so a valid late response can arrive instead of being aborted by the browser.
  const REQUEST_TIMEOUT_MS = 125000;
  const STREAM_TIMEOUT_MS = 150000;
  const TRANSIENT_AI_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

  function requestHeaders(accessToken) {
    return {
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      "Content-Type": "application/json"
    };
  }

  function refreshAiUsage() {
    window.LingoAiUsageUi?.refresh?.();
  }

  async function createApiError(response, fallbackMessage) {
    const raw = await response.text();
    let serverMessage = "";
    let serverCode = "";
    try {
      const data = JSON.parse(raw);
      serverMessage = typeof data?.error === "string" ? data.error : "";
      serverCode = typeof data?.code === "string" ? data.code : "";
    } catch (_) {
      serverMessage = raw.trim();
    }

    const error = new Error(serverMessage || fallbackMessage);
    error.status = response.status;
    error.code = serverCode || undefined;
    error.serverMessage = serverMessage || fallbackMessage;
    return error;
  }

  function timeoutError() {
    const error = new Error("AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.");
    error.code = "request_timeout";
    error.status = 408;
    return error;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
      if (error?.name === "AbortError") throw timeoutError();
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function parseJsonResponse(response, fallbackMessage) {
    let data;
    try {
      data = await response.json();
    } catch (_) {
      const error = new Error(fallbackMessage || "AI 응답 형식을 확인하지 못했습니다.");
      error.code = "invalid_json";
      error.status = response.status;
      throw error;
    }
    if (!data || typeof data !== "object") {
      const error = new Error("AI가 빈 응답을 반환했습니다. 다시 시도해 주세요.");
      error.code = "empty_ai_response";
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function callChat({ prompt, model = DEFAULT_MODEL, systemPrompt = "" }) {
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;

    try {
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetchWithTimeout(`${getApiBaseUrl()}/api/chat`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        body: JSON.stringify({
          prompt: fullPrompt,
          model: model
        })
      });

      if (!response.ok) {
        throw await createApiError(response, "AI 요청에 실패했습니다.");
      }

      const data = await parseJsonResponse(response);
      if (!String(data.message || "").trim()) {
        const error = new Error("AI가 빈 응답을 반환했습니다. 다시 시도해 주세요.");
        error.code = "empty_ai_response";
        throw error;
      }
      refreshAiUsage();
      return data; // { message: "...", token_usage: {...} }
    } catch (error) {
      console.error("[Potens AI API Error]", error);
      throw error;
    }
  }

  async function callChatStream({ prompt, model = DEFAULT_MODEL, systemPrompt = "", onToken, onDone, onError }) {
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;
    let receivedToken = false;
    let receivedDone = false;
    const controller = new AbortController();
    let streamTimer = null;
    const armStreamTimeout = () => {
      clearTimeout(streamTimer);
      streamTimer = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
    };

    try {
      armStreamTimeout();
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetch(`${getApiBaseUrl()}/api/chat-stream`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        signal: controller.signal,
        body: JSON.stringify({
          prompt: fullPrompt,
          model: model
        })
      });

      if (!response.ok) {
        throw await createApiError(response, "AI 요청에 실패했습니다.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let streamError = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        armStreamTimeout();

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;

          const rawJson = trimmed.substring(6).trim();
          try {
            const event = JSON.parse(rawJson);
            if (event.type === "text") {
              receivedToken = true;
              onToken?.(event.text);
            } else if (event.type === "done") {
              receivedDone = true;
              onDone?.(event.token_usage);
              refreshAiUsage();
            } else if (event.type === "error") {
              streamError = new Error(event.message || "AI 응답 생성에 실패했습니다.");
              streamError.status = Number.isInteger(event.status) ? event.status : 502;
              streamError.code = event.code || "ai_generation_failed";
            }
          } catch (e) {
            console.warn("SSE JSON Parse warn:", e, rawJson);
          }
        }
      }
      clearTimeout(streamTimer);
      if (streamError) throw streamError;
    } catch (error) {
      clearTimeout(streamTimer);
      if (error?.name === "AbortError") error = timeoutError();
      console.warn("[Potens AI Stream Failed, falling back to /api/chat]", error);
      if (error?.code === "ai_usage_limit_reached") {
        if (onError) onError(error);
        else throw error;
        return;
      }
      if (receivedToken || receivedDone) {
        if (onError) onError(error);
        else throw error;
        return;
      }
      try {
        // Fallback to /api/chat if streaming encounters a browser-level issue
        const fallbackData = await callChat({ prompt, model, systemPrompt });
        if (fallbackData && fallbackData.message) {
          if (onToken) onToken(fallbackData.message);
          if (onDone) onDone(fallbackData.token_usage);
          refreshAiUsage();
          return;
        }
      } catch (fallbackError) {
        console.error("[Potens AI Fallback Also Failed]", fallbackError);
        if (onError) onError(fallbackError);
        else throw fallbackError;
        return;
      }
      if (onError) onError(error);
      else throw error;
    }
  }

  async function callFeature({ featureKey, projectId = "", documentType = "", role = "", projectContext = {}, featureContext = {}, userInput, model = DEFAULT_MODEL, diagnosticRequestId = "" }) {
    const accessToken = await window.LingoSupabase?.getAccessToken?.();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetchWithTimeout(`${getApiBaseUrl()}/api/ai-feature`, {
          method: "POST",
          headers: {
            ...requestHeaders(accessToken),
            ...(diagnosticRequestId ? { "X-Rinco-Diagnostic-Request-Id": diagnosticRequestId } : {})
          },
          body: JSON.stringify({ featureKey, projectId, documentType, role, projectContext, featureContext, userInput, model })
        });
        if (!response.ok) throw await createApiError(response, "AI 기능 요청에 실패했습니다.");
        const result = await parseJsonResponse(response);
        if (!result.data || typeof result.data !== "object") {
          const error = new Error("AI가 빈 응답을 반환했습니다. 다시 시도해 주세요.");
          error.code = "empty_ai_response";
          throw error;
        }
        refreshAiUsage();
        return result;
      } catch (error) {
        const retryable = TRANSIENT_AI_STATUSES.has(Number(error?.status)) || error?.code === "request_timeout";
        if (!retryable || attempt === 1) throw error;
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  async function projectChatStream({ projectId, conversationId = "", message, projectContext = {}, model = DEFAULT_MODEL, onToken, onDone, onError }) {
    const controller = new AbortController();
    let streamTimer = null;
    const armStreamTimeout = () => {
      clearTimeout(streamTimer);
      streamTimer = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
    };
    try {
      armStreamTimeout();
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetch(`${getApiBaseUrl()}/api/chat-stream`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        signal: controller.signal,
        body: JSON.stringify({
          mode: "project_chat",
          projectId,
          conversationId: conversationId || null,
          message,
          projectContext,
          model
        })
      });

      if (!response.ok) {
        throw await createApiError(response, "프로젝트 AI 요청에 실패했습니다.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let streamError = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        armStreamTimeout();

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(trimmed.substring(6).trim());
            if (event.type === "text" && onToken) {
              onToken(event.text);
            } else if (event.type === "done" && onDone) {
              onDone(event);
              refreshAiUsage();
            } else if (event.type === "error") {
              streamError = new Error(event.message || "프로젝트 AI 응답에 실패했습니다.");
              streamError.status = Number.isInteger(event.status) ? event.status : 0;
              streamError.code = event.code || "ai_generation_failed";
              streamError.serverMessage = event.message || "프로젝트 AI 응답에 실패했습니다.";
            }
          } catch (error) {
            console.warn("Project Chat SSE JSON Parse warn:", error);
          }
        }
      }

      clearTimeout(streamTimer);
      if (streamError) throw streamError;
    } catch (error) {
      clearTimeout(streamTimer);
      if (error?.name === "AbortError") error = timeoutError();
      console.error("[Rinco Project Chat Error]", {
        status: error.status || 0,
        code: error.code || "request_failed",
        message: error.serverMessage || error.message
      });
      if (onError) onError(error);
      else throw error;
    }
  }

  window.LingoAPI = {
    DEFAULT_MODEL,
    callChat,
    callChatStream,
    callFeature,
    projectChatStream
  };
})();
