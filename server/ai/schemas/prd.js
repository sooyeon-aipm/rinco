const OUTPUT_SCHEMA = Object.freeze({
  name: "prd",
  description: "0번~17번 18개 구획 Markdown 문서와 후속 기능정의서/화면설계서 연계를 위한 PRD 출력 스키마.",
  schema: {
    type: "object",
    additionalProperties: true,
    required: ["title", "markdownContent", "requirements"],
    properties: {
      title: { type: "string", description: "PRD 문서 제목 (예: PRD: [프로젝트명] - Base PRD)" },
      markdownContent: {
        type: "string",
        description: "0번부터 17번까지 18개 구획이 생략 없이 마크다운 형식으로 작성된 PRD 전문 (📌 목차, 6가지 정보 상태 태그 포함)"
      },
      oneLineDefinition: { type: "string", description: "제품 한 줄 정의" },
      background: { type: "string", description: "추진 배경" },
      problem: { type: "string", description: "핵심 문제 정의" },
      targetUsers: { type: "array", items: { type: "string" }, description: "타겟 사용자" },
      requirements: {
        type: "array",
        description: "후속 기능정의서 및 화면설계서와 100% 매핑되는 요구사항 목록",
        items: {
          type: "object",
          additionalProperties: true,
          required: ["id", "title", "description"],
          properties: {
            id: { type: "string", description: "요구사항 고유 ID (예: REQ-01)" },
            title: { type: "string", description: "요구사항 제목" },
            description: { type: "string", description: "요구사항 명세 (WHAT)" },
            priority: { type: "string", description: "우선순위 (필수/권장/선택/제외 또는 must/should/could)" },
            status: { type: "string", description: "정보 상태 태그 (프로젝트_확정, 조사_검증됨, 미검증_가설, 논의_중, 정보_누락, AI_제안)" },
            confirmed: { type: "boolean", description: "프로젝트 확정 여부" }
          }
        }
      },
      risks: { type: "array", items: { type: "string" }, description: "리스크 및 충돌 관리 항목" },
      openQuestions: { type: "array", items: { type: "string" }, description: "미결 안건 및 확인 필요 항목" }
    }
  }
});

module.exports = { OUTPUT_SCHEMA };
