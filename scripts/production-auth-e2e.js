const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const productionUrl = "https://rinco-ten.vercel.app";
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function readQaCredentials() {
  const qaPath = path.resolve(__dirname, "..", ".env.qa");
  if (!fs.existsSync(qaPath)) throw new Error(".env.qa 파일이 없습니다.");
  const values = Object.fromEntries(fs.readFileSync(qaPath, "utf8").split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }));
  if (!values.RINCO_QA_EMAIL || !values.RINCO_QA_PASSWORD) {
    throw new Error(".env.qa에 RINCO_QA_EMAIL과 RINCO_QA_PASSWORD가 모두 필요합니다.");
  }
  return values;
}

async function poll(callback, timeout = 15000, message = "검증 응답 시간이 초과되었습니다.") {
  const expiresAt = Date.now() + timeout;
  let lastError;
  while (Date.now() < expiresAt) {
    try {
      const value = await callback();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await wait(200);
  }
  throw new Error(`${message}${lastError ? ` (${lastError.message})` : ""}`);
}

async function main() {
  const credentials = readQaCredentials();
  const debugPort = 9351;
  const profileDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "rinco-production-qa-"));
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--disable-extensions",
    "--disable-background-networking",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDirectory}`,
    `${productionUrl}/#/home`
  ], { stdio: "ignore", windowsHide: true });

  let socket;
  const runtimeErrors = [];
  const networkFailures = [];
  try {
    const target = await poll(async () => {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const pages = await response.json();
      return pages.find((item) => item.type === "page" && item.url.startsWith(productionUrl));
    }, 20000, "운영 사이트 브라우저를 열지 못했습니다.");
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
        return;
      }
      if (message.method === "Runtime.exceptionThrown") {
        runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      }
      if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        runtimeErrors.push(message.params.args.map((item) => item.value || item.description || "").join(" "));
      }
      if (message.method === "Network.loadingFailed") networkFailures.push(message.params.errorText || "network failure");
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
    await send("Network.enable");
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: profileDirectory }).catch(() => null);
    await poll(() => evaluate("Boolean(window.LingoStore && window.LingoSupabase && document.querySelector('[data-auth-open]'))"));
    if (process.env.RINCO_E2E_UI_BASELINE_ONLY === "1") {
      const baseline = await evaluate("(async () => ({ fontFamily: getComputedStyle(document.body).fontFamily, fontLoaded: await document.fonts.load('16px \"Wanted Sans\"').then(() => document.fonts.check('16px \"Wanted Sans\"')) }))()");
      assert.match(baseline.fontFamily, /Wanted Sans/i);
      assert.equal(baseline.fontLoaded, true);
      console.log(JSON.stringify({ result: "PASS", checks: ["wanted_sans_loaded"] }));
      return;
    }

    // Production email/password login through the same UI as a normal QA user.
    await evaluate("document.querySelector('[data-auth-open]').click(); true");
    await poll(() => evaluate("Boolean(document.querySelector('[data-auth-modal] form'))"));
    await evaluate(`(() => { const form = document.querySelector('[data-auth-form]'); form.elements.email.value = ${JSON.stringify(credentials.RINCO_QA_EMAIL)}; form.elements.password.value = ${JSON.stringify(credentials.RINCO_QA_PASSWORD)}; form.requestSubmit(); return true; })()`);
    let user;
    try {
      user = await poll(() => evaluate("window.LingoSupabase?.getUser?.() && ({ id: window.LingoSupabase.getUser().id, email: window.LingoSupabase.getUser().email })"), 60000, "QA 이메일 로그인이 완료되지 않았습니다.");
    } catch (error) {
      const authFailure = await evaluate("({ status: document.querySelector('[data-auth-status]')?.textContent?.trim() || '', configured: Boolean(window.LingoSupabase?.configured?.()), route: location.hash, runtimeErrors: [] })");
      throw new Error(`${error.message} ${JSON.stringify(authFailure)}`);
    }
    assert.ok(user.id && user.email);
    assert.equal(await evaluate("Boolean(window.LingoSupabase.getAccessToken?.())"), true);
    if (process.env.RINCO_E2E_RESPONSIVE_ONLY === "1") {
      const project = await poll(() => evaluate("LingoSupabase.listProjects().then((rows) => rows.find((item) => item.id) || null)"), 15000, "반응형 검증용 QA 프로젝트를 찾지 못했습니다.");
      await evaluate(`LingoSupabase.loadWorkspace(${JSON.stringify(project.id)}).then(() => { navigate('screen-spec'); return true; })`);
      await poll(() => evaluate("Boolean(document.querySelector('#view-screen-spec .ss-right'))"), 30000, "반응형 검증용 화면설계서를 불러오지 못했습니다.");
      for (const width of [900, 375]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
        const layout = await evaluate("(() => { const panel = document.querySelector('#view-screen-spec .ss-right'); const style = panel && getComputedStyle(panel); return panel && style.display !== 'none' && panel.getBoundingClientRect().width > 0 && { display: style.display, width: Math.round(panel.getBoundingClientRect().width) }; })()");
        assert.ok(layout, `${width}px에서 화면설계서 우측 패널이 사라졌습니다.`);
      }
      await send("Emulation.clearDeviceMetricsOverride");
      console.log(JSON.stringify({ result: "PASS", checks: ["responsive_screen_spec_panel"] }));
      return;
    }
    if (process.env.RINCO_E2E_SCREEN_REVIEW_ONLY === "1") {
      const project = await poll(() => evaluate("LingoSupabase.listProjects().then((rows) => rows.find((item) => item.id) || null)"), 15000, "화면 검토 검증용 QA 프로젝트를 찾지 못했습니다.");
      await evaluate(`LingoSupabase.loadWorkspace(${JSON.stringify(project.id)}).then(() => { navigate('screen-spec'); return true; })`);
      await poll(() => evaluate("Boolean(document.querySelector('#view-screen-spec .ss-review-panel .primary-btn:not([disabled])'))"), 30000, "화면설계서 검토 시작 버튼을 불러오지 못했습니다.");
      const reviewButton = await evaluate("(async () => { const original = window.LingoOpenScreenSpecReview; window.__screenReviewOpenCalls = 0; window.__screenReviewNativeClicks = 0; window.LingoOpenScreenSpecReview = (...args) => { window.__screenReviewOpenCalls += 1; return original(...args); }; const button = document.querySelector('#view-screen-spec .ss-review-panel .primary-btn'); button.addEventListener('click', () => { window.__screenReviewNativeClicks += 1; }); button.scrollIntoView({ block: 'center', inline: 'nearest' }); await new Promise((resolve) => requestAnimationFrame(resolve)); const rect = button.getBoundingClientRect(); const x = rect.left + rect.width / 2; const y = rect.top + rect.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, hitButton: hit === button || button.contains(hit) }; })()");
      assert.equal(reviewButton.hitButton, true, "화면설계서 검토 버튼이 다른 요소에 가려져 있습니다.");
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: reviewButton.x, y: reviewButton.y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: reviewButton.x, y: reviewButton.y, button: "left", clickCount: 1 });
      await poll(() => evaluate("location.hash === '#/screen-spec-review'"), 10000, "화면설계서 검토 화면으로 이동하지 못했습니다.");
      console.log(JSON.stringify({ result: "PASS", checks: ["screen_spec_review_click"] }));
      return;
    }
    if (process.env.RINCO_E2E_LOGIN_ONLY === "1") {
      console.log(JSON.stringify({ result: "PASS", checks: ["production_login", "supabase_session"] }));
      return;
    }
    if (process.env.RINCO_E2E_LOGIN_LOGOUT_ONLY === "1") {
      await evaluate("document.querySelector('[data-sign-out]').click(); true");
      await poll(() => evaluate("window.LingoSupabase?.getAccessToken?.().then((token) => !window.LingoSupabase.getUser?.() && !token)"), 30000, "로그아웃 뒤 QA 세션을 종료하지 못했습니다.");
      console.log(JSON.stringify({ result: "PASS", checks: ["production_login", "supabase_session", "sign_out"] }));
      return;
    }

    // A new isolated QA project is created through the onboarding UI and saved with the QA JWT.
    const projectName = `QA E2E ${new Date().toISOString().replace(/[:.]/g, "-")}`;
    const projectGoal = "운영 Supabase 인증, RLS, 저장 및 AI 생성 검증용 QA 프로젝트";
    await evaluate("document.querySelector('[data-start]').click(); true");
    await poll(() => evaluate("location.hash === '#/onboarding-project'"));
    await evaluate(`(() => { const input = document.querySelector('#sourceFiles'); const transfer = new DataTransfer(); transfer.items.add(new File(['# Production QA source\\n이 파일은 업로드, 텍스트 추출, DB 저장을 검증하기 위한 공개 테스트 자료입니다.'], 'production-e2e-source.md', { type: 'text/markdown' })); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await poll(() => evaluate("LingoStore.get().project?.sources?.length === 1 && LingoStore.get().project.sources[0].extracted_text?.includes('Production QA source')"), 15000, "프로젝트 참고 자료를 읽지 못했습니다.");
    await evaluate(`(() => { document.querySelector('#projectName').value = ${JSON.stringify(projectName)}; document.querySelector('#projectGoal').value = ${JSON.stringify(projectGoal)}; document.querySelector('[data-next]').click(); return true; })()`);
    await poll(() => evaluate("location.hash === '#/onboarding-role'"));
    await evaluate(`(() => { document.querySelector('#userName').value = 'Rinco QA'; document.querySelector('#responsibility').value = '운영 E2E 검증'; const role = document.querySelector('[data-choice-group=role] .choice'); if (!role.getAttribute('aria-pressed') || role.getAttribute('aria-pressed') === 'false') role.click(); document.querySelector('[data-create-project]').click(); return true; })()`);
    await poll(() => evaluate("location.hash === '#/dashboard' && Boolean(LingoStore.get().project?.id)"), 30000, "QA 프로젝트 생성 또는 DB 저장이 완료되지 않았습니다.");
    const project = await evaluate("({ id: LingoStore.get().project.id, name: LingoStore.get().project.name })");
    assert.equal(project.name, projectName);
    const dbProject = await poll(() => evaluate("LingoSupabase.listProjects().then((rows) => rows.find((row) => row.id === LingoStore.get().project.id) || null)"), 15000, "QA 프로젝트를 Supabase에서 다시 읽지 못했습니다.");
    assert.equal(dbProject.id, project.id);
    await evaluate("LingoSupabase.ensureCurrentProjectAccess(LingoStore.get()).then(() => true)");
    const persistedSource = await poll(() => evaluate(`(async () => { const token = await LingoSupabase.getAccessToken(); const response = await fetch(window.ENV.SUPABASE_URL + '/rest/v1/project_sources?select=file_name,extracted_text&project_id=eq.${project.id}', { headers: { apikey: window.ENV.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token } }); const rows = await response.json(); return rows.find((item) => item.file_name === 'production-e2e-source.md' && String(item.extracted_text || '').includes('Production QA source')) || null; })()`), 15000, "프로젝트 참고 자료의 DB 저장을 확인하지 못했습니다.");
    assert.equal(persistedSource.file_name, "production-e2e-source.md");

    // Real project chat: streamed answer must be displayed and both messages persisted with the QA session.
    const chatPrompt = "이 프로젝트의 핵심 목표를 한 문장으로 요약해 주세요.";
    await evaluate(`(() => { document.querySelector('#workPrompt').value = ${JSON.stringify(chatPrompt)}; document.querySelector('[data-submit-prompt]').click(); return true; })()`);
    const chatResult = await poll(() => evaluate("(() => { const button = document.querySelector('[data-submit-prompt]'); const body = document.querySelector('#chatMessagesList .chat-bubble-ai:last-child .chat-ai-body'); const text = body?.textContent?.trim() || ''; return !button?.disabled && text.length > 20 && !/실패|오류/.test(text) && ({ text }); })()"), 90000, "프로젝트 AI 채팅 응답이 완료되지 않았습니다.");
    assert.ok(chatResult.text.length > 20);
    const persistedChat = await poll(() => evaluate(`(async () => { const token = await LingoSupabase.getAccessToken(); const base = window.ENV.SUPABASE_URL; const headers = { apikey: window.ENV.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }; const conversations = await fetch(base + '/rest/v1/ai_conversations?select=id,project_id&project_id=eq.${project.id}&order=updated_at.desc&limit=1', { headers }).then((response) => response.json()); const conversation = conversations[0]; if (!conversation) return null; const messages = await fetch(base + '/rest/v1/ai_messages?select=role,body&conversation_id=eq.' + conversation.id + '&order=created_at.asc', { headers }).then((response) => response.json()); return { conversationId: conversation.id, userSaved: messages.some((item) => item.role === 'user' && item.body === ${JSON.stringify(chatPrompt)}), assistantSaved: messages.some((item) => item.role === 'assistant' && String(item.body || '').trim().length > 20) }; })()`), 15000, "프로젝트 AI 채팅 DB 저장을 확인하지 못했습니다.");
    assert.equal(persistedChat.userSaved, true);
    assert.equal(persistedChat.assistantSaved, true);

    // This is an authenticated query for an unrelated UUID. It must return no row under RLS.
    const deniedRows = await evaluate("(async () => { const token = await LingoSupabase.getAccessToken(); const base = window.ENV?.SUPABASE_URL; const anonKey = window.ENV?.SUPABASE_ANON_KEY; const response = await fetch(`${base}/rest/v1/projects?id=eq.00000000-0000-4000-8000-000000000000&select=id`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } }); return { status: response.status, rows: await response.json() }; })()");
    assert.equal(deniedRows.status, 200);
    assert.deepEqual(deniedRows.rows, []);

    // Real production AI call: create the PRD intake proposal, then generate a PRD draft.
    await evaluate("window.LingoStartPrdInterview(); true");
    await poll(() => evaluate("LingoStore.get().document?.prdInterview?.proposalStatus === 'ready'"), 150000, "PRD AI 섹션 제안 호출이 성공하지 않았습니다.");
    await poll(() => evaluate("Boolean(document.querySelector('[data-prd-section-select=\"journey\"]'))"), 10000, "PRD 단계 선택 화면을 표시하지 못했습니다.");
    await evaluate("document.querySelector('[data-prd-section-select=\"journey\"]').click(); true");
    await poll(() => evaluate("Boolean(document.querySelector('[data-prd-generate]'))"));
    assert.equal(await evaluate("document.querySelector('[data-prd-generate]').disabled"), false);
    await evaluate("document.querySelector('[data-prd-generate]').click(); true");
    try {
      await poll(() => evaluate("Boolean(LingoStore.get().document?.markdownContent) && location.hash === '#/role-review'"), 150000, "PRD 실제 AI 초안 생성이 성공하지 않았습니다.");
    } catch (error) {
      const prdFailure = await evaluate("({ status: LingoStore.get().document?.status || '', error: LingoStore.get().document?.generationError || '', route: location.hash, live: document.querySelector('#documentBodyDraft')?.textContent?.slice(0, 500) || '' })");
      throw new Error(`${error.message} ${JSON.stringify(prdFailure)}`);
    }
    const generated = await evaluate("({ documentId: LingoStore.get().document.id, markdownLength: LingoStore.get().document.markdownContent.length, projectId: LingoStore.get().project.id })");
    assert.ok(generated.markdownLength > 100);
    await evaluate("LingoSupabase.syncState(LingoStore.get()).then(() => true)");

    // Real role review and feedback application, followed by the optional PRD completion decision.
    await poll(() => evaluate("LingoStore.get().reviews?.length > 0 && Boolean(document.querySelector('[data-apply-review]'))"), 150000, "AI 직무별 검토 결과를 표시하지 못했습니다.");
    const reviewBefore = await evaluate("({ id: LingoStore.get().reviews[0].id, applied: LingoStore.get().reviews[0].applied })");
    assert.equal(reviewBefore.applied, false);
    await evaluate("document.querySelector('[data-apply-review]').click(); true");
    await poll(() => evaluate(`LingoStore.get().reviews.some((item) => item.id === ${JSON.stringify(reviewBefore.id)} && item.applied)`), 15000, "직무별 피드백을 문서에 반영하지 못했습니다.");
    await poll(() => evaluate("Boolean(document.querySelector('[data-document-finalize]'))"), 10000, "문서 완결 선택지를 표시하지 못했습니다.");
    await evaluate("window.confirm = () => true; document.querySelector('[data-document-finalize]').click(); true");
    await poll(() => evaluate("LingoStore.get().document?.status === '완결' && LingoStore.get().document?.prdInterview?.workflowStage === 'ready_for_feature'"), 15000, "PRD 완결 상태를 저장하지 못했습니다.");

    // The next document starts only from the completed PRD, through the production UI button.
    await evaluate("document.querySelector('[data-feature-spec-next]').click(); true");
    await poll(() => evaluate("Boolean(document.querySelector('.btn-create-feature-doc'))"), 10000, "기능정의서 생성 화면을 열지 못했습니다.");
    await evaluate("document.querySelector('.btn-create-feature-doc').click(); true");
    try {
      await poll(() => evaluate("LingoStore.get().document?.docType === '기능정의서' && Boolean(LingoStore.get().document?.markdownContent)"), 150000, "기능정의서 실제 AI 초안 생성이 성공하지 않았습니다.");
    } catch (error) {
      const featureFailure = await evaluate("({ status: LingoStore.get().document?.status || '', error: LingoStore.get().document?.generationError || '', route: location.hash, live: document.querySelector('#documentBodyDraft')?.textContent?.slice(0, 500) || '' })");
      throw new Error(`${error.message} ${JSON.stringify(featureFailure)}`);
    }
    const feature = await evaluate("({ documentId: LingoStore.get().document.id, markdownLength: LingoStore.get().document.markdownContent.length })");
    assert.ok(feature.markdownLength > 100);
    await poll(() => evaluate(`(async () => { const token = await LingoSupabase.getAccessToken(); const response = await fetch(window.ENV.SUPABASE_URL + '/rest/v1/documents?select=id,document_type,content&id=eq.${feature.documentId}', { headers: { apikey: window.ENV.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token } }); const rows = await response.json(); return rows[0]?.document_type === '기능정의서' && Boolean(rows[0]?.content?.markdownContent); })()`), 30000, "기능정의서 DB 저장을 확인하지 못했습니다.");
    await evaluate("(() => { const menu = document.querySelector('#view-document-draft [data-export-document-type=\"document\"]'); const button = menu?.querySelector('[data-export-format=\"markdown\"]'); if (!button) return false; menu.open = true; button.click(); return true; })()");
    const markdownExport = await poll(() => {
      const file = fs.readdirSync(profileDirectory).find((name) => name.endsWith(".md"));
      return file ? path.join(profileDirectory, file) : null;
    }, 15000, "기능정의서 Markdown 내보내기를 시작하지 못했습니다.");
    assert.ok(fs.readFileSync(markdownExport, "utf8").includes("기능정의서"));

    // Feature-spec review/finalization unlocks the screen-spec proposal, generation and screen review flow.
    await evaluate("navigate('role-review'); true");
    await poll(() => evaluate("LingoStore.get().document?.id && LingoStore.get().document.id !== LingoStore.get().prdDocument?.id && LingoStore.get().reviews?.length > 0 && Boolean(document.querySelector('[data-apply-review]'))"), 150000, "기능정의서 직무별 검토 결과를 표시하지 못했습니다.");
    await evaluate("document.querySelector('[data-apply-review]').click(); true");
    await poll(() => evaluate("LingoStore.get().reviews.some((item) => item.applied)"), 15000, "기능정의서 피드백을 문서에 반영하지 못했습니다.");
    await evaluate("window.confirm = () => true; document.querySelector('[data-document-finalize]').click(); true");
    await poll(() => evaluate("LingoStore.get().document?.status === '완결' && Boolean(document.querySelector('[data-screen-spec-next]'))"), 15000, "기능정의서 완결 또는 화면설계서 다음 단계를 표시하지 못했습니다.");
    await evaluate("document.querySelector('[data-screen-spec-next]').click(); true");
    await poll(() => evaluate("Boolean(document.querySelector('[data-confirm-create]'))"), 10000, "화면설계서 생성 확인 창을 표시하지 못했습니다.");
    await evaluate("document.querySelector('[data-confirm-create]').click(); true");
    await poll(() => evaluate("LingoStore.get().screenSpec?.proposal?.screens?.length > 0 && Boolean(document.querySelector('#view-screen-spec .screen-proposal-list'))"), 150000, "AI 화면 목록 제안이 생성되지 않았습니다.");
    await evaluate("document.querySelector('#view-screen-spec dialog .primary-btn').click(); true");
    await poll(() => evaluate("LingoStore.get().screenSpec?.proposal?.status === 'confirmed' && Boolean(document.querySelector('#view-screen-spec .ss-storyboard .primary-btn'))"), 15000, "화면 목록을 확정하거나 화면 생성 화면으로 전환하지 못했습니다.");
    await evaluate("document.querySelector('#view-screen-spec .ss-storyboard .primary-btn').click(); true");
    await poll(() => evaluate("(() => { const state = LingoStore.get(); const id = state.screenSpec?.selectedScreenId; const screen = id && state.screenSpec?.generatedScreens?.[id]; return Boolean(screen?.screen?.html) && Array.isArray(screen?.descriptions) && screen.descriptions.length > 0; })()"), 180000, "실제 AI 화면설계서 생성이 성공하지 않았습니다.");
    const screenSpec = await evaluate("(() => { const state = LingoStore.get(); const id = state.screenSpec.selectedScreenId; const screen = state.screenSpec.generatedScreens[id]; return { screenId: id, descriptionCount: screen.descriptions.length }; })()");
    assert.ok(screenSpec.descriptionCount > 0);
    await poll(() => evaluate(`(async () => { const token = await LingoSupabase.getAccessToken(); const response = await fetch(window.ENV.SUPABASE_URL + '/rest/v1/projects?select=screen_spec&id=eq.${project.id}', { headers: { apikey: window.ENV.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token } }); const rows = await response.json(); return Boolean(rows[0]?.screen_spec?.generatedScreens?.[${JSON.stringify(screenSpec.screenId)}]?.screen?.html); })()`), 30000, "화면설계서 DB 저장을 확인하지 못했습니다.");
    const reviewButton = await evaluate("(async () => { const original = window.LingoOpenScreenSpecReview; window.__screenReviewOpenCalls = 0; window.__screenReviewNativeClicks = 0; window.LingoOpenScreenSpecReview = (...args) => { window.__screenReviewOpenCalls += 1; return original(...args); }; const button = document.querySelector('#view-screen-spec .ss-review-panel .primary-btn'); button.addEventListener('click', () => { window.__screenReviewNativeClicks += 1; }); button.scrollIntoView({ block: 'center', inline: 'nearest' }); await new Promise((resolve) => requestAnimationFrame(resolve)); const rect = button.getBoundingClientRect(); const x = rect.left + rect.width / 2; const y = rect.top + rect.height / 2; const hit = document.elementFromPoint(x, y); return { x, y, hitButton: hit === button || button.contains(hit) }; })()");
    assert.equal(reviewButton.hitButton, true, "화면설계서 검토 버튼이 다른 요소에 가려져 있습니다.");
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: reviewButton.x, y: reviewButton.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: reviewButton.x, y: reviewButton.y, button: "left", clickCount: 1 });
    try {
      await poll(() => evaluate("location.hash === '#/screen-spec-review'"), 10000, "화면설계서 검토 화면으로 이동하지 못했습니다.");
    } catch (error) {
      const reviewRouteFailure = await evaluate("(() => { const button = document.querySelector('#view-screen-spec .ss-review-panel .primary-btn'); const state = LingoStore.get(); return { route: location.hash, button: button ? { text: button.textContent.trim(), disabled: button.disabled, connected: button.isConnected } : null, handler: typeof window.LingoOpenScreenSpecReview, nativeClicks: window.__screenReviewNativeClicks || 0, handlerCalls: window.__screenReviewOpenCalls || 0, selectedScreenId: state.screenSpec?.selectedScreenId || '', hasGeneratedScreen: Boolean(state.screenSpec?.generatedScreens?.[state.screenSpec?.selectedScreenId]?.screen?.html) }; })()");
      throw new Error(`${error.message} ${JSON.stringify(reviewRouteFailure)} ${JSON.stringify(runtimeErrors.slice(-3))}`);
    }
    await poll(() => evaluate("Boolean(Array.from(document.querySelectorAll('#view-screen-spec-review button')).find((button) => /시작/.test(button.textContent) && !button.disabled))"), 10000, "화면설계서 관점별 검토 시작 버튼을 표시하지 못했습니다.");
    await evaluate("Array.from(document.querySelectorAll('#view-screen-spec-review button')).find((button) => /시작/.test(button.textContent) && !button.disabled).click(); true");
    await poll(() => evaluate("(() => { const state = LingoStore.get(); const screen = state.screenSpec?.generatedScreens?.[state.screenSpec?.selectedScreenId]; return screen?.reviews?.length > 0; })()"), 150000, "화면설계서 AI 관점별 검토 결과를 표시하지 못했습니다.");
    await poll(() => evaluate("Boolean(document.querySelector('#view-screen-spec-review .review-card .primary-btn:not([disabled])'))"), 10000, "화면설계서 피드백 반영 버튼을 표시하지 못했습니다.");
    await evaluate("document.querySelector('#view-screen-spec-review .review-card .primary-btn:not([disabled])').click(); true");
    await poll(() => evaluate("(() => { const state = LingoStore.get(); const screen = state.screenSpec?.generatedScreens?.[state.screenSpec?.selectedScreenId]; return screen?.reviews?.some((item) => item.applied); })()"), 15000, "화면설계서 검토 의견을 반영하지 못했습니다.");

    // Task management uses the same project data: actual AI recommendations, task CRUD, completion review and handoff.
    await evaluate("navigate('tasks'); true");
    await poll(() => evaluate("location.hash === '#/tasks' && Boolean(document.querySelector('#taskList'))"), 10000, "업무 대시보드로 이동하지 못했습니다.");
    await poll(() => evaluate("document.querySelectorAll('#aiTaskRecommendations .task-recommendation-card').length > 0"), 150000, "AI 다음 작업 추천 결과를 표시하지 못했습니다.");
    await evaluate("document.querySelector('#aiTaskRecommendations [data-add-rec]').click(); true");
    await poll(() => evaluate("LingoStore.get().tasks?.some((item) => item.originType === 'ai_recommendation')"), 30000, "AI 추천 작업을 프로젝트에 추가하지 못했습니다.");
    const manualTaskTitle = `QA task ${Date.now()}`;
    await evaluate("document.querySelector('[data-add-task]').click(); true");
    await poll(() => evaluate("document.querySelector('#addTaskModal')?.style.display === 'block'"), 10000, "새 작업 입력 창을 열지 못했습니다.");
    await evaluate(`(() => { document.querySelector('#newTaskName').value = ${JSON.stringify(manualTaskTitle)}; document.querySelector('#newTaskAssignee').value = 'Rinco QA'; document.querySelector('#newTaskDueDate').value = '2026-09-30'; document.querySelector('#newTaskBackground').value = '운영 작업 CRUD 및 완료 리뷰 검증'; document.querySelector('#addTaskForm').requestSubmit(); return true; })()`);
    await poll(() => evaluate(`LingoStore.get().tasks?.find((item) => item.title === ${JSON.stringify(manualTaskTitle)}) || null`), 30000, "수동 작업을 저장하지 못했습니다.");
    const manualTask = await evaluate(`(() => { const item = LingoStore.get().tasks.find((task) => task.title === ${JSON.stringify(manualTaskTitle)}); return { id: item.id, dbId: item.dbId || item.id }; })()`);
    await evaluate("document.querySelector('#view-tasks button[data-view=\"board\"]').click(); true");
    await poll(() => evaluate("!document.querySelector('#taskBoard').classList.contains('hidden')"), 10000, "작업 보드 보기로 전환하지 못했습니다.");
    await evaluate("document.querySelector('#view-tasks button[data-view=\"list\"]').click(); true");
    await poll(() => evaluate("!document.querySelector('#taskList').classList.contains('hidden')"), 10000, "작업 목록 보기로 전환하지 못했습니다.");
    await evaluate(`(() => { const select = document.querySelector('[data-task-status="${manualTask.id}"]'); select.value = '검토 필요'; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await poll(() => evaluate(`LingoStore.get().tasks?.some((item) => item.id === ${JSON.stringify(manualTask.id)} && item.status === '검토 필요')`), 30000, "작업 상태를 검토 필요로 변경하지 못했습니다.");
    await evaluate(`(() => { const select = document.querySelector('[data-task-status="${manualTask.id}"]'); select.value = '완료'; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await poll(() => evaluate("Boolean(document.querySelector('.task-completion-review form'))"), 10000, "작업 완료 리뷰 입력 화면을 열지 못했습니다.");
    await evaluate("(() => { const form = document.querySelector('.task-completion-review form'); form.elements.memo.value = 'Production E2E 완료 리뷰'; form.requestSubmit(); return true; })()");
    await poll(() => evaluate(`LingoStore.get().tasks?.some((item) => item.id === ${JSON.stringify(manualTask.id)} && item.status === '완료' && item.completionReview?.memo === 'Production E2E 완료 리뷰')`), 30000, "완료 리뷰와 작업 완료 상태를 저장하지 못했습니다.");
    await evaluate("navigate('handoff'); true");
    await poll(() => evaluate("location.hash === '#/handoff' && document.querySelectorAll('#handoffArtifacts [data-handoff-document]').length === 3"), 15000, "PRD·기능정의서·화면설계서 전달 자료를 준비하지 못했습니다.");
    await evaluate("(() => { document.querySelector('#recipient').value = '개발팀'; document.querySelector('#handoffMessage').value = 'Production E2E 전달 검증'; document.querySelector('[data-run-handoff]').click(); return true; })()");
    try {
      await poll(() => evaluate("location.hash === '#/tasks' && LingoStore.get().handoff?.status === '전달 완료' && LingoStore.get().handoff?.artifacts?.length === 3 && LingoStore.get().tasks?.some((item) => item.id === LingoStore.get().handoff.recentTaskId)"), 30000, "업무전달과 후속 작업 생성을 저장하지 못했습니다.");
    } catch (error) {
      const handoffFailure = await evaluate("({ route: location.hash, live: document.querySelector('#handoffLive')?.textContent?.trim() || '', handoff: LingoStore.get().handoff || {}, taskCount: LingoStore.get().tasks?.length || 0 })");
      throw new Error(`${error.message} ${JSON.stringify(handoffFailure)}`);
    }

    // Browser reload plus authenticated Supabase read verifies persistent session and saved workspace.
    await send("Page.reload", { ignoreCache: true });
    await poll(() => evaluate("Boolean(window.LingoStore && window.LingoSupabase)"), 25000, "새로고침 뒤 앱을 다시 열지 못했습니다.");
    let restored;
    try {
      restored = await poll(() => evaluate(`(() => { const state = LingoStore.get(); const currentUser = LingoSupabase.getUser?.(); const screen = state.screenSpec?.generatedScreens?.[state.screenSpec?.selectedScreenId]; return currentUser?.id === ${JSON.stringify(user.id)} && state.project?.id === ${JSON.stringify(project.id)} && state.document?.id === ${JSON.stringify(generated.documentId)} && Boolean(state.document?.markdownContent) && Boolean(state.funcSpecDocument?.markdownContent) && Boolean(screen?.screen?.html) && screen.reviews?.some((item) => item.applied) && state.handoff?.status === '전달 완료' && state.handoff?.artifacts?.length === 3 && state.tasks?.some((item) => item.id === ${JSON.stringify(manualTask.id)} && item.status === '완료' && item.completionReview?.memo === 'Production E2E 완료 리뷰') && ({ projectId: state.project.id, documentId: state.document.id, markdownLength: state.document.markdownContent.length, featureDocumentId: state.funcSpecDocument.id }); })()`), 30000, "새로고침 뒤 QA 세션 또는 저장 문서를 복원하지 못했습니다.");
    } catch (error) {
      const restoreFailure = await evaluate("(() => { const state = LingoStore.get(); const screen = state.screenSpec?.generatedScreens?.[state.screenSpec?.selectedScreenId]; const task = state.tasks?.find((item) => item.id === " + JSON.stringify(manualTask.id) + "); return { userId: LingoSupabase.getUser?.()?.id || '', projectId: state.project?.id || '', documentId: state.document?.id || '', hasPrd: Boolean(state.document?.markdownContent), hasFeature: Boolean(state.funcSpecDocument?.markdownContent), hasScreen: Boolean(screen?.screen?.html), screenReviewApplied: Boolean(screen?.reviews?.some((item) => item.applied)), handoffStatus: state.handoff?.status || '', artifactCount: state.handoff?.artifacts?.length || 0, manualTask: task ? { id: task.id, status: task.status, completionReview: task.completionReview || null } : null }; })()");
      throw new Error(`${error.message} ${JSON.stringify(restoreFailure)}`);
    }
    assert.equal(restored.projectId, project.id);
    assert.equal(restored.documentId, generated.documentId);
    assert.equal(restored.featureDocumentId, feature.documentId);

    await evaluate("document.querySelector('[data-sign-out]').click(); true");
    await poll(() => evaluate("window.LingoSupabase?.getAccessToken?.().then((token) => !window.LingoSupabase.getUser?.() && !token)"), 30000, "로그아웃 뒤 QA 세션을 종료하지 못했습니다.");

    const relevantRuntimeErrors = runtimeErrors.filter((message) => !/ResizeObserver loop/i.test(message));
    assert.deepEqual(relevantRuntimeErrors, []);
    assert.deepEqual(networkFailures, []);
    console.log(JSON.stringify({
      result: "PASS",
      checks: ["production_login", "supabase_session", "source_upload_and_persistence", "rls_allowed_read_write", "rls_unrelated_project_denied", "project_chat_stream", "project_chat_persistence", "ai_prd_proposal", "ai_prd_generation", "role_review", "feedback_apply", "prd_optional_finalize", "feature_spec_generation", "feature_spec_persistence", "markdown_export", "screen_spec_proposal", "screen_spec_generation", "screen_spec_persistence", "screen_spec_review", "screen_spec_feedback_apply", "next_action_recommendation", "recommended_task_add", "manual_task_create", "task_view_switch", "task_status_update", "task_completion_review", "handoff", "refresh_persistence", "sign_out"],
      projectId: project.id,
      documentId: generated.documentId,
      markdownLength: generated.markdownLength
    }));
  } finally {
    try { socket?.close(); } catch (_) {}
    edge.kill();
    await wait(300);
    if (profileDirectory.startsWith(os.tmpdir())) {
      try { fs.rmSync(profileDirectory, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (_) {}
    }
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
