const https = require("https");

function requestJson({ baseUrl, anonKey, authorization, method = "GET", path, body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body === undefined ? null : JSON.stringify(body);
    const request = https.request({
      hostname: url.hostname,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method,
      headers: {
        apikey: anonKey,
        Authorization: authorization,
        Accept: "application/json",
        ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
        ...headers
      }
    }, (response) => {
      let raw = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { raw += chunk; });
      response.on("end", () => {
        let data = null;
        try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = raw; }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const error = new Error(data?.message || data?.hint || `Supabase HTTP ${response.statusCode}`);
          error.statusCode = response.statusCode;
          return reject(error);
        }
        resolve(data);
      });
    });
    request.setTimeout(8000, () => {
      const error = new Error("Supabase 응답 시간이 초과되었습니다.");
      error.statusCode = 504;
      request.destroy(error);
    });
    request.on("error", reject);
    if (payload) request.write(payload);
    request.end();
  });
}

function createSupabaseRestClient({ baseUrl, anonKey, authorization }) {
  const request = (method, path, body, headers) => requestJson({ baseUrl, anonKey, authorization, method, path, body, headers });

  return {
    select(path) {
      return request("GET", path, undefined, { Prefer: "return=representation" });
    },
    insert(table, payload) {
      return request("POST", `/rest/v1/${table}`, payload, { Prefer: "return=representation" });
    },
    update(table, filters, payload) {
      return request("PATCH", `/rest/v1/${table}?${filters}`, payload, { Prefer: "return=minimal" });
    },
    rpc(functionName, payload) {
      return request("POST", `/rest/v1/rpc/${functionName}`, payload, { Prefer: "return=representation" });
    }
  };
}

module.exports = { createSupabaseRestClient };
