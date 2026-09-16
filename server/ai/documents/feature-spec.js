const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.FEATURE_SPEC,
  label: "기능정의서",
  prompt: `DOCUMENT TYPE: FEATURE SPECIFICATION

PRD의 핵심 요구사항을 구현·검증 가능한 기능 단위로 변환한다.
- 목적은 1~2문장, 정상 흐름은 3~7단계로 쓴다.
- 핵심 기능만 3~8개 작성한다.
- 각 기능은 FEAT-### ID, 근거 REQ-###, 조건, 동작, 결과를 가진다.
- 예외와 인수 기준은 실제로 필요한 항목만 각각 최대 8개 쓴다.
- 근거 없는 정책과 구현 방식을 만들지 않고 openQuestions에 둔다.
- 기획·디자인·개발·QA 관점별 검토는 생성하지 않는다.`
};
