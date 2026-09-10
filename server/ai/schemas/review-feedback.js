const OUTPUT_SCHEMA = Object.freeze({
  name: "review_feedback",
  description: "하나의 검토 항목에 대한 설명, 논의 결과와 적용 전 변경안.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["issueSummary", "response", "proposedChanges", "needsClarification", "openQuestions"],
    properties: {
      issueSummary: { type: "string" },
      response: { type: "string" },
      proposedChanges: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["target", "changeType", "proposedContent", "reason", "expectedImpact"],
          properties: {
            target: { type: "string" },
            changeType: { type: "string", enum: ["add", "replace", "remove", "clarify"] },
            proposedContent: { type: "string" },
            reason: { type: "string" },
            expectedImpact: { type: "string" }
          }
        }
      },
      needsClarification: { type: "boolean" },
      openQuestions: { type: "array", maxItems: 3, items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
