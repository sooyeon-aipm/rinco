const OUTPUT_SCHEMA = Object.freeze({
  name: "screen_spec_proposal",
  description: "확인된 PRD와 기능명세서에 근거한 화면 후보 목록.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["screens"],
    properties: {
      screens: {
        type: "array",
        maxItems: 10,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["traceId", "name", "purpose", "path", "sourceRefs"],
          properties: {
            traceId: { type: "string", pattern: "^SCR-[0-9]{3}$", description: "화면 추적 ID (SCR-###)" },
            name: { type: "string" },
            purpose: { type: "string" },
            path: { type: "string" },
            sourceRefs: { type: "array", minItems: 1, items: { type: "string", pattern: "^(REQ|FEAT)-[0-9]{3}$" } }
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
