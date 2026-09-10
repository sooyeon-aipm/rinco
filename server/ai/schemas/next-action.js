const OUTPUT_SCHEMA = Object.freeze({
  name: "next_action",
  description: "프로젝트 상태와 사용자 역할을 반영한 우선순위 업무 추천.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["summary", "recommendations", "blockers"],
    properties: {
      summary: { type: "string" },
      recommendations: {
        type: "array",
        maxItems: 3,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["priority", "title", "reason", "evidence", "expectedResult", "prerequisites", "actionKey"],
          properties: {
            priority: { type: "integer", minimum: 1, maximum: 3 },
            title: { type: "string" },
            reason: { type: "string" },
            evidence: { type: "array", items: { type: "string" } },
            expectedResult: { type: "string" },
            prerequisites: { type: "array", items: { type: "string" } },
            actionKey: { type: ["string", "null"], enum: ["document_create", "role_review", "review_feedback", "next_action", null] }
          }
        }
      },
      blockers: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
