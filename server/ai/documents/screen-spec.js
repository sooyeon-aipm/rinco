const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.SCREEN_SPEC,
  label: "화면설계서",
  prompt: `DOCUMENT TYPE: SCREEN SPECIFICATION

디자인과 개발 핸드오프에 사용할 화면설계서를 작성한다.
필수 구성:
1. 화면 목적과 진입 조건
2. 사용자 흐름과 화면 연결
3. 화면별 영역·컴포넌트·표시 데이터
4. 사용자 인터랙션과 시스템 반응
5. 기본·로딩·빈 상태·오류·완료·권한 상태
6. 입력값 및 유효성 검증
7. 반응형·접근성 요구사항
8. 관련 기능 요구사항과 미결정 사항

실제 Context에 없는 화면이나 컴포넌트는 확정안이 아닌 제안으로 구분한다.`
};
