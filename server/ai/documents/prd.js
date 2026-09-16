const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.PRD,
  label: "PRD",
  prompt: `DOCUMENT TYPE: PRD

사용자 입력과 PROJECT CONTEXT를 근거로 한국어 PRD를 작성한다.

markdownContent 구성:
  1. 제품 요약
  2. 사용자와 핵심 문제
  3. 목표와 제외 범위
  4. 핵심 사용자 흐름
  5. 요구사항
  6. 성공 기준
  7. 리스크
  8. 미결 질문

규칙:
- 요구사항은 핵심 3~8개만 작성한다.
- 요구사항 ID는 REQ-001 형식을 사용한다.
- 각 요구사항은 제목, 설명, 우선순위, 확정 여부를 가진다.
- markdownContent와 requirements 배열의 ID와 내용은 일치해야 한다.
- 사용자 흐름은 3~7단계로 작성한다.
- 구현 상세는 기능정의서 단계에 남긴다.`
};
