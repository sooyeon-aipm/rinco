const OUTPUT_SCHEMA = Object.freeze({
  name: "screen_spec",
  description: "검토를 제외한 단일 모바일 화면설계 출력 형식.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["screenInfo", "screen", "descriptions"],
    properties: {
      screenInfo: {
        type: "object",
        additionalProperties: false,
        required: ["name", "id", "path", "version"],
        properties: {
          name: { type: "string" },
          id: { type: "string" },
          path: { type: "string" },
          version: { type: "string" }
        }
      },
      screen: {
        type: "object",
        additionalProperties: false,
        required: ["width", "html", "css"],
        properties: {
          width: { type: "integer", enum: [390] },
          html: { type: "string" },
          css: { type: "string" }
        }
      },
      descriptions: {
        type: "array",
        maxItems: 8,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label", "elementId", "title", "description", "basis", "sourceRefs"],
          properties: {
            label: { type: "string" },
            elementId: { type: "string" },
            title: { type: "string" },
            description: { type: "string", maxLength: 300 },
            basis: { type: "string", enum: ["source", "proposal", "undecided"] },
            sourceRefs: { type: "array", minItems: 1, maxItems: 3, items: { type: "string", pattern: "^(REQ|FEAT)-[0-9]{3}$" } }
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
