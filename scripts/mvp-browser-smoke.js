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

async function main() {
  process.env.PORT = "8098";
  process.env.HOST = "127.0.0.1";
  const server = http.createServer(handleRequest);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const appPort = server.address().port;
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
    "http://127.0.0.1:" + appPort + "/#/home"
  ], { stdio: "ignore", windowsHide: true });

  let socket;
  try {
    const target = await poll(async () => {
      const response = await fetch("http://127.0.0.1:" + debugPort + "/json/list");
      const pages = await response.json();
      return pages.find((item) => item.type === "page" && item.url.includes(String(appPort)));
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
      if (message.method === "Runtime.exceptionThrown") runtimeErrors.push(message.params.exceptionDetails.text);
      if (message.method === "Log.entryAdded" && message.params.entry.level === "error") runtimeErrors.push(message.params.entry.text);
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

    assert.equal(await evaluate("(" + setupPrdState.toString() + ")()"), true);
    await wait(300);
    const prdDebug = await evaluate("({route:location.hash,setup:LingoStore.get().setupComplete,view:LingoStore.get().document?.prdInterview?.view,proposalCount:LingoStore.get().document?.prdInterview?.sectionProposals?.length||0,body:document.querySelector('#documentBodyDraft')?.textContent?.slice(0,120)||''})");
    if (prdDebug.route !== "#/document-draft" || prdDebug.proposalCount !== 5) throw new Error("PRD route setup failed: " + JSON.stringify(prdDebug));
    await poll(() => evaluate("document.querySelectorAll('#documentBodyDraft .prd-section-card').length === 5"));
    assert.equal(await evaluate("document.querySelectorAll('#view-document-draft textarea').length"), 0);
    await evaluate("document.querySelector('#docReviewPanel .prd-choice-chip').click()");
    await poll(() => evaluate("document.querySelector('#documentBodyDraft .prd-section-draft').textContent.includes('진료와 생활 기록')"));

    assert.equal(await evaluate("(" + setupReviewState.toString() + ")()"), true);
    await poll(() => evaluate("document.querySelectorAll('#reviewList .review-card').length === 1"));
    assert.equal(await evaluate("['관련 항목','문제','영향','권장 반영안'].every((label) => document.querySelector('#reviewList').textContent.includes(label))"), true);

    const handoff = await evaluate("(" + runHandoff.toString() + ")()");
    assert.deepEqual([handoff.cards, handoff.previews, handoff.route, handoff.taskCount, handoff.recentTask], [3, 3, "#/tasks", 6, true]);
    assert.deepEqual(handoff.documentIds, [
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444"
    ]);
    await wait(400);
    assert.deepEqual(runtimeErrors.filter((message) => !/ResizeObserver loop/i.test(message)), []);
    console.log("Browser E2E passed: PRD chips, review cards, handoff, task-limit bypass, dashboard, console errors=0");
  } finally {
    try { socket?.close(); } catch (_) {}
    edge.kill();
    await new Promise((resolve) => server.close(resolve));
    await wait(150);
    if (profileDirectory.startsWith(os.tmpdir())) fs.rmSync(profileDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
