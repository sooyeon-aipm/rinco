const OUTPUT_SCHEMA = Object.freeze({
  name: "role_review",
  description: "선택된 직군 관점의 문서 검토 결과.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["role", "summary", "items", "openQuestions"],
    properties: {
      role: { type: "string", enum: ["pm", "designer", "developer", "qa"] },
      summary: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "category", "severity", "target", "title", "evidence", "reason", "impact", "suggestion"],
          properties: {
            id: { type: "string" },
            category: { type: "string", enum: ["missing", "ambiguous", "conflict", "impact", "risk"] },
            severity: { type: "string", enum: ["high", "medium", "low"] },
            target: { type: "string" },
            title: { type: "string" },
            evidence: { type: "string" },
            reason: { type: "string" },
            impact: { type: "string" },
            suggestion: { type: "string" }
          }
        }
      },
      openQuestions: { type: "array", items: { type: "string" } }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
