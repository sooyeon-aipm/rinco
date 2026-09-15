const OUTPUT_SCHEMA = Object.freeze({
  name: "next_action",
  description: "프로젝트 상태와 사용자 역할을 반영한 우선순위 업무 추천.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["recommendations", "emptyReason"],
    properties: {
      recommendations: {
        type: "array",
        maxItems: 3,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["role", "priority", "title", "description", "reason", "sources"],
          properties: {
            role: { type: "string" },
            priority: { type: "string", enum: ["high", "medium", "low"] },
            title: { type: "string" },
            description: { type: "string" },
            reason: { type: "string" },
            sources: {
              type: "array",
              minItems: 1,
              maxItems: 3,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["type", "id", "label", "evidence"],
                properties: {
                  type: { type: "string", enum: ["document", "review", "task", "handoff", "project_source"] },
                  id: { type: "string" },
                  label: { type: "string" },
                  evidence: { type: "string" }
                }
              }
            }
          }
        }
      },
      emptyReason: { type: "string" }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
