const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.FEATURE_SPEC,
  label: "기능명세서",
  prompt: `DOCUMENT TYPE: FEATURE SPECIFICATION

기획·디자인·개발·QA가 같은 동작을 이해할 수 있는 기능명세서를 작성한다.
필수 구성:
1. 기능 목적과 범위
2. 사용자 및 사전 조건
3. 정상 흐름
4. 기능 요구사항
5. 상태와 상태 전이
6. 예외·오류·권한 처리
7. 데이터 및 외부 의존성
8. 완료 조건과 테스트 가능한 인수 기준
9. 미결정 사항

각 요구사항에는 고유 코드, 명확한 조건, 기대 동작과 결과를 포함한다.`
};
