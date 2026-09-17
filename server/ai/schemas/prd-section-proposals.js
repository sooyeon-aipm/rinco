const SECTION_KEYS = ["background", "goals", "audience", "requirements", "journey"];

const OUTPUT_SCHEMA = Object.freeze({
  name: "prd_section_proposals",
  description: "프로젝트별 PRD 5개 코어 섹션 초안과 선택 칩.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["sections"],
    properties: {
      sections: {
        type: "array",
        minItems: 5,
        maxItems: 5,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["key", "title", "draft", "chips", "requirements"],
          properties: {
            key: { type: "string", enum: SECTION_KEYS },
            title: { type: "string" },
            draft: { type: "string" },
            chips: {
              type: "array",
              minItems: 3,
              maxItems: 5,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["id", "label", "content"],
                properties: {
                  id: { type: "string", pattern: "^REQ-[0-9]{3}$" },
                  label: { type: "string" },
                  content: { type: "string" }
                }
              }
            },
            requirements: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["id", "title", "description"],
                properties: {
                  id: { type: "string" },
                  title: { type: "string" },
                  description: { type: "string" }
                }
              }
            }
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
