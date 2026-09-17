const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.FEATURE_SPEC,
  label: "기능정의서",
  prompt: `DOCUMENT TYPE: FEATURE SPECIFICATION

PRD의 요구사항을 구현·검증 가능한 기능 단위로 변환한다.
- 각 기능은 FEAT-### ID와 근거 REQ-###를 유지한다.
- 각 기능마다 목적, 진입 조건, 동작, 성공 결과, 예외 처리, 완료 조건을 빠짐없이 작성한다.
- exceptionHandling과 acceptanceCriteria는 해당 FEAT만 검증할 수 있는 항목으로 작성한다.
- 여러 기능의 예외·완료 조건을 문서 후반에 한꺼번에 모으지 않는다.
- 상태·조건, 동작, 검증 가능한 결과와 실제 필요한 예외·인수 기준만 작성한다.`
};
