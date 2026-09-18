const assert = require("assert");
const { isQuotaExceededError, withApiKeyFallback } = require("./potens-client");

async function main() {
  assert.strictEqual(isQuotaExceededError({ statusCode: 429 }), true);
  assert.strictEqual(isQuotaExceededError({ statusCode: 500 }), false);
  assert.strictEqual(isQuotaExceededError({ code: "quota_exceeded" }), true);

  const attemptedKeys = [];
  const result = await withApiKeyFallback({
    apiKeys: ["primary", "fallback"],
    async request(apiKey) {
      attemptedKeys.push(apiKey);
      if (apiKey === "primary") {
        const error = new Error("quota exceeded");
        error.statusCode = 429;
        throw error;
      }
      return "success";
    }
  });
  assert.strictEqual(result, "success");
  assert.deepStrictEqual(attemptedKeys, ["primary", "fallback"]);

  const nonQuotaAttempts = [];
  await assert.rejects(() => withApiKeyFallback({
    apiKeys: ["primary", "fallback"],
    async request(apiKey) {
      nonQuotaAttempts.push(apiKey);
      const error = new Error("server error");
      error.statusCode = 500;
      throw error;
    }
  }));
  assert.deepStrictEqual(nonQuotaAttempts, ["primary"]);

  console.log("potens-client fallback tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
