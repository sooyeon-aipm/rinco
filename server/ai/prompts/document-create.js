const { FEATURE_KEYS } = require("../feature-registry");
const { RINCO_WORKFLOW_CONTRACT } = require("./workflow-contract");

const DOCUMENT_CREATE_PROMPT = `
FEATURE: DOCUMENT CREATE
- 선택된 문서 유형의 핵심 초안만 만든다.
- 확인된 내용만 확정하고 부족한 정보는 openQuestions에 둔다.
- 요구사항은 짧고 검증 가능하게 작성한다.
- 관점별 검토는 문서 생성에 포함하지 않는다.

${RINCO_WORKFLOW_CONTRACT}
`.trim();

module.exports = { key: FEATURE_KEYS.DOCUMENT_CREATE, prompt: DOCUMENT_CREATE_PROMPT };
