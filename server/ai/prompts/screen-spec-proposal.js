const { FEATURE_KEYS } = require("../feature-registry");
const { RINCO_WORKFLOW_CONTRACT } = require("./workflow-contract");

const SCREEN_SPEC_PROPOSAL_PROMPT = `
FEATURE: SCREEN SPECIFICATION SCREEN LIST PROPOSAL

목적
- 확인된 PRD와 기능명세서에서 화면설계서 작성 대상이 될 화면 후보 목록만 제안한다.
- 이 단계에서는 개별 화면설계서, HTML, CSS, 컴포넌트 명세를 생성하지 않는다.

제안 규칙
- featureContext.documents의 현재 문서 내용에 근거한다.
- 사용자 흐름상 구분되는 실제 화면 단위만 제안하고, 근거 없는 화면은 만들지 않는다.
- name은 사용자가 알아보기 쉬운 한국어 화면명으로 작성한다.
- purpose는 해당 화면이 필요한 이유와 사용자의 핵심 행동을 간결하게 작성한다.
- path는 문서에서 확인할 수 있을 때만 작성하고, 확인할 수 없으면 빈 문자열로 둔다.
- traceId는 제안 순서에 따라 SCR-001부터 중복 없이 부여한다.
- sourceRefs에는 featureContext.documents에 제공된 ref 또는 traceRefs만 사용한다. 없는 참조를 만들지 않는다.
- 핵심 사용자 흐름에 필요한 화면만 3~8개 제안한다.
- 화면의 포함 여부, 순서, 앱 관리 ID는 결정하거나 출력하지 않는다. 이는 사용자가 보정하고 앱이 관리한다.
- 설명이나 Markdown 없이 OUTPUT SCHEMA를 만족하는 JSON 객체만 반환한다.

${RINCO_WORKFLOW_CONTRACT}
`.trim();

module.exports = { key: FEATURE_KEYS.SCREEN_SPEC_PROPOSAL, prompt: SCREEN_SPEC_PROPOSAL_PROMPT };
