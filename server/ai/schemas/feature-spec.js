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
          required: ["id", "sourceRequirementIds", "title", "condition", "behavior", "expectedResult", "confirmed"],
          properties: {
            id: { type: "string" },
            sourceRequirementIds: { type: "array", items: { type: "string" } },
            title: { type: "string" },
            condition: { type: "string" },
            behavior: { type: "string" },
            expectedResult: { type: "string" },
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
