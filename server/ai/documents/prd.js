const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.PRD,
  label: "PRD",
  prompt: `DOCUMENT TYPE: PRD

사용자 입력과 PROJECT CONTEXT만 근거로 실행 가능한 경량 PRD를 작성한다.

작성 규칙
- 한국어로 간결하게 작성하고 없는 사실은 만들지 않는다.
- 확정되지 않은 내용은 요구사항으로 단정하지 말고 openQuestions에 둔다.
- 관점별 검토는 별도 단계이므로 기획·디자인·개발·QA 검토 내용을 생성하지 않는다.
- markdownContent는 1,500~2,500자를 목표로 하며 다음 8개 구획만 포함한다.
  1. 제품 요약
  2. 사용자와 핵심 문제
  3. 목표와 제외 범위
  4. 핵심 사용자 흐름
  5. 요구사항
  6. 성공 기준
  7. 리스크
  8. 미결 질문
- 요구사항은 핵심 항목만 3~8개 작성한다.
- 각 요구사항은 REQ-001 형식의 고유 ID, 제목, WHAT 중심 설명, 우선순위, 확정 여부를 가진다.
- markdownContent의 요구사항과 requirements 배열은 같은 ID와 내용을 사용한다.
- 사용자 흐름은 3~7단계로 요약하고 구현 방법은 기능정의서 단계에 남긴다.

RINCO 연결 규칙
- PRD의 REQ-###는 후속 FEAT-###와 SCR-###의 근거가 된다.
- 근거가 없는 연결은 만들지 않는다.`
};
