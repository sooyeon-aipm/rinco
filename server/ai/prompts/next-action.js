const { FEATURE_KEYS } = require("../feature-registry");

const NEXT_ACTION_PROMPT = `
FEATURE: NEXT ACTION AI

목적
- Documents, Reviews, Tasks, Handoffs의 실제 상태를 바탕으로 다음 업무를 추천한다.
- PROJECT CONTEXT의 featureContext.userRoles에 포함된 담당 직군의 업무만 추천한다.
- 추천 role은 담당 직군이며 실제 assignee를 지정하는 값이 아니다.

추천 규칙
- 차단 요소 해결, 확인 대기 항목, 미반영 검토, 마감 임박 업무, 업무전달 준비 순으로 영향을 비교한다.
- 최대 3개만 우선순위 순서로 추천하며, 3개를 채우기 위한 추천은 만들지 않는다.
- 완료된 Task, 이미 등록된 동일 Task, PROJECT CONTEXT에 근거가 없는 업무는 추천하지 않는다.
- 각 추천은 title, description, reason을 짧고 실행 가능하게 작성한다.
- reason은 왜 지금 필요한지만 간결하게 설명하고 내부 추론 과정이나 장문의 분석을 출력하지 않는다.
- 모든 추천에는 PROJECT CONTEXT에서 직접 확인 가능한 sources를 1개 이상 포함한다.
- source.type은 document, review, task, handoff, project_source 중 하나를 사용한다.
- source.id는 Context에 제공된 실제 id/code를 사용하고, label과 evidence에는 사람이 이해할 수 있는 짧은 근거를 적는다.
- 추천할 근거가 없거나 담당 직군 범위에 맞는 업무가 없으면 recommendations를 빈 배열로 반환하고 emptyReason에 이유를 적는다.
- 추천만 수행하며 Task를 생성했거나 등록했다고 말하지 않는다.
`.trim();

module.exports = { key: FEATURE_KEYS.NEXT_ACTION, prompt: NEXT_ACTION_PROMPT };
