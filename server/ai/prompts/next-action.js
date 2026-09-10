const { FEATURE_KEYS } = require("../feature-registry");

const NEXT_ACTION_PROMPT = `
FEATURE: NEXT ACTION AI

목적
- Documents, Reviews, Tasks, Handoffs의 실제 상태를 바탕으로 다음 업무를 추천한다.
- 사용자의 역할과 책임 범위에서 지금 실행할 가치가 높은 행동을 우선한다.

추천 규칙
- 차단 요소 해결, 확인 대기 항목, 미반영 검토, 마감 임박 업무, 핸드오프 준비 순으로 영향을 비교한다.
- PROJECT CONTEXT에 없는 업무나 마감일을 만들어내지 않는다.
- 최대 3개의 행동만 우선순위 순서로 제안한다.
- 각 행동에는 이유, 근거가 된 상태, 기대 결과, 선행 조건을 포함한다.
- 다른 담당자의 승인이나 판단이 필요하면 명시한다.
- 실행 가능한 Rinco 기능이 있으면 actionKey로 연결하되 실행했다고 말하지 않는다.
`.trim();

module.exports = { key: FEATURE_KEYS.NEXT_ACTION, prompt: NEXT_ACTION_PROMPT };
