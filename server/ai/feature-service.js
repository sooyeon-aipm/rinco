const { FEATURE_KEYS, DOCUMENT_TYPES, REVIEW_ROLES } = require("./feature-registry");
const { buildRincoPrompt, RINCO_BASE_SYSTEM_PROMPT } = require("./prompts/rinco-base");
const projectChat = require("./prompts/project-chat");
const documentCreate = require("./prompts/document-create");
const roleReview = require("./prompts/role-review");
const reviewFeedback = require("./prompts/review-feedback");
const nextAction = require("./prompts/next-action");
const screenSpecProposal = require("./prompts/screen-spec-proposal");
const prdSectionProposals = require("./prompts/prd-section-proposals");
const { getDocumentPrompt } = require("./documents");
const { getOutputSchema } = require("./schemas");

const FEATURE_PROMPTS = Object.freeze({
  [FEATURE_KEYS.PROJECT_CHAT]: projectChat,
  [FEATURE_KEYS.DOCUMENT_CREATE]: documentCreate,
  [FEATURE_KEYS.ROLE_REVIEW]: roleReview,
  [FEATURE_KEYS.REVIEW_FEEDBACK]: reviewFeedback,
  [FEATURE_KEYS.NEXT_ACTION]: nextAction,
  [FEATURE_KEYS.SCREEN_SPEC_PROPOSAL]: screenSpecProposal,
  [FEATURE_KEYS.PRD_SECTION_PROPOSALS]: prdSectionProposals
});

function invalidRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = "invalid_ai_feature_request";
  return error;
}

function promptPartChars(value) {
  if (!value) return 0;
  return (typeof value === "string" ? value.trim() : JSON.stringify(value, null, 2)).length;
}

function buildContextMetrics(projectContext) {
  const sources = Array.isArray(projectContext.sources) ? projectContext.sources : [];
  return {
    sourceCount: sources.length,
    sourceTextChars: sources.reduce((total, source) => total + String(source?.excerpt || source?.extracted_text || "").length, 0),
    taskCount: Array.isArray(projectContext.tasks) ? projectContext.tasks.length : 0,
    reviewCount: Array.isArray(projectContext.reviews) ? projectContext.reviews.length : 0,
    handoffCount: projectContext.handoff ? 1 : 0,
    recentConversationCount: Array.isArray(projectContext.recentConversation) ? projectContext.recentConversation.length : 0
  };
}

function resolveFeature({ featureKey, documentType = "", role = "" }) {
  const feature = FEATURE_PROMPTS[featureKey];
  if (!feature) throw invalidRequest(`지원하지 않는 AI 기능입니다: ${featureKey || "미지정"}`);

  let document = null;
  let rolePrompt = "";
  let schemaKey = featureKey;

  if (featureKey === FEATURE_KEYS.DOCUMENT_CREATE) {
    if (!Object.values(DOCUMENT_TYPES).includes(documentType)) {
      throw invalidRequest(`지원하지 않는 문서 유형입니다: ${documentType || "미지정"}`);
    }
    document = getDocumentPrompt(documentType);
    schemaKey = documentType;
  }

  if (featureKey === FEATURE_KEYS.ROLE_REVIEW) {
    if (!Object.values(REVIEW_ROLES).includes(role)) {
      throw invalidRequest(`지원하지 않는 검토 역할입니다: ${role || "미지정"}`);
    }
    rolePrompt = roleReview.getRolePrompt(role);
  }

  const outputSchema = getOutputSchema(schemaKey);
  if (!outputSchema) throw invalidRequest(`출력 스키마를 찾을 수 없습니다: ${schemaKey}`);

  return { feature, document, rolePrompt, outputSchema };
}

function buildFeatureRequest({
  featureKey,
  documentType = "",
  role = "",
  projectContext = {},
  featureContext = {},
  userInput = "",
  includeOutputSchema = true
}) {
  if (!String(userInput || "").trim()) throw invalidRequest("AI 요청 내용이 필요합니다.");
  if (featureKey === FEATURE_KEYS.REVIEW_FEEDBACK && !featureContext.reviewItem) {
    throw invalidRequest("검토 피드백에는 reviewItem이 필요합니다.");
  }
  const resolved = resolveFeature({ featureKey, documentType, role });
  const combinedContext = Object.keys(featureContext).length
    ? { ...projectContext, featureContext }
    : projectContext;
  const prompt = buildRincoPrompt({
    featurePrompt: resolved.feature.prompt,
    documentPrompt: resolved.document?.prompt || "",
    rolePrompt: resolved.rolePrompt,
    projectContext: combinedContext,
    userInput: String(userInput).trim(),
    outputSchema: includeOutputSchema ? resolved.outputSchema.schema : ""
  });

  return {
    featureKey,
    documentType: resolved.document?.documentType || null,
    role: role || null,
    prompt,
    outputSchema: resolved.outputSchema,
    diagnostics: {
      basePromptChars: RINCO_BASE_SYSTEM_PROMPT.length,
      featurePromptChars: promptPartChars(resolved.feature.prompt),
      documentPromptChars: promptPartChars(resolved.document?.prompt || ""),
      outputSchemaChars: promptPartChars(resolved.outputSchema.schema),
      projectContextChars: promptPartChars(combinedContext),
      userInputChars: String(userInput).trim().length,
      finalPromptChars: prompt.length,
      context: buildContextMetrics(projectContext)
    }
  };
}

module.exports = { FEATURE_PROMPTS, resolveFeature, buildFeatureRequest };
