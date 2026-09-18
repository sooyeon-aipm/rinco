const AI_TOKEN_LIMIT = 150000;

function toTokenCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

function firstTokenCount(...values) {
  for (const value of values) {
    const tokenCount = toTokenCount(value);
    if (tokenCount !== null) return tokenCount;
  }
  return null;
}

function getTotalTokens(tokenUsage) {
  if (!tokenUsage || typeof tokenUsage !== "object") return null;

  const total = firstTokenCount(tokenUsage.total_tokens, tokenUsage.totalTokens);
  if (total !== null) return total;

  const input = firstTokenCount(
    tokenUsage.input_tokens,
    tokenUsage.prompt_tokens,
    tokenUsage.inputTokens,
    tokenUsage.promptTokens
  );
  const output = firstTokenCount(
    tokenUsage.output_tokens,
    tokenUsage.completion_tokens,
    tokenUsage.outputTokens,
    tokenUsage.completionTokens
  );
  return input !== null && output !== null ? input + output : null;
}

function getUsedTokens(row) {
  return firstTokenCount(row?.used_tokens, row?.usedTokens) || 0;
}

function isAiUsageLimitReached(usedTokens, isUnlimited = false) {
  if (isUnlimited) return false;
  return getUsedTokens({ usedTokens }) >= AI_TOKEN_LIMIT;
}

function createAiUsageLimitError(usedTokens) {
  const error = new Error("AI 체험 사용량을 모두 사용했어요. 링코의 AI 기능을 체험해주셔서 감사합니다.");
  error.statusCode = 429;
  error.code = "ai_usage_limit_reached";
  error.usedTokens = getUsedTokens({ usedTokens });
  error.limitTokens = AI_TOKEN_LIMIT;
  return error;
}

function createMissingTokenUsageError() {
  const error = new Error("AI 사용량 정보를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.");
  error.statusCode = 502;
  error.code = "missing_ai_token_usage";
  return error;
}

async function getAiUsageStatus({ supabase, userId }) {
  const rows = await supabase.select(`/rest/v1/ai_usage?user_id=eq.${encodeURIComponent(userId)}&select=used_tokens,is_unlimited&limit=1`);
  const row = Array.isArray(rows) ? rows[0] : null;
  return {
    usedTokens: getUsedTokens(row),
    isUnlimited: Boolean(row?.is_unlimited)
  };
}

async function getAiUsage({ supabase, userId }) {
  const { usedTokens } = await getAiUsageStatus({ supabase, userId });
  return usedTokens;
}

async function addAiUsage({ supabase, userId, tokenUsage }) {
  const addedTokens = getTotalTokens(tokenUsage);
  if (addedTokens === null) throw createMissingTokenUsageError();

  const rows = await supabase.rpc("record_ai_token_usage", { added_tokens: addedTokens });
  const row = Array.isArray(rows) ? rows[0] : null;
  const nextUsedTokens = getUsedTokens(row);

  return { addedTokens, usedTokens: nextUsedTokens, isUnlimited: Boolean(row?.is_unlimited) };
}

module.exports = {
  AI_TOKEN_LIMIT,
  getTotalTokens,
  getUsedTokens,
  getAiUsageStatus,
  isAiUsageLimitReached,
  createAiUsageLimitError,
  getAiUsage,
  addAiUsage
};
