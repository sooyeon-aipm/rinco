function toConversationTitle(message) {
  return message.trim().replace(/\s+/g, " ").slice(0, 80) || "새 프로젝트 대화";
}

async function getOrCreateConversation({ supabase, projectId, userId, conversationId, message }) {
  if (conversationId) {
    const rows = await supabase.select(`/rest/v1/ai_conversations?select=id,project_id,user_id&id=eq.${encodeURIComponent(conversationId)}&project_id=eq.${encodeURIComponent(projectId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`);
    if (rows?.[0]) return rows[0];
    const error = new Error("대화 세션에 접근할 수 없습니다.");
    error.statusCode = 403;
    throw error;
  }

  const rows = await supabase.insert("ai_conversations", {
    project_id: projectId,
    user_id: userId,
    title: toConversationTitle(message)
  });
  return rows?.[0];
}

async function getRecentMessages({ supabase, conversationId, limit = 10 }) {
  if (!conversationId) return [];
  const rows = await supabase.select(`/rest/v1/ai_messages?select=role,body,created_at&conversation_id=eq.${encodeURIComponent(conversationId)}&order=created_at.desc&limit=${limit}`);
  return Array.isArray(rows) ? rows.reverse() : [];
}

function saveMessage({ supabase, conversationId, role, body, model = null }) {
  return supabase.insert("ai_messages", { conversation_id: conversationId, role, body, model });
}

function touchConversation({ supabase, conversationId }) {
  return supabase.update("ai_conversations", `id=eq.${encodeURIComponent(conversationId)}`, { updated_at: new Date().toISOString() });
}

module.exports = { getOrCreateConversation, getRecentMessages, saveMessage, touchConversation };
