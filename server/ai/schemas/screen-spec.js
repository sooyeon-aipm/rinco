const OUTPUT_SCHEMA = Object.freeze({
  name: "screen_spec",
  description: "화면 구성·상태·인터랙션·연결 흐름을 정의하는 화면설계서 구조.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "purpose", "entryConditions", "screens", "flows", "validationRules", "responsiveRequirements", "accessibilityRequirements", "openQuestions"],
    properties: {
      title: { type: "string" },
      purpose: { type: "string" },
      entryConditions: { type: "array", items: { type: "string" } },
      screens: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "name", "purpose", "components", "states", "interactions"],
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            purpose: { type: "string" },
            components: { type: "array", items: { type: "object" } },
            states: { type: "array", items: { type: "string" } },
            interactions: { type: "array", items: { type: "object" } }
          }
        }
      },
      flows: { type: "array", items: { type: "object" } },
      validationRules: { type: "array", items: { type: "string" } },
      responsiveRequirements: { type: "array", items: { type: "string" } },
      accessibilityRequirements: { type: "array", items: { type: "string" } },
      openQuestions: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
