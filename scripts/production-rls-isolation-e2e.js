const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const productionUrl = "https://rinco-ten.vercel.app";
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function credentialsFrom(fileName, emailKey, passwordKey) {
  const envPath = path.resolve(__dirname, "..", fileName);
  if (!fs.existsSync(envPath)) throw new Error(`${fileName} 파일을 찾을 수 없습니다.`);
  const values = Object.fromEntries(fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }));
  if (!values[emailKey] || !values[passwordKey]) throw new Error(`${fileName}에 QA 인증 정보가 없습니다.`);
  return { email: values[emailKey], password: values[passwordKey] };
}

async function poll(callback, timeout = 15000, message = "검증 응답 시간이 초과되었습니다.") {
  const expiresAt = Date.now() + timeout;
  while (Date.now() < expiresAt) {
    try {
      const result = await callback();
      if (result) return result;
    } catch (_) {}
    await wait(200);
  }
  throw new Error(message);
}

async function openAuthenticatedBrowser(credentials, debugPort) {
  const profileDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "rinco-rls-qa-"));
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--disable-background-networking",
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profileDirectory}`, `${productionUrl}/#/home`
  ], { stdio: "ignore", windowsHide: true });
  let socket;
  const consoleErrors = [];
  try {
    const target = await poll(async () => {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      return (await response.json()).find((item) => item.type === "page" && item.url.startsWith(productionUrl));
    }, 20000, "운영 브라우저를 시작하지 못했습니다.");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const callback = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) callback.reject(new Error(message.error.message)); else callback.resolve(message.result);
      } else if (message.method === "Runtime.exceptionThrown") {
        consoleErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        consoleErrors.push(message.params.args.map((item) => item.value || item.description || "").join(" "));
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      sequence += 1;
      pending.set(sequence, { resolve, reject });
      socket.send(JSON.stringify({ id: sequence, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    await send("Runtime.enable");
    await send("Log.enable");
    await poll(() => evaluate("Boolean(window.LingoSupabase && document.querySelector('[data-auth-open]'))"));
    await evaluate("document.querySelector('[data-auth-open]').click(); true");
    await poll(() => evaluate("Boolean(document.querySelector('[data-auth-form]'))"));
    await evaluate(`(() => { const form = document.querySelector('[data-auth-form]'); form.elements.email.value = ${JSON.stringify(credentials.email)}; form.elements.password.value = ${JSON.stringify(credentials.password)}; form.requestSubmit(); return true; })()`);
    const user = await poll(() => evaluate("window.LingoSupabase.getUser?.() && ({ id: LingoSupabase.getUser().id, email: LingoSupabase.getUser().email })"), 25000, "QA 로그인에 실패했습니다.");
    return {
      evaluate,
      user,
      errors: consoleErrors,
      async close() {
        try { socket?.close(); } catch (_) {}
        edge.kill();
        await wait(300);
        try { fs.rmSync(profileDirectory, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (_) {}
      }
    };
  } catch (error) {
    try { socket?.close(); } catch (_) {}
    edge.kill();
    throw error;
  }
}

async function main() {
  const qa1Credentials = credentialsFrom(".env.qa", "RINCO_QA_EMAIL", "RINCO_QA_PASSWORD");
  const qa2Credentials = credentialsFrom(".env.qa2", "RINCO_QA2_EMAIL", "RINCO_QA2_PASSWORD");
  let qa1;
  let qa2;
  try {
    qa1 = await openAuthenticatedBrowser(qa1Credentials, 9352);
    const projectName = `RLS Isolation ${new Date().toISOString().replace(/[:.]/g, "-")}`;
    await qa1.evaluate("document.querySelector('[data-start]').click(); true");
    await poll(() => qa1.evaluate("location.hash === '#/onboarding-project'"));
    await qa1.evaluate(`(() => { document.querySelector('#projectName').value = ${JSON.stringify(projectName)}; document.querySelector('#projectGoal').value = '두 일반 사용자 간 Supabase RLS 격리 검증'; document.querySelector('[data-next]').click(); return true; })()`);
    await poll(() => qa1.evaluate("location.hash === '#/onboarding-role'"));
    await qa1.evaluate("(() => { document.querySelector('#userName').value = 'Rinco QA 1'; document.querySelector('#responsibility').value = 'RLS 검증'; const role = document.querySelector('[data-choice-group=role] .choice'); if (role.getAttribute('aria-pressed') !== 'true') role.click(); document.querySelector('[data-create-project]').click(); return true; })()");
    await poll(() => qa1.evaluate("location.hash === '#/dashboard' && Boolean(LingoStore.get().project?.id)"), 30000, "QA1 프로젝트 저장에 실패했습니다.");
    const ownerProject = await qa1.evaluate("({ id: LingoStore.get().project.id, name: LingoStore.get().project.name, goal: LingoStore.get().project.goal })");
    await poll(() => qa1.evaluate("LingoSupabase.listProjects().then((rows) => rows.some((row) => row.id === LingoStore.get().project.id))"), 15000, "QA1 프로젝트 DB 조회에 실패했습니다.");

    qa2 = await openAuthenticatedBrowser(qa2Credentials, 9353);
    assert.notEqual(qa1.user.id, qa2.user.id);
    const isolation = await qa2.evaluate(`(async () => {
      const projectId = ${JSON.stringify(ownerProject.id)};
      const token = await LingoSupabase.getAccessToken();
      const base = window.ENV.SUPABASE_URL;
      const headers = { apikey: window.ENV.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'return=representation' };
      const request = async (method, body) => {
        const response = await fetch(base + '/rest/v1/projects?id=eq.' + projectId + '&select=id,name,goal', { method, headers, body: body ? JSON.stringify(body) : undefined });
        return { status: response.status, rows: await response.json() };
      };
      return {
        read: await request('GET'),
        update: await request('PATCH', { goal: 'unauthorized-change-must-not-persist' }),
        remove: await request('DELETE'),
        clientLoad: await LingoSupabase.loadWorkspace(projectId)
      };
    })()`);
    assert.deepEqual(isolation.read, { status: 200, rows: [] });
    assert.deepEqual(isolation.update, { status: 200, rows: [] });
    assert.deepEqual(isolation.remove, { status: 200, rows: [] });
    assert.equal(isolation.clientLoad, false);

    const ownerAfter = await qa1.evaluate(`LingoSupabase.listProjects().then((rows) => rows.find((row) => row.id === ${JSON.stringify(ownerProject.id)}) || null)`);
    assert.equal(ownerAfter.name, ownerProject.name);
    assert.equal(ownerAfter.goal, ownerProject.goal);
    assert.deepEqual(qa1.errors.filter((message) => !/ResizeObserver loop/i.test(message)), []);
    assert.deepEqual(qa2.errors.filter((message) => !/ResizeObserver loop/i.test(message)), []);
    console.log(JSON.stringify({ result: "PASS", checks: ["qa1_ui_login", "qa2_ui_login", "qa1_project_create", "qa2_read_denied", "qa2_update_denied", "qa2_delete_denied", "qa2_load_workspace_denied", "qa1_data_unchanged"], projectId: ownerProject.id }));
  } finally {
    await qa2?.close();
    await qa1?.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
