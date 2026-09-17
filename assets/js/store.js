(function () {
  const KEY = "lingo.state.v5";

  // Global Fail-safe Click Handlers to guarantee 100% button responsiveness instantly
  window.selectChoiceOption = function(btn) {
    if (!btn) return;
    const parent = btn.closest("[data-choice-group]");
    if (parent?.dataset.choiceMultiple === "true") {
      const isPressed = btn.getAttribute("aria-pressed") === "true";
      btn.setAttribute("aria-pressed", isPressed ? "false" : "true");
      return;
    }
    if (parent) {
      parent.querySelectorAll(".choice").forEach((item) => item.setAttribute("aria-pressed", "false"));
    }
    btn.setAttribute("aria-pressed", "true");
  };

  window.LingoClickRecommendation = function(type, promptText) {
    const store = window.LingoStore;
    const promptInput = document.getElementById("workPrompt");
    if (promptInput) promptInput.value = promptText || "";

    if (type === "tasks") {
      location.href = "tasks.html";
      return;
    }

    if (type === "doc" || type === "meeting" || type === "newdoc") {
      if (store) {
        store.update((draft) => {
          const projName = draft.project.name || "링코 프로젝트";
          let docTitle = `${projName} 기능정의서`;
          if (type === "meeting") docTitle = `${projName} 회의록 및 결정사항 정리`;
          if (type === "newdoc") docTitle = `${projName} 신규 요구사항 명세서`;

          draft.document.title = docTitle;
          draft.document.status = "링코 AI 생성 완료";
          draft.document.version = "v1.0";
          draft.document.sections.overview = `요청 내용('${promptText || '기본 사양'}')을 바탕으로 링코 AI가 생성한 맞춤형 초안입니다.`;
        });
      }
      location.href = "document-draft.html";
    }
  };

  window.LingoSubmitPrompt = function() {
    const promptInput = document.getElementById("workPrompt");
    const val = promptInput ? promptInput.value.trim() : "";
    if (!val) {
      if (promptInput) promptInput.focus();
      return;
    }
    window.LingoClickRecommendation("doc", val);
  };

  const initialState = {
    setupComplete: false,
    project: {
      name: "",
      goal: "",
      sources: [],
      uploadFailed: false
    },
    user: {
      name: "",
      access: "",
      role: "",
      roles: [],
      responsibility: ""
    },
    document: {
      title: "",
      version: "v1.0",
      status: "",
      confirmedNotes: [],
      sections: {
        overview: "",
        flow: "",
        requirements: [],
        exceptions: [],
        done: ""
      }
    },
    prdVersions: [],
    reviews: [],
    handoff: {
      status: "",
      recipient: "",
      artifacts: [],
      message: "",
      additionalWork: 0,
      effort: "-",
      scheduleImpact: "-"
    },
    tasks: [],
    notifications: []
  };

  function load() {
    try {
      localStorage.removeItem("lingo.prototype.state.v1");
      localStorage.removeItem("lingo.state.v2");
      localStorage.removeItem("lingo.state.v3");
      localStorage.removeItem("lingo.state.v4");
      return { ...structuredClone(initialState), ...(JSON.parse(localStorage.getItem(KEY)) || {}) };
    } catch (error) {
      return structuredClone(initialState);
    }
  }

  function save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  window.LingoStore = {
    key: KEY,
    getInitial: () => structuredClone(initialState),
    get: load,
    set: save,
    update(mutator) {
      const state = load();
      mutator(state);
      save(state);

      // Authenticated users only: keep the browser cache responsive, then sync the full workspace.
      if (window.LingoSupabase) {
        window.LingoSupabase.autoSaveDebounced("storeSync", () => {
          const syncState = load();
          window.LingoSupabase.syncState(syncState).catch((error) => {
            window.dispatchEvent(new CustomEvent("rinco:workspace-sync-failed", {
              detail: {
                projectId: syncState.project?.id || "",
                documentType: syncState.document?.docType === "PRD" ? "prd" : "feature_spec",
                errorCode: error?.code || "unknown",
                status: error?.status || null
              }
            }));
            console.warn("[Supabase sync] 저장에 실패했습니다.", error);
          });
        }, 1000);
      }

      return state;
    },
    reset() {
      localStorage.removeItem(KEY);
      return load();
    }
  };

  /**
   * 유저 플로우 3단계(문서작성 ➔ 직무검토 ➔ 업무전달) ↔ 작업 현황 자동 동기화 헬퍼
   */
  window.LingoTaskSync = {
    async handleFlowEvent(eventType, payload = {}) {
      const store = window.LingoStore;
      const s = store.get();
      const projectId = payload.projectId || s.project?.id || "";
      const projName = s.project?.name || "링코 서비스 고도화";
      const docTitle = payload.documentTitle || s.document?.title || "PRD";
      const documentId = payload.documentId || s.document?.id || "";
      const documentIds = [...new Set([documentId, ...(payload.documentIds || [])].filter(Boolean))];
      let result = null;

      switch (eventType) {
        // 1. AI 문서 초안 작성 시작 / 완료 시
        case "DOC_DRAFT_CREATED":
        case "DOC_DRAFT_COMPLETED": {
          await this.upsertTask({
            id: `task-doc-${documentId}`,
            projectId,
            documentId,
            title: `${docTitle} 초안 검토 및 보완`,
            status: eventType === "DOC_DRAFT_COMPLETED" ? "검토 필요" : "진행 중",
            isCompleted: false,
            originType: "prd_derivation",
            source: { id: documentId, name: projName, type: "document", themeColor: "green" },
            assignee: { id: "u1", name: s.user?.name || "김기획", initial: (s.user?.name || "김")[0], avatarColor: "#10B981", role: s.user?.role || "기획자" },
            dueDate: payload.dueDate || "9월 20일",
            priority: "보통"
          });
          break;
        }

        // 2. 직무별 검토 피드백 생성 시
        case "REVIEW_FEEDBACK_ADDED": {
          const role = payload.role || "디자이너";
          const initialMap = { "기획자": "김", "디자이너": "이", "개발자": "박", "QA": "최" };
          const colorMap = { "기획자": "#10B981", "디자이너": "#8B5CF6", "개발자": "#3B82F6", "QA": "#F59E0B" };

          await this.upsertTask({
            id: `task-review-${role}-${Date.now()}`,
            projectId,
            documentId,
            title: payload.taskTitle || `${docTitle} ${role} 관점 피드백 확인`,
            status: "검토 필요",
            isCompleted: false,
            originType: "review_action",
            source: { id: documentId, name: projName, type: "document", themeColor: "purple" },
            assignee: {
              id: `u-${role}`,
              name: `${role} 담당자`,
              initial: initialMap[role] || "이",
              avatarColor: colorMap[role] || "#8B5CF6",
              role: role
            },
            dueDate: payload.dueDate || "9월 22일",
            priority: "높음"
          });
          break;
        }

        // 3. 직무 피드백 반영 / 확인 완료 시
        case "REVIEW_FEEDBACK_APPLIED": {
          await this.updateTaskStatusByDocument(documentId, "검토 필요", "완료");
          break;
        }

        // 4. 업무 전달(Slack) 완료 시
        case "HANDOFF_SENT": {
          // 기존 검토 태스크 일괄 완료 처리
          for (const targetId of documentIds) {
            await this.updateTaskStatusByDocument(targetId, "진행 중", "완료");
            await this.updateTaskStatusByDocument(targetId, "검토 필요", "완료");
          }

          // 수신팀을 위한 신규 실행 태스크 등록
          result = await this.upsertTask({
            id: `task-handoff-${Date.now()}`,
            projectId,
            documentId,
            title: payload.taskTitle || `${docTitle} 개발 착수 및 구현`,
            background: payload.artifacts?.length
              ? `전달 문서: ${payload.artifacts.map((artifact) => artifact.title).join(", ")}`
              : "PRD·기능정의서·화면설계서 전달 기반 실행 업무",
            status: "진행 중",
            isCompleted: false,
            originType: "prd_derivation",
            source: { id: documentId, name: projName, type: "project", themeColor: "blue" },
            artifactDocumentIds: documentIds,
            bypassActiveLimit: true,
            assignee: { id: "u-dev", name: "개발팀", initial: "박", avatarColor: "#3B82F6", role: "개발자" },
            dueDate: payload.dueDate || "9월 25일",
            priority: "긴급"
          });
          break;
        }
      }

      if (typeof window.renderProjectHome === "function") {
        window.renderProjectHome();
      }
      return result;
    },

    async upsertTask(taskData) {
      const store = window.LingoStore;
      const before = store.get();
      const projectId = taskData.projectId || before.project?.id || "";
      const normalizedTitle = String(taskData.title || taskData.name || "").trim();
      const titleKey = normalizedTitle.toLocaleLowerCase("ko-KR").replace(/\s+/g, " ");
      const duplicate = (before.tasks || []).find((item) => {
        const existingTitle = String(item.title || item.name || "").trim().toLocaleLowerCase("ko-KR").replace(/\s+/g, " ");
        return item.projectId === projectId && (item.id === taskData.id || (titleKey && existingTitle === titleKey));
      });
      if (duplicate) return { created: false, duplicate: true, task: duplicate, persisted: true };

      const isCompleted = Boolean(taskData.isCompleted) || taskData.status === "완료";
      const activeCount = (before.tasks || []).filter((item) =>
        item.projectId === projectId && item.status !== "완료" && !item.isCompleted
      ).length;
      if (!isCompleted && activeCount >= 5 && !taskData.bypassActiveLimit) {
        const error = new Error("진행 중인 업무가 5개입니다. 업무 대시보드에서 기존 업무를 완료하거나 상태를 정리한 후 다시 시도해주세요.");
        error.code = "TASK_ACTIVE_LIMIT";
        throw error;
      }

      const assigneeName = taskData.assigneeName ?? taskData.assignee?.name ?? before.user?.name ?? "담당자";
      const assigneeRole = taskData.assigneeRole ?? taskData.assignee?.role ?? before.user?.role ?? "";
      const normalizedTask = {
        ...taskData,
        id: taskData.id || crypto.randomUUID(),
        projectId,
        title: normalizedTitle,
        name: normalizedTitle,
        background: taskData.background || taskData.description || "",
        assigneeName: taskData.assigneeName ?? assigneeName,
        assigneeRole: taskData.assigneeRole ?? assigneeRole,
        owner: taskData.owner || [assigneeName, assigneeRole].filter(Boolean).join(" · "),
        updated: taskData.updated || "방금 전",
        status: taskData.status || "진행 중",
        isCompleted,
        originType: taskData.originType || "manual",
        sortOrder: Number(taskData.sortOrder ?? (before.tasks || []).length)
      };
      delete normalizedTask.bypassActiveLimit;

      const next = structuredClone(before);
      if (!next.tasks) next.tasks = [];
      next.tasks.unshift(normalizedTask);
      if (window.LingoSupabase?.getUser?.()) {
        await window.LingoSupabase.saveTask(normalizedTask, next);
      }
      const latest = store.get();
      if (latest.project?.id === before.project?.id) {
        store.update(draft => { draft.tasks = [normalizedTask, ...(draft.tasks || [])]; });
      }
      window.dispatchEvent(new CustomEvent("rinco:tasks-changed"));
      return { created: true, duplicate: false, task: normalizedTask, persisted: Boolean(window.LingoSupabase?.getUser?.()) };
    },

    async updateTaskStatus(taskId, status) {
      const store = window.LingoStore;
      const current = store.get();
      const task = (current.tasks || []).find((item) => item.id === taskId);
      if (!task) throw new Error("업무를 찾을 수 없습니다.");
      const updatedTask = { ...task, status, isCompleted: status === "완료", updated: "방금 전" };
      const next = structuredClone(current);
      next.tasks = (next.tasks || []).map((item) => item.id === taskId ? updatedTask : item);
      if (window.LingoSupabase?.getUser?.()) await window.LingoSupabase.saveTask(updatedTask, next);
      store.update((draft) => {
        draft.tasks = (draft.tasks || []).map((item) => item.id === taskId ? updatedTask : item);
      });
      window.dispatchEvent(new CustomEvent("rinco:tasks-changed"));
      return updatedTask;
    },

    async updateTaskStatusByDocument(documentId, fromStatus, toStatus) {
      const store = window.LingoStore;
      const current = store.get();
      const affected = (current.tasks || []).filter((task) =>
        (task.documentId === documentId || task.source?.id === documentId) && (!fromStatus || task.status === fromStatus)
      );
      const updated = affected.map((task) => ({
        ...task,
        status: toStatus,
        isCompleted: toStatus === "완료",
        updated: "방금 전"
      }));
      if (window.LingoSupabase?.getUser?.()) {
        await Promise.all(updated.map((task) => window.LingoSupabase.saveTask(task, current)));
      }
      const updates = new Map(updated.map((task) => [task.id, task]));
      store.update((draft) => {
        draft.tasks = (draft.tasks || []).map((task) => updates.get(task.id) || task);
      });
      return updated;
    }
  };
})();
