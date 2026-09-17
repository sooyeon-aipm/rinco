const { FEATURE_KEYS } = require("../feature-registry");

const PROMPT = `
FEATURE: PRD SECTION PROPOSALS

프로젝트명과 목표를 바탕으로 PRD의 5개 코어 섹션을 조립할 수 있는 초안과 선택 칩을 생성한다.
- 섹션은 background, goals, audience, requirements, journey 순서를 정확히 지킨다.
- title은 각각 배경 및 문제 정의, 목표 및 범위, 대상 사용자와 시나리오, 핵심 요구사항, 핵심 사용자 여정이다.
- draft는 해당 프로젝트에 맞는 한국어 2~4문장으로 작성한다.
- chips는 섹션별 3~5개이며 label은 짧고 content는 선택 시 초안에 반영할 구체 문장이다.
- requirements 섹션의 requirement 항목에는 REQ-001부터 중복 없이 ID를 부여한다.
- 프론트엔드에 특정 도메인 예시를 가정하지 않고 입력 프로젝트에 맞게 생성한다.
- 설명이나 Markdown 없이 OUTPUT SCHEMA를 만족하는 JSON 객체만 반환한다.
`.trim();

module.exports = { key: FEATURE_KEYS.PRD_SECTION_PROPOSALS, prompt: PROMPT };
