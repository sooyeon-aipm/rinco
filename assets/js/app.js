(function () {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = () => window.LingoStore.get();
  const save = (mutator) => window.LingoStore.update(mutator);

  function setText(selector, text) {
    const node = $(selector);
    if (node) node.textContent = text;
  }

  function escapeHTML(value) {
    return String(value || "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
  }

  function renderMarkdownHTML(md) {
    if (!md) return "";
    let html = escapeHTML(md.trim());

    // 1. Remove unwanted Markdown Table syntax if present
    html = html.replace(/\|[^\n]+\|\n\|[-|\s]+\|\n(\|[^\n]+\|\n?)+/g, (match) => {
      const rows = match.trim().split("\n").filter(r => !r.includes("---"));
      if (rows.length < 2) return "";
      const contentRows = rows.slice(1).map(row => {
        const cols = row.split("|").map(c => c.trim()).filter(Boolean);
        return `<div class="ai-table-row"><strong>${cols[0] || ''}</strong>: ${cols.slice(1).join(" - ")}</div>`;
      }).join("");
      return `<div class="ai-table-box">${contentRows}</div>`;
    });

    // 2. Headings
    html = html.replace(/^### (.*$)/gim, '<h4 class="ai-h3">$1</h4>');
    html = html.replace(/^## (.*$)/gim, '<h3 class="ai-h2">$1</h3>');
    html = html.replace(/^# (.*$)/gim, '<h2 class="ai-h1">$1</h2>');

    // 3. Horizontal Rules
    html = html.replace(/^---$/gim, '<hr class="ai-divider">');

    // 4. Blockquotes
    html = html.replace(/^> (.*$)/gim, '<blockquote class="ai-callout">$1</blockquote>');

    // 5. Bold & Italic & Code
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/`(.*?)`/g, '<code class="ai-code">$1</code>');

    // 5.1 6가지 한글 정보 상태 태그 뱃지 변환
    html = html.replace(/(?:<code class="ai-code">)?프로젝트_확정(?:<\/code>)?/g, '<span class="status-pill success" style="font-size:11px; padding:2px 8px;"><span class="status-dot"></span>프로젝트_확정</span>');
    html = html.replace(/(?:<code class="ai-code">)?조사_검증됨(?:<\/code>)?/g, '<span class="status-pill" style="font-size:11px; padding:2px 8px; background:#e8f4fd; color:#0b6bcb;"><span class="status-dot" style="background:#0b6bcb;"></span>조사_검증됨</span>');
    html = html.replace(/(?:<code class="ai-code">)?미검증_가설(?:<\/code>)?/g, '<span class="status-pill warning" style="font-size:11px; padding:2px 8px;"><span class="status-dot"></span>미검증_가설</span>');
    html = html.replace(/(?:<code class="ai-code">)?논의_중(?:<\/code>)?/g, '<span class="status-pill" style="font-size:11px; padding:2px 8px; background:#fef0e6; color:#c25e00;"><span class="status-dot" style="background:#c25e00;"></span>논의_중</span>');
    html = html.replace(/(?:<code class="ai-code">)?정보_누락(?:<\/code>)?/g, '<span class="status-pill error" style="font-size:11px; padding:2px 8px;"><span class="status-dot"></span>정보_누락</span>');
    html = html.replace(/(?:<code class="ai-code">)?AI_제안(?:<\/code>)?/g, '<span class="status-pill" style="font-size:11px; padding:2px 8px; background:#f2edff; color:#6938ef;"><span class="status-dot" style="background:#6938ef;"></span>AI_제안</span>');

    // 6. Bullet lists
    const lines = html.split("\n");
    let inList = false;
    const processedLines = [];

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (/^[\-\*\•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        const itemContent = trimmed.replace(/^([\-\*\•]|\d+\.)\s+/, "");
        if (!inList) {
          inList = true;
          processedLines.push('<ul class="ai-list">');
        }
        processedLines.push(`<li>${itemContent}</li>`);
      } else {
        if (inList) {
          inList = false;
          processedLines.push('</ul>');
        }
        if (trimmed) {
          if (trimmed.startsWith("<h") || trimmed.startsWith("<blockquote") || trimmed.startsWith("<hr") || trimmed.startsWith("<div")) {
            processedLines.push(trimmed);
          } else {
            processedLines.push(`<p class="ai-p">${trimmed}</p>`);
          }
        }
      }
    });
    if (inList) processedLines.push('</ul>');

    return processedLines.join("");
  }

  window.selectChoiceOption = function(btn) {
    if (!btn) return;
    const parent = btn.closest("[data-choice-group]");
    if (parent) {
      parent.querySelectorAll(".choice").forEach((item) => item.setAttribute("aria-pressed", "false"));
    }
    btn.setAttribute("aria-pressed", "true");
  };

  function bindChoices(name, initial) {
    $$(`[data-choice-group="${name}"] .choice`).forEach((button) => {
      if (button.dataset.value === initial) {
        button.setAttribute("aria-pressed", "true");
      }
      button.addEventListener("click", () => {
        window.selectChoiceOption(button);
      });
    });
  }

  function selectedChoice(name) {
    return $(`[data-choice-group="${name}"] .choice[aria-pressed="true"]`)?.dataset.value || "";
  }

  // ========================================================
  // SPA Router
  // ========================================================
  const validRoutes = [
    "home",
    "onboarding-project",
    "onboarding-role",
    "dashboard",
    "document-draft",
    "role-review",
    "tasks",
    "handoff"
  ];

  function getActiveRoute() {
    const raw = location.hash.replace(/^#\/?/, "").split("?")[0].trim();
    if (!raw) return "home";
    if (raw === "project" || raw === "project-home") return "dashboard";
    if (raw === "docs") return "document-draft";
    if (raw === "review") return "role-review";
    return validRoutes.includes(raw) ? raw : "home";
  }

  function navigate(route) {
    location.hash = `#/${route}`;
  }
  window.navigate = navigate;

  function handleRoute() {
    const route = getActiveRoute();
    const s = state();

    // 온보딩과 로컬 UI 테스트는 로그인 없이 진행할 수 있다.
    // Supabase 동기화 여부는 별도의 로그인 세션 상태에서 결정한다.
    const workspaceRoutes = ["dashboard", "document-draft", "role-review", "tasks", "handoff"];
    if (workspaceRoutes.includes(route) && (!s.setupComplete || !s.project.name)) {
      navigate("onboarding-project");
      return;
    }

    // Set body route attribute
    document.body.dataset.route = route;

    // Toggle view panels
    $$(".view-panel").forEach((panel) => {
      if (panel.dataset.view === route) {
        panel.classList.add("is-active");
      } else {
        panel.classList.remove("is-active");
      }
    });

    // Update active nav link states in Sidebar and Topbar
    $$("#sidebarNavList .nav-link, #topbarNav a, .mobile-sheet .nav-link").forEach((link) => {
      const linkRoute = link.dataset.route;
      if (linkRoute === route) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    // Update Topbar project title if present
    if (window.LingoComponents && typeof window.LingoComponents.updateProjectName === "function") {
      window.LingoComponents.updateProjectName(state().project.name);
    }

    // 프로젝트 홈 화면 및 AI 문서작성 화면은 사이드바에 기존 메뉴 대신 AI 에이전트 채팅창 상시 노출
    const sidebar = $("#appSidebar");
    const sidebarNav = $("#sidebarNav");
    const sidebarHomeChat = $("#sidebarHomeChat");
    const btnToggleSidebarMode = $("#btnToggleSidebarMode");
    const frame = $("#appFrame");

    const isAiChatRoute = route === "dashboard" || route === "document-draft";
    if (isAiChatRoute) {
      frame?.style.setProperty("--sidebar", "380px");
      sidebar?.classList.add("sidebar-chat-mode");
      if (sidebarNav) sidebarNav.style.display = "none";
      if (sidebarHomeChat) sidebarHomeChat.style.display = "flex";
      if (btnToggleSidebarMode) btnToggleSidebarMode.style.display = "inline-flex";

      const welcomeHeader = $("#sidebarChatHeader");
      const suggestionChips = $("#chatSuggestionChips");
      const messagesList = $("#chatMessagesList");
      const hasMessages = messagesList && messagesList.children.length > 0;
      if (welcomeHeader) welcomeHeader.style.display = hasMessages ? "none" : "flex";
      if (suggestionChips) suggestionChips.style.display = hasMessages ? "none" : "flex";
    } else {
      frame?.style.removeProperty("--sidebar");
      sidebar?.classList.remove("sidebar-chat-mode");
      if (sidebarNav) sidebarNav.style.display = "block";
      if (sidebarHomeChat) sidebarHomeChat.style.display = "none";
      if (btnToggleSidebarMode) btnToggleSidebarMode.style.display = "none";
    }

    // Trigger page-specific re-renders
    if (route === "onboarding-project") renderProjectSetupFields();
    if (route === "onboarding-role") renderRoleSetupFields();
    if (route === "dashboard") renderProjectHome();
    if (route === "document-draft") renderDocument();
    if (route === "role-review") {
      renderDocument();
      const role = $(".tab[aria-selected='true']")?.dataset.role || "개발자";
      renderReviews(role);
      requestRoleReview(role);
    }
    if (route === "tasks") {
      renderTasks();
      requestNextActions();
    }
    if (route === "handoff") renderHandoff();

    // Reset scroll position to top
    window.scrollTo(0, 0);
  }

  // ========================================================
  // Onboarding 1: Project Setup
  // ========================================================
  function renderProjectSetupFields() {
    if ($("#projectName")) $("#projectName").value = "";
    if ($("#projectGoal")) $("#projectGoal").value = "";
    renderFiles(state().project.sources || []);
  }

  function initProjectSetup() {
    renderProjectSetupFields();

    $("#sourceFiles")?.addEventListener("change", (event) => {
      const files = Array.from(event.target.files).map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type || "일반 파일"
      }));
      save((draft) => {
        draft.project.sources = files;
        draft.project.uploadFailed = false;
      });
      renderFiles(files);
    });

    const handleNextStep = (e) => {
      if (e) e.preventDefault();
      const name = $("#projectName")?.value?.trim() || "";
      const goal = $("#projectGoal")?.value?.trim() || "";

      if (!name) {
        alert("프로젝트 이름을 입력해 주세요.");
        $("#projectName")?.focus();
        return;
      }
      if (!goal) {
        alert("프로젝트 목표를 입력해 주세요.");
        $("#projectGoal")?.focus();
        return;
      }

      const sources = state().project.sources || [];

      save((draft) => {
        draft.project.name = name;
        draft.project.goal = goal;
        draft.project.sources = sources;
      });

      navigate("onboarding-role");
    };

    window.LingoProjectNext = handleNextStep;
    $("#onboardingProjectForm")?.addEventListener("submit", handleNextStep);
    $("[data-next]")?.addEventListener("click", handleNextStep);
    $("[data-close]")?.addEventListener("click", () => {
      window.LingoStore.reset();
      navigate("home");
    });

    // 랜딩에서 '새 프로젝트 시작하기' 클릭 시 이전 잔여 데이터를 완전 리셋
    $("[data-start]")?.addEventListener("click", () => {
      window.LingoStore.reset();
      if ($("#projectName")) $("#projectName").value = "";
      if ($("#projectGoal")) $("#projectGoal").value = "";
      if ($("#fileList")) $("#fileList").innerHTML = "";
    });
  }

  function renderFiles(files) {
    const box = $("#fileList");
    if (!box) return;
    const failed = state().project.uploadFailed;
    box.innerHTML = files.length ? files.map((file) => `<div class="file-row"><span>${file.name}</span><span>${Math.ceil(file.size / 1024)}KB · ${file.type}</span></div>`).join("") : "";
    const uploadStatus = $("#uploadStatus");
    if (uploadStatus) {
      uploadStatus.textContent = failed ? "업로드 실패 예시: 파일은 보존됐고 다시 시도할 수 있습니다." : (files.length ? "선택한 자료가 프로젝트 상태에 저장되었습니다." : "");
    }
  }

  // ========================================================
  // Onboarding 2: Role Setup
  // ========================================================
  function renderRoleSetupFields() {
    const s = state();
    if ($("#userName")) $("#userName").value = "";
    if ($("#responsibility")) $("#responsibility").value = "";
    bindChoices("access", s.user.access || "팀원");
    bindChoices("role", s.user.role || "기획자");
  }

  function initRoleSetup() {
    renderRoleSetupFields();

    const handleCreateProject = (e) => {
      if (e) e.preventDefault();
      const name = $("#userName")?.value?.trim() || "";
      const responsibility = $("#responsibility")?.value?.trim() || "";
      const roleError = $("#roleError");

      if (!name) {
        if (roleError) roleError.textContent = "사용자 이름을 입력해 주세요.";
        $("#userName")?.focus();
        return;
      }
      if (!responsibility) {
        if (roleError) roleError.textContent = "담당 업무를 입력해 주세요.";
        $("#responsibility")?.focus();
        return;
      }
      if (roleError) roleError.textContent = "";

      const access = selectedChoice("access") || "팀원";
      const role = selectedChoice("role") || "기획자";

      save((draft) => {
        draft.setupComplete = true;
        if (!isUuid(draft.project.id)) draft.project.id = crypto.randomUUID();
        draft.user = { name, access, role, responsibility };
        
        const projName = draft.project.name || "신규 프로젝트";
        const projGoal = draft.project.goal || "서비스 요구사항 수립";

        draft.document = {
          id: crypto.randomUUID(),
          title: `${projName} 기능정의서`,
          version: "v1.0",
          status: "초안 완성",
          confirmedNotes: [],
          sections: {
            overview: `${projName}의 성공적인 추진을 위해 ${projGoal}`,
            flow: `신규 사용자 진입 → ${role} 검토 요청 → AI 맥락 매핑 → 최종 검수 및 핸드오프 완료.`,
            requirements: [
              { id: "REQ-01", title: `${projName} 주요 스펙 정의`, body: `${name} (${role})님이 등록한 목표: ${projGoal}`, confirmed: true },
              { id: "REQ-02", title: "직군별 검토 시나리오 수립", body: `${role} 및 개발·디자이너·QA 관점의 수용 기준을 검증합니다.`, confirmed: false },
              { id: "REQ-03", title: "산출물 전달 및 핸드오프", body: "모든 필수 요구사항과 예외 처리가 검증되면 담당자에게 최종 전달합니다.", confirmed: true }
            ],
            exceptions: [
              "CASE-01 입력값 누락: 필수 정보가 비어있으면 AI가 확인 필요 상태로 태그합니다.",
              "CASE-02 정책 변경: 요구사항 수정 시 직군별 파급력을 자동 재계산합니다."
            ],
            done: "모든 기능 요구사항이 직군 검토를 통과하고 핸드오프가 실행되면 완료로 처리합니다."
          }
        };

        draft.reviews = [];
        draft.tasks = [];

        draft.handoff = {
          status: "준비 중",
          recipient: "",
          artifacts: [`${projName} 기능정의서 v1.0`, "요구사항 및 직군 검토 명세서"],
          message: `${projName} 기능정의서 작성이 완료되어 전달드립니다. 개발 검토 부탁드립니다.`,
          additionalWork: 2,
          effort: "약 1.0일",
          scheduleImpact: "+0.5일"
        };
      });

      navigate("dashboard");
    };

    window.LingoRoleNext = handleCreateProject;
    $("#onboardingRoleForm")?.addEventListener("submit", handleCreateProject);
    $("[data-create-project]")?.addEventListener("click", handleCreateProject);
  }

  // ========================================================
  // Dashboard / Project Home
  // ========================================================
  let currentAiAnswer = "";
  let homeConversationId = "";
  let homeConversationProjectId = "";
  let homeConversationHistory = [];
  const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");

  function buildLocalProjectContext(s) {
    const document = s.document || {};
    return {
      project: { name: s.project.name || "", goal: s.project.goal || "", status: "local" },
      user: {
        access_level: s.user.access || "",
        project_role: s.user.role || "",
        responsibility: s.user.responsibility || ""
      },
      latestDocument: document.title ? {
        title: document.title,
        type: "local_document",
        version: document.version || "",
        status: document.status || "",
        overview: document.sections?.overview || "",
        userFlow: document.sections?.flow || "",
        doneCriteria: document.sections?.done || "",
        requirements: (document.sections?.requirements || []).slice(0, 8).map((item) => ({
          code: item.id,
          title: item.title,
          body: item.body,
          confirmed: Boolean(item.confirmed)
        }))
      } : null,
      tasks: (s.tasks || []).slice(0, 8).map((item) => ({ title: item.name, status: item.status, background: item.background || "" })),
      reviews: (s.reviews || []).slice(0, 8).map((item) => ({ role: item.role, target: item.target, title: item.title, reason: item.reason, impact: item.impact, suggestion: item.suggestion, status: item.applied ? "applied" : "open" })),
      handoff: s.handoff?.status ? { recipient: s.handoff.recipient || "", message: s.handoff.message || "", status: s.handoff.status } : null,
      sources: (s.project.sources || []).slice(0, 3).map((item) => ({ name: item.name, type: item.type || "" })),
      recentConversation: homeConversationHistory.slice(-10)
    };
  }

  function renderProjectHome() {
    const s = state();
    setText("#projectTitle", `${s.project.name || "링코 AI"} 워크스페이스`);
  }

  function initProjectHome() {
    renderProjectHome();
    const prompt = $("#workPrompt");

    function openPrdWithAgentNotification() {
      save((draft) => {
        draft.document.docType = "PRD";
        draft.document.title = `${draft.project.name || "링코 프로젝트"} Base PRD`;
        if (!draft.document.markdownContent) {
          draft.document.markdownContent = DEFAULT_PRD_MARKDOWN;
        }
      });

      const welcomeHeader = $("#sidebarChatHeader");
      const suggestionChips = $("#chatSuggestionChips");
      const messagesList = $("#chatMessagesList");

      if (welcomeHeader) welcomeHeader.style.display = "none";
      if (suggestionChips) suggestionChips.style.display = "none";

      if (messagesList) {
        const hasPrdBubble = messagesList.querySelector("[data-msg-prd]");
        if (!hasPrdBubble) {
          const userBubble = document.createElement("div");
          userBubble.className = "chat-bubble-user";
          userBubble.textContent = "📄 PRD 작성 시작하기";
          messagesList.appendChild(userBubble);

          const aiBubble = document.createElement("div");
          aiBubble.className = "chat-bubble-ai";
          aiBubble.setAttribute("data-msg-prd", "true");
          aiBubble.innerHTML = `
            <div class="chat-ai-header">
              <span class="chat-ai-badge"><span class="chat-ai-badge-dot"></span>링코 AI</span>
            </div>
            <div class="chat-ai-body">
              <p style="margin:0 0 8px;">✨ <strong>18개 구획 표준 Base PRD 초안</strong>을 생성하여 메인 화면에 불러왔습니다!</p>
              <p style="margin:0 0 6px; font-size:13px; color:#4a5568;">오른쪽 문서 영역에서 목차와 전체 사양을 검토하실 수 있습니다.</p>
              <p style="margin:0; font-size:13px; color:#2b6cb0;">특정 구획의 수정이나 추가 기능이 필요하시면 편하게 이곳에 말씀해 주세요.</p>
            </div>
          `;
          messagesList.appendChild(aiBubble);
          messagesList.scrollTop = messagesList.scrollHeight;
        }
      }

      navigate("document-draft");
    }

    window.LingoClickRecommendation = function(type, text) {
      if (type === "tasks") {
        navigate("tasks");
        return;
      }
      if (type === "doc") {
        // 메인의 'PRD 만들기' 등 문서 액션 클릭 시 Base PRD를 로드하고 에이전트 창과 함께 AI 문서작성 화면으로 이동!
        openPrdWithAgentNotification();
        return;
      }

      // 기타 일반 대화는 사이드바 채팅창에서 대화 시작
      if (prompt) {
        prompt.value = text;
        prompt.focus();
      }
      if (getActiveRoute() !== "dashboard") {
        navigate("dashboard");
      }
      const sidebar = $("#appSidebar");
      sidebar?.classList.add("sidebar-chat-mode");
      if ($("#sidebarNav")) $("#sidebarNav").style.display = "none";
      if ($("#sidebarHomeChat")) $("#sidebarHomeChat").style.display = "flex";

      if (window.LingoSubmitPrompt) {
        window.LingoSubmitPrompt();
      }
    };

    // 프로젝트 홈 사이드바 메뉴 ↔ AI 채팅 토글 버튼 이벤트
    $("#btnToggleSidebarMode")?.addEventListener("click", () => {
      const sidebar = $("#appSidebar");
      const sidebarNav = $("#sidebarNav");
      const sidebarHomeChat = $("#sidebarHomeChat");
      const isChatVisible = sidebarHomeChat && sidebarHomeChat.style.display !== "none";

      if (isChatVisible) {
        sidebar?.classList.remove("sidebar-chat-mode");
        if (sidebarNav) sidebarNav.style.display = "block";
        if (sidebarHomeChat) sidebarHomeChat.style.display = "none";
      } else {
        sidebar?.classList.add("sidebar-chat-mode");
        if (sidebarNav) sidebarNav.style.display = "none";
        if (sidebarHomeChat) sidebarHomeChat.style.display = "flex";
      }
    });

    // 사이드바 접기/펼치기 토글 버튼 이벤트
    $("[data-sidebar-toggle]")?.addEventListener("click", () => {
      const frame = $("#appFrame");
      frame?.classList.toggle("sidebar-collapsed");
    });

    function readableItem(item) {
      if (typeof item === "string") return item;
      if (!item || typeof item !== "object") return "";
      return item.description || item.purpose || item.title || item.name || item.behavior || JSON.stringify(item);
    }

    function saveGeneratedDocument(docType, data) {
      save((draft) => {
        const isScreenSpec = Array.isArray(data.screens);
        const requirements = isScreenSpec
          ? data.screens.map((screen, index) => ({
              id: screen.id || `SCREEN-${String(index + 1).padStart(2, "0")}`,
              title: screen.name || `화면 ${index + 1}`,
              body: [screen.purpose, ...(screen.states || []), ...(screen.components || []).map(readableItem)].filter(Boolean).join(" · "),
              confirmed: false
            }))
          : (data.requirements || []).map((item, index) => ({
              id: item.id || `REQ-${String(index + 1).padStart(2, "0")}`,
              title: item.title || `요구사항 ${index + 1}`,
              body: item.description || item.body || [item.condition, item.behavior, item.expectedResult].filter(Boolean).join(" · "),
              priority: item.priority || "필수 (Must)",
              status: item.status || "프로젝트_확정",
              confirmed: item.confirmed !== undefined ? Boolean(item.confirmed) : false
            }));

        draft.document.docType = docType;
        draft.document.title = data.title || `${draft.project.name || "링코 프로젝트"} ${docType}`;
        draft.document.status = "AI 초안 · 사용자 검토 필요";
        draft.document.version = "v1.0";
        draft.document.markdownContent = data.markdownContent || "";
        draft.document.sections.overview = data.purpose || data.oneLineDefinition || data.background || "";
        draft.document.sections.flow = (data.normalFlow || data.flows || data.userScenarios || []).map(readableItem).filter(Boolean).join(" → ");
        draft.document.sections.requirements = requirements;
        draft.document.sections.exceptions = (data.exceptions || data.validationRules || data.risks || []).map(readableItem).filter(Boolean);
        draft.document.sections.done = (data.acceptanceCriteria || data.accessibilityRequirements || data.openQuestions || []).map(readableItem).filter(Boolean).join("\n");
        draft.document.confirmedNotes = [];
      });
      navigate("document-draft");
    }

    async function triggerDocumentGeneration(docType, userPromptText, btnElement) {
      if (btnElement) {
        btnElement.disabled = true;
        btnElement.textContent = `✨ ${docType} 작성 중...`;
      }
      try {
        const s = state();

        if (docType === "PRD") {
          openPrdWithAgentNotification();
          return;
        }

        if (docType === "기능정의서") {
          save((draft) => {
            const projName = draft.project.name || "링코 워크스페이스";
            draft.document = {
              docType: "기능정의서",
              title: `${projName} 기능정의서`,
              version: "v1.0",
              status: "초안 완성",
              confirmedNotes: [],
              markdownContent: "",
              renderedHtml: null,
              sections: {
                overview: `${projName}의 성공적인 추진을 위해 기획·디자인·개발 직군 간의 업무 사양과 요구사항을 정의합니다.`,
                flow: "사용자 요청 진입 → AI 맥락 매핑 → 직군별 검토 및 피드백 → 최종 핸드오프 실행.",
                requirements: [
                  { id: "REQ-01", title: "핵심 스펙 및 기능 사양", body: "링코 워크스페이스를 통한 맥락 연결 및 문서 자동화 지원", confirmed: true },
                  { id: "REQ-02", title: "직군별 파급력 검토", body: "개발자, 디자이너, QA 관점의 요구사항 충돌 및 예외 처리 검증", confirmed: false },
                  { id: "REQ-03", title: "핸드오프 산출물 보관", body: "최종 검토 완료 시 담당 직군으로 전달 명세서 배포", confirmed: true }
                ],
                exceptions: ["CASE-01 예외 처리: 데이터 입력 누락 시 경고 및 상태 복구 기능 지원."],
                done: "모든 필수 요구사항이 검토를 통과하면 완료 상태로 업데이트합니다."
              }
            };
          });

          const messagesList = $("#chatMessagesList");
          if (messagesList) {
            const botBubble = document.createElement("div");
            botBubble.className = "chat-bubble-ai";
            botBubble.innerHTML = `
              <div class="chat-ai-header">
                <span class="chat-ai-badge"><span class="chat-ai-badge-dot"></span>링코 AI</span>
              </div>
              <div class="chat-ai-body">
                <p style="margin:0 0 8px;">✨ <strong>기능정의서 초안</strong>을 생성하여 메인 작업 영역에 불러왔습니다!</p>
                <p style="margin:0; font-size:13px; color:#4a5568;">오른쪽 화면에서 주요 사용자 흐름과 요구사항 사양을 확인해 보세요.</p>
              </div>
            `;
            messagesList.appendChild(botBubble);
            messagesList.scrollTop = messagesList.scrollHeight;
          }

          navigate("document-draft");
          return;
        }

        const documentType = docType === "디자인요청서" ? "screen_spec" : "feature_spec";
        const result = await window.LingoAPI.callFeature({
          featureKey: "document_create",
          projectId: s.project.id || "",
          documentType,
          projectContext: buildLocalProjectContext(s),
          userInput: `${docType}를 작성해 주세요.\n요청: ${userPromptText || s.project.goal || "프로젝트 기본 정보로 작성"}${currentAiAnswer ? `\n이전 AI 답변: ${currentAiAnswer}` : ""}`
        });
        saveGeneratedDocument(docType, result.data);
      } catch (error) {
        console.error("[Document Create AI]", { status: error.status || 0, message: error.message });
        if (docType === "PRD") {
          openPrdWithAgentNotification();
        } else {
          navigate("document-draft");
        }
      } finally {
        if (btnElement) btnElement.disabled = false;
      }
    }

    function appendActionChips(container, userPromptText) {
      container.style.display = "flex";
      container.innerHTML = `
        <span class="action-label">📄 추천 작업</span>
        <div class="chat-action-chips-btns">
          <button class="button primary-btn" type="button" data-gen="PRD">PRD 작성 →</button>
          <button class="button ghost-btn" type="button" data-gen="기능정의서">기능정의서 작성 →</button>
        </div>
      `;
      container.querySelectorAll("[data-gen]").forEach((btn) => {
        btn.addEventListener("click", () => {
          triggerDocumentGeneration(btn.dataset.gen, userPromptText, btn);
        });
      });
    }

    const submitPromptHandler = async () => {
      const s = state();
      const userPrompt = prompt ? prompt.value.trim() : "";

      if (userPrompt.length < 2) {
        if (prompt) prompt.focus();
        return;
      }

      // 유저가 채팅을 시작하면 웰컴 헤더 및 초기 추천 칩 즉시 숨김
      const welcomeHeader = $("#sidebarChatHeader");
      if (welcomeHeader) welcomeHeader.style.display = "none";
      const suggestionChips = $("#chatSuggestionChips");
      if (suggestionChips) suggestionChips.style.display = "none";

      // 입력창 비우기 및 포커스 유지
      if (prompt) prompt.value = "";

      const btn = $("[data-submit-prompt]");
      if (btn) btn.disabled = true;

      const messagesList = $("#chatMessagesList");
      const scrollToBottom = () => {
        if (messagesList) {
          messagesList.scrollTop = messagesList.scrollHeight;
        }
      };

      // 1. 사용자 메시지 버블 추가
      const userBubble = document.createElement("div");
      userBubble.className = "chat-bubble-user";
      userBubble.textContent = userPrompt;
      messagesList?.appendChild(userBubble);
      scrollToBottom();

      // 2. AI 응답 버블 추가
      const aiBubble = document.createElement("div");
      aiBubble.className = "chat-bubble-ai";
      aiBubble.innerHTML = `
        <div class="chat-ai-header">
          <span class="chat-ai-badge"><span class="chat-ai-badge-dot"></span>링코 AI</span>
        </div>
        <div class="chat-ai-body">
          <span style="color:#64748b; font-size:13px;">🤖 답변을 작성하고 있습니다...</span>
        </div>
        <div class="chat-action-chips" style="display:none;"></div>
      `;
      messagesList?.appendChild(aiBubble);
      scrollToBottom();

      const aiBody = aiBubble.querySelector(".chat-ai-body");
      const actionChips = aiBubble.querySelector(".chat-action-chips");

      const getAiErrorMessage = (error) => {
        if (error?.code === "ai_generation_failed") return "AI 응답 생성에 실패했습니다.";
        if (error?.code === "session_expired") return "로그인 세션이 만료되었습니다. 다시 로그인해 주세요.";
        switch (error?.status) {
          case 401: return "로그인이 필요합니다.";
          case 403: return "이 프로젝트에 접근 권한이 없습니다.";
          case 404: return "AI 서버 경로를 찾을 수 없습니다.";
          case 500: return "AI 요청 처리 중 오류가 발생했습니다.";
          default: return error?.status >= 502 ? "AI 응답 생성에 실패했습니다." : "AI 서버에 연결할 수 없습니다.";
        }
      };

      const showAiError = (error) => {
        const message = getAiErrorMessage(error);
        currentAiAnswer = "";
        if (aiBody) aiBody.innerHTML = `<p style="color:#ef4444; font-size:13px; margin:0;">⚠️ AI 호출에 실패했습니다: ${message}</p>`;
        scrollToBottom();
      };

      const currentDoc = s.document || {};
      const docContext = (getActiveRoute() === "document-draft" && currentDoc.title)
        ? `\n\n[현재 열람/편집 중인 문서 정보]\n- 문서 종류: ${currentDoc.docType || "PRD"}\n- 문서 제목: ${currentDoc.title}\n- 현재 목차/구획: 18개 구획 표준 Base PRD가 메인 화면에 로드되어 있음.\n사용자가 특정 구획이나 내용 수정을 요청하면 구체적인 가이드와 수정안을 제시하라.`
        : "";

      const systemPrompt = `너는 AI 협업 워크스페이스 '링코(Lingo)'의 수석 프로덕트 컨설턴트야.
현재 프로젝트 정보: 프로젝트명 "${s.project.name || ''}", 목표 "${s.project.goal || ''}".${docContext}

[링코 표준 Base PRD 스펙 (18개 구획)]
당신은 링코의 '18개 구획 표준 Base PRD' 구조를 이미 완벽히 알고 있다:
1. 문서 메타 정보 2. 변경 이력 요약 3. 문서 목적 및 해결 과제 4. 타겟 고객 및 핵심 페르소나 5. 핵심 가치 제안 6. 사용자 문제 및 기회 정의 7. 제품 목표 및 성공 지표 8. 비목표 및 범위 제외 9. 사용자 여정 및 핵심 시나리오 10. 화면 및 UI 플로우 요약 11. 기능 요구사항 명세 12. 비기능 요구사항 명세 13. 정책 및 비즈니스 규칙 14. 예외 및 실패 처리 기준 15. 데이터 및 연동 인터페이스 16. 출시 범위 및 단계별 롤아웃 (MVP) 17. 미결 질문 및 확인 필요 사항 18. 결정 및 변경 이력

[PRD 인터뷰 규칙]
사용자가 PRD 작성을 요청하거나 인터뷰를 시작하면, 절대로 18개 구획이나 템플릿이 무엇인지 되묻지 마라!
프로젝트 정보를 바탕으로 타겟 고객, 해결할 핵심 문제, MVP 첫 버전에 필요한 핵심 기능에 대한 구체적인 인터뷰 질문 2~3개를 친절한 선택지/예시와 함께 즉시 제시하여 사용자가 PRD를 완성할 수 있도록 리드하라.
답변 말미에는 언제든 준비되면 [PRD 작성 →] 버튼을 눌러 바로 18개 구획 초안을 생성할 수 있음을 안내하라.`;

      currentAiAnswer = "";

      try {
        if (homeConversationProjectId !== s.project.id) {
          homeConversationProjectId = s.project.id || "";
          homeConversationId = "";
          homeConversationHistory = [];
        }

        if (window.LingoAPI && typeof window.LingoAPI.projectChatStream === "function" && isUuid(s.project.id)) {
          await window.LingoAPI.projectChatStream({
            projectId: s.project.id,
            conversationId: homeConversationId,
            message: userPrompt,
            projectContext: buildLocalProjectContext(s),
            onToken: (token) => {
              if (!currentAiAnswer && aiBody) aiBody.innerHTML = "";
              currentAiAnswer += token;
              if (aiBody) aiBody.innerHTML = renderMarkdownHTML(currentAiAnswer);
              scrollToBottom();
            },
            onDone: (event) => {
              homeConversationId = event.conversation_id || homeConversationId;
              if (currentAiAnswer.trim()) {
                homeConversationHistory.push(
                  { role: "user", body: userPrompt },
                  { role: "assistant", body: currentAiAnswer }
                );
              }
              if (actionChips) appendActionChips(actionChips, userPrompt);
              scrollToBottom();
            },
            onError: showAiError
          });
        } else if (window.LingoAPI && typeof window.LingoAPI.callChatStream === "function") {
          await window.LingoAPI.callChatStream({
            prompt: userPrompt,
            systemPrompt: systemPrompt,
            onToken: (token) => {
              if (!currentAiAnswer && aiBody) aiBody.innerHTML = "";
              currentAiAnswer += token;
              if (aiBody) aiBody.innerHTML = renderMarkdownHTML(currentAiAnswer);
              scrollToBottom();
            },
            onDone: () => {
              if (actionChips) appendActionChips(actionChips, userPrompt);
              scrollToBottom();
            },
            onError: showAiError
          });
        } else {
          showAiError({ code: "client_unavailable" });
        }
      } catch (err) {
        showAiError(err);
      } finally {
        if (btn) btn.disabled = false;
        if (prompt) prompt.focus();
      }
    };

    window.LingoSubmitPrompt = submitPromptHandler;
    $("[data-submit-prompt]")?.addEventListener("click", submitPromptHandler);
    prompt?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        submitPromptHandler();
      }
    });

    $$("[data-suggest]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const text = chip.dataset.suggest;
        if (text && text.includes("PRD")) {
          openPrdWithAgentNotification();
          return;
        }
        if (prompt) {
          prompt.value = text;
        }
        submitPromptHandler();
      });
    });
  }

  // ========================================================
  // Document Draft & Review
  // ========================================================
  // ========================================================
  // Document Draft & Review
  // ========================================================
  const DEFAULT_PRD_MARKDOWN = `# PRD: 링코 AI 협업 워크스페이스 - Base PRD

## 📌 목차
- [0. 문서 정보](#0-문서-정보)
- [0.1 정보 상태 범례 및 정의](#01-정보-상태-범례-및-정의)
- [1. 제품 개요](#1-제품-개요)
- [2. 타겟 사용자](#2-타겟-사용자)
- [3. 문제 정의](#3-문제-정의)
- [4. 목표 및 비목표](#4-목표-및-비목표)
- [5. 구현 범위 (MVP)](#5-구현-범위-mvp)
- [6. 핵심 개념](#6-핵심-개념)
- [7. 사용자 시나리오](#7-사용자-시나리오)
- [8. 주요 요구사항](#8-주요-요구사항)
- [9. 핵심 사용자 흐름](#9-핵심-사용자-흐름)
- [10. 가설 검증](#10-가설-검증)
- [11. 성공 지표](#11-성공-지표)
- [12. 의사결정 및 변경 이력](#12-의사결정-및-변경-이력)
- [13. 미결 안건](#13-미결-안건)
- [14. 자료 충돌 및 리스크 관리](#14-자료-충돌-및-리스크-관리)
- [15. 향후 실행 과제](#15-향후-실행-과제)
- [16. 요구사항 추적표 (Traceability Matrix)](#16-요구사항-추적표-traceability-matrix)
- [17. 최종 품질 검증 (Final Quality Check)](#17-최종-품질-검증-final-quality-check)

## 0. 문서 정보
- **프로젝트명**: 링코 AI 협업 워크스페이스 \`프로젝트_확정\`
- **문서 버전**: v1.0 \`프로젝트_확정\`
- **진행 상태**: 초안 검토 중 \`논의_중\`
- **관련 근거 자료**: 프로젝트 기획서, 사용자 인터뷰 리서치 노트, 멘토 피드백 요약 \`조사_검증됨\`

## 0.1 정보 상태 범례 및 정의
- \`프로젝트_확정\`: 현재 프로젝트에서 팀 내부 합의, 기획서, 스키마 등으로 공식 확정된 정보
- \`조사_검증됨\`: 인터뷰, UT, 관찰, 사용자 데이터 등으로 입증된 사실
- \`미검증_가설\`: 합리적 이유가 있으나 아직 사용자 테스트(UT)로 검증되지 않은 가설
- \`논의_중\`: 방향성은 있으나 구체적 수치나 의사결정이 검토 진행 중인 사항
- \`정보_누락\`: PRD 구성을 위해 필요하나 현재 자료에 없음 (미결 안건으로 관리)
- \`AI_제안\`: 근거 자료에는 없으나 AI 분석을 통해 추가 아이디어로 제안된 항목

## 1. 제품 개요
- **한 줄 정의**: 기획·디자인·개발 직군 간의 맥락 연결 및 문서 작성을 돕는 협업 AI 워크스페이스 \`프로젝트_확정\`
- **추진 배경**: 분절된 문서와 구두 전달로 인한 사양 누락 및 커뮤니케이션 비용 급증 \`조사_검증됨\`
- **핵심 문제**: 직군별 시각 차이와 맥락 부재로 인해 기획서 변경이 개발·디자인에 실시간 동기화되지 않음 \`조사_검증됨\`
- **제품 핵심 가치**: 검증된 자료 기반의 표준 문서 생성과 직무 관점 피드백을 통한 사양 완결성 확보 \`프로젝트_확정\`

## 2. 타겟 사용자
- **주요 사용자 (Primary User)**: IT 제품 기획자 및 프로덕트 매니저 (PM) \`프로젝트_확정\`
- **보조 사용자 (Secondary User)**: UI/UX 디자이너, 프론트/백엔드 개발자, QA 엔지니어 \`프로젝트_확정\`
- **근거 및 상태**: 실제 사양 전달 및 핸드오프 과정에서 병목을 겪는 3개 직군 대상 인터뷰 검증 \`조사_검증됨\`

## 3. 문제 정의
- **문제 ID**: PROB-01 \`프로젝트_확정\`
- **상황 및 업무**: 기획자가 작성한 요구사항이 디자이너와 개발자에게 전달될 때 상세 예외 처리와 맥락이 결여됨 \`조사_검증됨\`
- **불편 요소 & 근원 원인**: 기능 목록 중심의 나열식 작성과 직무별 검토 체계의 부재 \`조사_검증됨\`
- **파급 효과**: 개발 단계 재작업(Rework) 발생 및 릴리즈 일정 지연 \`조사_검증됨\`

## 4. 목표 및 비목표
- **제품 목표**: 표준 PRD 기반의 단일 진실 공급원(Single Source of Truth) 구축 \`프로젝트_확정\`
- **사용자 목표**: 누락 없는 사양 검토와 직군별 피드백을 반영한 신속한 핸드오프 \`조사_검증됨\`
- **비목표 (제외 범위)**: 외부 프로젝트 관리 툴의 전체 데이터 자동 양방향 동기화 (현재 버전 제외) \`프로젝트_확정\`

## 5. 구현 범위 (MVP)
- **필수 (Must)**: 18개 구획 Base PRD 생성, 직무 관점별 검토(기획/디자인/개발/QA), 요구사항 추적 \`프로젝트_확정\`
- **권장 (Should)**: 실시간 피드백 반영 및 변경 이력 추적 \`논의_중\`
- **선택 (Could)**: 외부 메신저(Slack) 웹훅 자동 알림 \`AI_제안\`
- **제외 (Out of Scope)**: 프로젝트 외주 비용 정산 시스템 \`프로젝트_확정\`

## 6. 핵심 개념
- **Base PRD**: 프로젝트 참여자가 의사결정의 공통 기준으로 삼는 표준 프로덕트 요구사항 정의서 \`프로젝트_확정\`
- **정보 상태 태그**: 추측과 확정 사실을 엄격히 구분하여 환각을 방지하는 6대 지표 \`프로젝트_확정\`

## 7. 사용자 시나리오
- **시나리오 ID**: SCEN-01 \`프로젝트_확정\`
- **사용자**: PM 민지
- **작업 맥락**: 신규 프로젝트 착수 후 배경 자료와 페르소나를 업로드하고 초안 PRD 생성 요청
- **필요 니즈 및 가치**: 누락 없는 18개 구획의 구조화된 문서를 빠르게 확보하고 팀원과 즉시 리뷰 \`미검증_가설\`

## 8. 주요 요구사항
- **REQ-01**: 18개 구획 기반 Base PRD 표준 자동 생성 기능 [필수 (Must)] \`프로젝트_확정\`
- **REQ-02**: 직군별(개발/디자인/QA) 관점 검토 및 피드백 제공 [필수 (Must)] \`프로젝트_확정\`
- **REQ-03**: 후속 기능정의서 및 화면설계서와 100% 연동되는 요구사항 ID 체계 [필수 (Must)] \`프로젝트_확정\`

## 9. 핵심 사용자 흐름
입력 → 처리 → 원본 대조 → 검토 → 핸드오프 단계별 시각 흐름 \`프로젝트_확정\`

## 10. 가설 검증
- **문제 가설**: 직군 간 맥락 부재가 재작업 원인의 60% 이상을 차지할 것이다. \`미검증_가설\`
- **검증 방법**: 사용자 인터뷰 및 프로토타입 UT를 통한 정량 지표 측정 \`논의_중\`

## 11. 성공 지표
- **정량 지표**: 첫 사양 확정까지 소요되는 커뮤니케이션 시간 40% 단축 \`미검증_가설\`
- **정성 지표**: 개발/디자인 직군의 요구사항 명확성 만족도 향상 \`미검증_가설\`

## 12. 의사결정 및 변경 이력
- 2026-09-10: 18개 구획 Base PRD 표준 스키마 및 상태 태그 체계 확정 \`프로젝트_확정\`

## 13. 미결 안건
- 세부 측정 지표의 Baseline 수치 확인 필요 \`정보_누락\`

## 14. 자료 충돌 및 리스크 관리
- 자료 간 내용 충돌 시 최신 확정 회의록 기준으로 오너 확인 전까지 충돌 블록 유지 \`프로젝트_확정\`

## 15. 향후 실행 과제
- 후속 기능정의서 탭 및 화면설계서 탭과의 요구사항 ID 매핑 검증 \`논의_중\`

## 16. 요구사항 추적표 (Traceability Matrix)
타겟 사용자 → 불편 요소(문제) → 시나리오 → 요구사항 → 검증 1:1 계통도
- 타겟 PM → 사양 불일치(PROB-01) → SCEN-01 → REQ-01/02/03 → 직무 검토 통과

## 17. 최종 품질 검증 (Final Quality Check)
- ✓ 문제-요구사항 연결성 검증 완료 \`프로젝트_확정\`
- ✓ 18개 구획 생략 없는 Base PRD 완성 \`프로젝트_확정\`
- ✓ 6가지 한글 정보 상태 태그 부여 완료 \`프로젝트_확정\`
`;

  function renderDocument() {
    const s = state();
    const doc = s.document;
    const targets = $$("#documentBodyDraft, #documentBodyReview, .document-body");

    if (!doc.title || (!doc.markdownContent && (!doc.sections || !doc.sections.overview))) {
      setText("[data-doc-title]", "PRD / 기능정의서 초안 생성 필요");
      setText("[data-doc-version]", doc.version || "v1.0");
      targets.forEach((body) => {
        body.innerHTML = `
          <div class="doc-meta"><span class="status-pill warning"><span class="status-dot"></span>작성 대기</span><span class="status-pill">문서 버전 ${doc.version || "v1.0"}</span></div>
          <div class="empty-doc-box" style="text-align:center; padding: 48px 24px; background: rgba(244, 246, 252, 0.6); border-radius: 16px; border: 1.5px dashed rgba(70, 85, 112, 0.2); margin-top:20px;">
            <h3 style="font-size: 18px; font-weight:700; color:#202e46; margin: 0 0 8px;">아직 생성된 문서 초안이 없습니다</h3>
            <p style="color: #68758d; font-size:14px; margin: 0 0 20px;">기능정의서보다 먼저 필요한 18개 구획 표준 Base PRD 또는 기능정의서를 즉시 생성하세요.</p>
            <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
              <button class="button primary-btn btn-create-default-prd" type="button">✨ 링코 표준 Base PRD 생성하기 →</button>
              <button class="button ghost-btn btn-create-default-doc" type="button">기능정의서 생성하기 →</button>
            </div>
          </div>
        `;
      });

      // PRD 초안 생성 (1순위)
      $$(".btn-create-default-prd").forEach((btn) => {
        btn.addEventListener("click", () => {
          save((draft) => {
            const projName = draft.project.name || '링코 워크스페이스';
            draft.document = {
              docType: "PRD",
              title: `PRD: ${projName} - Base PRD`,
              version: "v1.0",
              status: "초안 완성",
              confirmedNotes: [],
              markdownContent: DEFAULT_PRD_MARKDOWN.replace(/링코 AI 협업 워크스페이스/g, projName),
              sections: {
                overview: "기획·디자인·개발 직군 간의 맥락 연결 및 문서 작성을 돕는 협업 AI 워크스페이스",
                flow: "입력 → 처리 → 원본 대조 → 검토 → 핸드오프",
                requirements: [
                  { id: "REQ-01", title: "18개 구획 기반 Base PRD 표준 자동 생성 기능", body: "자료 및 페르소나를 기반으로 순수 한국어 표준 PRD 초안 생성", priority: "필수 (Must)", status: "프로젝트_확정", confirmed: true },
                  { id: "REQ-02", title: "직군별(개발/디자인/QA) 관점 검토 및 피드백", body: "개발자, 디자이너, QA 관점의 요구사항 충돌 및 예외 처리 검증", priority: "필수 (Must)", status: "프로젝트_확정", confirmed: false },
                  { id: "REQ-03", title: "3개 탭 협업 문서 연계 ID 체계", body: "PRD 문서에서 기능정의서 및 화면설계서로 요구사항 ID 100% 매핑", priority: "필수 (Must)", status: "프로젝트_확정", confirmed: true }
                ],
                exceptions: ["자료 충돌 시 최신 확정 회의록 기준으로 오너 확인 전까지 충돌 블록 유지"],
                done: "18개 구획과 검증 지표가 모두 확인되면 완료 상태로 업데이트합니다."
              }
            };
          });
          renderDocument();
        });
      });

      // 기능정의서 초안 생성 (2순위)
      $$(".btn-create-default-doc").forEach((btn) => {
        btn.addEventListener("click", () => {
          save((draft) => {
            draft.document = {
              docType: "기능정의서",
              title: `${draft.project.name || '링코 워크스페이스'} 기능정의서`,
              version: "v1.0",
              status: "초안 완성",
              confirmedNotes: [],
              markdownContent: "",
              sections: {
                overview: "프로젝트의 성공적인 추진을 위해 기획·디자인·개발 직군 간의 업무 사양과 요구사항을 정의합니다.",
                flow: "사용자 요청 진입 → AI 맥락 매핑 → 직군별 검토 및 피드백 → 최종 핸드오프 실행.",
                requirements: [
                  { id: "REQ-01", title: "핵심 스펙 및 기능 사양", body: "링코 워크스페이스를 통한 맥락 연결 및 문서 자동화 지원", confirmed: true },
                  { id: "REQ-02", title: "직군별 파급력 검토", body: "개발자, 디자이너, QA 관점의 요구사항 충돌 및 예외 처리 검증", confirmed: false },
                  { id: "REQ-03", title: "핸드오프 산출물 보관", body: "최종 검토 완료 시 담당 직군으로 전달 명세서 배포", confirmed: true }
                ],
                exceptions: ["CASE-01 예외 처리: 데이터 입력 누락 시 경고 및 상태 복구 기능 지원."],
                done: "모든 필수 요구사항이 검토를 통과하면 완료 상태로 업데이트합니다."
              }
            };
          });
          renderDocument();
        });
      });
      return;
    }

    setText("[data-doc-title]", doc.title);
    setText("[data-doc-version]", doc.version);

    const reviewCtaBtn = `<button class="button primary-btn" type="button" data-review-start style="margin-left:auto; padding:6px 14px; font-size:13px; border-radius:10px; text-decoration:none; display:inline-flex; align-items:center; gap:6px;"><span>관점별 검토 시작하기</span><span aria-hidden="true">→</span></button>`;
    const editStatusBadge = `
      <span class="status-pill doc-edit-badge" id="docSaveBadge" style="background:#eef8f2; color:#087443; font-size:12px; font-weight:600; display:inline-flex; align-items:center; gap:5px; transition:all 0.2s ease;">
        <span class="status-dot" style="background:#087443;"></span><span>실시간 편집 가능</span>
      </span>
    `;
    const toggleRawBtn = `
      <button class="button ghost-btn" id="btnToggleRawMarkdown" type="button" style="padding:6px 12px; font-size:12px; border-radius:8px; border:1px solid #dce2ee; background:#fff; font-weight:600; cursor:pointer;">
        📝 마크다운 소스 편집
      </button>
    `;

    const nextStepCard = `
      <div class="next-step-card" style="margin-top:40px; padding:24px 28px; border-radius:16px; background:#f4f7fc; border:1px solid #e1e8f5; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;">
        <div>
          <h4 style="margin:0 0 4px; font-size:15px; font-weight:700; color:#1a263c;">문서 초안 완결</h4>
          <p style="margin:0; font-size:13.5px; color:#5a6882;">전달하기 전에 개발자·디자이너·QA 관점에서 피드백을 확인하세요.</p>
        </div>
        <button class="button primary-btn" type="button" data-review-start style="white-space:nowrap; padding:10px 18px; border-radius:12px;">관점별 검토 시작하기 →</button>
      </div>
    `;

    let markup = "";
    if (doc.markdownContent || doc.renderedHtml) {
      // 18개 구획 Base PRD Markdown 렌더링 (저장된 renderedHtml 우선)
      const renderedMd = doc.renderedHtml || renderMarkdownHTML(doc.markdownContent || DEFAULT_PRD_MARKDOWN);
      const reqListHtml = (doc.sections && doc.sections.requirements && doc.sections.requirements.length)
        ? `<div style="margin-top:28px; padding-top:20px; border-top:1.5px solid #e1e8f5;">
            <h3 style="font-size:16px; font-weight:700; color:#202e46; margin:0 0 12px;">🔗 후속 직무 검토 연계 요구사항 (Traceability)</h3>
            <div class="form-grid">${doc.sections.requirements.map((req) => `<article class="req-card" style="padding:16px; border-radius:14px; background:#f8fafe; border:1px solid #e1e8f5;"><p class="req-id" style="font-size:12px; font-weight:700; color:#4a6296; margin:0 0 4px;">${req.id}</p><h3 style="font-size:15px; font-weight:700; margin:0 0 6px;">${req.title} ${req.confirmed ? '<span class="status-pill success" style="font-size:11px;"><span class="status-dot"></span>확정</span>' : '<span class="status-pill warning" style="font-size:11px;"><span class="status-dot"></span>확인 필요</span>'}</h3><p style="font-size:13.5px; color:#465570; margin:0;">${req.body}</p></article>`).join("")}</div>
           </div>`
        : "";

      markup = `
        <div class="doc-meta" style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
          <span class="status-pill success"><span class="status-dot"></span>${doc.status}</span>
          <span class="status-pill">문서 버전 ${doc.version}</span>
          <span class="status-pill" style="background:#f2edff; color:#6938ef;"><span class="status-dot" style="background:#6938ef;"></span>18개 구획 Base PRD</span>
          ${editStatusBadge}
          <div style="margin-left:auto; display:flex; align-items:center; gap:8px;">
            ${toggleRawBtn}
            ${reviewCtaBtn}
          </div>
        </div>
        <!-- 1. 비주얼 인라인 직접 편집 에디터 (Notion 방식: 본문 어디든 클릭해서 바로 수정) -->
        <div class="prd-markdown-view doc-inline-editor" id="docInlineEditor" contenteditable="true" spellcheck="false" title="클릭하여 내용을 직접 수정할 수 있습니다" style="line-height:1.75; color:#202e46;">
          ${renderedMd}
        </div>
        <!-- 2. 마크다운 원문 직접 편집 에디터 (토글 모드) -->
        <div id="docRawEditorContainer" style="display:none; margin:16px 0 24px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
            <span style="font-size:13px; font-weight:700; color:#4a5568;">📄 18개 구획 Base PRD 마크다운 원본 직접 편집</span>
            <button class="button primary-btn" id="btnApplyRawMarkdown" type="button" style="padding:5px 14px; font-size:12px; border-radius:8px;">비주얼로 반영 완료 →</button>
          </div>
          <textarea class="textarea" id="docRawMarkdownTextarea" style="width:100%; min-height:550px; font-family:Consolas, Monaco, monospace; font-size:13.5px; line-height:1.6; padding:16px; border-radius:12px; border:1.5px solid #cbd5e1; resize:vertical; box-sizing:border-box;">${escapeHTML(doc.markdownContent || DEFAULT_PRD_MARKDOWN)}</textarea>
        </div>
        ${reqListHtml}
        ${(doc.confirmedNotes && doc.confirmedNotes.length) ? `<h3 style="margin-top:24px;">사용자 확정 및 변경 이력</h3>${doc.confirmedNotes.map((note) => `<p class="confirmed-change" style="padding:10px 14px; background:#eef8f2; border-radius:8px; color:#087443; font-size:13.5px;">✓ ${note}</p>`).join("")}` : ""}
        ${nextStepCard}
      `;
    } else {
      // 기존 기능정의서 포맷
      markup = `
        <div class="doc-meta" style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
          <span class="status-pill success"><span class="status-dot"></span>${doc.status}</span>
          <span class="status-pill">문서 버전 ${doc.version}</span>
          <span class="status-pill">AI 생성 · 사용자 검토 필요</span>
          ${editStatusBadge}
          ${reviewCtaBtn}
        </div>
        <div class="doc-inline-editor" id="docInlineEditor" contenteditable="true" spellcheck="false" title="클릭하여 내용을 직접 수정할 수 있습니다">
          <h2>01. 기능 개요</h2><p>${doc.sections.overview}</p>
          <h2>02. 주요 사용자 흐름</h2><p>${doc.sections.flow}</p>
          <h2>03. 기능 요구사항</h2>
          <div class="form-grid">${(doc.sections.requirements || []).map((req) => `<article class="req-card" style="padding:16px; border-radius:14px; background:#f8fafe; border:1px solid #e1e8f5;"><p class="req-id" style="font-size:12px; font-weight:700; color:#4a6296; margin:0 0 4px;">${req.id}</p><h3 style="font-size:15px; font-weight:700; margin:0 0 6px;">${req.title} ${req.confirmed ? '<span class="status-pill success" style="font-size:11px;"><span class="status-dot"></span>확정</span>' : '<span class="status-pill warning" style="font-size:11px;"><span class="status-dot"></span>확인 필요</span>'}</h3><p style="font-size:13.5px; color:#465570; margin:0;">${req.body}</p></article>`).join("")}</div>
          <h2>04. 예외 처리</h2><ul style="padding-left:20px; line-height:1.7; color:#364560;">${(doc.sections.exceptions || []).map((item) => `<li>${item}</li>`).join("")}</ul>
          <h2>05. 완료 조건</h2><p>${doc.sections.done}</p>
        </div>
        ${(doc.confirmedNotes && doc.confirmedNotes.length) ? `<h2>06. 사용자 확정 및 AI 추가 요구사항</h2>${doc.confirmedNotes.map((note) => `<p class="confirmed-change" style="padding:10px 14px; background:#eef8f2; border-radius:8px; color:#087443; font-size:13.5px;">✓ ${note}</p>`).join("")}` : ""}
        ${nextStepCard}
      `;
    }

    targets.forEach((body) => {
      body.innerHTML = markup;
    });

    // 실시간 자동 저장 인디케이터 제어 함수
    let saveTimeout = null;
    function notifyDocSave(saveState) {
      const badge = $("#docSaveBadge");
      if (!badge) return;
      if (saveState === "saving") {
        badge.style.background = "#fff8e6";
        badge.style.color = "#b76e00";
        badge.innerHTML = `<span class="status-dot" style="background:#b76e00;"></span><span>저장 중...</span>`;
      } else if (saveState === "saved") {
        badge.style.background = "#eef8f2";
        badge.style.color = "#087443";
        badge.innerHTML = `<span class="status-dot" style="background:#087443;"></span><span>✓ 자동 저장 완료</span>`;
      }
    }

    // A. 문서 제목 실시간 직접 수정 리스너
    const titleElem = $("#draftTitle");
    if (titleElem) {
      titleElem.oninput = () => {
        notifyDocSave("saving");
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
          const newTitle = titleElem.innerText.trim();
          save((draft) => {
            draft.document.title = newTitle || `${draft.project.name || "링코"} Base PRD`;
          });
          notifyDocSave("saved");
        }, 400);
      };
    }

    // B. 비주얼 인라인 직접 편집 리스너
    const inlineEditor = $("#docInlineEditor");
    if (inlineEditor) {
      inlineEditor.oninput = () => {
        notifyDocSave("saving");
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
          save((draft) => {
            draft.document.renderedHtml = inlineEditor.innerHTML;
          });
          notifyDocSave("saved");
        }, 500);
      };
    }

    // C. 마크다운 소스 편집기 토글 & 적용 리스너
    const btnToggleRaw = $("#btnToggleRawMarkdown");
    const rawContainer = $("#docRawEditorContainer");
    const rawTextarea = $("#docRawMarkdownTextarea");
    const btnApplyRaw = $("#btnApplyRawMarkdown");

    if (btnToggleRaw && rawContainer && inlineEditor) {
      btnToggleRaw.onclick = () => {
        const isRawVisible = rawContainer.style.display !== "none";
        if (isRawVisible) {
          rawContainer.style.display = "none";
          inlineEditor.style.display = "block";
          btnToggleRaw.textContent = "📝 마크다운 소스 편집";
        } else {
          if (rawTextarea) {
            rawTextarea.value = state().document.markdownContent || DEFAULT_PRD_MARKDOWN;
          }
          rawContainer.style.display = "block";
          inlineEditor.style.display = "none";
          btnToggleRaw.textContent = "👁️ 비주얼 편집 모드";
          rawTextarea?.focus();
        }
      };

      rawTextarea?.addEventListener("input", () => {
        notifyDocSave("saving");
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
          const val = rawTextarea.value;
          save((draft) => {
            draft.document.markdownContent = val;
            draft.document.renderedHtml = null; // 원문 갱신 시 렌더링 캐시 초기화
          });
          notifyDocSave("saved");
        }, 500);
      });

      btnApplyRaw?.addEventListener("click", () => {
        const val = rawTextarea ? rawTextarea.value : "";
        save((draft) => {
          draft.document.markdownContent = val;
          draft.document.renderedHtml = null;
        });
        renderDocument();
      });
    }

    // D. 요구사항 카드(REQ-01 등)도 인라인 수정 가능
    $$(".req-card h3, .req-card p").forEach((el) => {
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "false");
      el.style.outline = "none";
      el.style.borderRadius = "4px";
      el.style.cursor = "text";
      el.oninput = () => {
        notifyDocSave("saving");
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
          notifyDocSave("saved");
        }, 500);
      };
    });

    $$("[data-review-start]").forEach((btn) => {
      btn.onclick = () => navigate("role-review");
    });

    const refList = $("#referenceDocsList");
    if (refList) {
      const sources = s.project.sources || [];
      if (sources.length) {
        refList.innerHTML = sources.map((src) => `<li class="help">📄 ${src.name} (${Math.ceil((src.size || 1024)/1024)}KB)</li>`).join("");
      } else {
        refList.innerHTML = `<li class="help">📄 ${s.project.name || '프로젝트'} 기본 설정 명세</li>`;
      }
    }
  }

  function initDraft() {
    renderDocument();
    $("[data-review-start]")?.addEventListener("click", () => navigate("role-review"));
    
    // AI 피드백 채팅창 엔터 전송 (Shift+Enter는 줄바꿈)
    const aiMsgInput = $("#aiMessage");
    aiMsgInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        $("#aiComposer")?.requestSubmit();
      }
    });

    $("#aiComposer")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = $("#aiMessage");
      const text = input.value.trim();
      if (!text) return;

      input.value = "";
      const chatList = $("#chatList");
      chatList.insertAdjacentHTML("beforeend", `<li class="chat user">${text}</li>`);
      chatList.scrollTop = chatList.scrollHeight;

      const aiChatId = `ai-chat-${Date.now()}`;
      chatList.insertAdjacentHTML("beforeend", `<li class="chat" id="${aiChatId}">🤖 AI가 지시사항을 반영 중입니다...</li>`);
      chatList.scrollTop = chatList.scrollHeight;
      const aiChatElem = document.getElementById(aiChatId);

      let fullText = "";
      try {
        if (window.LingoAPI) {
          await window.LingoAPI.callChatStream({
            prompt: text,
            systemPrompt: "너는 AI 협업 워크스페이스 '링코(Lingo)'의 핵심 AI Engine이야. 사용자가 요청한 문서 수정/추가 지시사항을 분석해서 명확히 답변해줘.",
            onToken: (token) => {
              if (!fullText) aiChatElem.textContent = "";
              fullText += token;
              aiChatElem.textContent = fullText;
              chatList.scrollTop = chatList.scrollHeight;
            },
            onDone: () => {
              save((draft) => {
                const reqs = draft.document.sections.requirements || [];
                const newId = `REQ-0${reqs.length + 1}`;
                reqs.push({
                  id: newId,
                  title: `AI 반영: ${text.slice(0, 20)}`,
                  body: fullText || text,
                  confirmed: true
                });
                draft.document.confirmedNotes.push(`[${newId}] AI 지시사항 반영: ${text}`);
              });
              renderDocument();
              chatList.scrollTop = chatList.scrollHeight;
            },
            onError: (error) => {
              console.error("[Document Draft AI]", { status: error.status || 0, message: error.message });
              aiChatElem.textContent = "AI 문서 수정 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
            }
          });
        } else {
          aiChatElem.textContent = "AI 클라이언트를 불러오지 못했습니다. 페이지를 새로고침해 주세요.";
        }
      } catch (err) {
        console.error("[Document Draft AI]", { status: err.status || 0, message: err.message });
        aiChatElem.textContent = "AI 문서 수정 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
      }
    });
  }

  function initReview() {
    renderDocument();
    renderReviews("개발자");
    $$(".tab").forEach((tab) => tab.addEventListener("click", () => {
      $$(".tab").forEach((item) => item.setAttribute("aria-selected", "false"));
      tab.setAttribute("aria-selected", "true");
      renderReviews(tab.dataset.role);
      requestRoleReview(tab.dataset.role);
    }));
  }

  const roleReviewRequests = new Set();
  const roleKeys = { "기획자": "pm", "디자이너": "designer", "개발자": "developer", "QA": "qa" };

  async function requestRoleReview(role) {
    const s = state();
    if (!s.document?.title || !window.LingoAPI?.callFeature) return;
    const requestKey = `${s.document.id || s.document.title}:${s.document.version}:${role}`;
    if (roleReviewRequests.has(requestKey)) return;
    roleReviewRequests.add(requestKey);
    const live = $("#reviewLive");
    if (live) {
      live.textContent = `${role} 관점으로 실제 문서를 분석 중입니다...`;
      live.className = "help";
    }
    try {
      const result = await window.LingoAPI.callFeature({
        featureKey: "role_review",
        projectId: s.project.id || "",
        role: roleKeys[role] || "developer",
        projectContext: buildLocalProjectContext(s),
        userInput: `현재 문서 '${s.document.title}'를 ${role} 관점으로 검토해 주세요.`
      });
      save((draft) => {
        draft.reviews = (draft.reviews || []).filter((item) => item.role !== role || item.applied);
        (result.data.items || []).forEach((item, index) => {
          draft.reviews.push({
            id: `ai-review-${Date.now()}-${index}`,
            role,
            target: item.target || "문서 전체",
            title: item.title || "검토 항목",
            reason: item.reason || "",
            impact: item.impact || "",
            evidence: item.evidence || "AI 추론",
            suggestion: item.suggestion || "",
            applied: false
          });
        });
      });
      renderReviews(role);
      if (live) live.textContent = `✓ ${role} 관점 AI 검토가 완료되었습니다.`;
    } catch (error) {
      roleReviewRequests.delete(requestKey);
      console.error("[Role Review AI]", { status: error.status || 0, message: error.message });
      if (live) {
        live.textContent = `${role} 관점 AI 검토에 실패했습니다. 다시 탭을 선택해 주세요.`;
        live.className = "help error";
      }
    }
  }

  function renderReviews(role) {
    const list = $("#reviewList");
    if (!list) return;
    const allReviews = state().reviews || [];
    const items = allReviews.filter((item) => item.role === role);

    // Update tab badges for unapplied count in role-review view
    $$("#view-role-review .tab").forEach((tab) => {
      const r = tab.dataset.role;
      if (!r) return;
      const count = allReviews.filter((item) => item.role === r && !item.applied).length;
      const labelText = `${r} 관점`;
      tab.innerHTML = count > 0 ? `${labelText} <span class="status-pill warning" style="font-size:11px; padding:2px 6px; margin-left:4px;">${count}</span>` : `${labelText} ✓`;
    });

    if (!items.length) {
      list.innerHTML = `
        <div style="text-align:center; padding: 32px 16px; background: rgba(255,255,255,0.6); border-radius:14px; color:#68758d; font-size:13.5px; border:1px dashed rgba(70,85,112,0.18);">
          ${role} 관점의 검토 항목이 아직 등록되지 않았습니다.
        </div>
      `;
      return;
    }

    list.innerHTML = items.map((item) => `
      <article class="review-card ${item.applied ? "applied" : ""}" data-review="${item.id}">
        <p class="req-id">${item.target}</p><h3>${item.title}</h3>
        <p><strong>확인이 필요한 이유</strong><br>${item.reason}</p>
        <p><strong>${item.role} 업무 영향</strong><br>${item.impact}</p>
        <p><strong>근거</strong><br>${item.evidence}</p>
        <p class="${item.applied ? "confirmed-change" : "ai-suggestion"}"><strong>${item.applied ? "사용자 확정" : "AI 수정 제안"}</strong><br>${item.suggestion}</p>
        <div class="review-actions">
          <button class="button primary" type="button" data-apply-review="${item.id}" ${item.applied ? "disabled" : ""}>${item.applied ? "✓ 문서 반영 완료" : "문서에 반영"}</button>
          ${!item.applied ? `<button class="button ghost" type="button" data-alt-review="${item.id}">다르게 수정</button>` : ""}
        </div>
        <div class="custom-edit-form" id="alt-form-${item.id}" style="display:none; margin-top:12px; padding:12px; background:#f0f4fc; border-radius:10px;">
          <input class="input" id="alt-input-${item.id}" placeholder="원하시는 수정 내용을 입력하세요." style="font-size:13px; margin-bottom:8px;">
          <div style="display:flex; gap:6px; justify-content:flex-end;">
            <button class="button ghost" type="button" onclick="document.getElementById('alt-form-${item.id}').style.display='none'">취소</button>
            <button class="button primary" type="button" data-save-alt="${item.id}">확인</button>
          </div>
        </div>
      </article>
    `).join("");

    $$("[data-apply-review]").forEach((button) => button.addEventListener("click", () => applyReview(button.dataset.applyReview)));
    $$("[data-alt-review]").forEach((button) => button.addEventListener("click", () => {
      const form = document.getElementById(`alt-form-${button.dataset.altReview}`);
      if (form) form.style.display = form.style.display === "none" ? "block" : "none";
    }));
    $$("[data-save-alt]").forEach((button) => button.addEventListener("click", async () => {
      const id = button.dataset.saveAlt;
      const input = document.getElementById(`alt-input-${id}`);
      const text = input ? input.value.trim() : "";
      if (text) await requestAlternativeReview(id, text, button);
    }));
  }

  async function requestAlternativeReview(id, userDirection, button) {
    const s = state();
    const item = (s.reviews || []).find((review) => review.id === id);
    if (!item || !window.LingoAPI?.callFeature) return;
    const live = $("#reviewLive");
    button.disabled = true;
    if (live) {
      live.textContent = "요청한 방향으로 AI 수정안을 생성 중입니다...";
      live.className = "help";
    }
    try {
      const result = await window.LingoAPI.callFeature({
        featureKey: "review_feedback",
        projectId: s.project.id || "",
        projectContext: buildLocalProjectContext(s),
        featureContext: { reviewItem: item },
        userInput: userDirection
      });
      const proposed = result.data.proposedChanges?.[0]?.proposedContent || result.data.response;
      if (!proposed) throw new Error("AI 수정안이 비어 있습니다.");
      applyReview(id, proposed);
    } catch (error) {
      console.error("[Review Feedback AI]", { status: error.status || 0, message: error.message });
      if (live) {
        live.textContent = "AI 수정안 생성에 실패했습니다. 다시 시도해 주세요.";
        live.className = "help error";
      }
    } finally {
      button.disabled = false;
    }
  }

  function applyReview(id, customText) {
    save((draft) => {
      const item = draft.reviews.find((review) => review.id === id);
      if (!item) return;
      item.applied = true;
      const text = customText || item.suggestion;
      draft.document.confirmedNotes.push(`[${item.role} 검토 반영] ${item.target}: ${text}`);
      const req = draft.document.sections.requirements.find((r) => r.id === item.target);
      if (req) {
        req.body = `${req.body} (반영: ${text})`;
        req.confirmed = true;
      } else {
        draft.document.sections.exceptions.push(`${item.target} [${item.role}]: ${text}`);
      }
      draft.document.version = "v1.0";
      draft.document.status = "직무 관점 검토 반영 완료";
    });
    renderDocument();
    renderReviews($(".tab[aria-selected='true']")?.dataset.role || "개발자");
    const live = $("#reviewLive");
    if (live) {
      live.textContent = "✓ 선택하신 검토 의견이 문서에 성공적으로 반영되었습니다.";
      live.className = "help status-pill success";
    }
  }

  // ========================================================
  // Tasks
  // ========================================================
  let aiTaskRecommendations = [];
  let nextActionRequestKey = "";
  let nextActionLoading = false;

  async function requestNextActions() {
    const s = state();
    if (!window.LingoAPI?.callFeature || nextActionLoading) return;
    const requestKey = `${s.project.id || s.project.name}:${s.document?.version || ""}:${(s.tasks || []).length}:${(s.reviews || []).length}`;
    if (nextActionRequestKey === requestKey) return;
    nextActionLoading = true;
    nextActionRequestKey = requestKey;
    renderTasks();
    try {
      const result = await window.LingoAPI.callFeature({
        featureKey: "next_action",
        projectId: s.project.id || "",
        projectContext: buildLocalProjectContext(s),
        userInput: "현재 프로젝트 상태와 내 역할을 기준으로 지금 실행할 다음 업무를 추천해 주세요."
      });
      aiTaskRecommendations = (result.data.recommendations || []).map((item) => ({
        title: item.title,
        bg: [item.reason, item.expectedResult, ...(item.evidence || [])].filter(Boolean).join(" · "),
        role: s.user.role || "프로젝트",
        priority: item.priority
      }));
    } catch (error) {
      nextActionRequestKey = "";
      aiTaskRecommendations = [];
      console.error("[Next Action AI]", { status: error.status || 0, message: error.message });
    } finally {
      nextActionLoading = false;
      renderTasks();
    }
  }

  function initTasks() {
    renderTasks();
    $$("[data-view]").forEach((button) => button.addEventListener("click", () => {
      $$("[data-view]").forEach((item) => item.setAttribute("aria-pressed", "false"));
      button.setAttribute("aria-pressed", "true");
      renderTasks();
    }));
    ["#taskFilter", "#taskSort", "#taskScope"].forEach((selector) => $(selector)?.addEventListener("change", renderTasks));

    // Custom Add Task Modal Event Handlers
    const backdrop = $("#addTaskModalBackdrop");
    const modal = $("#addTaskModal");

    const openModal = () => {
      if (backdrop && modal) {
        backdrop.style.display = "block";
        modal.style.display = "block";
        $("#newTaskName")?.focus();
      }
    };
    const closeModal = () => {
      if (backdrop && modal) {
        backdrop.style.display = "none";
        modal.style.display = "none";
        if ($("#addTaskForm")) $("#addTaskForm").reset();
      }
    };

    $("[data-add-task]")?.addEventListener("click", openModal);
    $("#btnCancelAddTask")?.addEventListener("click", closeModal);
    backdrop?.addEventListener("click", closeModal);

    $("#addTaskForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#newTaskName")?.value.trim();
      const background = $("#newTaskBackground")?.value.trim() || "기능 요구사항 연동 작업";
      if (!name) return;

      save((draft) => {
        const ownerName = draft.user.name || "홍길동";
        const ownerRole = draft.user.role || "기획자";
        draft.tasks.unshift({
          id: `task-${Date.now()}`,
          status: "진행 중",
          name: name,
          background: background,
          owner: `${ownerName} · ${ownerRole}`,
          updated: "방금 전"
        });
      });

      closeModal();
      renderTasks();
    });
  }

  function filteredTasks() {
    const s = state();
    let tasks = [...(s.tasks || [])];
    const filter = $("#taskFilter")?.value || "전체";
    const scope = $("#taskScope")?.value || "전체";
    if (filter !== "전체") tasks = tasks.filter((task) => task.status === filter);
    if (scope === "내 업무") tasks = tasks.filter((task) => task.owner.includes(s.user.name));
    if (scope === "진행 중") tasks = tasks.filter((task) => task.status === "진행 중");
    if ($("#taskSort")?.value === "상태") tasks.sort((a, b) => a.status.localeCompare(b.status, "ko"));
    return tasks;
  }

  function renderTasks() {
    const allTasks = state().tasks || [];
    
    setText("#summaryTotal", String(allTasks.length));
    const pendingCount = allTasks.filter((t) => t.status === "확인 대기" || t.status === "진행 중").length;
    setText("#summaryPending", String(pendingCount));
    const doneCount = allTasks.filter((t) => t.status === "완료" || t.status === "전달 완료").length;
    setText("#summaryDone", String(doneCount));

    const view = $("[data-view][aria-pressed='true']")?.dataset.view || "list";
    const tasks = filteredTasks();
    const taskListElem = $("#taskList");
    const taskBoardElem = $("#taskBoard");

    if (taskListElem) taskListElem.classList.toggle("hidden", view !== "list");
    if (taskBoardElem) taskBoardElem.classList.toggle("hidden", view !== "board");

    if (taskListElem) {
      taskListElem.innerHTML = `<table class="task-table"><thead><tr><th>상태</th><th>업무명</th><th>업무 배경</th><th>담당자</th><th>최근 업데이트</th><th>상태 변경</th></tr></thead><tbody>${tasks.map(taskRow).join("")}</tbody></table>`;
    }
    if (taskBoardElem) {
      taskBoardElem.innerHTML = `<div class="board">${["진행 중", "확인 대기", "완료", "전달 완료"].map((status) => `<section class="board-column"><h2>${status} <span class="status-pill" style="font-size:11px;">${tasks.filter(t => t.status === status).length}</span></h2>${tasks.filter((task) => task.status === status).map((task) => `<article class="task-card" style="padding:14px; background:#fff; border-radius:12px; margin-top:10px; border:1px solid #e1e8f5;"><strong style="font-size:14px; color:#202e46;">${task.name}</strong><p style="font-size:12.5px; color:#68758d; margin:6px 0;">${task.background}</p><small style="font-size:11.5px; color:#4a6296;">${task.owner} · ${task.updated}</small></article>`).join("") || `<p class='help' style="padding:12px; font-size:12px;">해당 업무가 없습니다.</p>`}</section>`).join("")}</div>`;
    }

    $$("[data-status-change]").forEach((select) => select.addEventListener("change", () => {
      save((draft) => {
        const task = draft.tasks.find((item) => item.id === select.dataset.statusChange);
        if (task) {
          task.status = select.value;
          task.updated = "방금 전";
        }
      });
      renderTasks();
    }));

    // Render AI Next Task Recommendations
    const recBox = $("#aiTaskRecommendations");
    if (recBox) {
      const recommendations = aiTaskRecommendations;

      if (nextActionLoading) {
        recBox.innerHTML = `<p class="help">프로젝트 맥락을 바탕으로 다음 업무를 분석 중입니다...</p>`;
        return;
      }
      if (!recommendations.length) {
        recBox.innerHTML = `<p class="help">AI 다음 업무 추천을 불러오지 못했습니다. 화면을 다시 열어 재시도해 주세요.</p>`;
        return;
      }

      recBox.innerHTML = recommendations.map((item, idx) => `
        <button class="recommendation-card sub-rec" type="button" data-add-rec="${idx}" style="text-align:left; padding:16px; border-radius:14px; background:#ffffff; border:1px solid #e1e8f5; transition:all 0.2s ease;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span class="status-pill warning" style="font-size:11px;">${item.role} 관점</span>
            <span style="font-size:12px; color:#3b82f6; font-weight:600;">+ 추가하기</span>
          </div>
          <strong style="display:block; font-size:13.5px; font-weight:700; color:#202e46; margin-bottom:4px;">${item.title}</strong>
          <p style="font-size:12px; color:#68758d; margin:0; line-height:1.4;">${item.bg}</p>
        </button>
      `).join("");

      $$("[data-add-rec]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rec = recommendations[btn.dataset.addRec];
          if (!rec) return;

          save((draft) => {
            draft.tasks.unshift({
              id: `task-${Date.now()}`,
              status: "진행 중",
              name: rec.title,
              background: rec.bg,
              owner: `${draft.user.name || '홍길동'} · ${rec.role}`,
              updated: "방금 전"
            });
          });

          renderTasks();
        });
      });
    }
  }

  function taskRow(task) {
    return `<tr><td><span class="status-pill"><span class="status-dot"></span>${task.status}</span></td><td><strong>${task.name}</strong></td><td>${task.background}</td><td>${task.owner}</td><td>${task.updated}</td><td><select class="select" data-status-change="${task.id}" aria-label="${task.name} 상태 변경">${["진행 중", "확인 대기", "완료", "전달 완료"].map((status) => `<option ${status === task.status ? "selected" : ""}>${status}</option>`).join("")}</select></td></tr>`;
  }

  // ========================================================
  // Handoff
  // ========================================================
  function renderHandoff() {
    const s = state();
    if ($("#recipient")) $("#recipient").value = s.handoff.recipient || "";
    if ($("#handoffMessage")) $("#handoffMessage").value = s.handoff.message || "";
    setText("[data-work-count]", `${s.handoff.additionalWork || 2}건`);
    setText("[data-effort]", s.handoff.effort || "약 1.0일");
    setText("[data-impact]", s.handoff.scheduleImpact || "+0.5일");
  }

  function initHandoff() {
    renderHandoff();
    $("[data-run-handoff]")?.addEventListener("click", () => {
      save((draft) => {
        draft.handoff.status = "전달 완료";
        draft.handoff.recipient = $("#recipient") ? $("#recipient").value.trim() : "";
        draft.handoff.message = $("#handoffMessage") ? $("#handoffMessage").value.trim() : "";
        const task = draft.tasks.find((item) => item.name.includes("기능정의서"));
        if (task) {
          task.status = "전달 완료";
          task.updated = "방금 전";
        }
      });
      const live = $("#handoffLive");
      if (live) live.textContent = "전달이 완료되어 관련 업무 상태가 전달 완료로 변경되었습니다.";
      const btn = $("[data-run-handoff]");
      if (btn) btn.disabled = true;
    });
  }

  // ========================================================
  // Boot & Initialization
  // ========================================================
  async function boot() {
    if (window.LingoSupabase) {
      await window.LingoSupabase.initAuth();
      await window.LingoSupabase.loadWorkspace().catch((error) => console.warn("[Supabase load] 불러오지 못했습니다.", error));
    }
    if (new URLSearchParams(location.search).get("demo") === "1") {
      save((draft) => { draft.setupComplete = true; });
    }

    if (window.LingoComponents && typeof window.LingoComponents.init === "function") {
      window.LingoComponents.init();
    }
    window.LingoAuthUi?.refresh();

    // Initialize all views once
    initProjectSetup();
    initRoleSetup();
    initProjectHome();
    initDraft();
    initReview();
    initTasks();
    initHandoff();

    // Hash change event listener
    window.addEventListener("hashchange", handleRoute);

    // Initial routing
    handleRoute();
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
