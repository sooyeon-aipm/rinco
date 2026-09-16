const OUTPUT_SCHEMA = Object.freeze({
  name: "prd",
  description: "경량 PRD와 후속 문서 추적을 위한 출력 형식.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "markdownContent", "requirements"],
    properties: {
      title: { type: "string" },
      markdownContent: { type: "string" },
      oneLineDefinition: { type: "string" },
      background: { type: "string" },
      requirements: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "title", "description"],
          properties: {
            id: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            priority: { type: "string" },
            status: { type: "string" },
            confirmed: { type: "boolean" }
          }
        }
      },
      risks: { type: "array", items: { type: "string" } },
      openQuestions: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
