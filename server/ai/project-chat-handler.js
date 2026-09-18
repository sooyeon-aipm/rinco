const { createSupabaseRestClient } = require("./supabase-rest");
const { buildProjectContext } = require("./context-builder");
const { getOrCreateConversation, saveMessage, touchConversation } = require("./conversation-repository");
const { callAIStream } = require("./potens-client");
const { buildFeatureRequest } = require("./feature-service");
const { FEATURE_KEYS } = require("./feature-registry");

function writeSse(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
}

function buildLocalContext(body) {
  const supplied = body.projectContext && typeof body.projectContext === "object" ? body.projectContext : {};
  const list = (value, limit) => Array.isArray(value) ? value.slice(0, limit) : [];
  return {
    project: {
      name: String(supplied.project?.name || body.projectName || "").slice(0, 200),
      goal: String(supplied.project?.goal || body.projectGoal || "").slice(0, 1200),
      status: String(supplied.project?.status || "local").slice(0, 50)
    },
    user: supplied.user && typeof supplied.user === "object" ? supplied.user : null,
    latestDocument: supplied.latestDocument && typeof supplied.latestDocument === "object" ? supplied.latestDocument : null,
    tasks: list(supplied.tasks, 8),
    reviews: list(supplied.reviews, 8),
    handoff: supplied.handoff && typeof supplied.handoff === "object" ? supplied.handoff : null,
    sources: list(supplied.sources, 3),
    recentConversation: list(supplied.recentConversation, 10)
  };
}

async function handleProjectChat({ req, res, body, user, authorization, config, onTokenUsage }) {
  const projectId = String(body.projectId || "");
  const conversationId = body.conversationId ? String(body.conversationId) : "";
  const message = String(body.message || "").trim();
  const model = String(body.model || "claude-4-6-sonnet");

  if (!isUuid(projectId) || (conversationId && !isUuid(conversationId)) || message.length < 2 || message.length > 4000) {
    const error = new Error("프로젝트 AI 요청 형식이 올바르지 않습니다.");
    error.statusCode = 400;
    throw error;
  }

  let context = null;
  let activeConversationId = conversationId;
  let supabase = null;

  try {
    if (config.supabaseUrl && config.supabaseAnonKey && authorization) {
      supabase = createSupabaseRestClient({ baseUrl: config.supabaseUrl, anonKey: config.supabaseAnonKey, authorization });
      const conversation = await getOrCreateConversation({ supabase, projectId, userId: user.id, conversationId, message });
      if (conversation?.id) {
        activeConversationId = conversation.id;
        context = await buildProjectContext({ supabase, projectId, userId: user.id, conversationId: conversation.id });
        await saveMessage({ supabase, conversationId: conversation.id, role: "user", body: message }).catch(() => null);
      }
    }
  } catch (err) {
    console.warn("[Project Chat] Supabase 대화 세션 조회 실패 -> 기본 컨텍스트로 계속 진행:", err.message);
  }

  if (!context) {
    context = buildLocalContext(body);
  }

  const { prompt } = buildFeatureRequest({
    featureKey: FEATURE_KEYS.PROJECT_CHAT,
    projectContext: context,
    userInput: message,
    includeOutputSchema: false
  });

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive"
  });

  let answer = "";
  try {
    const result = await callAIStream({
      prompt,
      model,
      apiKeys: config.potensApiKeys,
      onText: (text) => {
        answer += text;
        writeSse(res, { type: "text", text });
      }
    });
    await onTokenUsage?.(result.tokenUsage);

    if (answer.trim() && supabase && activeConversationId) {
      try {
        await saveMessage({ supabase, conversationId: activeConversationId, role: "assistant", body: answer, model });
        await touchConversation({ supabase, conversationId: activeConversationId });
      } catch (_) {
        console.warn("[Project Chat] 대화 답변 저장에 실패했습니다.");
      }
    }
    writeSse(res, { type: "done", token_usage: result.tokenUsage, conversation_id: activeConversationId || null });
    res.end();
  } catch (error) {
    console.error("[Project Chat] AI 응답 실패", {
      status: error.statusCode || 502,
      message: error.message
    });
    writeSse(res, {
      type: "error",
      status: error.statusCode || 502,
      code: "ai_generation_failed",
      message: "AI 응답 생성에 실패했습니다."
    });
    res.end();
  }
}

module.exports = { handleProjectChat };
