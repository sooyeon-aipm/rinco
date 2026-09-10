const { FEATURE_KEYS, REVIEW_ROLES } = require("../feature-registry");

const ROLE_REVIEW_PROMPT = `
FEATURE: ROLE REVIEW AI

목적
- 현재 문서를 선택된 직군 관점에서 검토한다.
- 누락, 불명확, 충돌, 실행 위험, 다른 직군에 미치는 영향을 식별한다.

검토 규칙
- 문서에 실제로 존재하는 내용을 근거로 검토한다.
- 단순 취향이 아니라 업무 수행 또는 품질에 영향을 주는 항목을 우선한다.
- 각 검토 항목은 대상, 문제 유형, 근거, 영향, 수정 제안을 포함한다.
- 문서에 없는 내용을 이미 합의된 사실처럼 보완하지 않는다.
- 같은 원인의 문제를 여러 항목으로 중복 생성하지 않는다.
- 선택된 ROLE PROMPT를 검토 렌즈로 사용하되 다른 직군에 미치는 영향도 함께 표시한다.
- AI가 문서를 수정했다고 말하지 않고 적용 가능한 제안만 생성한다.
`.trim();

const ROLE_PROMPTS = Object.freeze({
  [REVIEW_ROLES.PM]: `ROLE LENS: PM
- 목표와 범위가 명확한지 확인한다.
- 사용자 가치, 우선순위, 성공 기준, 정책과 의사결정 누락을 확인한다.
- 요구사항 간 충돌과 일정·협업 위험을 확인한다.`,
  [REVIEW_ROLES.DESIGNER]: `ROLE LENS: DESIGNER
- 사용자 흐름, 화면 상태, 인터랙션, 정보 구조가 명확한지 확인한다.
- 빈 상태, 로딩, 오류, 권한, 반응형, 접근성 조건을 확인한다.
- 디자인 산출물과 개발 전달에 필요한 정보 누락을 확인한다.`,
  [REVIEW_ROLES.DEVELOPER]: `ROLE LENS: DEVELOPER
- 구현 조건, 데이터 흐름, API, 상태 전이, 권한이 명확한지 확인한다.
- 예외 처리, 동시성, 성능, 보안, 외부 의존성 위험을 확인한다.
- 테스트 가능한 완료 조건과 다른 시스템에 미치는 영향을 확인한다.`,
  [REVIEW_ROLES.QA]: `ROLE LENS: QA
- 요구사항이 검증 가능한 조건과 기대 결과를 포함하는지 확인한다.
- 정상·예외·경계값·권한·네트워크 실패 시나리오의 누락을 확인한다.
- 회귀 위험과 테스트 데이터, 완료 기준의 명확성을 확인한다.`
});

function getRolePrompt(role) {
  return ROLE_PROMPTS[role] || "";
}

module.exports = { key: FEATURE_KEYS.ROLE_REVIEW, prompt: ROLE_REVIEW_PROMPT, ROLE_PROMPTS, getRolePrompt };
