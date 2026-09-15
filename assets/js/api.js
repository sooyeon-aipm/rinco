(function () {
  function getApiBaseUrl() {
    if (window.ENV?.API_BASE_URL) return String(window.ENV.API_BASE_URL).replace(/\/$/, "");
    return location.protocol === "file:" ? "http://localhost:8080" : "";
  }
  const DEFAULT_MODEL = "claude-4-6-sonnet";

  function requestHeaders(accessToken) {
    return {
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      "Content-Type": "application/json"
    };
  }

  async function createApiError(response, fallbackMessage) {
    const raw = await response.text();
    let serverMessage = "";
    try {
      const data = JSON.parse(raw);
      serverMessage = typeof data?.error === "string" ? data.error : "";
    } catch (_) {
      serverMessage = raw.trim();
    }

    const error = new Error(serverMessage || fallbackMessage);
    error.status = response.status;
    error.serverMessage = serverMessage || fallbackMessage;
    return error;
  }

  async function callChat({ prompt, model = DEFAULT_MODEL, systemPrompt = "" }) {
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;

    try {
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetch(`${getApiBaseUrl()}/api/chat`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        body: JSON.stringify({
          prompt: fullPrompt,
          model: model
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 오류 (${response.status}): ${errText}`);
      }

      const data = await response.json();
      return data; // { message: "...", token_usage: {...} }
    } catch (error) {
      console.error("[Potens AI API Error]", error);
      throw error;
    }
  }

  async function callChatStream({ prompt, model = DEFAULT_MODEL, systemPrompt = "", onToken, onDone, onError }) {
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;

    try {
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetch(`${getApiBaseUrl()}/api/chat-stream`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        body: JSON.stringify({
          prompt: fullPrompt,
          model: model
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 오류 (${response.status}): ${errText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let streamError = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;

          const rawJson = trimmed.substring(6).trim();
          try {
            const event = JSON.parse(rawJson);
            if (event.type === "text" && onToken) {
              onToken(event.text);
            } else if (event.type === "done" && onDone) {
              onDone(event.token_usage);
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
      if (streamError) throw streamError;
    } catch (error) {
      console.warn("[Potens AI Stream Failed, falling back to /api/chat]", error);
      try {
        // Fallback to /api/chat if streaming encounters a browser-level issue
        const fallbackData = await callChat({ prompt, model, systemPrompt });
        if (fallbackData && fallbackData.message) {
          if (onToken) onToken(fallbackData.message);
          if (onDone) onDone(fallbackData.token_usage);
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

  async function callFeature({ featureKey, projectId = "", documentType = "", role = "", projectContext = {}, featureContext = {}, userInput, model = DEFAULT_MODEL }) {
    const accessToken = await window.LingoSupabase?.getAccessToken?.();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    let response;
    try {
      response = await fetch(`${getApiBaseUrl()}/api/ai-feature`, {
        method: "POST",
        headers: requestHeaders(accessToken),
        body: JSON.stringify({ featureKey, projectId, documentType, role, projectContext, featureContext, userInput, model }),
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === "AbortError") {
        const timeoutError = new Error("AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.");
        timeoutError.status = 504;
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw await createApiError(response, "AI 기능 요청에 실패했습니다.");
    return response.json();
  }

  async function projectChatStream({ projectId, conversationId = "", message, projectContext = {}, model = DEFAULT_MODEL, onToken, onDone, onError }) {
    try {
      const accessToken = await window.LingoSupabase?.getAccessToken?.();
      const response = await fetch(`${getApiBaseUrl()}/api/chat-stream`, {
        method: "POST",
        headers: requestHeaders(accessToken),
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

      if (streamError) throw streamError;
    } catch (error) {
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
