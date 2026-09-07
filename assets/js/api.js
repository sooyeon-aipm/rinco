(function () {
  const API_KEY_STORAGE_KEY = "lingo.potens_api_key";
  const DEFAULT_API_KEY = "";
  function getApiBaseUrl() {
    if (location.protocol === "file:" || location.hostname === "" || location.port !== "8080") {
      return "http://localhost:8080";
    }
    return "";
  }
  const DEFAULT_MODEL = "claude-4-6-sonnet";

  function getApiKey() {
    return (
      (window.ENV && window.ENV.POTENS_API_KEY && window.ENV.POTENS_API_KEY.trim()) ||
      localStorage.getItem(API_KEY_STORAGE_KEY) ||
      DEFAULT_API_KEY
    );
  }

  function setApiKey(key) {
    if (key && key.trim()) {
      localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  }

  async function callChat({ prompt, model = DEFAULT_MODEL, systemPrompt = "" }) {
    const apiKey = getApiKey();
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/chat`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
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
    const apiKey = getApiKey();
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n[사용자 요청]\n${prompt}` : prompt;

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/chat-stream`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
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
            }
          } catch (e) {
            console.warn("SSE JSON Parse warn:", e, rawJson);
          }
        }
      }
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

  window.LingoAPI = {
    getApiKey,
    setApiKey,
    DEFAULT_API_KEY,
    DEFAULT_MODEL,
    callChat,
    callChatStream
  };
})();
