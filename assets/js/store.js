(function () {
  const KEY = "lingo.state.v5";

  // Global Fail-safe Click Handlers to guarantee 100% button responsiveness instantly
  window.selectChoiceOption = function(btn) {
    if (!btn) return;
    const parent = btn.closest("[data-choice-group]");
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
      responsibility: ""
    },
    document: {
      title: "",
      version: "v0.1",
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
          window.LingoSupabase.syncState(state).catch((error) => {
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
})();
