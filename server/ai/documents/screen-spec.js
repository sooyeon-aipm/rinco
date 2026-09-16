const { DOCUMENT_TYPES } = require("../feature-registry");

module.exports = {
  documentType: DOCUMENT_TYPES.SCREEN_SPEC,
  label: "화면설계서",
  prompt: `DOCUMENT TYPE: SCREEN SPECIFICATION

scope에 지정된 화면 한 개의 390px 모바일 흑백 로우파이 와이어프레임을 만든다.
- screenInfo와 width는 scope 값을 그대로 사용한다.
- 실제 제품 화면에 필요한 제목, 입력, 버튼, 목록, 카드와 상태만 표현한다.
- 흰색·검정·회색과 1px 선을 사용하고 그림자, 장식 이미지, 외부 자원, 스크립트, 가로 스크롤을 금지한다.
- HTML은 data-screen-id="화면ID"인 단일 조각이며 CSS는 해당 ID 아래로 한정한다.
- 설명이 필요한 주요 블록 4~8개에 data-spec-id와 data-spec-label을 함께 넣는다.
- descriptions의 elementId·label은 HTML 속성과 정확히 일치해야 한다.
- sourceRefs는 입력 clauses에 실제 존재하는 REQ-### 또는 FEAT-###만 사용한다.
- 관점별 검토는 별도 단계이므로 reviews나 검토 의견을 생성하지 않는다.
- 설명문, Markdown, 코드펜스 없이 스키마를 만족하는 JSON 객체만 반환한다.`
};
