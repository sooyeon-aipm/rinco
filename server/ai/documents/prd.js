const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.PRD,
  label: "PRD",
  prompt: `DOCUMENT TYPE: PRD

사용자 입력과 PROJECT CONTEXT를 근거로 한국어 PRD를 작성한다.

문서는 다음 5개 코어 섹션으로만 구성한다.
  1. 배경 및 문제 정의
  2. 목표 및 범위
  3. 대상 사용자와 시나리오
  4. 핵심 요구사항
  5. 핵심 사용자 여정

규칙:
- 요구사항은 핵심 3~8개만 작성한다.
- 요구사항 ID는 REQ-001 형식을 사용한다.
- 각 요구사항은 제목, 설명, 우선순위, 확정 여부를 가진다.
- background, goals, audience, requirements, journey와 markdownContent의 내용은 일치해야 한다.
- 사용자 흐름은 3~7단계로 작성한다.
- 구현 상세는 기능정의서 단계에 남긴다.`
};
