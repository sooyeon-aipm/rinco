const nullableString = { type: ["string", "null"] };

const reviewSuggestionSchema = {
  type: ["object", "null"],
  additionalProperties: false,
  required: ["v", "basis", "sourceRefs"],
  properties: {
    v: { type: "string" },
    basis: { type: "string", enum: ["source", "proposal", "undecided"] },
    sourceRefs: { type: "array", maxItems: 3, items: { type: "string" } }
  }
};

const OUTPUT_SCHEMA = Object.freeze({
  name: "screen_spec",
  description: "한 화면의 390px 흑백 모바일 와이어프레임, 연결된 요소 설명, 검토 결과.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["screenInfo", "screen", "descriptions", "reviews"],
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
        maxItems: 12,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label", "elementId", "title", "description", "basis", "sourceRefs"],
          properties: {
            label: { type: "string" },
            elementId: { type: "string" },
            title: { type: "string" },
            description: { type: "string", maxLength: 600 },
            basis: { type: "string", enum: ["source", "proposal", "undecided"] },
            sourceRefs: { type: "array", maxItems: 3, items: { type: "string" } }
          }
        }
      },
      reviews: {
        type: "array",
        maxItems: 12,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["elementId", "fieldId", "role", "type", "message", "reason", "suggestion"],
          properties: {
            elementId: { type: "string" },
            fieldId: nullableString,
            role: { type: "string", enum: ["pm", "designer", "developer", "qa"] },
            type: { type: "string" },
            message: { type: "string" },
            reason: { type: "string" },
            suggestion: reviewSuggestionSchema
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
