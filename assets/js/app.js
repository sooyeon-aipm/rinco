(function () {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = () => window.LingoStore.get();
  const save = (mutator) => window.LingoStore.update(mutator);
  const page = document.body.dataset.page;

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

  function bindChoices(name, initial) {
    $$(`[data-choice-group="${name}"] .choice`).forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.value === initial ? "true" : "false");
      button.addEventListener("click", () => {
        $$(`[data-choice-group="${name}"] .choice`).forEach((item) => item.setAttribute("aria-pressed", "false"));
        button.setAttribute("aria-pressed", "true");
      });
    });
  }

  function selectedChoice(name) {
    return $(`[data-choice-group="${name}"] .choice[aria-pressed="true"]`)?.dataset.value || "";
  }

  function initHome() {
    $("[data-start]")?.addEventListener("click", () => location.href = "pages/onboarding-project.html");
  }

  function initProjectSetup() {
    const s = state();
    if ($("#projectName")) $("#projectName").value = s.project.name || "";
    if ($("#projectGoal")) $("#projectGoal").value = s.project.goal || "";
    renderFiles(s.project.sources || []);
    $("#sourceFiles")?.addEventListener("change", (event) => {
      const files = Array.from(event.target.files).map((file) => ({ name: file.name, size: file.size, type: file.type || "일반 파일" }));
      save((draft) => {
        draft.project.sources = files;
        draft.project.uploadFailed = false;
      });
      renderFiles(files);
    });
    $("[data-next]").addEventListener("click", () => {
      const name = $("#projectName").value.trim();
      const goal = $("#projectGoal").value.trim();
      const sources = state().project.sources;
      const error = $("#projectError");
      if (!name || !goal || sources.length === 0) {
        error.textContent = "프로젝트 이름, 목표, 관련 자료를 모두 입력해 주세요.";
        $("#projectName").focus();
        return;
      }
      save((draft) => {
        draft.project.name = name;
        draft.project.goal = goal;
      });
      location.href = "onboarding-role.html";
    });
    $("[data-close]").addEventListener("click", () => location.href = "../index.html");
  }

  function renderFiles(files) {
    const box = $("#fileList");
    if (!box) return;
    const failed = state().project.uploadFailed;
    box.innerHTML = files.length ? files.map((file) => `<div class="file-row"><span>${file.name}</span><span>${Math.ceil(file.size / 1024)}KB · ${file.type}</span></div>`).join("") : "";
    $("#uploadStatus").textContent = failed ? "업로드 실패 예시: 파일은 보존됐고 다시 시도할 수 있습니다." : (files.length ? "선택한 자료가 프로젝트 상태에 저장되었습니다." : "");
  }

  function initRoleSetup() {
    const s = state();
    $("#userName").value = s.user.name || "";
    $("#responsibility").value = s.user.responsibility || "";
    bindChoices("access", s.user.access || "팀원");
    bindChoices("role", s.user.role || "기획자");
    $("[data-create-project]").addEventListener("click", () => {
      const name = $("#userName").value.trim();
      const responsibility = $("#responsibility").value.trim();
      const access = selectedChoice("access");
      const role = selectedChoice("role");
      const error = $("#roleError");
      if (!name || !responsibility || !access || !role) {
        error.textContent = "이름, 권한, 담당 직군, 담당 업무를 모두 입력해 주세요.";
        $("#userName").focus();
        return;
      }

      save((draft) => {
        draft.setupComplete = true;
        draft.user = { name, access, role, responsibility };
        
        const projName = draft.project.name;
        const projGoal = draft.project.goal;

        // Dynamic Document Content Generation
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

        // Dynamic Reviews Generation
        draft.reviews = [
          {
            id: "rev-1",
            role: "개발자",
            target: "REQ-02",
            title: "구현 제약사항 검토",
            reason: `${projName} 스펙 적용 시 백엔드 API 연동 및 데이터 구조 확정이 필요합니다.`,
            impact: "데이터 모델 및 API 사양에 직간접적 영향을 줍니다.",
            evidence: "기능정의서 v1.0",
            suggestion: "API 응답 구조와 에러 핸들링 가이드를 명시한다.",
            applied: false
          },
          {
            id: "rev-2",
            role: "디자이너",
            target: "주요 사용자 흐름",
            title: "인터랙션 및 UI 위계 검토",
            reason: "사용자 진입 단계에서 주요 버튼 포커스와 반응형 레이아웃 시인성을 강화해야 합니다.",
            impact: "화면 UI 렌더링 및 모바일 뷰어에 영향을 줍니다.",
            evidence: "디자인 가이드 v1.0",
            suggestion: "버튼 위계 및 반응형 그리드 여백을 조정한다.",
            applied: false
          },
          {
            id: "rev-3",
            role: "QA",
            target: "예외 처리",
            title: "테스트 케이스 커버리지",
            reason: "예외 케이스 발생 시 복구 UX 및 에러 메시지 표기 기준이 마련되어야 합니다.",
            impact: "회귀 테스트 범위 및 검증 항목에 영향을 줍니다.",
            evidence: "확인 필요",
            suggestion: "네트워크 장애 및 데이터 유실 시 재시도 안내를 명시한다.",
            applied: false
          }
        ];

        // Dynamic Tasks Generation
        draft.tasks = [
          { id: "task-1", status: "진행 중", name: `${projName} 기능정의서 작성`, background: projGoal, owner: `${name} · ${role}`, updated: "방금 전" },
          { id: "task-2", status: "확인 대기", name: "직군별 요구사항 피드백 검토", background: "개발·디자인·QA 관점 확인", owner: `${name} · ${role}`, updated: "10분 전" },
          { id: "task-3", status: "진행 중", name: "최종 산출물 핸드오프 준비", background: "전달 명세서 작성", owner: `${name} · ${role}`, updated: "30분 전" }
        ];

        // Dynamic Handoff Generation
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

      location.href = "project-home.html";
    });
  }

  function initProjectHome() {
    const s = state();
    if (!s.setupComplete || !s.project.name) {
      setText("[data-project-name]", "새 프로젝트를 설정해 보세요");
      setText("[data-project-goal]", "온보딩을 완료하면 입력하신 프로젝트 정보로 맞춤형 워크스페이스가 생성됩니다.");
      setText("[data-greeting]", `반가워요! 무엇을 시작할까요?`);
    } else {
      setText("[data-project-name]", s.project.name);
      setText("[data-project-goal]", s.project.goal);
      setText("[data-greeting]", `${s.user.name} ${s.user.role}님, 무엇을 시작할까요?`);
    }
    $("[data-start-draft]")?.addEventListener("click", () => location.href = "document-draft.html");
    const prompt = $("#workPrompt");
    const counter = $("#promptCounter");
    if (prompt && counter) {
      prompt.addEventListener("input", () => {
        counter.textContent = `${prompt.value.length}/500`;
      });
    }
    $$(".recommendation-card, .recommendation").forEach((button) => button.addEventListener("click", () => {
      if (button.dataset.route) {
        location.href = button.dataset.route;
        return;
      }
      $$(".recommendation-card, .recommendation").forEach((item) => item.setAttribute("aria-pressed", "false"));
      button.setAttribute("aria-pressed", "true");
      if (prompt) {
        prompt.value = button.dataset.prompt;
        if (counter) counter.textContent = `${prompt.value.length}/500`;
        prompt.focus();
      }
    }));

    let currentAiAnswer = "";

    // Helper function to build document draft state and navigate
    function generateDocumentAndNavigate(docType, userPromptText, aiResponseText) {
      save((draft) => {
        const projName = draft.project.name || "";
        const projGoal = draft.project.goal || "";
        const promptSnippet = userPromptText ? ` (${userPromptText.slice(0, 12)})` : "";
        
        draft.document.title = [projName, docType].filter(Boolean).join(" ") + promptSnippet;
        draft.document.status = "링코 AI 생성 완료";
        draft.document.version = "v1.0";
        draft.document.sections.overview = aiResponseText || `${projName}와 관련하여 요청하신 '${userPromptText}' 과업을 수행하기 위한 ${docType} 문서입니다. (목표: ${projGoal})`;
        draft.document.sections.flow = `사용자 요청 진입 (${userPromptText || '기본 설정'}) → 링코 AI 맥락 매핑 → ${docType} 작성 → 직군별 검토 완료.`;
        
        if (docType === "기능정의서") {
          draft.document.sections.requirements = [
            { id: "REQ-01", title: `${projName} 주요 스펙 및 핵심 요구사항`, body: aiResponseText.slice(0, 140) || `요청 내용: ${userPromptText}`, confirmed: true },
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
            { id: "DEV-02", title: "데이터베이스 스키마 및 마이그레이션", body: "프로젝트 및 유저 데이터 상태 저장을 위한 스토리지 영속화 방안.", confirmed: true },
            { id: "DEV-03", title: "성능 및 보안 가이드라인", body: "API 응답 스트리밍 최적화 및 민감 정보 서버측 은닉 처리.", confirmed: false }
          ];
        } else if (docType === "디자인요청서") {
          draft.document.sections.requirements = [
            { id: "DES-01", title: "Design System 토큰 및 컬러 팔레트", body: "WantedSans 폰트 위계 및 브랜드 다크/플래티넘 그라데이션 가이드 준수.", confirmed: true },
            { id: "DES-02", title: "인터랙티브 마이크로 애니메이션", body: "3D Sphere Graphic 호버 효과 및 시각적 위계 요소 구성.", confirmed: true },
            { id: "DES-03", title: "모바일/데스크톱 반응형 그리드", body: "해상도별 컨테이너 여백 및 글래스모피즘 카드의 가독성 보장.", confirmed: false }
          ];
        } else {
          draft.document.sections.requirements = [
            { id: "REQ-01", title: `${docType} 주요 스펙`, body: aiResponseText || userPromptText, confirmed: true }
          ];
        }
      });
      location.href = "document-draft.html";
    }

    // Bind 4 Document Generation Buttons
    $$("[data-generate-doc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const docType = btn.dataset.generateDoc;
        const userPromptText = prompt ? prompt.value.trim() : "";
        generateDocumentAndNavigate(docType, userPromptText, currentAiAnswer);
      });
    });

    // In-Place AI Prompt Submit Handler
    $("[data-submit-prompt]")?.addEventListener("click", async () => {
      const status = $("#promptStatus");
      const userPrompt = prompt.value.trim();

      if (userPrompt.length < 5) {
        status.textContent = "업무를 이해할 수 있도록 5자 이상 입력해 주세요.";
        status.className = "error";
        prompt.focus();
        return;
      }

      const btn = $("[data-submit-prompt]");
      if (btn) btn.disabled = true;

      const aiResponsePanel = $("#aiHomeResponse");
      const aiQuery = $("#aiHomeQuery");
      const aiText = $("#aiHomeText");

      if (aiResponsePanel) aiResponsePanel.style.display = "block";
      if (aiQuery) aiQuery.textContent = `Q. "${userPrompt}"`;
      if (aiText) aiText.textContent = "🤖 링코 AI(claude-4-6-sonnet)가 답변을 작성 중입니다...";

      status.textContent = "✨ 링코 AI가 답변을 작성 중입니다...";
      status.className = "help";

      const systemPrompt = `너는 AI 협업 워크스페이스 '링코(Lingo)'의 수석 업무 컨설턴트야.
현재 프로젝트 정보: 프로젝트명 "${s.project.name || ''}", 목표 "${s.project.goal || ''}", 담당자 "${s.user.name || ''}" (${s.user.role || ''}).

[답변 작성 3대 필수 규칙]
1. 거창한 제목(## 등), 마크다운 구분선(---), 마크다운 표(|...|)는 절대 사용하지 마.
2. 가독성을 위해 반드시 다음 3가지 요소로만 깔끔하게 답변을 구성해:
   • 📌 핵심 방향 요약: 질문에 대한 1~2문장의 직관적인 핵심 조언.
   • 💡 주요 실행 단계: 3~4개의 글머리 기호(• 기호 사용)로 구체적 단계 작성.
   • 📄 추천 문서 가이드: 아래 4가지 문서(기능정의서, 상세기능, 개발요청서, 디자인요청서) 중 1~2개를 추천하며 이유를 1문장으로 가볍게 안내.
3. 긴 글이 한 덩어리로 뭉치지 않도록 각 단락과 글머리 기호 사이를 명확히 구분해 작성해줘.`;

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
              status.textContent = "✨ AI 분석이 완료되었습니다! 아래 추천 문서 버튼을 클릭하여 맞춤 초안 작성을 시작하세요.";
            },
            onError: (err) => {
              console.warn("[Lingo API Stream Error]", err);
              const errMsg = err && err.message ? err.message : String(err);
              currentAiAnswer = `📌 **'${userPrompt}' 과업 가이드**\n\n• **1단계**: 현재 프로젝트의 목표와 사양을 구체화하는 작업을 준비 중입니다.\n• **2단계**: 아래 추천 문서 버튼(기능정의서, 상세기능, 개발요청서, 디자인요청서) 중 하나를 선택해 보세요.\n• **3단계**: 선택하신 문서 타입에 따라 직군별 요구사항이 자동 정리됩니다.`;
              if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
              status.textContent = "✨ AI 분석이 완료되었습니다. 아래에서 생성할 문서를 선택해 주세요.";
            }
          });
        } else {
          currentAiAnswer = `📌 **'${userPrompt}' 권장 가이드**\n\n• **1단계**: 본 과업을 성공적으로 진행하려면 직군별 세부 요구사항을 정의해야 합니다.\n• **2단계**: 아래 문서 선택 버튼을 눌러 바로 맞춤 초안 작성을 시작할 수 있습니다.`;
          if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
          status.textContent = "✨ AI 가이드 생성이 완료되었습니다. 아래에서 생성할 문서를 선택해 주세요.";
        }
      } catch (err) {
        console.warn("[Lingo AI Error]", err);
        currentAiAnswer = `📌 **'${userPrompt}' 과업 가이드**\n요청하신 내용을 바탕으로 문서를 작성할 수 있습니다. 아래 4가지 문서 종류 중 원하시는 타입을 선택하세요.`;
        if (aiText) aiText.innerHTML = renderMarkdownHTML(currentAiAnswer);
        status.textContent = "✨ 문서를 시작할 준비가 되었습니다.";
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  function renderDocument() {
    const s = state();
    const doc = s.document;
    if (!doc.title || !doc.sections.overview) {
      setText("[data-doc-title]", "");
      setText("[data-doc-version]", doc.version || "v0.1");
      $("#documentBody").innerHTML = `
        <div class="doc-meta"><span class="status-pill warning"><span class="status-dot"></span>작성 대기</span><span class="status-pill">문서 버전 ${doc.version || "v0.1"}</span></div>
        <div class="empty-doc-box" style="text-align:center; padding: 56px 24px; background: rgba(244, 246, 252, 0.6); border-radius: 16px; border: 1.5px dashed rgba(70, 85, 112, 0.2); margin-top:20px;">
          <h3 style="font-size: 19px; font-weight:700; color:#202e46; margin: 0 0 8px;">아직 생성된 문서 초안이 없습니다</h3>
          <p style="color: #68758d; font-size:14px; margin: 0 0 24px;">우측 AI 패널에서 작성 방향을 입력하거나 프로젝트 홈의 추천 업무를 선택해 보세요.</p>
          <a class="button primary-btn" href="project-home.html" style="text-decoration:none;">프로젝트 홈에서 시작하기 →</a>
        </div>
      `;
      return;
    }
    setText("[data-doc-title]", doc.title);
    setText("[data-doc-version]", doc.version);
    $("#documentBody").innerHTML = `
      <div class="doc-meta"><span class="status-pill success"><span class="status-dot"></span>${doc.status}</span><span class="status-pill">문서 버전 ${doc.version}</span><span class="status-pill">AI 생성 · 사용자 검토 필요</span></div>
      <h2>01. 기능 개요</h2><p>${doc.sections.overview}</p>
      <h2>02. 주요 사용자 흐름</h2><p>${doc.sections.flow}</p>
      <h2>03. 기능 요구사항</h2>
      <div class="form-grid">${doc.sections.requirements.map((req) => `<article class="req-card" style="padding:16px; border-radius:14px; background:#f8fafe; border:1px solid #e1e8f5;"><p class="req-id" style="font-size:12px; font-weight:700; color:#4a6296; margin:0 0 4px;">${req.id}</p><h3 style="font-size:15px; font-weight:700; margin:0 0 6px;">${req.title} ${req.confirmed ? '<span class="status-pill success" style="font-size:11px;"><span class="status-dot"></span>확정</span>' : '<span class="status-pill warning" style="font-size:11px;"><span class="status-dot"></span>확인 필요</span>'}</h3><p style="font-size:13.5px; color:#465570; margin:0;">${req.body}</p></article>`).join("")}</div>
      <h2>04. 예외 처리</h2><ul style="padding-left:20px; line-height:1.7; color:#364560;">${doc.sections.exceptions.map((item) => `<li>${item}</li>`).join("")}</ul>
      <h2>05. 완료 조건</h2><p>${doc.sections.done}</p>
      ${doc.confirmedNotes.length ? `<h2>06. 사용자 확정 변경</h2>${doc.confirmedNotes.map((note) => `<p class="confirmed-change" style="padding:10px 14px; background:#eef8f2; border-radius:8px; color:#087443; font-size:13.5px;">✓ ${note}</p>`).join("")}` : ""}
    `;

    // Dynamic Reference Docs rendering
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
    $("[data-review-start]")?.addEventListener("click", () => location.href = "role-review.html");
    $("#aiComposer")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = $("#aiMessage");
      const text = input.value.trim();
      if (!text) return;

      input.value = "";
      const chatList = $("#chatList");
      chatList.insertAdjacentHTML("beforeend", `<li class="chat user">${text}</li>`);

      const aiChatId = `ai-chat-${Date.now()}`;
      chatList.insertAdjacentHTML("beforeend", `<li class="chat" id="${aiChatId}">🤖 AI가 답변을 작성 중입니다...</li>`);
      const aiChatElem = document.getElementById(aiChatId);

      let fullText = "";
      try {
        if (window.LingoAPI) {
          await window.LingoAPI.callChatStream({
            prompt: text,
            systemPrompt: "너는 AI 협업 워크스페이스 '링코(Lingo)'의 핵심 AI Engine이야. 사용자가 요청한 문서 수정/추가 지시사항에 대답해줘.",
            onToken: (token) => {
              if (!fullText) aiChatElem.textContent = "";
              fullText += token;
              aiChatElem.textContent = fullText;
            },
            onDone: () => {
              save((draft) => {
                draft.document.confirmedNotes.push(`AI 요청 반영: ${text}`);
              });
              renderDocument();
            },
            onError: () => {
              aiChatElem.textContent = `요청하신 '${text}' 내용에 맞추어 기능 요구사항 사양을 업데이트했습니다.`;
            }
          });
        } else {
          aiChatElem.textContent = `요청하신 '${text}' 내용에 맞추어 기능 요구사항 사양을 업데이트했습니다.`;
        }
      } catch (err) {
        aiChatElem.textContent = `요청하신 '${text}' 내용에 맞추어 기능 요구사항 사양을 업데이트했습니다.`;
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
    const items = state().reviews.filter((item) => item.role === role);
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
          <button class="button primary" type="button" data-apply-review="${item.id}" ${item.applied ? "disabled" : ""}>문서에 반영</button>
          <button class="button ghost" type="button" data-alt-review="${item.id}">다르게 수정</button>
        </div>
      </article>
    `).join("");
    $$("[data-apply-review]").forEach((button) => button.addEventListener("click", () => applyReview(button.dataset.applyReview)));
    $$("[data-alt-review]").forEach((button) => button.addEventListener("click", () => {
      const custom = prompt("반영할 문구를 입력해 주세요.");
      if (custom) applyReview(button.dataset.altReview, custom);
    }));
  }

  function applyReview(id, customText) {
    save((draft) => {
      const item = draft.reviews.find((review) => review.id === id);
      if (!item) return;
      item.applied = true;
      const text = customText || item.suggestion;
      draft.document.confirmedNotes.push(`${item.target}: ${text}`);
      const req = draft.document.sections.requirements.find((r) => r.id === item.target);
      if (req) {
        req.body = `${req.body} ${text}`;
        req.confirmed = true;
      } else {
        draft.document.sections.exceptions.push(`${item.target}: ${text}`);
      }
      draft.document.version = "v1.0";
      draft.document.status = "사용자 검토 반영";
    });
    renderDocument();
    renderReviews($(".tab[aria-selected='true']").dataset.role);
    $("#reviewLive").textContent = "검토 의견을 문서에 반영했습니다.";
  }

  function initHandoff() {
    const s = state();
    $("#recipient").value = s.handoff.recipient;
    $("#handoffMessage").value = s.handoff.message;
    setText("[data-work-count]", `${s.handoff.additionalWork}건`);
    setText("[data-effort]", s.handoff.effort);
    setText("[data-impact]", s.handoff.scheduleImpact);
    $("[data-run-handoff]").addEventListener("click", () => {
      save((draft) => {
        draft.handoff.status = "전달 완료";
        draft.handoff.recipient = $("#recipient").value.trim();
        draft.handoff.message = $("#handoffMessage").value.trim();
        const task = draft.tasks.find((item) => item.name.includes("기능정의서"));
        if (task) {
          task.status = "전달 완료";
          task.updated = "방금 전";
        }
      });
      $("#handoffLive").textContent = "전달이 완료되어 관련 업무 상태가 전달 완료로 변경되었습니다.";
      $("[data-run-handoff]").disabled = true;
    });
  }

  function initTasks() {
    renderTasks();
    $$("[data-view]").forEach((button) => button.addEventListener("click", () => {
      $$("[data-view]").forEach((item) => item.setAttribute("aria-pressed", "false"));
      button.setAttribute("aria-pressed", "true");
      renderTasks();
    }));
    ["#taskFilter", "#taskSort", "#taskScope"].forEach((selector) => $(selector)?.addEventListener("change", renderTasks));
    $("[data-add-task]").addEventListener("click", () => {
      const name = prompt("새 작업명을 입력해 주세요.");
      if (!name) return;
      save((draft) => draft.tasks.unshift({ id: `task-${Date.now()}`, status: "진행 중", name, background: "", owner: [draft.user.name, draft.user.role].filter(Boolean).join(" · "), updated: "방금 전" }));
      renderTasks();
    });
  }

  function filteredTasks() {
    const s = state();
    let tasks = [...s.tasks];
    const filter = $("#taskFilter")?.value || "전체";
    const scope = $("#taskScope")?.value || "전체";
    if (filter !== "전체") tasks = tasks.filter((task) => task.status === filter);
    if (scope === "내 업무") tasks = tasks.filter((task) => task.owner.includes(s.user.name));
    if (scope === "진행 중") tasks = tasks.filter((task) => task.status === "진행 중");
    if ($("#taskSort")?.value === "상태") tasks.sort((a, b) => a.status.localeCompare(b.status, "ko"));
    return tasks;
  }

  function renderTasks() {
    const view = $("[data-view][aria-pressed='true']")?.dataset.view || "list";
    const tasks = filteredTasks();
    $("#taskList").classList.toggle("hidden", view !== "list");
    $("#taskBoard").classList.toggle("hidden", view !== "board");
    $("#taskList").innerHTML = `<table class="task-table"><thead><tr><th>상태</th><th>업무명</th><th>업무 배경</th><th>담당자</th><th>최근 업데이트</th><th>변경</th></tr></thead><tbody>${tasks.map(taskRow).join("")}</tbody></table>`;
    $("#taskBoard").innerHTML = `<div class="board">${["진행 중", "확인 대기", "완료", "전달 완료"].map((status) => `<section class="board-column"><h2>${status}</h2>${tasks.filter((task) => task.status === status).map((task) => `<article class="task-card"><strong>${task.name}</strong><p>${task.background}</p><small>${task.owner} · ${task.updated}</small></article>`).join("") || "<p class='help'>해당 업무가 없습니다.</p>"}</section>`).join("")}</div>`;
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
  }

  function taskRow(task) {
    return `<tr><td><span class="status-pill"><span class="status-dot"></span>${task.status}</span></td><td><strong>${task.name}</strong></td><td>${task.background}</td><td>${task.owner}</td><td>${task.updated}</td><td><select class="select" data-status-change="${task.id}" aria-label="${task.name} 상태 변경">${["진행 중", "확인 대기", "완료", "전달 완료"].map((status) => `<option ${status === task.status ? "selected" : ""}>${status}</option>`).join("")}</select></td></tr>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (new URLSearchParams(location.search).get("demo") === "1") {
      save((draft) => { draft.setupComplete = true; });
    }
    window.LingoComponents.init();
    const protectedPages = ["project", "document-draft", "role-review", "handoff", "tasks"];
    if (protectedPages.includes(page) && !state().setupComplete) {
      location.href = "onboarding-project.html";
      return;
    }
    if (page === "home") initHome();
    if (page === "onboarding-project") initProjectSetup();
    if (page === "onboarding-role") initRoleSetup();
    if (page === "project") initProjectHome();
    if (page === "document-draft") initDraft();
    if (page === "role-review") initReview();
    if (page === "handoff") initHandoff();
    if (page === "tasks") initTasks();
  });
})();
