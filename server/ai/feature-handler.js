const { createSupabaseRestClient } = require("./supabase-rest");
const { buildProjectContext } = require("./context-builder");
const { buildFeatureRequest } = require("./feature-service");
const { callAI, callAIStream } = require("./potens-client");
const { parseStructuredOutput } = require("./structured-output");

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
}

async function callFeatureAI({ prompt, model, apiKeys, stream, onStreamEvent }) {
  if (!stream) return callAI({ prompt, model, apiKeys });
  let message = "";
  const result = await callAIStream({
    prompt,
    model,
    apiKeys,
    onText(text) {
      message += text;
      onStreamEvent?.({ type: "text" });
    }
  });
  onStreamEvent?.({ type: "end" });
  return { message, tokenUsage: result.tokenUsage };
}

function createPerfRequestId(value, type) {
  const supplied = String(value || "").trim();
  if (/^[a-zA-Z0-9_-]{1,80}$/.test(supplied)) return supplied;
  const prefix = String(type || "feature").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 30) || "feature";
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function perfLog(perf, stage, details = {}) {
  if (!perf) return;
  console.log(`[AI PERF][${perf.type}][${perf.requestId}] ${stage}`, details);
}

function perfElapsed(perf, timestamp = Date.now()) {
  return perf ? timestamp - perf.startedAt : null;
}

function structuredOutputFailureDetails(error) {
  return {
    errorType: error.code || "unknown",
    validationErrors: Array.isArray(error.validationErrors) ? error.validationErrors.slice(0, 10) : []
  };
}

function numericTokenUsage(tokenUsage) {
  if (!tokenUsage || typeof tokenUsage !== "object") return null;
  const result = {};
  Object.entries(tokenUsage).forEach(([key, value]) => {
    if (typeof value === "number" && Number.isFinite(value)) result[key] = value;
  });
  return Object.keys(result).length ? result : null;
}

