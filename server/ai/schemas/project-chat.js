const OUTPUT_SCHEMA = Object.freeze({
  name: "project_chat",
  description: "프로젝트 질문에 대한 근거 기반 답변과 선택 가능한 Rinco Action.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["answer", "facts", "interpretations", "suggestions", "actions", "needsClarification"],
    properties: {
      answer: { type: "string", description: "결론 우선의 사용자 답변" },
      facts: { type: "array", items: { type: "string" }, description: "Project Context에서 확인된 사실" },
      interpretations: { type: "array", items: { type: "string" }, description: "사실에 기반한 해석" },
      suggestions: { type: "array", items: { type: "string" }, description: "확정 사실과 분리된 제안" },
      actions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["actionKey", "label", "reason"],
          properties: {
            actionKey: { type: "string", enum: ["document_create", "role_review", "review_feedback", "next_action"] },
            label: { type: "string" },
            reason: { type: "string" },
            params: { type: "object" }
          }
        }
      },
      needsClarification: { type: "boolean" },
      clarificationQuestions: { type: "array", maxItems: 2, items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
