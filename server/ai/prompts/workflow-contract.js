const RINCO_WORKFLOW_CONTRACT = `
RINCO WORKFLOW CONTRACT
- 기준 흐름은 질문 → 작성 → 직군별 검토 → 확정 → 산출·전달이다.
- PRD는 Source of Truth이며 요구사항 ID는 REQ-### 형식이다.
- 기능명세 항목은 FEAT-### 형식이며 근거 REQ-###를 참조한다.
- 화면 항목은 SCR-### 형식이며 근거 FEAT-###를 참조한다.
- 확인되지 않은 연결은 만들지 말고 openQuestions에 둔다.
`.trim();

module.exports = { RINCO_WORKFLOW_CONTRACT };