function mergeTokenUsage(...usages) {
  const merged = {};
  usages.forEach((usage) => {
    const numeric = numericTokenUsage(usage);
    if (!numeric) return;
    Object.entries(numeric).forEach(([key, value]) => {
      merged[key] = (merged[key] || 0) + value;
    });
  });
  return Object.keys(merged).length ? merged : null;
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

function compactSource(source) {
  const text = String(source?.excerpt || source?.extracted_text || "").trim();
  return {
    id: source?.id || "",
    name: source?.name || source?.file_name || "",
    type: source?.type || source?.file_type || "",
    excerpt: text.slice(0, 800)
  };
}

function compactDocument(document) {
  if (!document) return null;
  return {
    id: document.id || "",
    title: document.title || "",
    type: document.type || document.docType || "",
    version: document.version || "",
    overview: String(document.overview || "").slice(0, 400),
    userFlow: String(document.userFlow || document.flow || "").slice(0, 400),
    requirements: (document.requirements || []).slice(0, 6).map((item) => ({
      code: item.code || item.id || "",
      title: String(item.title || "").slice(0, 120),
      body: String(item.body || item.description || "").slice(0, 250),
      confirmed: Boolean(item.confirmed)
    }))
  };
}

function selectGenerationContext(projectContext, body) {
  const base = {
    project: projectContext.project || null,
    user: projectContext.user || null
  };
  if (body.documentType === "prd") {
    return { ...base, sources: (projectContext.sources || []).slice(0, 2).map(compactSource) };
  }
  if (body.documentType === "feature_spec") {
    return { ...base, latestDocument: compactDocument(projectContext.latestDocument) };
  }
  if (body.documentType === "screen_spec" || body.featureKey === "screen_spec_proposal") {
    return base;
  }
  if (body.featureKey === "role_review") {
    return base;
  }
  return projectContext;
}

async function runFeature({ body, user, authorization, config, diagnosticRequestId = "", onTokenUsage }) {
  const userInput = String(body.userInput || "").trim();
  if (userInput.length < 2 || userInput.length > 12000) {
    const error = new Error("AI 기능 요청 내용이 올바르지 않습니다.");
    error.statusCode = 400;
    throw error;
  }

  const resolvedProjectContext = await resolveProjectContext({ body, user, authorization, config });
  const projectContext = selectGenerationContext(resolvedProjectContext, body);
  const request = buildFeatureRequest({
    featureKey: String(body.featureKey || ""),
    documentType: String(body.documentType || ""),
    role: String(body.role || ""),
    projectContext,
    featureContext: body.featureContext && typeof body.featureContext === "object" ? body.featureContext : {},
    userInput,
    includeOutputSchema: true
  });
  const perfType = request.documentType || request.featureKey || "feature";
  const perf = {
    type: perfType,
    requestId: createPerfRequestId(diagnosticRequestId, perfType),
    startedAt: Date.now(),
    firstChunkAt: null,
    chunkCount: 0
  };
  const model = String(body.model || "claude-4-6-sonnet");
  const stream = body.documentType === "screen_spec" || body.documentType === "prd" || body.documentType === "feature_spec";
  perfLog(perf, "request_start", {
    endpoint: stream ? "/api/chat-stream" : "/api/chat",
    model,
    ...request.diagnostics
  });

  let result;
  try {
    result = await callFeatureAI({
      prompt: request.prompt,
      model,
      apiKeys: config.potensApiKeys,
      stream,
      onStreamEvent(event) {
        if (!perf || event.type !== "text") return;
        perf.chunkCount += 1;
        if (!perf.firstChunkAt) {
          perf.firstChunkAt = Date.now();
          perfLog(perf, "stream_first_chunk", { elapsedMs: perfElapsed(perf, perf.firstChunkAt) });
        }
      }
    });
  } catch (error) {
    perfLog(perf, "initial_request_failed", {
      endpoint: stream ? "/api/chat-stream" : "/api/chat",
      elapsedMs: perfElapsed(perf),
      httpStatus: error.statusCode || null,
      errorType: error.code || "request_failed"
    });
    throw error;
  }
  await onTokenUsage?.(result.tokenUsage);
  perfLog(perf, "initial_stream_complete", {
    endpoint: stream ? "/api/chat-stream" : "/api/chat",
    elapsedMs: perfElapsed(perf),
    firstChunkMs: perf?.firstChunkAt ? perf.firstChunkAt - perf.startedAt : null,
    textChunkCount: perf?.chunkCount || 0,
    outputChars: String(result.message || "").length,
    tokenUsage: numericTokenUsage(result.tokenUsage),
    httpStatus: "unavailable_on_success"
  });
  let totalTokenUsage = numericTokenUsage(result.tokenUsage);

  try {
    const data = parseStructuredOutput(result.message, request.outputSchema);
    perfLog(perf, "initial_parse_and_validation_success", { elapsedMs: perfElapsed(perf) });
    perfLog(perf, "request_complete", {
      elapsedMs: perfElapsed(perf),
      retried: false,
      tokenUsage: totalTokenUsage
    });
    return {
      featureKey: request.featureKey,
      data,
      token_usage: totalTokenUsage
    };
  } catch (error) {
    perfLog(perf, "initial_parse_or_validation_failed", {
      elapsedMs: perfElapsed(perf),
      ...structuredOutputFailureDetails(error)
    });
    if (body.documentType === "screen_spec") {
      console.error("[screen_spec] structured output validation failed", {
        code: error.code || "UNKNOWN",
        validationErrors: error.validationErrors || []
      });
      error.statusCode = 502;
      throw error;
    }
    const retryStartedAt = Date.now();
    perfLog(perf, "retry_start", { endpoint: "/api/chat", elapsedMs: perfElapsed(perf, retryStartedAt) });
    try {
      result = await callAI({
        prompt: `${request.prompt}\n\nIMPORTANT: 이전 응답의 형식이 유효하지 않았습니다. 설명, Markdown 코드 펜스, 주석 없이 OUTPUT SCHEMA를 정확히 만족하는 JSON 객체만 반환하세요.`,
        model,
        apiKeys: config.potensApiKeys
      });
    } catch (retryError) {
      perfLog(perf, "retry_request_failed", {
        endpoint: "/api/chat",
        elapsedMs: Date.now() - retryStartedAt,
        httpStatus: retryError.statusCode || null,
        errorType: retryError.code || "request_failed"
      });
      throw retryError;
    }
    await onTokenUsage?.(result.tokenUsage);
    perfLog(perf, "retry_response_received", {
      endpoint: "/api/chat",
      elapsedMs: Date.now() - retryStartedAt,
      outputChars: String(result.message || "").length,
      tokenUsage: numericTokenUsage(result.tokenUsage),
      httpStatus: "unavailable_on_success"
    });
    totalTokenUsage = mergeTokenUsage(totalTokenUsage, result.tokenUsage);
    try {
      const data = parseStructuredOutput(result.message, request.outputSchema);
      perfLog(perf, "retry_parse_and_validation_success", { elapsedMs: Date.now() - retryStartedAt });
      perfLog(perf, "request_complete", {
        elapsedMs: perfElapsed(perf),
        retried: true,
        tokenUsage: totalTokenUsage
      });
      return {
        featureKey: request.featureKey,
        data,
        token_usage: totalTokenUsage
      };
    } catch (error) {
      perfLog(perf, "retry_parse_or_validation_failed", {
        elapsedMs: Date.now() - retryStartedAt,
        ...structuredOutputFailureDetails(error)
      });
      error.statusCode = 502;
      throw error;
    }
  }
}

module.exports = { runFeature };
