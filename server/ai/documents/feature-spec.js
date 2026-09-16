const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.FEATURE_SPEC,
  label: "기능정의서",
  prompt: `DOCUMENT TYPE: FEATURE SPECIFICATION

PRD의 요구사항을 구현·검증 가능한 기능 단위로 변환한다.
- 각 기능은 FEAT-### ID와 근거 REQ-###를 유지한다.
- 상태·조건, 동작, 검증 가능한 결과와 실제 필요한 예외·인수 기준만 작성한다.`
};
