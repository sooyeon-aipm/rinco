function parsePotensEvent(rawData) {
  let event;
  try {
    event = JSON.parse(rawData);
  } catch (_) {
    return null;
  }

  if (event?.type === "text" && typeof event.text === "string") {
    return { type: "text", text: event.text };
  }
  if (event?.type === "done") {
    return { type: "done", tokenUsage: event.token_usage || null };
  }
  if (event?.type === "error") {
    return { type: "error", message: String(event.message || "AI 응답 처리에 실패했습니다.") };
  }
  return null;
}

function parsePotensResponse(data) {
  if (!data || typeof data.message !== "string") {
    const error = new Error("AI 응답 본문이 올바르지 않습니다.");
    error.code = "invalid_ai_response";
    throw error;
  }
  return { message: data.message, tokenUsage: data.token_usage || null };
}

module.exports = { parsePotensEvent, parsePotensResponse };
