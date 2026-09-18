const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { handleRequest } = require("../server");

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function poll(callback, timeout = 8000) {
  const expiresAt = Date.now() + timeout;
  while (Date.now() < expiresAt) {
    try {
      const value = await callback();
      if (value) return value;
    } catch (_) {}
    await wait(100);
  }
  throw new Error("Browser smoke poll timed out.");
}

function setupPrdState() {
  const workspace = LingoStore.get();
  const proposals = [
    { key: "background", title: "배경 및 문제 정의", draft: "건강 변화를 놓치기 쉽다.", chips: [{ id: "b", label: "기록 분산", content: "진료와 생활 기록이 분산되어 있다." }], requirements: [] },
    { key: "goals", title: "목표 및 범위", draft: "기록과 알림에 집중한다.", chips: [{ id: "g", label: "목표", content: "발견 시간을 줄인다." }], requirements: [] },
    { key: "audience", title: "대상 사용자와 시나리오", draft: "보호자가 매일 사용한다.", chips: [{ id: "a", label: "보호자", content: "주 사용자는 보호자다." }], requirements: [] },
    { key: "requirements", title: "핵심 요구사항", draft: "건강 기록을 제공한다.", chips: [{ id: "r", label: "기록", content: "건강 기록을 저장한다." }], requirements: [{ id: "REQ-001", title: "건강 기록", description: "기록 저장" }] },
    { key: "journey", title: "핵심 사용자 여정", draft: "가입 → 등록 → 기록 → 확인 → 공유", chips: [{ id: "j", label: "공유", content: "기록을 공유한다." }], requirements: [] }
  ];
  const drafts = Object.fromEntries(proposals.map((section) => [section.key, section.draft]));
  workspace.setupComplete = true;
  workspace.project = { id: "11111111-1111-4111-8111-111111111111", name: "반려동물 건강관리", goal: "건강 기록", sources: [] };
  workspace.user = { name: "테스트", role: "기획자", roles: ["기획자"], access: "관리자" };
  workspace.document = {
    docType: "PRD",
    title: "PRD 생성",
    version: "v1.0",
    status: "사전 질문 입력 중",
    markdownContent: "",
    renderedHtml: null,
    confirmedNotes: [],
    sections: { overview: "", flow: "", requirements: [], exceptions: [], done: "" },
    prdInterview: {
      view: "intake",
      proposalStatus: "ready",
      sectionProposals: proposals,
      sectionDrafts: drafts,
      answers: drafts,
      selectedChips: {},
      activeSection: "background"
    }
  };
  workspace.prdDocument = null;
  workspace.funcSpecDocument = null;
  workspace.tasks = [];
  workspace.reviews = [];
  workspace.handoff = { status: "준비 중", artifacts: [] };
  LingoStore.set(workspace);
  navigate("document-draft");
  return true;
}

function setupReviewState() {
  const workspace = LingoStore.get();
  Object.assign(workspace.document, {
    id: "22222222-2222-4222-8222-222222222222",
    title: "반려동물 PRD",
    status: "AI 초안 · 사용자 검토 필요",
    markdownContent: "# PRD\n\n## 1. 배경 및 문제 정의\n문제\n## 2. 목표 및 범위\n목표\n## 3. 대상 사용자와 시나리오\n보호자\n## 4. 핵심 요구사항\nREQ-001\n## 5. 핵심 사용자 여정\n가입 → 기록 → 공유",
    sections: { overview: "문제", flow: "가입 → 기록 → 공유", requirements: [{ id: "REQ-001", title: "건강 기록", body: "기록" }], exceptions: [], done: "" }
  });
  workspace.document.prdInterview.view = "draft";
  workspace.reviews = [{
    id: "review-1",
    documentId: workspace.document.id,
    documentType: "PRD",
    version: "v1.0",
    role: "기획자",
    priority: "높음",
    target: "REQ-001",
    title: "수정 기준이 모호합니다.",
    impact: "QA 범위가 달라집니다.",
    suggestion: "수정 가능 시간을 명시합니다.",
    evidence: "문서",
    applied: false
  }];
  workspace.document.reviews = structuredClone(workspace.reviews);
  workspace.prdDocument = structuredClone(workspace.document);
  LingoStore.set(workspace);
  LingoAPI.callFeature = async () => ({ data: { feedbacks: [{
    feedback_id: "review-1",
    feedback_role: "기획자",
    priority: "높음",
    impact_scope: "REQ-001",
    confirmation_point: "수정 기준이 모호합니다.",
    role_impact: "QA 범위가 달라집니다.",
    improvement_suggestion: "수정 가능 시간을 명시합니다.",
    evidence_type: "문서",
    evidence_location: "REQ-001"
  }] } });
  navigate("role-review");
  return true;
}

