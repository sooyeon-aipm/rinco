const OUTPUT_SCHEMA = Object.freeze({
  name: "role_review",
  description: "RINCO 직무별 AI 피드백 통합 v2.0 출력 스키마.",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["document_revision", "selected_role", "feedback_count", "feedbacks"],
    properties: {
      document_revision: { type: "string" },
      selected_role: { type: "string" },
      feedback_count: { type: "integer" },
      feedbacks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "feedback_id",
            "feedback_role",
            "priority",
            "feedback_type",
            "confirmation_point",
            "reason",
            "role_impact",
            "impact_scope",
            "confirmation_question",
            "improvement_suggestion",
            "affected_roles",
            "related_source_text",
            "evidence_location",
            "evidence_type",
            "information_state"
          ],
          properties: {
            feedback_id: { type: "string" },
            feedback_role: { type: "string" },
            priority: { type: "string", enum: ["높음", "보통", "낮음"] },
            feedback_type: { type: "string" },
            confirmation_point: { type: "string" },
            reason: { type: "string" },
            role_impact: { type: "string" },
            impact_scope: { type: "string" },
            confirmation_question: { type: "string" },
            improvement_suggestion: { type: "string" },
            affected_roles: {
              type: "array",
              items: { type: "string" }
            },
            related_source_text: { type: "string" },
            evidence_location: { type: "string" },
            evidence_type: {
              type: "string",
              enum: ["문서 근거 있음", "문서 간 충돌", "정보 부족", "AI 추론"]
            },
            information_state: {
              type: "string",
              enum: ["프로젝트_확정", "조사_검증됨", "미검증_가설", "논의_중", "정보_누락", "AI_제안"]
            }
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
