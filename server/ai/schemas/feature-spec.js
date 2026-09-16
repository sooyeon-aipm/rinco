const OUTPUT_SCHEMA = Object.freeze({
  name: "feature_spec",
  description: "기능 동작·상태·예외·인수 기준을 포함하는 기능명세서 구조.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "purpose", "scope", "actors", "preconditions", "normalFlow", "requirements", "states", "exceptions", "dependencies", "acceptanceCriteria", "openQuestions"],
    properties: {
      title: { type: "string" },
      purpose: { type: "string" },
      scope: { type: "array", items: { type: "string" } },
      actors: { type: "array", items: { type: "string" } },
      preconditions: { type: "array", items: { type: "string" } },
      normalFlow: { type: "array", items: { type: "string" } },
      requirements: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "sourceRequirementIds", "title", "condition", "behavior", "expectedResult", "confirmed"],
          properties: {
            id: { type: "string", description: "기능 추적 ID (FEAT-###)" },
            sourceRequirementIds: { type: "array", items: { type: "string" }, description: "근거 PRD 요구사항 ID (REQ-###)" },
            title: { type: "string" },
            condition: { type: "string" },
            behavior: { type: "string" },
            expectedResult: { type: "string" },
            confirmed: { type: "boolean" }
          }
        }
      },
      states: { type: "array", items: { type: "object" } },
      exceptions: { type: "array", items: { type: "object" } },
      dependencies: { type: "array", items: { type: "string" } },
      acceptanceCriteria: { type: "array", items: { type: "string" } },
      openQuestions: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
