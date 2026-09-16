const { FEATURE_KEYS } = require("../feature-registry");
const { RINCO_WORKFLOW_CONTRACT } = require("./workflow-contract");

const DOCUMENT_CREATE_PROMPT = `
FEATURE: DOCUMENT CREATE
- 선택된 문서 유형의 핵심 초안만 작성한다.
- 요구사항은 짧고 검증 가능하게 작성한다.
- 관점별 검토는 별도 단계이며 문서 생성에 포함하지 않는다.

${RINCO_WORKFLOW_CONTRACT}
`.trim();

module.exports = { key: FEATURE_KEYS.DOCUMENT_CREATE, prompt: DOCUMENT_CREATE_PROMPT };
