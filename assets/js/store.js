(function () {
  const KEY = "lingo.state.v3";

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
      return state;
    },
    reset() {
      localStorage.removeItem(KEY);
      return load();
    }
  };
})();
