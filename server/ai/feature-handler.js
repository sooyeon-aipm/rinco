const { createSupabaseRestClient } = require("./supabase-rest");
const { buildProjectContext } = require("./context-builder");
const { buildFeatureRequest } = require("./feature-service");
const { callAI } = require("./potens-client");
const { parseStructuredOutput } = require("./structured-output");

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
}

async function resolveProjectContext({ body, user, authorization, config }) {
  const projectId = String(body.projectId || "");
  if (authorization && !user.isGuest && isUuid(projectId)) {
    const supabase = createSupabaseRestClient({
      baseUrl: config.supabaseUrl,
      anonKey: config.supabaseAnonKey,
      authorization
    });
    return buildProjectContext({ supabase, projectId, userId: user.id, conversationId: "" });
  }
  return body.projectContext && typeof body.projectContext === "object" ? body.projectContext : {};
}

async function runFeature({ body, user, authorization, config }) {
  const userInput = String(body.userInput || "").trim();
  if (userInput.length < 2 || userInput.length > 12000) {
    const error = new Error("AI 기능 요청 내용이 올바르지 않습니다.");
    error.statusCode = 400;
    throw error;
  }

  const projectContext = await resolveProjectContext({ body, user, authorization, config });
  const request = buildFeatureRequest({
    featureKey: String(body.featureKey || ""),
    documentType: String(body.documentType || ""),
    role: String(body.role || ""),
    projectContext,
    featureContext: body.featureContext && typeof body.featureContext === "object" ? body.featureContext : {},
    userInput,
    includeOutputSchema: true
  });
  let result = await callAI({
    prompt: request.prompt,
    model: String(body.model || "claude-4-6-sonnet"),
    apiKey: config.potensApiKey
  });

  try {
    return {
      featureKey: request.featureKey,
      data: parseStructuredOutput(result.message, request.outputSchema),
      token_usage: result.tokenUsage
    };
  } catch (_) {
    result = await callAI({
      prompt: `${request.prompt}\n\nIMPORTANT: 이전 응답의 형식이 유효하지 않았습니다. 설명, Markdown 코드 펜스, 주석 없이 OUTPUT SCHEMA를 정확히 만족하는 JSON 객체만 반환하세요.`,
      model: String(body.model || "claude-4-6-sonnet"),
      apiKey: config.potensApiKey
    });
    try {
      return {
        featureKey: request.featureKey,
        data: parseStructuredOutput(result.message, request.outputSchema),
        token_usage: result.tokenUsage
      };
    } catch (error) {
      error.statusCode = 502;
      throw error;
    }
  }
}

module.exports = { runFeature };
