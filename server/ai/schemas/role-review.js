const OUTPUT_SCHEMA = Object.freeze({
  name: "role_review",
  description: "역할 하나의 핵심 검토 결과.",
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
        maxItems: 5,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "feedback_id",
            "feedback_role",
            "priority",
            "impact_scope",
            "confirmation_point",
            "role_impact",
            "improvement_suggestion",
            "evidence_type"
          ],
          properties: {
            feedback_id: { type: "string" },
            feedback_role: { type: "string" },
            priority: { type: "string", enum: ["높음", "보통", "낮음"] },
            impact_scope: { type: "string", description: "관련 요구사항 ID 또는 문서 섹션" },
            confirmation_point: { type: "string", description: "문제. 한국어 1~2문장" },
            role_impact: { type: "string", description: "영향. 한국어 1~2문장" },
            document_anchor: { type: "string", description: "검토 대상의 정확한 문서 섹션 제목 또는 요구사항 ID" },
            improvement_suggestion: { type: "string", description: "권장 반영안. 한국어 1~2문장" },
            evidence_type: { type: "string", enum: ["문서 근거 있음", "문서 간 충돌", "정보 부족", "AI 추론"] },
            evidence_location: { type: "string" },
            information_state: { type: "string", enum: ["프로젝트_확정", "조사_검증됨", "미검증_가설", "논의_중", "정보_누락", "AI_제안"] }
          }
        }
      }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
