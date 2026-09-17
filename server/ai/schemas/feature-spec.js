const OUTPUT_SCHEMA = Object.freeze({
  name: "feature_spec",
  description: "경량 기능정의서 출력 형식.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "purpose", "normalFlow", "requirements", "exceptions", "acceptanceCriteria", "openQuestions"],
    properties: {
      title: { type: "string" },
      purpose: { type: "string" },
      normalFlow: { type: "array", items: { type: "string" } },
      requirements: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "sourceRequirementIds", "title", "purpose", "condition", "behavior", "expectedResult", "exceptionHandling", "acceptanceCriteria", "confirmed"],
          properties: {
            id: { type: "string", pattern: "^FEAT-[0-9]{3}$" },
            sourceRequirementIds: { type: "array", minItems: 1, items: { type: "string", pattern: "^REQ-[0-9]{3}$" } },
            title: { type: "string" },
            purpose: { type: "string" },
            condition: { type: "string" },
            behavior: { type: "string" },
            expectedResult: { type: "string" },
            exceptionHandling: { type: "array", items: { type: "string" } },
            acceptanceCriteria: { type: "array", items: { type: "string" } },
            confirmed: { type: "boolean" }
          }
        }
      },
      exceptions: { type: "array", items: { type: "string" } },
      acceptanceCriteria: { type: "array", items: { type: "string" } },
      openQuestions: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
