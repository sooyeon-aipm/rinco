(() => {
  "use strict";

  const types = ["PRD", "기능정의서"];
  const typeOf = (doc) => ["기능명세서", "기능정의서", "feature_spec"].includes(doc?.docType)
    ? "기능정의서"
    : (doc?.docType || "PRD");
  const cacheKey = (type) => type === "PRD" ? "prdDocument" : "funcSpecDocument";
  let renderVersion = 0;
  let canvasZoom = 100;
  const SCREEN_PROPOSAL_INITIAL_MESSAGES = [
    "화면 목록을 정리하고 있어요...",
    "문서에서 필요한 화면을 찾고 있어요...",
    "화면 간 흐름을 살펴보고 있어요..."
  ];
  const SCREEN_PROPOSAL_LONG_MESSAGES = [
    "화면 구조를 구성하고 있어요...",
    "필요한 화면을 하나씩 정리하고 있어요...",
    "화면 목록을 다듬고 있어요..."
  ];
  const proposalLoadingTimers = new WeakMap();
  const screenReviewRequests = new Set();

  const MIN_CANVAS_ZOOM = 20;
  const MAX_CANVAS_ZOOM = 200;
  const CANVAS_ZOOM_STEP = 10;

  function getDocument(state, type) {
    return typeOf(state.document) === type ? state.document : state[cacheKey(type)];
  }

  function hasContent(doc) {
    return Boolean(doc?.title && (doc.renderedHtml?.trim() || doc.markdownContent?.trim() ||
      doc.sections?.overview?.trim() || doc.sections?.requirements?.length));
  }

  function documentContent(doc) {
    if (doc.renderedHtml?.trim()) return doc.renderedHtml;
    if (doc.markdownContent?.trim()) return doc.markdownContent;
    return JSON.stringify(doc.sections || {});
  }

  function proposalDocumentContent(doc) {
    const sections = doc?.sections || {};
    const requirements = Array.isArray(sections.requirements) ? sections.requirements.slice(0, 8) : [];
    if (requirements.length) {
      return JSON.stringify({
        overview: String(sections.overview || "").slice(0, 600),
        flow: String(sections.flow || "").slice(0, 600),
        requirements: requirements.map((item) => ({
          id: item.id || "",
          title: String(item.title || "").slice(0, 120),
          body: String(item.body || "").slice(0, 400)
        }))
      });
    }
    return documentContent(doc).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2500);
  }

  async function identity(state, type) {
    const doc = getDocument(state, type);
    if (!hasContent(doc)) return null;
    const source = JSON.stringify({
      projectId: state.project?.id || null, projectName: state.project?.name || "",
      title: doc.title, body: documentContent(doc), sections: doc.sections || null
    });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    return {
      documentId: doc.id || null, version: doc.version || null,
      fingerprint: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")
    };
  }

  function matches(a, b) {
    return Boolean(a && b && a.documentId === b.documentId && a.version === b.version && a.fingerprint === b.fingerprint);
  }

  function sourceRef(type, doc) {
    const prefix = type === "PRD" ? "PRD" : "FEATURE_SPEC";
    return doc.id ? `${prefix}:${doc.id}` : prefix;
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  // Display-only: keep stored prose and screen references unchanged.
  function descriptionText(value, screens) {
    const names = new Map(screens.map(screen => [String(screen.id).toLowerCase(), screen.name]));
    const uuid = /\(?\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b\)?/gi;
    return String(value || "").replace(uuid, (match, offset, text) => {
      const id = match.replace(/[()]/g, "").toLowerCase();
      const name = names.get(id);
      if (!name) return match;
      // AI prose commonly already includes the name immediately before (id).
      if (match.startsWith("(") && match.endsWith(")") &&
          text.slice(0, offset).trimEnd().endsWith(name)) return "";
      return name;
    });
  }

  function button(text, className = "button ghost-btn") {
    const node = element("button", text, className);
    node.type = "button";
    return node;
  }

  function openDocument(type) {
    const state = window.LingoStore.get();
    const target = getDocument(state, type);
    if (!hasContent(target)) return;
    if (typeOf(state.document) !== type) {
      state[cacheKey(typeOf(state.document))] = structuredClone(state.document);
      state.document = structuredClone(target);
    }
    window.LingoStore.set(state);
    if (location.hash === "#/document-draft") window.dispatchEvent(new HashChangeEvent("hashchange"));
    else window.navigate("document-draft");
  }

  function proposalMatchesInputs(proposal, identities) {
    return types.every((type, index) => matches(proposal?.sourceInputs?.[type], identities[index]));
  }

  function updateProposal(mutator) {
    const state = window.LingoStore.get();
    const proposal = state.screenSpec?.proposal;
    if (!proposal) return false;
    mutator(proposal);
    proposal.screens.forEach((screen, index) => { screen.order = index + 1; });
    window.LingoStore.set(state);
    return true;
  }

  function requestDocuments(state) {
    return types.map((type) => {
      const doc = getDocument(state, type);
      const traceRefs = (doc?.sections?.requirements || [])
        .map(item => String(item.id || "").trim())
        .filter(id => /^(REQ|FEAT)-\d+$/i.test(id));
      return {
        ref: sourceRef(type, doc), type, documentId: doc.id || null,
        version: doc.version || null, title: doc.title, traceRefs, content: proposalDocumentContent(doc)
      };
    });
  }

  async function requestProposal(identities, statusNode, requestButton) {
    requestButton.disabled = true;
    let elapsedSteps = 0;
    const updateMessage = () => {
      const message = elapsedSteps < SCREEN_PROPOSAL_INITIAL_MESSAGES.length
        ? SCREEN_PROPOSAL_INITIAL_MESSAGES[elapsedSteps]
        : SCREEN_PROPOSAL_LONG_MESSAGES[(elapsedSteps - SCREEN_PROPOSAL_INITIAL_MESSAGES.length) % SCREEN_PROPOSAL_LONG_MESSAGES.length];
      statusNode.textContent = message;
    };
    updateMessage();
    const timer = setInterval(() => {
      elapsedSteps += 1;
      updateMessage();
    }, 5000);
    proposalLoadingTimers.set(statusNode, () => clearInterval(timer));
    try {
      const state = window.LingoStore.get();
      const currentIdentities = await Promise.all(types.map(type => identity(state, type)));
      const inputsConfirmed = currentIdentities.every(Boolean);
      const inputsUnchanged = types.every((_, index) => matches(identities[index], currentIdentities[index]));
      if (!inputsConfirmed || !inputsUnchanged) {
        await render();
        return;
      }
      const documents = requestDocuments(state);
      const result = await window.LingoAPI.callFeature({
        featureKey: "screen_spec_proposal",
        projectId: state.project?.id || "",
        projectContext: {
          project: { id: state.project?.id || null, name: state.project?.name || "", goal: state.project?.goal || "" },
          user: { role: state.user?.role || "", responsibility: state.user?.responsibility || "" }
        },
        featureContext: { documents },
        userInput: "확인된 두 문서를 바탕으로 화면설계서 작성 대상 화면 후보 목록을 제안해 주세요."
      });
      const rawScreens = result?.data?.screens;
      if (!Array.isArray(rawScreens) || !rawScreens.length) throw new Error("AI가 화면 후보를 반환하지 않았습니다.");
      const allowedRefs = new Set(documents.flatMap(doc => [doc.ref, ...(doc.traceRefs || [])]));
      const screens = rawScreens.map((screen, index) => ({
        id: crypto.randomUUID(), order: index + 1, included: true,
        traceId: /^SCR-\d+$/i.test(String(screen.traceId || ""))
          ? String(screen.traceId).toUpperCase()
          : `SCR-${String(index + 1).padStart(3, "0")}`,
        name: String(screen.name || "").trim(), purpose: String(screen.purpose || "").trim(),
        path: String(screen.path || "").trim(),
        sourceRefs: Array.isArray(screen.sourceRefs) ? screen.sourceRefs.filter(ref => allowedRefs.has(ref)) : []
      })).filter(screen => screen.name);
      if (!screens.length) throw new Error("이름이 있는 화면 후보를 반환하지 않았습니다.");
      const latest = window.LingoStore.get();
      latest.screenSpec = latest.screenSpec || {};
      latest.screenSpec.proposal = {
        status: "draft",
        sourceInputs: Object.fromEntries(types.map((type, index) => [type, currentIdentities[index]])),
        screens
      };
      // Document bodies are sent only for this request and are not copied into local state.
      window.LingoStore.set(latest);
      await render();
    } catch (error) {
      requestButton.disabled = false;
      statusNode.textContent = error?.message || "화면 목록 제안을 받지 못했습니다. 다시 시도해 주세요.";
    } finally {
      const stopTimer = proposalLoadingTimers.get(statusNode);
      stopTimer?.();
      proposalLoadingTimers.delete(statusNode);
    }
  }

  function validGeneratedScreen(data, screenId) {
    return Boolean(data?.screenInfo?.id === screenId &&
      typeof data.screenInfo.name === "string" && typeof data.screenInfo.path === "string" &&
      typeof data.screenInfo.version === "string" && data?.screen?.width === 390 &&
      typeof data.screen.html === "string" && typeof data.screen.css === "string" &&
      Array.isArray(data.descriptions) && Array.isArray(data.reviews));
  }

  function safeScreenMarkup(generated) {
    const template = document.createElement("template");
    template.innerHTML = generated.screen.html;
    template.content.querySelectorAll("script,style,iframe,object,embed,link,meta,base,form").forEach(node => node.remove());
    template.content.querySelectorAll("*").forEach(node => {
      [...node.attributes].forEach(attribute => {
        const name = attribute.name.toLowerCase();
        const value = attribute.value.trim().toLowerCase();
        if (name.startsWith("on") || name === "srcdoc" ||
            (["href", "src", "action", "formaction"].includes(name) && !value.startsWith("#") && !value.startsWith("data:image/"))) {
          node.removeAttribute(attribute.name);
        }
      });
    });
    const elementIds = new Set(generated.descriptions.map(item => item.elementId));
    template.content.querySelectorAll("[data-spec-id]").forEach(node => {
      if (!elementIds.has(node.dataset.specId)) node.removeAttribute("data-spec-id");
    });
    template.content.querySelectorAll("[data-spec-label]").forEach(block => {
      const label = String(block.dataset.specLabel || "").trim();
      const namedMarkers = block.querySelectorAll('[class*="label"], [class*="number"], [class*="num"], [class*="badge"], [class*="marker"], [class*="index"]');
      const candidates = new Set([...block.children, ...namedMarkers]);
      candidates.forEach(candidate => {
        if (!candidate.children.length && candidate.textContent.trim() === label) candidate.remove();
      });
    });
    const css = String(generated.screen.css || "")
      .replace(/@import[^;]*;?/gi, "")
      .replace(/url\s*\([^)]*\)/gi, "none")
      .replace(/position\s*:\s*fixed/gi, "position:sticky")
      .replace(/<\/?(?:script|style)[^>]*>/gi, "")
      .replace(/[<>]/g, "")
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/javascript\s*:/gi, "");
    const labelCss = `[data-spec-label]{position:relative!important;padding-top:40px!important}[data-spec-label]::after{content:attr(data-spec-label);position:absolute!important;z-index:20;top:8px!important;left:8px!important;right:auto!important;display:grid;place-items:center;min-width:24px;height:24px;padding:0 5px;border:2px solid #111;border-radius:999px;background:#fff;color:#111;font:700 11px/1 Arial,sans-serif}`;
    const mobileCss = `html,body{overflow-x:hidden}body{display:flex;justify-content:center;background:#f2f3f5}[data-screen-id]{width:100%!important;max-width:390px!important;min-width:0!important;overflow-x:hidden!important}[data-screen-id] *{max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}`;
    const wireframeCss = `[data-screen-id]{filter:grayscale(1);background:#fff!important;color:#111!important;box-shadow:none!important}[data-screen-id] *{box-shadow:none!important;background-image:none!important}[data-spec-label]{outline:1px solid #d1d5db;outline-offset:-1px}[data-spec-label]::before{content:none!important;display:none!important}[data-screen-id] button,[data-screen-id] input,[data-screen-id] select,[data-screen-id] textarea,[data-screen-id] [class*="card"]{border-radius:2px!important}`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>html,body{margin:0;min-height:100%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}*{box-sizing:border-box}${labelCss}${mobileCss}</style><style>${css}</style><style>${wireframeCss}</style></head><body>${template.innerHTML}</body></html>`;
  }

  function generationSources(state, selected) {
    const plain = value => String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const terms = plain(`${selected.name} ${selected.purpose || ""}`).toLowerCase()
      .split(/[^0-9a-zA-Z가-힣]+/).filter(word => word.length >= 2);
    return types.map(type => {
      const doc = getDocument(state, type);
      const requirements = Array.isArray(doc?.sections?.requirements) ? doc.sections.requirements : [];
      const ranked = requirements.map((item, index) => {
        const text = plain(`${item.title || ""} ${item.body || ""}`).toLowerCase();
        return { item, index, score: terms.reduce((sum, term) => sum + (text.includes(term) ? 1 : 0), 0) };
      }).sort((a, b) => b.score - a.score || a.index - b.index);
      const relevant = ranked.filter(entry => entry.score > 0).slice(0, 3);
      const chosen = relevant.length ? relevant : ranked.slice(0, 2);
      const clauses = chosen.length ? chosen.map(({ item, index }) => ({
        id: String(item.id || `${type === "PRD" ? "PRD" : "FEATURE"}-${index + 1}`),
        title: plain(item.title),
        text: plain(item.body).slice(0, 900)
      })) : [{
        id: `${type === "PRD" ? "PRD" : "FEATURE"}-EXCERPT`,
        title: plain(doc?.title),
        text: plain(doc?.markdownContent || doc?.renderedHtml || JSON.stringify(doc?.sections || {})).slice(0, 1200)
      }];
      return { type, documentId: doc?.id || null, version: doc?.version || null, clauses };
    });
  }

  function generationContext(state, proposal, selected) {
    return {
      mode: "generate",
      scope: {
        id: selected.id,
        traceId: selected.traceId || "",
        name: selected.name,
        path: selected.path || "",
        width: 390,
        version: state.screenSpec?.version || "v1.0",
        purpose: selected.purpose || ""
      },
      sources: generationSources(state, selected),
      screenIndex: proposal.screens.filter(screen => screen.included).map(screen => ({ id: screen.id, traceId: screen.traceId || "", name: screen.name, path: screen.path })),
      presentationContract: {
        target: "mobile-product-screen-only",
        style: "Rinco 390px black-and-white low-fidelity wireframe",
        rules: [
          "모바일 세로 흐름",
          "흰색·검정·회색과 1px 선만 사용",
          "그라디언트·그림자·장식 이미지 금지",
          "가로 스크롤 금지",
          "에디터·Information·Description UI 제외",
          "설명 대상 블록에 data-spec-id와 data-spec-label 연결"
        ]
      },
      existingIds: proposal.screens.map(screen => screen.id)
    };
  }

  async function generateScreen(screenId, identities, statusNode, generateButton, followUp = "", promptInput = null) {
    generateButton.disabled = true;
    statusNode.textContent = followUp ? "현재 화면 문맥으로 AI가 요청을 반영하고 있습니다..." : "선택한 화면 1개를 AI가 생성하고 있습니다...";
    const loadingSkeleton = element("div", "", "ss-generation-skeleton");
    loadingSkeleton.setAttribute("aria-hidden", "true");
    loadingSkeleton.append(element("span"), element("span"), element("span"), element("span"));
    generateButton.parentElement?.append(loadingSkeleton);
    const generationAttemptId = crypto.randomUUID();
    const generationStartedAt = performance.now();
    let projectId = "";
    let generationTrackingStarted = false;
    let generationTrackingFinished = false;
    const trackUtEvent = (eventName, metadata) => {
      if (!window.LingoSupabase?.trackUtEvent || !projectId) return;
      void window.LingoSupabase.trackUtEvent({
        eventName,
        projectId,
        attemptId: generationAttemptId,
        metadata
      });
    };
    try {
      const state = window.LingoStore.get();
      projectId = state.project?.id || "";
      const currentIdentities = await Promise.all(types.map(type => identity(state, type)));
      const proposal = state.screenSpec?.proposal;
      const selected = proposal?.screens?.find(screen => screen.id === screenId && screen.included);
      if (!selected || proposal.status !== "confirmed" || !proposalMatchesInputs(proposal, currentIdentities) ||
          !types.every((_, index) => matches(identities[index], currentIdentities[index]))) {
        throw new Error("확정 목록이나 입력 문서가 변경되었습니다. 현재 상태를 다시 확인해 주세요.");
      }
      generationTrackingStarted = true;
      trackUtEvent("document_generation_started", { document_type: "screen_spec" });
      const result = await window.LingoAPI.callFeature({
        featureKey: "document_create",
        documentType: "screen_spec",
        projectId: state.project?.id || "",
        projectContext: {
          project: { id: state.project?.id || null, name: state.project?.name || "", goal: state.project?.goal || "" },
          user: { role: state.user?.role || "", responsibility: state.user?.responsibility || "" }
        },
        featureContext: generationContext(state, proposal, selected),
        userInput: followUp
          ? `mode=generate. 확정된 모바일 화면 '${selected.name}'에 다음 요청을 반영해 전체 화면설계서 결과를 다시 생성해 주세요: ${followUp}`
          : `mode=generate. 확정된 모바일 화면 '${selected.name}' 한 개를 390px 흑백 와이어프레임으로 생성해 주세요.`
      });
      const generatedData = result?.data && typeof result.data === "object"
        ? { ...result.data, reviews: [] }
        : result?.data;
      if (!validGeneratedScreen(generatedData, selected.id)) {
        throw new Error("AI 생성 결과가 선택한 화면 계약과 일치하지 않습니다.");
      }
      const latest = window.LingoStore.get();
      const latestProposal = latest.screenSpec?.proposal;
      const latestSelected = latestProposal?.screens?.find(screen => screen.id === selected.id && screen.included);
      if (!latestSelected || latestProposal.status !== "confirmed" || !proposalMatchesInputs(latestProposal, currentIdentities)) {
        throw new Error("생성 중 화면 목록이 변경되어 결과를 저장하지 않았습니다.");
      }
      latest.screenSpec.generatedScreens = latest.screenSpec.generatedScreens || {};
      // Preserve the complete structured result without reducing it to a generic document.
      latest.screenSpec.generatedScreens[selected.id] = structuredClone(generatedData);
      latest.screenSpec.selectedScreenId = selected.id;
      window.LingoStore.set(latest);
      let saveError = null;
      try {
        await window.LingoSupabase?.saveScreenSpec?.(latest);
      } catch (error) {
        saveError = error;
        console.warn("[Screen spec sync] 저장에 실패했습니다.", error);
      }
      if (saveError) {
        trackUtEvent("document_generation_failed", {
          document_type: "screen_spec",
          duration_ms: Math.round(performance.now() - generationStartedAt),
          failure_stage: "save",
          error_type: String(saveError?.code || "unknown").slice(0, 64),
          http_status: Number(saveError?.status) || null
        });
        generationTrackingFinished = true;
      } else {
        trackUtEvent("document_generation_completed", {
          document_type: "screen_spec",
          duration_ms: Math.round(performance.now() - generationStartedAt)
        });
        generationTrackingFinished = true;
      }
      await render();
      if (saveError) {
        const currentStatus = document.querySelector("#view-screen-spec .ss-generation-status");
        if (currentStatus) currentStatus.textContent = "화면은 생성되었지만 Supabase 저장에 실패했습니다. 로컬 결과는 유지됩니다.";
      }
    } catch (error) {
      if (generationTrackingStarted && !generationTrackingFinished) {
        trackUtEvent("document_generation_failed", {
          document_type: "screen_spec",
          duration_ms: Math.round(performance.now() - generationStartedAt),
          failure_stage: error?.stage || "unknown",
          error_type: String(error?.code || "unknown").slice(0, 64),
          http_status: Number(error?.status) || null
        });
      }
      generateButton.disabled = false;
      generateButton.textContent = "🔄 다시 시도";
      if (promptInput) promptInput.disabled = false;
      statusNode.textContent = error?.message || "화면 생성에 실패했습니다. 확정 목록은 그대로 유지됩니다.";
    } finally {
      loadingSkeleton.remove();
    }
  }

  function renderDocumentNavigation() {
    const hosts = [
      document.querySelector("#view-document-draft > .content"),
      document.querySelector("#view-role-review > .content")
    ].filter(Boolean);
    hosts.forEach((host) => {
      let nav = host.querySelector(".ss-document-steps");
      if (!nav) { nav = element("nav", "", "ss-document-steps"); host.prepend(nav); }
      fillNavigation(nav, typeOf(window.LingoStore.get().document));
    });
  }

  function flowState(state) {
    if (window.LingoDocumentFlow?.get) return window.LingoDocumentFlow.get(state);
    const hasPrd = hasContent(getDocument(state, "PRD"));
    const hasFeature = hasContent(getDocument(state, "기능정의서"));
    const hasScreen = Boolean(state.screenSpec?.proposal?.screens?.length);
    return {
      prd: { exists: hasPrd, available: true },
      feature: { exists: hasFeature, available: hasPrd },
      screen: { exists: hasScreen, available: hasFeature }
    };
  }

  async function startScreenSpecGeneration() {
    window.navigate("screen-spec");
    await render();
    const request = document.querySelector("#view-screen-spec .screen-proposal-actions .primary-btn");
    if (request && !request.disabled) request.click();
  }

  function showGenerationConfirm(type) {
    const documentName = type === "기능정의서" ? "기능정의서" : "화면설계서";
    const dialog = document.createElement("dialog");
    dialog.className = "modal";
    dialog.setAttribute("aria-labelledby", "documentGenerationConfirmTitle");
    dialog.innerHTML = `
      <div class="modal-header"><h2 id="documentGenerationConfirmTitle">${documentName}를 생성하시겠습니까?</h2></div>
      <div class="modal-body"><p class="help">현재 프로젝트의 PRD와 기능정의서를 바탕으로 ${documentName} 초안을 만들어요. 기존 문서는 그대로 보존됩니다.</p></div>
      <div class="modal-footer"><button class="button ghost-btn" type="button" data-confirm-cancel>취소</button><button class="button primary-btn" type="button" data-confirm-create>${documentName} 생성</button></div>`;
    const close = () => { dialog.close(); dialog.remove(); };
    dialog.querySelector("[data-confirm-cancel]").addEventListener("click", close);
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
    dialog.querySelector("[data-confirm-create]").addEventListener("click", () => {
      close();
      if (type === "기능정의서") window.LingoStartFeatureSpecGeneration?.();
      else startScreenSpecGeneration();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  function requestGenerationEntry(type) {
    const state = window.LingoStore.get();
    const flow = flowState(state);
    if (type === "PRD") {
      // PRD는 문서작성 화면의 기존 전환 로직을 사용해 현재 문서 캐시를 보존한다.
      if (typeof window.switchDocument === "function") window.switchDocument("PRD");
      if (location.hash !== "#/document-draft") window.navigate("document-draft");
      return;
    }
    const step = type === "기능정의서" ? flow.feature : flow.screen;
    if (type === "화면설계서" && !step.available && flow.prd.exists && !flow.feature.exists) {
      state.documentFlow = { ...(state.documentFlow || {}), pendingTarget: "screen-spec" };
      window.LingoStore.set(state);
      showGenerationConfirm("기능정의서");
      return;
    }
    if (!step.available) return;
    if (step.exists) {
      if (type === "기능정의서") openDocument(type);
      else window.navigate("screen-spec");
      return;
    }
    showGenerationConfirm(type);
  }

  function fillNavigation(nav, current) {
    const state = window.LingoStore.get();
    const flow = flowState(state);
    nav.setAttribute("aria-label", "문서 흐름");
    nav.replaceChildren();
    [...types, "화면설계서"].forEach((type) => {
      const stepFlow = type === "PRD" ? flow.prd : type === "기능정의서" ? flow.feature : flow.screen;
      const exists = stepFlow.exists;
      const canAccess = stepFlow.available;
      const step = button(`${current === type ? "" : exists ? "✓ " : ""}${type}`);
      step.dataset.state = current === type ? "active" : exists ? "complete" : canAccess ? "available" : "pending";
      step.setAttribute("aria-label", type);
      step.setAttribute("aria-pressed", String(current === type));
      if (current === type) step.setAttribute("aria-current", "step");
      step.disabled = !canAccess || current === type;
      step.title = current === type ? "현재 문서" : exists ? "문서 보기" : canAccess ? `${type} 생성` : "이전 문서를 먼저 생성해 주세요";
      if (canAccess && current !== type) {
        step.addEventListener("click", () => requestGenerationEntry(type));
      }
      nav.append(step);
    });
  }

  function renderEditor(content, identities, proposal) {
    const state = window.LingoStore.get();
    const included = (proposal?.screens || []).filter(screen => screen.included);
    const selectedId = included.some(screen => screen.id === state.screenSpec?.selectedScreenId)
      ? state.screenSpec.selectedScreenId : included[0]?.id;
    const selected = included.find(screen => screen.id === selectedId);
    const stored = state.screenSpec?.generatedScreens?.[selectedId];
    const generated = validGeneratedScreen(stored, selectedId) ? stored : null;
    const index = included.findIndex(screen => screen.id === selectedId);
    const heading = element("header", "", "ss-document-heading");
    const titleRow = element("div", "", "document-title-row");
    titleRow.append(
      element("h1", `${state.project?.name || "링코 프로젝트"} 화면설계서`, "page-title")
    );
    const exportMenu = generated ? window.LingoDocumentExport?.createMenu?.("screen_spec") : null;
    if (exportMenu) titleRow.append(exportMenu);
    heading.append(element("p", "AI DOCUMENT · MOBILE WIREFRAME", "eyebrow"), titleRow);
    const workspace = element("div", "", "doc-workspace layout-two ss-workspace");
    workspace.setAttribute("aria-label", "화면설계서 편집기");
    const documentPanel = element("article", "", "document ss-screen-document");
    documentPanel.setAttribute("aria-label", "화면설계서 문서");
    documentPanel.append(heading);
    const info = generated?.screenInfo || {
      name: selected?.name || "",
      id: selected?.id || "",
      path: selected?.path || "",
      version: state.screenSpec?.version || "v1.0"
    };
    const status = element("p", stored && !generated ? "기존 결과는 모바일 화면설계서 형식으로 다시 생성해 주세요." : "", "help ss-generation-status");
    status.setAttribute("role", "status");
    const generate = button(generated ? "AI로 다시 생성" : "선택 화면 AI 생성", "button primary-btn");
    generate.disabled = !selected || proposal?.status !== "confirmed" || !proposalMatchesInputs(proposal, identities);
    generate.addEventListener("click", () => generateScreen(selectedId, identities, status, generate));
    const center = element("section", "", "ss-center");
    center.setAttribute("aria-label", "스토리보드");
    const contextBar = element("section", "", "ss-context-bar");
    contextBar.setAttribute("aria-label", "현재 화면 정보");
    const select = element("select", "", "select");
    select.setAttribute("aria-label", "화면 선택");
    if (!included.length) select.append(element("option", "확정된 화면 없음"));
    included.forEach(screen => {
      const option = element("option", `${screen.traceId ? `${screen.traceId} · ` : ""}${screen.name}`);
      option.value = screen.id;
      option.selected = screen.id === selectedId;
      select.append(option);
    });
    const choose = id => {
      const latest = window.LingoStore.get();
      latest.screenSpec.selectedScreenId = id;
      window.LingoStore.set(latest);
      render();
    };
    select.disabled = !included.length;
    select.addEventListener("change", () => choose(select.value));
    const selectField = element("label", "", "ss-context-select");
    selectField.append(element("span", "현재 화면", "ss-context-label"), select);
    const contextMeta = element("div", "", "ss-context-meta");
    [["추적 ID", selected?.traceId || "생성 전"], ["현재 위치", `${index + 1} / ${included.length}`], ["버전", info.version || "v1.0"], ["경로", info.path || "설정 전"]].forEach(([label, value]) => {
      const item = element("span", "", "ss-context-item");
      item.append(element("small", label), element("strong", value));
      contextMeta.append(item);
    });
    contextBar.append(selectField, contextMeta);

    let frame = null;
    let frameDocument = null;
    let selectedSpecId = null;
    const specCards = new Map();
    let showAll = null;
    const frameSpecNodes = specId => frameDocument
      ? [...frameDocument.querySelectorAll("[data-spec-id]")].filter(node => node.dataset.specId === specId)
      : [];
    const refreshInspectorState = () => {
      specCards.forEach((card, specId) => {
        card.hidden = Boolean(selectedSpecId && specId !== selectedSpecId);
        card.classList.toggle("is-selected", specId === selectedSpecId);
      });
      if (showAll) showAll.hidden = !selectedSpecId;
      if (frameDocument) {
        frameDocument.querySelectorAll("[data-spec-id]").forEach(node => {
          node.classList.toggle("rinco-spec-selected", node.dataset.specId === selectedSpecId);
        });
      }
    };
    const scrollFrameToSpec = specId => {
      const node = frameSpecNodes(specId)[0];
      if (!node) return;
      const viewportRect = canvasViewport.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      const scale = canvasZoom / 100;
      const top = canvasViewport.scrollTop + frameRect.top - viewportRect.top + node.getBoundingClientRect().top * scale;
      canvasViewport.scrollTo({ top: Math.max(0, top - canvasViewport.clientHeight / 3), behavior: "auto" });
    };
    const selectSpec = (specId, source) => {
      if (!specCards.has(specId)) return;
      selectedSpecId = specId;
      refreshInspectorState();
      const card = specCards.get(specId);
      if (source === "wireframe") card.scrollIntoView({ block: "nearest", behavior: "auto" });
      if (source === "description") scrollFrameToSpec(specId);
    };
    const hoverSpec = (specId, active) => {
      if (specId === selectedSpecId) return;
      specCards.get(specId)?.classList.toggle("is-hovered", active);
      frameSpecNodes(specId).forEach(node => node.classList.toggle("rinco-spec-hover", active));
    };
    const stage = element("div", "", "ss-stagewrap");
    const canvasToolbar = element("div", "", "ss-canvas-toolbar");
    const canvasToolbarTitle = element("strong", "화면 미리보기", "ss-canvas-toolbar-title");
    const canvasControls = element("div", "", "ss-canvas-controls");
    const zoomOut = button("−", "ss-canvas-control");
    const zoomValue = element("output", `${canvasZoom}%`, "ss-canvas-zoom-value");
    const zoomIn = button("+", "ss-canvas-control");
    const zoomFit = button("맞춤", "ss-canvas-control ss-canvas-fit");
    zoomOut.setAttribute("aria-label", "화면 미리보기 10% 축소");
    zoomIn.setAttribute("aria-label", "화면 미리보기 10% 확대");
    zoomFit.setAttribute("aria-label", "화면 미리보기를 Canvas에 맞춤");
    zoomValue.setAttribute("aria-live", "polite");
    canvasControls.append(zoomOut, zoomValue, zoomIn, zoomFit);
    canvasToolbar.append(canvasToolbarTitle, canvasControls);
    const canvasViewport = element("div", "", "ss-canvas-viewport");
    const storyboard = element("div", generated ? "" : "선택한 화면을 AI로 생성해 주세요.", `ss-storyboard${generated ? "" : " help"}`);
    if (generated) {
      const canvasShell = element("div", "", "ss-canvas-shell");
      frame = element("iframe", "", "ss-canvas-frame");
      frame.title = `${generated.screenInfo.name} 모바일 와이어프레임`;
      frame.setAttribute("sandbox", "allow-same-origin");
      frame.setAttribute("scrolling", "no");
      frame.srcdoc = safeScreenMarkup(generated);

      let contentHeight = 760;
      const setZoom = value => {
        canvasZoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, Math.round(value / CANVAS_ZOOM_STEP) * CANVAS_ZOOM_STEP));
        const scale = canvasZoom / 100;
        frame.style.transform = `scale(${scale})`;
        canvasShell.style.width = `${390 * scale}px`;
        canvasShell.style.height = `${contentHeight * scale}px`;
        zoomValue.value = `${canvasZoom}%`;
        zoomValue.textContent = `${canvasZoom}%`;
        zoomOut.disabled = canvasZoom <= MIN_CANVAS_ZOOM;
        zoomIn.disabled = canvasZoom >= MAX_CANVAS_ZOOM;
      };
      const fitCanvas = () => {
        const styles = getComputedStyle(canvasViewport);
        const availableWidth = canvasViewport.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
        const availableHeight = canvasViewport.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
        const fitted = Math.min(100, availableWidth / 390 * 100, availableHeight / contentHeight * 100);
        setZoom(Math.max(MIN_CANVAS_ZOOM, Math.floor(fitted / CANVAS_ZOOM_STEP) * CANVAS_ZOOM_STEP));
        canvasViewport.scrollTo({ top: 0, left: 0 });
      };

      zoomOut.addEventListener("click", () => setZoom(canvasZoom - CANVAS_ZOOM_STEP));
      zoomIn.addEventListener("click", () => setZoom(canvasZoom + CANVAS_ZOOM_STEP));
      zoomFit.addEventListener("click", fitCanvas);
      frame.addEventListener("load", () => {
        frameDocument = frame.contentDocument;
        if (frameDocument) contentHeight = Math.max(760, frameDocument.documentElement.scrollHeight);
        frame.style.height = `${contentHeight}px`;
        setZoom(canvasZoom);
        if (frameDocument) {
          const inspectorStyle = frameDocument.createElement("style");
          inspectorStyle.textContent = `[data-spec-id]{cursor:pointer}[data-spec-id].rinco-spec-hover{outline:2px solid #8294b8!important;outline-offset:2px}[data-spec-id].rinco-spec-selected{outline:3px solid #35558f!important;outline-offset:2px;box-shadow:0 0 0 5px rgba(53,85,143,.14)!important}`;
          frameDocument.head.append(inspectorStyle);
          frameDocument.querySelectorAll("[data-spec-id]").forEach(node => {
            const specId = node.dataset.specId;
            node.tabIndex = node.tabIndex >= 0 ? node.tabIndex : 0;
            node.addEventListener("click", event => {
              event.preventDefault();
              event.stopPropagation();
              selectSpec(specId, "wireframe");
            });
            node.addEventListener("mouseenter", () => hoverSpec(specId, true));
            node.addEventListener("mouseleave", () => hoverSpec(specId, false));
            node.addEventListener("keydown", event => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              event.stopPropagation();
              selectSpec(specId, "wireframe");
            });
          });
          refreshInspectorState();
        }
        storyboard.setAttribute("aria-label", "AI 모바일 화면 렌더링 완료");
      }, { once: true });
      canvasShell.append(frame);
      storyboard.append(canvasShell);
      setZoom(canvasZoom);
    } else {
      zoomOut.disabled = true;
      zoomIn.disabled = true;
      zoomFit.disabled = true;
    }
    if (!generated) storyboard.append(generate, status);
    canvasViewport.append(storyboard);
    stage.append(canvasToolbar, canvasViewport);
    const pagination = element("div", "", "ss-pagination");
    const prev = button("‹"), next = button("›");
    prev.setAttribute("aria-label", "이전 화면"); next.setAttribute("aria-label", "다음 화면");
    prev.disabled = index <= 0; next.disabled = index < 0 || index >= included.length - 1;
    prev.addEventListener("click", () => choose(included[index - 1].id));
    next.addEventListener("click", () => choose(included[index + 1].id));
    pagination.append(prev, element("span", `${index + 1} / ${included.length}`), next);
    center.append(contextBar, stage, pagination);
    documentPanel.append(center);
    const right = element("aside", "", "ai-panel glass-panel ss-right");
    const inspectorHeading = element("div", "", "ss-inspector-heading");
    const inspectorTitle = element("div");
    inspectorTitle.append(element("p", "SCREEN SPEC", "eyebrow"), element("h2", "Description"));
    showAll = button("← 전체 보기", "ss-inspector-all");
    showAll.hidden = true;
    showAll.addEventListener("click", () => {
      selectedSpecId = null;
      frameDocument?.querySelectorAll(".rinco-spec-hover").forEach(node => node.classList.remove("rinco-spec-hover"));
      refreshInspectorState();
    });
    inspectorHeading.append(inspectorTitle, showAll);
    right.append(inspectorHeading);
    const specList = element("div", "", "ss-spec-list");
    (generated?.descriptions || []).forEach(item => {
      const displayTitle = descriptionText(item.title, proposal.screens);
      const card = element("section", "", "ss-spec-card");
      card.dataset.specId = item.elementId;
      card.dataset.specLabel = item.label;
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `${item.label} ${displayTitle} 화면 요소 확인`);
      const title = element("strong");
      title.append(element("span", item.label, "ss-description-label"), document.createTextNode(displayTitle));
      card.append(
        title,
        element("p", descriptionText(item.description, proposal.screens), "help"),
        element("p", `${item.basis} · ${item.sourceRefs.map(ref => descriptionText(ref, proposal.screens)).join(", ") || "근거 ID 없음"}`, "help ss-description-source")
      );
      card.addEventListener("click", () => selectSpec(item.elementId, "description"));
      card.addEventListener("mouseenter", () => hoverSpec(item.elementId, true));
      card.addEventListener("mouseleave", () => hoverSpec(item.elementId, false));
      card.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        selectSpec(item.elementId, "description");
      });
      specCards.set(item.elementId, card);
      specList.append(card);
    });
    if (!generated) specList.append(element("p", "화면 생성 후 요소 명세가 표시됩니다.", "help"));
    const openReview = button(generated?.reviews?.length ? `관점별 검토 ${generated.reviews.length}개 보기 →` : "관점별 검토 시작하기 →");
    openReview.disabled = !generated;
    openReview.classList.remove("ghost-btn");
    openReview.classList.add("primary-btn", "full");
    openReview.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (window.LingoOpenScreenSpecReview) window.LingoOpenScreenSpecReview(selectedId);
      else window.location.hash = "#/screen-spec-review";
    });
    const handoff = button("업무전달 준비 →");
    handoff.disabled = !generated;
    handoff.classList.remove("ghost-btn");
    handoff.classList.add("tonal-btn");
    handoff.addEventListener("click", () => window.navigate("handoff"));
    const footer = element("div", "", "ss-document-footer");
    footer.append(pagination, handoff);
    center.append(footer);
    const reviewPanel = element("div", "", "solid-panel ss-review-panel");
    reviewPanel.append(
      element("h3", "문서 초안 연결"),
      element("p", "전달하기 전에 기획자·개발자·디자이너 관점에서 피드백을 확인하세요.", "help"),
      openReview
    );
    right.append(reviewPanel, specList);
    if (generated) right.append(generate, status);
    workspace.append(documentPanel, right);
    content.append(workspace);
  }

  async function requestScreenReview(role, selected, generated, statusNode, requestButton) {
    if (!selected || !generated) return;
    const requestKey = `${selected.id}:${generated.screenInfo?.version || "v1.0"}:${role}`;
    if (screenReviewRequests.has(requestKey)) return;
    screenReviewRequests.add(requestKey);
    requestButton.disabled = true;
    statusNode.textContent = "선택한 관점으로 검토 중입니다...";
    const skeleton = element("div", "", "review-card-skeleton");
    skeleton.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 4; index += 1) skeleton.append(element("span"));
    requestButton.parentElement?.insertBefore(skeleton, requestButton);
    try {
      const state = window.LingoStore.get();
      const result = await window.LingoAPI.callFeature({
        featureKey: "role_review",
        role,
        projectId: state.project?.id || "",
        projectContext: {
          project: { name: state.project?.name || "", goal: state.project?.goal || "" },
          user: { project_role: state.user?.role || "", responsibility: state.user?.responsibility || "" }
        },
        featureContext: {
          document: {
            title: `${selected.name} 화면설계서`,
            type: "화면설계서",
            version: generated.screenInfo?.version || "v1.0",
            overview: selected.purpose || "",
            requirements: generated.descriptions.map((item) => ({
              id: item.elementId,
              title: item.title,
              body: item.description,
              sourceRefs: item.sourceRefs
            }))
          }
        },
        userInput: `${selected.name} 화면을 ${role} 관점으로 검토해 주세요.`
      });
      const feedbacks = result?.data?.feedbacks || [];
      const validElementIds = new Set(generated.descriptions.map((item) => item.elementId));
      const reviews = feedbacks.map((item, index) => ({
        id: item.feedback_id || `screen-review-${selected.id}-${role}-${index}`,
        elementId: validElementIds.has(item.impact_scope) ? item.impact_scope : (validElementIds.has(item.document_anchor) ? item.document_anchor : selected.id),
        fieldId: null,
        role,
        priority: item.priority || "보통",
        target: item.impact_scope || item.document_anchor || "화면 전체",
        problem: item.confirmation_point || "검토 항목",
        impact: item.role_impact || "화면 구현 또는 검증 과정에서 재작업이 발생할 수 있습니다.",
        recommendation: item.improvement_suggestion || "관련 상태와 동작을 화면설계서에 명시합니다.",
        evidence: item.evidence_type || "AI 추론",
        evidenceLocation: item.evidence_location || item.document_anchor || "",
        applied: false
      }));
      const latest = window.LingoStore.get();
      const target = latest.screenSpec?.generatedScreens?.[selected.id];
      if (!target) throw new Error("검토 대상 화면이 변경되었습니다.");
      target.reviews = [...(target.reviews || []).filter((item) => item.role !== role), ...reviews];
      window.LingoStore.set(latest);
      await window.LingoSupabase?.saveScreenSpec?.(latest);
      renderReview();
    } catch (error) {
      screenReviewRequests.delete(requestKey);
      requestButton.disabled = false;
      requestButton.textContent = "🔄 다시 시도";
      statusNode.textContent = error?.message || "검토에 실패했습니다. 다시 시도해 주세요.";
    } finally {
      skeleton.remove();
    }
  }

  function renderReview() {
    const root = document.getElementById("view-screen-spec-review");
    if (!root) return;
    const state = window.LingoStore.get();
    const proposal = state.screenSpec?.proposal;
    const included = (proposal?.screens || []).filter(screen => screen.included);
    const selected = included.find(screen => screen.id === state.screenSpec?.selectedScreenId) || included[0];
    const stored = selected ? state.screenSpec?.generatedScreens?.[selected.id] : null;
    const generated = selected && validGeneratedScreen(stored, selected.id) ? stored : null;
    const content = element("section", "", "content wide ss-review-page");
    const back = button("← 화면 명세로 돌아가기");
    back.addEventListener("click", () => window.navigate("screen-spec"));
    const heading = element("header", "", "ss-review-heading");
    heading.append(element("p", "AI DOCUMENT REVIEW", "eyebrow"), element("h1", "관점별 검토", "page-title"),
      element("p", selected ? `${selected.name} 화면을 기획·디자인·개발·QA 관점에서 확인합니다.` : "검토할 화면을 선택해 주세요.", "lead"));
    const layout = element("div", "", "doc-workspace layout-two");
    const documentPanel = element("article", "", "document ss-review-document");
    documentPanel.append(element("p", "화면설계서 · 전용 검토", "eyebrow"), element("h2", selected?.name || "화면 미선택"));
    if (generated) {
      const meta = element("p", `${generated.screenInfo?.path || selected?.path || "경로 설정 전"} · ${generated.screenInfo?.version || "v1.0"}`, "status-pill");
      documentPanel.append(meta, element("p", selected?.purpose || "화면 목적이 없습니다.", "lead"));
      (generated.descriptions || []).forEach((description) => {
        const block = element("section", "", "req-card");
        block.dataset.screenAnchor = description.elementId || selected.id;
        block.append(
          element("p", description.elementId || "화면 요소", "req-id"),
          element("h3", description.title || description.label || "화면 요소"),
          element("p", description.description || "설명이 없습니다.")
        );
        documentPanel.append(block);
      });
    } else {
      documentPanel.append(element("p", "먼저 화면설계서를 생성해 주세요.", "help"));
    }
    const groups = [["pm", "기획"], ["planner", "기획"], ["designer", "디자인"], ["developer", "개발"], ["qa", "QA"]];
    const used = new Set();
    const summary = element("aside", "", "ai-panel glass-panel");
    summary.append(
      element("p", "REVIEW SUMMARY", "eyebrow"),
      element("h2", selected?.name || "화면 미선택"),
      element("p", generated ? `전체 검토 ${generated.reviews.length}개` : "먼저 화면 명세를 생성해 주세요.", "status-pill")
    );
    groups.forEach(([key, label]) => {
      if (used.has(label)) return;
      used.add(label);
      const reviews = (generated?.reviews || []).filter(review => key === "planner" ? false : review.role === key || (key === "pm" && review.role === "planner"));
      const section = element("section", "", "ss-review-group");
      section.append(element("h2", `${label} 관점`));
      if (!reviews.length) section.append(element("p", "현재 등록된 검토 항목이 없습니다.", "help"));
      reviews.forEach(review => {
        const card = element("article", "", "review-card");
        const priority = element("span", `우선순위 ${review.priority || "보통"}`, `status-pill ${review.priority === "높음" ? "warning" : ""}`);
        card.append(priority);
        [["관련 항목", review.target || review.elementId || "화면 전체"], ["문제", review.problem || review.message || "검토 항목"], ["영향", review.impact || "구현 또는 검증에 영향을 줄 수 있습니다."], ["권장 반영안", review.recommendation || review.suggestion?.v || "화면설계서에 필요한 상태와 동작을 명시합니다."]].forEach(([field, value]) => {
          const row = element("div", "", field === "권장 반영안" ? "ai-suggestion" : "");
          row.append(element("strong", field), element("p", value));
          card.append(row);
        });
        const evidence = element("details");
        evidence.append(element("summary", "근거 보기"), element("p", `${review.evidence || "AI 추론"}${review.evidenceLocation ? ` · ${review.evidenceLocation}` : ""}`, "help"));
        card.append(evidence);
        const apply = button(review.applied ? "✓ 문서 반영 완료" : "문서에 반영", "button primary-btn");
        apply.disabled = Boolean(review.applied);
        apply.addEventListener("click", async () => {
          const latest = window.LingoStore.get();
          const target = latest.screenSpec?.generatedScreens?.[selected.id];
          const targetReview = target?.reviews?.find((item) => item.id === review.id);
          if (!target || !targetReview) return;
          targetReview.applied = true;
          const description = target.descriptions?.find((item) => item.elementId === targetReview.elementId);
          const recommendation = targetReview.recommendation || targetReview.suggestion?.v || "";
          if (description && recommendation && !String(description.description || "").includes(recommendation)) {
            description.description = `${description.description || ""} (검토 반영: ${recommendation})`.trim();
          }
          window.LingoStore.set(latest);
          await window.LingoSupabase?.saveScreenSpec?.(latest);
          renderReview();
          const changed = Array.from(document.querySelectorAll("[data-screen-anchor]")).find((node) => node.dataset.screenAnchor === targetReview.elementId) || document.querySelector(".ss-review-document");
          changed?.scrollIntoView({ behavior: "smooth", block: "center" });
          changed?.classList.add("document-review-highlight");
          window.setTimeout(() => changed?.classList.remove("document-review-highlight"), 1500);
        });
        card.append(apply);
        section.append(card);
      });
      const reviewStatus = element("p", "", "help");
      const requestReview = button(reviews.length ? `${label} 관점 검토 완료` : `${label} 관점 검토 시작`, "button ghost-btn");
      requestReview.disabled = !generated || reviews.length > 0;
      requestReview.addEventListener("click", () => requestScreenReview(key, selected, generated, reviewStatus, requestReview));
      section.append(requestReview, reviewStatus);
      summary.append(section);
    });
    const handoff = button("업무전달 준비하기 →", "button primary-btn full");
    handoff.disabled = !generated;
    handoff.addEventListener("click", () => window.navigate("handoff"));
    summary.append(handoff, back);
    layout.append(documentPanel, summary);
    content.append(heading, layout);
    root.replaceChildren(content);
    document.getElementById("viewContainer").scrollTop = 0;
  }

  function renderProposal(content, identities, proposal) {
    const section = element("dialog", "", "screen-proposal");
    section.setAttribute("aria-labelledby", "screenProposalTitle");
    const title = element("h2", "화면 목록 선택");
    title.id = "screenProposalTitle";
    section.append(title, element("p", "포함할 화면을 선택하고 화면명과 순서를 정리해 주세요.", "help"));
    const state = window.LingoStore.get();
    section.append(element("p", types.map(type => {
      const doc = getDocument(state, type);
      return `${type}: ${doc?.title || "문서 없음"}`;
    }).join(" · "), "help ss-modal-references"));
    const proposalStatus = element("p", "", "help");
    proposalStatus.setAttribute("role", "status");
    const close = button("닫기");
    const closeModal = () => {
      proposalLoadingTimers.get(proposalStatus)?.();
      proposalLoadingTimers.delete(proposalStatus);
      section.close();
      window.navigate("document-draft");
    };
    close.addEventListener("click", closeModal);
    section.addEventListener("cancel", event => { event.preventDefault(); closeModal(); });
    const modalActions = element("div", "", "screen-proposal-actions");
    modalActions.append(close);

    if (!proposal || !proposalMatchesInputs(proposal, identities)) {
      const request = button(proposal ? "변경된 입력으로 다시 제안 받기" : "AI 화면 목록 제안 받기", "button primary-btn");
      request.disabled = !identities.every(Boolean);
      request.addEventListener("click", () => requestProposal(identities, proposalStatus, request));
      modalActions.append(request);
      section.append(modalActions, proposalStatus);
      content.append(section);
      return;
    }

    const list = element("ol", "", "screen-proposal-list");
    proposal.screens.forEach((screen, index) => {
      const item = element("li", "", "screen-proposal-item");
      item.dataset.screenId = screen.id;
      const order = element("div", "", "screen-order-controls");
      const up = button("↑");
      up.setAttribute("aria-label", `${screen.name} 위로 이동`);
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        updateProposal((draft) => {
          [draft.screens[index - 1], draft.screens[index]] = [draft.screens[index], draft.screens[index - 1]];
          draft.status = "draft";
        });
        render();
      });
      const down = button("↓");
      down.setAttribute("aria-label", `${screen.name} 아래로 이동`);
      down.disabled = index === proposal.screens.length - 1;
      down.addEventListener("click", () => {
        updateProposal((draft) => {
          [draft.screens[index], draft.screens[index + 1]] = [draft.screens[index + 1], draft.screens[index]];
          draft.status = "draft";
        });
        render();
      });
      order.append(element("span", String(screen.order), "screen-order-number"), up, down);

      const includeLabel = element("label", "", "screen-include");
      const include = element("input");
      include.type = "checkbox";
      include.checked = screen.included;
      include.addEventListener("change", () => {
        updateProposal((draft) => {
          const target = draft.screens.find(item => item.id === screen.id);
          target.included = include.checked;
          draft.status = "draft";
        });
        render();
      });
      includeLabel.append(include, document.createTextNode(" 포함"));

      const fields = element("div", "", "screen-proposal-fields");
      [["화면명", "name"]].forEach(([labelText, field]) => {
        const label = element("label", labelText, "field");
        const input = element("input", "", "input");
        input.value = screen[field];
        input.required = field === "name";
        input.addEventListener("change", () => {
          updateProposal((draft) => {
            const target = draft.screens.find(item => item.id === screen.id);
            target[field] = input.value.trim();
            draft.status = "draft";
          });
          render();
        });
        label.append(input);
        fields.append(label);
      });
      const refs = element("p", screen.sourceRefs.length ? `${screen.traceId} · 근거: ${screen.sourceRefs.join(", ")}` : `${screen.traceId} · 근거 문서 참조 없음`, "help screen-source-refs");
      fields.append(refs);
      item.append(includeLabel, fields, order);
      list.append(item);
    });
    section.append(list);

    const included = proposal.screens.filter(screen => screen.included);
    const canConfirm = included.length > 0 && included.every(screen => screen.name.trim());
    const confirm = button(proposal.status === "confirmed" ? "화면 목록 확정됨" : "보정한 화면 목록 확정", "button primary-btn");
    confirm.disabled = proposal.status === "confirmed" || !canConfirm;
    confirm.addEventListener("click", () => {
      updateProposal((draft) => { draft.status = "confirmed"; });
      render();
    });
    proposalStatus.textContent = proposal.status === "confirmed"
      ? `${included.length}개 화면 목록을 확정했습니다. 한 화면 생성은 다음 단계에서 연결됩니다.`
      : `${included.length}개 화면이 포함되어 있습니다. 보정 후 목록을 확정해 주세요.`;
    section.append(confirm, proposalStatus);
    content.append(section);

  }

  async function render() {
    const root = document.getElementById("view-screen-spec");
    if (!root) return;
    const ticket = ++renderVersion;
    root.replaceChildren(element("p", "입력 문서를 확인하고 있습니다.", "help"));
    try {
      const state = window.LingoStore.get();
      if (flowState(state).childDocumentsLinked === false) {
        root.replaceChildren(element("p", "이 PRD 버전과 연결된 문서는 확인할 수 없습니다.", "help"));
        return;
      }
      const identities = await Promise.all(types.map(type => identity(state, type)));
      if (ticket !== renderVersion) return;
      const content = element("section", "", "ss-editor");
      const nav = element("nav", "", "ss-document-steps");
      fillNavigation(nav, "화면설계서");
      content.append(nav);
      const proposal = state.screenSpec?.proposal;
      const hasGeneratedScreen = proposal?.screens?.some(screen =>
        validGeneratedScreen(state.screenSpec?.generatedScreens?.[screen.id], screen.id));
      if (proposal?.status === "confirmed" || hasGeneratedScreen) renderEditor(content, identities, proposal);
      else renderProposal(content, identities, proposal);
      root.replaceChildren(content);
      document.getElementById("viewContainer").scrollTop = 0;
      root.querySelector("dialog")?.showModal();
    } catch (error) {
      console.error("[ScreenSpec render]", error);
      const errorMessage = element("p", "입력 문서 정보를 읽지 못했습니다. 페이지를 새로고침해 주세요.", "help");
      errorMessage.setAttribute("role", "alert");
      root.replaceChildren(errorMessage);
    }
  }

  window.LingoScreenSpec = { render, renderReview, renderDocumentNavigation, requestGenerationEntry, startScreenSpecGeneration };
})();