async function runHandoff() {
  const workspace = LingoStore.get();
  const feature = {
    id: "33333333-3333-4333-8333-333333333333",
    docType: "기능정의서",
    title: "기능정의서",
    version: "v1.0",
    status: "완료",
    markdownContent: "# 기능",
    sections: { overview: "목적", flow: "", requirements: [{ id: "FEAT-001", title: "기록", body: "기록", sourceRequirementIds: ["REQ-001"] }], exceptions: [], done: "" }
  };
  workspace.funcSpecDocument = feature;
  workspace.document = feature;
  workspace.screenSpec = {
    documentId: "44444444-4444-4444-8444-444444444444",
    version: "v1.0",
    selectedScreenId: "screen-1",
    proposal: { status: "confirmed", screens: [{ id: "screen-1", traceId: "SCR-001", name: "기록", purpose: "기록", included: true, sourceRefs: ["FEAT-001"] }] },
    generatedScreens: { "screen-1": { screenInfo: { version: "v1.0" }, descriptions: [{ elementId: "E1", title: "기록", description: "건강 기록" }], reviews: [] } }
  };
  workspace.handoff = { status: "준비 중", recipient: "개발팀", message: "구현", artifacts: [] };
  workspace.tasks = Array.from({ length: 5 }, (_, index) => ({
    id: "task-" + index,
    projectId: workspace.project.id,
    title: "진행 업무 " + index,
    status: "진행 중",
    isCompleted: false
  }));
  LingoStore.set(workspace);
  navigate("handoff");
  await new Promise((resolve) => setTimeout(resolve, 100));
  const cards = document.querySelectorAll("[data-handoff-document]").length;
  const previews = document.querySelectorAll("#handoffArtifacts details").length;
  document.querySelector("[data-run-handoff]").click();
  for (let index = 0; index < 80 && location.hash !== "#/tasks"; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const latest = LingoStore.get();
  return {
    cards,
    previews,
    route: location.hash,
    taskCount: latest.tasks.length,
    recentTask: Boolean(latest.handoff.recentTaskId),
    documentIds: latest.handoff.artifacts.map((artifact) => artifact.documentId)
  };
}

function setupScreenPreviewState() {
  const workspace = LingoStore.get();
  const screenId = "screen-sandbox-test";
  workspace.screenSpec = {
    documentId: "44444444-4444-4444-8444-444444444444",
    version: "v1.0",
    selectedScreenId: screenId,
    proposal: {
      status: "confirmed",
      sourceInputs: {},
      screens: [{ id: screenId, traceId: "SCR-001", name: "홈", path: "/home", purpose: "홈 확인", included: true, sourceRefs: ["FEAT-001"] }]
    },
    generatedScreens: {
      [screenId]: {
        screenInfo: { id: screenId, name: "홈", path: "/home", version: "v1.0" },
        screen: {
          width: 390,
          html: '<main data-screen-id="screen-sandbox-test"><button data-spec-id="E1">시작</button><script>console.error("unsafe-html-script")</script></main>',
          css: 'body{color:#111}</style><script>console.error("unsafe-css-script")</script><style>'
        },
        descriptions: [{ elementId: "E1", label: "1", title: "시작", description: "시작 버튼", basis: "기능정의서", sourceRefs: ["FEAT-001"] }],
        reviews: []
      }
    }
  };
  LingoStore.set(workspace);
  navigate("screen-spec");
  return true;
}

async function main() {
  const externalBaseUrl = String(process.env.MVP_BASE_URL || "").replace(/\/$/, "");
  let server = null;
  let appUrl = externalBaseUrl;
  if (!appUrl) {
    process.env.PORT = "8098";
    process.env.HOST = "127.0.0.1";
    server = http.createServer(handleRequest);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    appUrl = "http://127.0.0.1:" + server.address().port;
  }
  const debugPort = 9342;
  const profileDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "rinco-edge-"));
  const edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--disable-extensions",
    "--disable-background-networking",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profileDirectory,
    appUrl + "/#/home"
  ], { stdio: "ignore", windowsHide: true });

  let socket;
  try {
    const target = await poll(async () => {
      const response = await fetch("http://127.0.0.1:" + debugPort + "/json/list");
      const pages = await response.json();
      return pages.find((item) => item.type === "page" && item.url.startsWith(appUrl));
    }, 15000);
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });

    let sequence = 0;
    const pending = new Map();
    const runtimeErrors = [];
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const callbacks = pending.get(message.id);
        pending.delete(message.id);
        return message.error ? callbacks.reject(new Error(message.error.message)) : callbacks.resolve(message.result);
      }
      if (message.method === "Runtime.exceptionThrown") {
        runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      }
      if (message.method === "Log.entryAdded" && (message.params.entry.level === "error" || /Blocked script execution/i.test(message.params.entry.text))) {
        runtimeErrors.push(message.params.entry.text);
      }
      if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        runtimeErrors.push(message.params.args.map((item) => item.value || item.description || "").join(" "));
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
    await poll(() => evaluate("Boolean(window.LingoStore && window.navigate)"));
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await wait(200);
    assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), true);
    const mobileLayout = await evaluate("(() => { const selectors = ['.simple-header', '.auth-actions', '.landing-title', '.landing-lead', '.landing-actions', ...Array.from(document.querySelectorAll('.principle-card')).map((_, index) => `.principle-card:nth-child(${index + 1})`)]; return selectors.map((selector) => { const node = document.querySelector(selector); const rect = node?.getBoundingClientRect(); return { selector, left: rect?.left, right: rect?.right, width: rect?.width }; }); })()");
    mobileLayout.forEach((item) => {
      assert.ok(item.left >= -1 && item.right <= 391, `Mobile element is clipped: ${JSON.stringify(item)}`);
    });
    if (process.env.MVP_SCREENSHOT_PATH) {
      const capture = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
      fs.writeFileSync(path.resolve(process.env.MVP_SCREENSHOT_PATH), capture.data, "base64");
    }
    await send("Emulation.clearDeviceMetricsOverride");
    assert.equal(await evaluate("document.fonts.ready.then(() => document.fonts.check('16px \\\"Wanted Sans\\\"'))"), true);
    assert.equal(await evaluate("getComputedStyle(document.body).fontFamily.includes('Wanted Sans')"), true);

    assert.equal(await evaluate("(" + setupPrdState.toString() + ")()"), true);
    await wait(300);
    const prdDebug = await evaluate("({route:location.hash,setup:LingoStore.get().setupComplete,view:LingoStore.get().document?.prdInterview?.view,proposalCount:LingoStore.get().document?.prdInterview?.sectionProposals?.length||0,body:document.querySelector('#documentBodyDraft')?.textContent?.slice(0,120)||''})");
    if (prdDebug.route !== "#/document-draft" || prdDebug.proposalCount !== 5) throw new Error("PRD route setup failed: " + JSON.stringify(prdDebug));
    await poll(() => evaluate("document.querySelectorAll('#documentBodyDraft .prd-section-card').length === 5"));
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#view-document-draft .ai-panel')).display !== 'none'"), true);
    assert.equal(await evaluate("document.querySelectorAll('#view-document-draft textarea').length"), 0);
    await evaluate("document.querySelector('#docReviewPanel .prd-choice-chip').click()");
    await poll(() => evaluate("document.querySelector('#documentBodyDraft .prd-section-draft').textContent.includes('진료와 생활 기록')"));
    await evaluate("document.querySelector('#docReviewPanel [data-prd-section-select=\"requirements\"]').click()");
    await poll(() => evaluate("Boolean(document.querySelector('#docReviewPanel [data-prd-section-next=\"journey\"]'))"));
    await evaluate("document.querySelector('#docReviewPanel [data-prd-section-next=\"journey\"]').click()");
    await poll(() => evaluate("LingoStore.get().document.prdInterview.activeSection === 'journey'"));
    assert.equal(await evaluate("document.querySelector('#documentBodyDraft [data-prd-section=\"journey\"] .prd-section-heading').getAttribute('aria-current')"), "step");
    await evaluate("(() => { LingoSupabase.getUser = () => ({ id: '55555555-5555-4555-8555-555555555555' }); LingoSupabase.ensureCurrentProjectAccess = async () => true; LingoAPI.callFeature = async () => ({ data: { title: '반려동물 건강관리 PRD', background: '건강 기록이 분산되어 있다.', goals: '기록 확인 시간을 줄인다.', audience: '반려동물 보호자', journey: ['가입', '등록', '기록', '확인', '공유'], requirements: [{ id: 'REQ-001', title: '건강 기록 저장', body: '건강 기록을 저장한다.' }] } }); document.querySelector('[data-prd-generate]').click(); return true; })()");
    await wait(1500);
    const generationDebug = await evaluate("({ route: location.hash, status: LingoStore.get().document?.status, view: LingoStore.get().document?.prdInterview?.view, answers: LingoStore.get().document?.prdInterview?.sectionDrafts, hasMarkdown: Boolean(LingoStore.get().document?.markdownContent), apiType: typeof window.LingoGenerateDocument, buttonText: document.querySelector('[data-prd-generate]')?.textContent || '', buttonDisabled: document.querySelector('[data-prd-generate]')?.disabled, body: document.querySelector('#documentBodyDraft')?.textContent?.slice(0, 180) || '' })");
    if (generationDebug.route !== '#/role-review' || !generationDebug.hasMarkdown) throw new Error('PRD generation failed: ' + JSON.stringify({ generationDebug, runtimeErrors }));

    assert.equal(await evaluate("(" + setupReviewState.toString() + ")()"), true);
    await evaluate("navigate('document-draft'); navigate('role-review'); true");
    await poll(() => evaluate("document.querySelectorAll('#reviewList .review-card').length === 1"));
    assert.equal(await evaluate("['관련 항목','문제','영향','권장 반영안'].every((label) => document.querySelector('#reviewList').textContent.includes(label))"), true);
    await evaluate("document.querySelector('#reviewList [data-apply-review]').click()");
    await poll(() => evaluate("LingoStore.get().reviews[0]?.applied === true"));
    assert.equal(await evaluate("LingoStore.get().document.markdownContent.includes('검토 반영')"), true);
    assert.equal(await evaluate("document.querySelector('#reviewList [data-review-application-state]').textContent.includes('문서 반영됨')"), true);
    await evaluate("document.querySelector('#reviewList [data-feedback-jump]').click()");
    assert.equal(await evaluate("document.querySelector('#reviewLive').textContent.includes('이동했습니다')"), true);
    await evaluate("window.confirm = () => true; document.querySelector('[data-document-finalize]').click()");
    await poll(() => evaluate("LingoStore.get().document.status === '완결'"));
    assert.equal(await evaluate("Boolean(document.querySelector('[data-document-reopen]'))"), true);
    await evaluate("document.querySelector('[data-document-reopen]').click()");
    await poll(() => evaluate("LingoStore.get().document.status === '보완 중' && location.hash === '#/document-draft'"));
    await evaluate("(() => { LingoAPI.projectChatStream = async ({ onToken, onDone }) => { onToken('테스트 에이전트 응답'); onDone({ conversation_id: '55555555-5555-4555-8555-555555555555' }); }; navigate('dashboard'); return true; })()");
    await wait(250);
    await evaluate("document.querySelector('#workPrompt').value = '현재 프로젝트 상태를 알려줘'; document.querySelector('[data-submit-prompt]').click(); true");
    await poll(() => evaluate("document.querySelector('#chatMessagesList').textContent.includes('테스트 에이전트 응답')"));
    assert.equal(await evaluate("document.querySelector('[data-submit-prompt]').disabled"), false);

    const handoff = await evaluate("(" + runHandoff.toString() + ")()");
    assert.deepEqual([handoff.cards, handoff.previews, handoff.route, handoff.taskCount, handoff.recentTask], [3, 3, "#/tasks", 6, true]);
    assert.deepEqual(handoff.documentIds, [
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444"
    ]);
    const completionChoice = await evaluate("(() => { const select = Array.from(document.querySelectorAll('#taskList [data-task-status]')).find((item) => item.value !== '완료'); if (!select) return null; const before = LingoStore.get().tasks.find((task) => task.id === select.dataset.taskStatus)?.status; select.value = '완료'; select.dispatchEvent(new Event('change', { bubbles: true })); return { id: select.dataset.taskStatus, before }; })()");
    assert.ok(completionChoice?.id);
    await poll(() => evaluate("Boolean(document.querySelector('.task-completion-review'))"));
    assert.equal(await evaluate(`LingoStore.get().tasks.find((task) => task.id === ${JSON.stringify(completionChoice.id)})?.status`), completionChoice.before);
    await evaluate("document.querySelector('.task-completion-review [data-close]').click()");
    await poll(() => evaluate("Boolean(document.querySelector('[data-task-document=\"22222222-2222-4222-8222-222222222222\"]'))"));
    await evaluate("document.querySelector('[data-task-document=\"22222222-2222-4222-8222-222222222222\"]').click()");
    await poll(() => evaluate("location.hash === '#/document-draft'"));
    assert.equal(await evaluate("LingoStore.get().document.id"), "22222222-2222-4222-8222-222222222222");
    assert.equal(await evaluate("(" + setupScreenPreviewState.toString() + ")()"), true);
    await wait(600);
    const screenDebug = await evaluate("({ route: location.hash, text: document.querySelector('#view-screen-spec')?.textContent?.slice(0, 300), hasFrame: Boolean(document.querySelector('#view-screen-spec iframe.ss-canvas-frame')?.contentDocument?.body) })");
    if (!screenDebug.hasFrame) throw new Error("Screen preview setup failed: " + JSON.stringify({ screenDebug, runtimeErrors }));
    assert.equal(await evaluate("document.querySelector('#view-screen-spec iframe.ss-canvas-frame').contentDocument.querySelectorAll('script').length"), 0);
    assert.equal(await evaluate("document.querySelector('#view-screen-spec iframe.ss-canvas-frame').srcdoc.toLowerCase().includes('<script')"), false);
    await wait(400);
    assert.deepEqual(runtimeErrors.filter((message) => !/ResizeObserver loop/i.test(message)), []);
    console.log("Browser E2E passed: PRD chips, review cards, handoff, task-limit bypass, dashboard, console errors=0");
  } finally {
    try { socket?.close(); } catch (_) {}
    edge.kill();
    if (server) await new Promise((resolve) => server.close(resolve));
    await wait(150);
    if (profileDirectory.startsWith(os.tmpdir())) fs.rmSync(profileDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
