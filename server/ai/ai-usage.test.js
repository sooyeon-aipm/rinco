const assert = require("assert");
const {
  AI_TOKEN_LIMIT,
  getTotalTokens,
  getUsedTokens,
  getAiUsageStatus,
  isAiUsageLimitReached,
  createAiUsageLimitError,
  getAiUsage,
  addAiUsage
} = require("./ai-usage");

async function main() {
  assert.strictEqual(AI_TOKEN_LIMIT, 150000);
  assert.strictEqual(getTotalTokens({ total_tokens: 13054, prompt_tokens: 11373, completion_tokens: 1681 }), 13054);
  assert.strictEqual(getTotalTokens({ input_tokens: 11373, output_tokens: 1681 }), 13054);
  assert.strictEqual(getTotalTokens({ prompt_tokens: 11373 }), null);
  assert.strictEqual(getTotalTokens(null), null);
  assert.strictEqual(getUsedTokens({ used_tokens: 90000 }), 90000);
  assert.strictEqual(getUsedTokens(null), 0);
  assert.strictEqual(isAiUsageLimitReached(149999), false);
  assert.strictEqual(isAiUsageLimitReached(150000), true);
  assert.strictEqual(isAiUsageLimitReached(150000, true), false);

  const error = createAiUsageLimitError(150000);
  assert.strictEqual(error.statusCode, 429);
  assert.strictEqual(error.code, "ai_usage_limit_reached");

  const calls = [];
  const supabase = {
    async select() {
      return [{ used_tokens: 140000, is_unlimited: true }];
    },
    async rpc(...args) {
      calls.push(args);
      return [{ used_tokens: 153054, is_unlimited: true }];
    }
  };
  assert.strictEqual(await getAiUsage({ supabase, userId: "user-1" }), 140000);
  assert.deepStrictEqual(await getAiUsageStatus({ supabase, userId: "user-1" }), { usedTokens: 140000, isUnlimited: true });
  assert.deepStrictEqual(
    await addAiUsage({ supabase, userId: "user-1", tokenUsage: { total_tokens: 13054 } }),
    { addedTokens: 13054, usedTokens: 153054, isUnlimited: true }
  );
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0][0], "record_ai_token_usage");
  assert.strictEqual(calls[0][1].added_tokens, 13054);

  console.log("ai-usage tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
