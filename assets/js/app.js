(function () {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = () => window.LingoStore.get();
  const save = (mutator) => window.LingoStore.update(mutator);

  function setText(selector, text) {
    const node = $(selector);
    if (node) node.textContent = text;
  }

  function renderMarkdownHTML(md) {
    if (!md) return "";
    let html = md.trim();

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

    // Auto-setup demo project if navigating to workspace routes directly
    const workspaceRoutes = ["dashboard", "document-draft", "role-review", "tasks", "handoff"];
    const protectedRoutes = [...workspaceRoutes, "onboarding-project", "onboarding-role"];
    const isDemo = new URLSearchParams(location.search).get("demo") === "1";
    if (protectedRoutes.includes(route) && !window.LingoSupabase?.getUser() && !isDemo) {
      navigate("home");
      return;
    }
    if (workspaceRoutes.includes(route) && (!s.setupComplete || !s.project.name) && !isDemo) {
      navigate("onboarding-project");
      return;
    }
    if (workspaceRoutes.includes(route) && (!s.setupComplete || !s.project.name) && isDemo) {
      save((draft) => {
        draft.setupComplete = true;
        draft.user = draft.user.name ? draft.user : { name: "홍길동", access: "팀원", role: "기획자", responsibility: "링코 AI 서비스 기능 기획 및 직군 협업" };
        draft.project = draft.project.name ? draft.project : { name: "링코 AI 협업 워크스페이스", goal: "기획·디자인·개발 직군 간의 맥락 연결 및 기능정의서 자동화", sources: [{ name: "링코_PRD.pdf", size: 102400, type: "PDF 문서" }] };
        if (!draft.document.title) {
          draft.document = {
            title: "링코 AI 협업 워크스페이스 기능정의서",
            version: "v1.0",
            status: "초안 완성",
            confirmedNotes: [],
            sections: {
              overview: "링코 AI 협업 워크스페이스의 성공적인 추진을 위해 기획·디자인·개발 직군 간의 업무 사양과 요구사항을 정의합니다.",
              flow: "신규 사용자 진입 → 기획자 검토 요청 → AI 맥락 매핑 → 최종 검수 및 핸드오프 완료.",
              requirements: [
                { id: "REQ-01", title: "링코 AI 협업 워크스페이스 주요 스펙 정의", body: "기획·디자인·개발 직군 간의 맥락 연결 및 기능정의서 자동화", confirmed: true },
                { id: "REQ-02", title: "직군별 검토 시나리오 수립", body: "기획자 및 개발·디자이너·QA 관점의 수용 기준을 검증합니다.", confirmed: false },
                { id: "REQ-03", title: "산출물 전달 및 핸드오프", body: "모든 필수 요구사항과 예외 처리가 검증되면 담당자에게 최종 전달합니다.", confirmed: true }
              ],
              exceptions: [
                "CASE-01 입력값 누락: 필수 정보가 비어있으면 AI가 확인 필요 상태로 태그합니다.",
                "CASE-02 정책 변경: 요구사항 수정 시 직군별 파급력을 자동 재계산합니다."
              ],
              done: "모든 기능 요구사항이 직군 검토를 통과하고 핸드오프가 실행되면 완료로 처리합니다."
            }
          };
        }
      });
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

    // Trigger page-specific re-renders
    if (route === "onboarding-project") renderProjectSetupFields();
    if (route === "onboarding-role") renderRoleSetupFields();
    if (route === "dashboard") renderProjectHome();
    if (route === "document-draft") renderDocument();
    if (route === "role-review") {
      renderDocument();
      renderReviews($(".tab[aria-selected='true']")?.dataset.role || "개발자");
    }
    if (route === "tasks") renderTasks();
    if (route === "handoff") renderHandoff();

    // Reset scroll position to top
    window.scrollTo(0, 0);
  }

  // ========================================================
  // Onboarding 1: Project Setup
  // ========================================================
  function renderProjectSetupFields() {
    const s = state();
    if ($("#projectName")) $("#projectName").value = s.project.name || "";
    if ($("#projectGoal")) $("#projectGoal").value = s.project.goal || "";
    renderFiles(s.project.sources || []);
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
      const name = $("#projectName")?.value?.trim() || "링코 AI 워크스페이스";
      const goal = $("#projectGoal")?.value?.trim() || "직군 간 업무 맥락 연결 및 기능정의서 자동화";
      let sources = state().project.sources || [];
      
      if (!sources.length) {
        sources = [{ name: "프로젝트_기본_명세.pdf", size: 102400, type: "PDF 문서" }];
      }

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
    $("[data-close]")?.addEventListener("click", () => navigate("home"));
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
    if ($("#userName")) $("#userName").value = s.user.name || "홍길동";
    if ($("#responsibility")) $("#responsibility").value = s.user.responsibility || "링코 AI 서비스 기능 기획 및 직군 협업";
    bindChoices("access", s.user.access || "팀원");
    bindChoices("role", s.user.role || "기획자");
  }

  function initRoleSetup() {
    renderRoleSetupFields();

    const handleCreateProject = (e) => {
      if (e) e.preventDefault();
      const name = $("#userName")?.value?.trim() || "홍길동";
      const responsibility = $("#responsibility")?.value?.trim() || "기능 기획 및 직군 협업";
      const access = selectedChoice("access") || "팀원";
      const role = selectedChoice("role") || "기획자";

      save((draft) => {
        draft.setupComplete = true;
        draft.user = { name, access, role, responsibility };
        
        const projName = draft.project.name || "신규 프로젝트";
        const projGoal = draft.project.goal || "서비스 요구사항 수립";

        draft.document = {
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

        draft.reviews = [
          { id: "rev-1", role: "개발자", target: "REQ-02", title: "구현 제약사항 검토", reason: `${projName} 스펙 적용 시 백엔드 API 연동 및 데이터 구조 확정이 필요합니다.`, impact: "데이터 모델 및 API 사양에 직간접적 영향을 줍니다.", evidence: "기능정의서 v1.0", suggestion: "API 응답 구조와 에러 핸들링 가이드를 명시한다.", applied: false },
          { id: "rev-2", role: "디자이너", target: "주요 사용자 흐름", title: "인터랙션 및 UI 위계 검토", reason: "사용자 진입 단계에서 주요 버튼 포커스와 반응형 레이아웃 시인성을 강화해야 합니다.", impact: "화면 UI 렌더링 및 모바일 뷰어에 영향을 줍니다.", evidence: "디자인 가이드 v1.0", suggestion: "버튼 위계 및 반응형 그리드 여백을 조정한다.", applied: false },
          { id: "rev-3", role: "QA", target: "예외 처리", title: "테스트 케이스 커버리지", reason: "예외 케이스 발생 시 복구 UX 및 에러 메시지 표기 기준이 마련되어야 합니다.", impact: "회귀 테스트 범위 및 검증 항목에 영향을 줍니다.", evidence: "확인 필요", suggestion: "네트워크 장애 및 데이터 유실 시 재시도 안내를 명시한다.", applied: false }
        ];

        draft.tasks = [
          { id: "task-1", status: "진행 중", name: `${projName} 기능정의서 작성`, background: projGoal, owner: `${name} · ${role}`, updated: "방금 전" },
          { id: "task-2", status: "확인 대기", name: "직군별 요구사항 피드백 검토", background: "개발·디자인·QA 관점 확인", owner: `${name} · ${role}`, updated: "10분 전" },
          { id: "task-3", status: "진행 중", name: "최종 산출물 핸드오프 준비", background: "전달 명세서 작성", owner: `${name} · ${role}`, updated: "30분 전" }
        ];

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

  function renderProjectHome() {
    const s = state();
    setText("#projectTitle", `${s.project.name || "링코 AI"} 워크스페이스`);
  }

  function initProjectHome() {
    renderProjectHome();
    const prompt = $("#workPrompt");
    const counter = $("#promptCounter");

    prompt?.addEventListener("input", () => {
      if (counter) counter.textContent = `${prompt.value.length}/500`;
    });

    window.LingoClickRecommendation = function(type, text) {
      if (prompt) {
        prompt.value = text;
        if (counter) counter.textContent = `${text.length}/500`;
        prompt.focus();
      }
      if (type === "doc") {
        navigate("document-draft");
      } else if (type === "tasks") {
        navigate("tasks");
      } else {
        window.LingoSubmitPrompt && window.LingoSubmitPrompt();
      }
    };

    function generateDocumentAndNavigate(docType, userPromptText, aiResponseText) {
      save((draft) => {
        const projName = draft.project.name || "링코 프로젝트";
        const projGoal = draft.project.goal || "직군 협업 및 문서 자동화";
        const promptSnippet = userPromptText ? ` (${userPromptText.slice(0, 12)})` : "";
        
        draft.document.title = `${projName} ${docType}${promptSnippet}`;
        draft.document.status = "링코 AI 생성 완료";
        draft.document.version = "v1.0";
        draft.document.sections.overview = aiResponseText || `${projName}와 관련하여 요청하신 '${userPromptText || '기본 스펙'}' 과업을 수행하기 위한 ${docType} 문서입니다. (목표: ${projGoal})`;
        draft.document.sections.flow = `사용자 요청 진입 (${userPromptText || '기본 설정'}) → 링코 AI 맥락 매핑 → ${docType} 작성 → 직군별 검토 완료.`;
        
        if (docType === "기능정의서") {
          draft.document.sections.requirements = [
            { id: "REQ-01", title: `${projName} 주요 스펙 및 핵심 요구사항`, body: aiResponseText ? aiResponseText.slice(0, 140) : `요청 내용: ${userPromptText || projGoal}`, confirmed: true },
            { id: "REQ-02", title: "예외 상황 및 상태 보존", body: "네트워크 오류 또는 입력값 유실 시 작성 데이터를 안전하게 복구합니다.", confirmed: false },
            { id: "REQ-03", title: "직군별 연동 사양 정의", body: "개발자, 디자이너, QA가 검토해야 할 영향 범위를 명시합니다.", confirmed: true }
          ];
        } else if (docType === "상세기능") {
          draft.document.sections.requirements = [
            { id: "REQ-01", title: "상세 UI/UX 반응형 세부 사양", body: "화면별 버튼 포커스 상태, 로딩 스피너 및 반응형 브레이크포인트 사양을 정의합니다.", confirmed: true },
            { id: "REQ-02", title: "상태값 전환 및 데이터 바인딩", body: "컴포넌트별 로컬 상태와 전역 상태 스토어 간 상호작용 규칙.", confirmed: true },
            { id: "REQ-03", title: "입력 폼 유효성 검증 규칙", body: "필수 입력값 누락 시 에러 메시지 및 경고 인디케이터 표기.", confirmed: false }
          ];
        } else if (docType === "개발요청서") {
          draft.document.sections.requirements = [
            { id: "DEV-01", title: "REST API 엔드포인트 및 DTO 설계", body: "링코 API 연동 헤더 Authorization Bearer 키 인증 및 에러 처리 구현.", confirmed: true },
            { id: "DEV-02", title: "데이터베이스 스키마 및 마이그레이션", body: "프로젝트 및 유저 데이터 상태 저장을 위한 Supabase 스토리지 영속화.", confirmed: true },
            { id: "DEV-03", title: "성능 및 보안 가이드라인", body: "API 응답 스트리밍 최적화 및 민감 정보 서버측 은닉 처리.", confirmed: false }
          ];
        } else if (docType === "디자인요청서") {
          draft.document.sections.requirements = [
            { id: "DES-01", title: "Design System 토큰 및 컬러 팔레트", body: "WantedSans 폰트 위계 및 브랜드 다크/플래티넘 그라데이션 가이드 준수.", confirmed: true },
            { id: "DES-02", title: "인터랙티브 마이크로 애니메이션", body: "Sphere Graphic 호버 효과 및 시각적 위계 요소 구성.", confirmed: true },
            { id: "DES-03", title: "모바일/데스크톱 반응형 그리드", body: "해상도별 컨테이너 여백 및 글래스모피즘 카드의 가독성 보장.", confirmed: false }
          ];
        } else {
          draft.document.sections.requirements = [
            { id: "REQ-01", title: `${docType} 주요 스펙`, body: aiResponseText || userPromptText || "기본 요구사항", confirmed: true }
          ];
        }
      });
      navigate("document-draft");
    }

    $$("[data-generate-doc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const docType = btn.dataset.generateDoc;
        const userPromptText = prompt ? prompt.value.trim() : "";
        generateDocumentAndNavigate(docType, userPromptText, currentAiAnswer);
      });
    });

    const submitPromptHandler = async () => {
      const s = state();
      const status = $("#promptStatus");
      const userPrompt = prompt ? prompt.value.trim() : "";

      if (userPrompt.length < 2) {
        if (status) {
          status.textContent = "업무를 이해할 수 있도록 내용을 입력해 주세요.";
          status.className = "error";
        }
        if (prompt) prompt.focus();
        return;
      }

      const btn = $("[data-submit-prompt]");
      if (btn) btn.disabled = true;

      const aiResponsePanel = $("#aiHomeResponse");
      const aiQuery = $("#aiHomeQuery");
      const aiText = $("#aiHomeText");

      if (aiResponsePanel) aiResponsePanel.style.display = "block";
      if (aiQuery) aiQuery.textContent = `Q. "${userPrompt}"`;
      if (aiText) aiText.textContent = "🤖 링코 AI가 프로젝트 맥락을 분석하여 답변을 작성 중입니다...";

      if (status) {
        status.textContent = "✨ 링코 AI가 답변을 작성 중입니다...";
        status.className = "help";
      }

      const systemPrompt = `너는 AI 협업 워크스페이스 '링코(Lingo)'의 수석 업무 컨설턴트야.
현재 프로젝트 정보: 프로젝트명 "${s.project.name || ''}", 목표 "${s.project.goal || ''}".`;

      currentAiAnswer = "";

      try {
        if (window.LingoAPI && typeof window.LingoAPI.callChatStream === "function") {
          await window.LingoAPI.callChatStream({
            prompt: userPrompt,
            systemPrompt: systemPrompt,
            onToken: (token) => {
              if (!currentAiAnswer) if (aiText) aiText.innerHTML = "";
              currentAiAnswer += token;
              if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
            },
            onDone: () => {
              if (status) status.textContent = "✨ AI 분석이 완료되었습니다! 아래 추천 문서 버튼을 클릭하여 맞춤 초안 작성을 시작하세요.";
            },
            onError: () => {
              currentAiAnswer = `📌 **'${userPrompt}' 과업 가이드**\n\n• **1단계**: 현재 프로젝트의 목표와 사양을 구체화하는 작업을 준비 중입니다.\n• **2단계**: 아래 추천 문서 버튼(기능정의서, 상세기능, 개발요청서, 디자인요청서) 중 하나를 선택해 보세요.\n• **3단계**: 선택하신 문서 타입에 따라 직군별 요구사항이 자동 정리됩니다.`;
              if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
              if (status) status.textContent = "✨ AI 분석이 완료되었습니다. 아래에서 생성할 문서를 선택해 주세요.";
            }
          });
        } else {
          currentAiAnswer = `📌 **'${userPrompt}' 권장 가이드**\n\n• **1단계**: 본 과업을 성공적으로 진행하려면 직군별 세부 요구사항을 정의해야 합니다.\n• **2단계**: 아래 문서 선택 버튼을 눌러 바로 맞춤 초안 작성을 시작할 수 있습니다.`;
          if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
          if (status) status.textContent = "✨ AI 가이드 생성이 완료되었습니다. 아래에서 생성할 문서를 선택해 주세요.";
        }
      } catch (err) {
        currentAiAnswer = `📌 **'${userPrompt}' 과업 가이드**\n요청하신 내용을 바탕으로 문서를 작성할 수 있습니다. 아래 4가지 문서 종류 중 원하시는 타입을 선택하세요.`;
        if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
        if (status) status.textContent = "✨ 문서를 시작할 준비가 되었습니다.";
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    window.LingoSubmitPrompt = submitPromptHandler;
    $("[data-submit-prompt]")?.addEventListener("click", submitPromptHandler);
    prompt?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitPromptHandler();
      }
    });
  }

  // ========================================================
  // Document Draft & Review
  // ========================================================
  function renderDocument() {
    const s = state();
    const doc = s.document;
    const targets = $$("#documentBodyDraft, #documentBodyReview, .document-body");

    if (!doc.title || !doc.sections || !doc.sections.overview) {
      setText("[data-doc-title]", "기능정의서 초안 생성 필요");
      setText("[data-doc-version]", doc.version || "v1.0");
      targets.forEach((body) => {
        body.innerHTML = `
          <div class="doc-meta"><span class="status-pill warning"><span class="status-dot"></span>작성 대기</span><span class="status-pill">문서 버전 ${doc.version || "v1.0"}</span></div>
          <div class="empty-doc-box" style="text-align:center; padding: 48px 24px; background: rgba(244, 246, 252, 0.6); border-radius: 16px; border: 1.5px dashed rgba(70, 85, 112, 0.2); margin-top:20px;">
            <h3 style="font-size: 18px; font-weight:700; color:#202e46; margin: 0 0 8px;">아직 생성된 문서 초안이 없습니다</h3>
            <p style="color: #68758d; font-size:14px; margin: 0 0 20px;">아래 버튼을 눌러 링코 표준 AI 기능정의서 초안을 즉시 생성하세요.</p>
            <button class="button primary-btn btn-create-default-doc" type="button">✨ 링코 표준 기능정의서 생성하기 →</button>
          </div>
        `;
      });
      $$(".btn-create-default-doc").forEach((btn) => {
        btn.addEventListener("click", () => {
          save((draft) => {
            draft.document = {
              title: `${draft.project.name || '링코 워크스페이스'} 기능정의서`,
              version: "v1.0",
              status: "초안 완성",
              confirmedNotes: [],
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

    const markup = `
      <div class="doc-meta"><span class="status-pill success"><span class="status-dot"></span>${doc.status}</span><span class="status-pill">문서 버전 ${doc.version}</span><span class="status-pill">AI 생성 · 사용자 검토 필요</span></div>
      <h2>01. 기능 개요</h2><p>${doc.sections.overview}</p>
      <h2>02. 주요 사용자 흐름</h2><p>${doc.sections.flow}</p>
      <h2>03. 기능 요구사항</h2>
      <div class="form-grid">${(doc.sections.requirements || []).map((req) => `<article class="req-card" style="padding:16px; border-radius:14px; background:#f8fafe; border:1px solid #e1e8f5;"><p class="req-id" style="font-size:12px; font-weight:700; color:#4a6296; margin:0 0 4px;">${req.id}</p><h3 style="font-size:15px; font-weight:700; margin:0 0 6px;">${req.title} ${req.confirmed ? '<span class="status-pill success" style="font-size:11px;"><span class="status-dot"></span>확정</span>' : '<span class="status-pill warning" style="font-size:11px;"><span class="status-dot"></span>확인 필요</span>'}</h3><p style="font-size:13.5px; color:#465570; margin:0;">${req.body}</p></article>`).join("")}</div>
      <h2>04. 예외 처리</h2><ul style="padding-left:20px; line-height:1.7; color:#364560;">${(doc.sections.exceptions || []).map((item) => `<li>${item}</li>`).join("")}</ul>
      <h2>05. 완료 조건</h2><p>${doc.sections.done}</p>
      ${(doc.confirmedNotes && doc.confirmedNotes.length) ? `<h2>06. 사용자 확정 및 AI 추가 요구사항</h2>${doc.confirmedNotes.map((note) => `<p class="confirmed-change" style="padding:10px 14px; background:#eef8f2; border-radius:8px; color:#087443; font-size:13.5px;">✓ ${note}</p>`).join("")}` : ""}
    `;

    targets.forEach((body) => {
      body.innerHTML = markup;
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
            onError: () => {
              save((draft) => {
                const reqs = draft.document.sections.requirements || [];
                const newId = `REQ-0${reqs.length + 1}`;
                reqs.push({
                  id: newId,
                  title: `AI 지시 반영: ${text.slice(0, 20)}`,
                  body: text,
                  confirmed: true
                });
                draft.document.confirmedNotes.push(`[${newId}] AI 지시 반영: ${text}`);
              });
              aiChatElem.textContent = `요청하신 '${text}' 지시사항을 기능 요구사항(${state().document.sections.requirements.length}) 항목으로 추가 반영했습니다.`;
              renderDocument();
              chatList.scrollTop = chatList.scrollHeight;
            }
          });
        } else {
          save((draft) => {
            const reqs = draft.document.sections.requirements || [];
            reqs.push({ id: `REQ-0${reqs.length + 1}`, title: `AI 지시 반영: ${text.slice(0, 20)}`, body: text, confirmed: true });
            draft.document.confirmedNotes.push(`AI 지시 반영: ${text}`);
          });
          aiChatElem.textContent = `요청하신 '${text}' 지시사항을 기능 요구사항 항목으로 반영했습니다.`;
          renderDocument();
          chatList.scrollTop = chatList.scrollHeight;
        }
      } catch (err) {
        save((draft) => {
          const reqs = draft.document.sections.requirements || [];
          reqs.push({ id: `REQ-0${reqs.length + 1}`, title: `지시 반영: ${text.slice(0, 20)}`, body: text, confirmed: true });
          draft.document.confirmedNotes.push(`지시 반영: ${text}`);
        });
        aiChatElem.textContent = `요청하신 '${text}' 지시사항을 문서에 추가했습니다.`;
        renderDocument();
        chatList.scrollTop = chatList.scrollHeight;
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
    }));
  }

  function renderReviews(role) {
    const list = $("#reviewList");
    if (!list) return;
    const allReviews = state().reviews || [];
    const items = allReviews.filter((item) => item.role === role);

    // Update tab badges for unapplied count
    $$(".tab").forEach((tab) => {
      const r = tab.dataset.role;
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
    $$("[data-save-alt]").forEach((button) => button.addEventListener("click", () => {
      const id = button.dataset.saveAlt;
      const input = document.getElementById(`alt-input-${id}`);
      const text = input ? input.value.trim() : "";
      if (text) applyReview(id, text);
    }));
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
      const recommendations = [
        { title: "[개발] REST API 백엔드 엔드포인트 설계", bg: "기능정의서 REQ-02 사양 기반 DTO 및 연동 인터페이스 정의", role: "개발자" },
        { title: "[디자인] 모바일 반응형 UI 마이크로 인터랙션", bg: "WantedSans 폰트 위계 및 브레이크포인트 가이드 적용", role: "디자이너" },
        { title: "[QA] 예외 처리 복구 테스트 케이스 수립", bg: "CASE-01/02 입력 누락 및 네트워크 복구 검증", role: "QA" }
      ];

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
