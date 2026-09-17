const FEATURE_KEYS = Object.freeze({
  PROJECT_CHAT: "project_chat",
  DOCUMENT_CREATE: "document_create",
  ROLE_REVIEW: "role_review",
  REVIEW_FEEDBACK: "review_feedback",
  NEXT_ACTION: "next_action",
  SCREEN_SPEC_PROPOSAL: "screen_spec_proposal",
  PRD_SECTION_PROPOSALS: "prd_section_proposals"
});

const DOCUMENT_TYPES = Object.freeze({
  PRD: "prd",
  FEATURE_SPEC: "feature_spec",
  SCREEN_SPEC: "screen_spec"
});

const REVIEW_ROLES = Object.freeze({
  PM: "pm",
  DESIGNER: "designer",
  DEVELOPER: "developer",
  QA: "qa"
});

const FEATURE_DEFINITIONS = Object.freeze({
  [FEATURE_KEYS.PROJECT_CHAT]: { label: "프로젝트 채팅", requires: [], promptModule: "./prompts/project-chat", schemaModule: "./schemas/project-chat" },
  [FEATURE_KEYS.DOCUMENT_CREATE]: { label: "문서 작성", requires: ["documentType"], promptModule: "./prompts/document-create", documentModule: "./documents", schemaModule: "./schemas" },
  [FEATURE_KEYS.ROLE_REVIEW]: { label: "직군별 검토", requires: ["role"], promptModule: "./prompts/role-review", schemaModule: "./schemas/role-review" },
  [FEATURE_KEYS.REVIEW_FEEDBACK]: { label: "검토 피드백", requires: ["reviewItem"], promptModule: "./prompts/review-feedback", schemaModule: "./schemas/review-feedback" },
  [FEATURE_KEYS.NEXT_ACTION]: { label: "다음 업무 추천", requires: [], promptModule: "./prompts/next-action", schemaModule: "./schemas/next-action" },
  [FEATURE_KEYS.SCREEN_SPEC_PROPOSAL]: { label: "화면 목록 제안", requires: [], promptModule: "./prompts/screen-spec-proposal", schemaModule: "./schemas/screen-spec-proposal" },
  [FEATURE_KEYS.PRD_SECTION_PROPOSALS]: { label: "PRD 섹션 제안", requires: [], promptModule: "./prompts/prd-section-proposals", schemaModule: "./schemas/prd-section-proposals" }
});

function getFeatureDefinition(featureKey) {
  return FEATURE_DEFINITIONS[featureKey] || null;
}

module.exports = { FEATURE_KEYS, DOCUMENT_TYPES, REVIEW_ROLES, FEATURE_DEFINITIONS, getFeatureDefinition };
