const { FEATURE_KEYS } = require("../feature-registry");
const { RINCO_WORKFLOW_CONTRACT } = require("./workflow-contract");

const DOCUMENT_CREATE_PROMPT = `
FEATURE: DOCUMENT CREATE AI

목적
- 사용자가 직접 작성·수정하고 협업에 사용하는 실제 업무 문서를 만든다.
- 공통 작성 원칙 위에 선택된 documentType의 DOCUMENT PROMPT와 OUTPUT SCHEMA를 적용한다.

작성 규칙
- PROJECT CONTEXT와 USER INPUT에 확인된 내용만 확정 사실로 작성한다.
- 정보가 부족한 항목은 임의로 채우지 않고 openQuestions 또는 확인 필요 항목으로 분리한다.
- 기존 문서가 제공되면 문서의 의도와 확인된 내용을 보존하고 요청된 범위만 수정한다.
- 요구사항은 검증 가능하게 작성하고, 주어·조건·행동·결과가 드러나게 한다.
- 제안 내용은 확정 요구사항이나 결정사항으로 섞지 않는다.
- 문서 간 연결이 필요한 경우 관련 요구사항, 화면, 태스크 또는 검토 항목을 식별 가능한 형태로 참조한다.
- 선택된 documentType이 없거나 지원되지 않으면 문서를 생성하지 말고 지원 타입을 안내한다.

${RINCO_WORKFLOW_CONTRACT}
`.trim();

module.exports = { key: FEATURE_KEYS.DOCUMENT_CREATE, prompt: DOCUMENT_CREATE_PROMPT };
