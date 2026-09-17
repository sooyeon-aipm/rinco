const { FEATURE_KEYS, REVIEW_ROLES } = require("../feature-registry");

const ROLE_REVIEW_PROMPT = `
FEATURE: ROLE REVIEW

현재 문서를 선택된 직무 관점 하나로만 검토한다.
- 다음 작업을 막거나 재작업을 만들 수 있는 핵심 이슈만 최대 5개 반환한다.
- 같은 원인의 이슈는 하나로 합치고 맞춤법·문체·일반론은 제외한다.
- 문제가 없으면 feedback_count 0과 빈 feedbacks를 반환한다.
- 각 피드백은 우선순위, 관련 항목, 문제, 영향, 권장 반영안의 5개 항목으로 작성한다.
- 문제·영향·권장 반영안은 각각 한국어 1~2문장으로 간결하게 작성한다.
- 질문형 문장, 영어 병기, 전체 제안 요약은 출력하지 않는다.
- 원문과 근거 위치는 제공된 문서에서 확인할 수 있을 때만 짧게 인용한다.
- document_anchor에는 제공된 문서 앵커 중 정확히 하나(섹션 제목 또는 요구사항 ID)를 넣고, 문서 전체 이슈면 "문서 전체"을 넣는다.
- 정책, 구현 방식, 디자인 결과를 대신 결정하지 않는다.
- 우선순위는 높음·보통·낮음이며 높은 순으로 정렬한다.
- 선택된 직무의 초점만 적용한다.
`.trim();

const ROLE_PROMPTS = Object.freeze({
  [REVIEW_ROLES.PM]: "Selected Role: 기획자\n초점: 사용자 가치, 범위, 정책, 우선순위, 성공 기준",
  [REVIEW_ROLES.DESIGNER]: "Selected Role: 디자이너\n초점: 사용자 흐름, 상태, 안내, 접근성, 인터랙션",
  [REVIEW_ROLES.DEVELOPER]: "Selected Role: 개발자\n초점: 조건, 데이터, 권한, 연동, 예외 처리",
  [REVIEW_ROLES.QA]: "Selected Role: QA\n초점: 완료 조건, 경계값, 실패 시나리오, 검증 가능성"
});

function getRolePrompt(role) {
  return ROLE_PROMPTS[role] || `Selected Role: ${role}`;
}

module.exports = {
  key: FEATURE_KEYS.ROLE_REVIEW,
  prompt: ROLE_REVIEW_PROMPT,
  systemPrompt: ROLE_REVIEW_PROMPT,
  outputPrompt: "Return only the JSON object required by OUTPUT SCHEMA.",
  ROLE_PROMPTS,
  getRolePrompt
};
