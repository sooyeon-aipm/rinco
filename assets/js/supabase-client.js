(function () {
  const AUTH_KEY = "lingo.supabase.session";
  const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
  const newId = () => crypto.randomUUID();
  const env = window.ENV || {};
  const baseUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = env.SUPABASE_ANON_KEY || "";
  let session = null;
  let user = null;
  const timers = {};

  function configured() {
    return Boolean(baseUrl && anonKey);
  }

  function authHeaders() {
    return {
      apikey: anonKey,
      Authorization: `Bearer ${session?.access_token || anonKey}`,
      "Content-Type": "application/json"
    };
  }

  async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { ...authHeaders(), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.message || data?.error_description || `Supabase HTTP ${response.status}`);
    return data;
  }

  function readCallbackSession() {
    if (!new URLSearchParams(location.search).has("auth_callback")) return null;
    const params = new URLSearchParams(location.hash.replace(/^#/, ""));
    const accessToken = params.get("access_token");
    if (!accessToken) return null;
    const nextSession = {
      access_token: accessToken,
      refresh_token: params.get("refresh_token") || "",
      expires_at: Date.now() + Number(params.get("expires_in") || 3600) * 1000
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(nextSession));
    history.replaceState({}, document.title, `${location.pathname}${location.search.replace(/[?&]auth_callback=1/, "") || ""}#/dashboard`);
    return nextSession;
  }

  async function initAuth() {
    if (!configured()) return null;
    session = readCallbackSession() || JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    if (!session?.access_token) return null;
    try {
      user = await request("/auth/v1/user");
      return user;
    } catch (error) {
      localStorage.removeItem(AUTH_KEY);
      session = null;
      user = null;
      return null;
    }
  }

  function signInWithGoogle() {
    if (!configured()) throw new Error("Supabase 환경 설정이 필요합니다.");
    const redirectTo = `${location.origin}${location.pathname}?auth_callback=1`;
    location.assign(`${baseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`);
  }

  async function signOut() {
    if (session?.access_token) {
      await request("/auth/v1/logout", { method: "POST" }).catch(() => null);
    }
    localStorage.removeItem(AUTH_KEY);
    session = null;
    user = null;
    location.hash = "#/home";
    location.reload();
  }

  async function upsert(table, payload, onConflict = "id") {
    return request(`/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(payload)
    });
  }

  async function select(table, query) {
    return request(`/rest/v1/${table}?${query}`, { headers: { Prefer: "return=representation" } });
  }

  function dbId(item) {
    if (!isUuid(item.dbId)) item.dbId = newId();
    return item.dbId;
  }

  async function syncState(state) {
    if (!user || !state?.project?.name) return;
    if (!isUuid(state.project.id)) state.project.id = newId();
    if (!isUuid(state.document.id)) state.document.id = newId();
    const profile = {
      id: user.id,
      email: user.email || null,
      name: state.user.name || user.user_metadata?.full_name || user.email || "사용자",
      access_level: state.user.access || "팀원",
      primary_role: state.user.role || "기획자",
      responsibility: state.user.responsibility || ""
    };
    await upsert("profiles", profile);
    await upsert("projects", { id: state.project.id, owner_id: user.id, name: state.project.name, goal: state.project.goal || "", status: "active" });
    await upsert("project_members", { project_id: state.project.id, user_id: user.id, access_level: state.user.access || "팀원", project_role: state.user.role || "기획자", responsibility: state.user.responsibility || "" }, "project_id,user_id");
    const document = state.document;
    await upsert("documents", {
      id: document.id, project_id: state.project.id, created_by: user.id, title: document.title || `${state.project.name} 기능정의서`,
      document_type: "기능정의서", version: document.version || "v1.0", status: "draft",
      overview: document.sections?.overview || "", user_flow: document.sections?.flow || "", done_criteria: document.sections?.done || ""
    });
    await Promise.all((document.sections?.requirements || []).map((item, index) => upsert("document_requirements", {
      id: dbId(item), document_id: document.id, requirement_code: item.id, title: item.title, body: item.body || "", is_confirmed: Boolean(item.confirmed), sort_order: index
    })));
    await Promise.all((state.tasks || []).map((item) => upsert("tasks", {
      id: dbId(item), project_id: state.project.id, document_id: document.id, assignee_id: user.id, title: item.name, background: item.background || "", status: item.status || "진행 중"
    })));
    await Promise.all((state.reviews || []).map((item) => upsert("review_items", {
      id: dbId(item), document_id: document.id, reviewer_role: item.role, target_code: item.target || "", title: item.title,
      reason: item.reason || "", impact: item.impact || "", evidence: item.evidence || "", suggestion: item.suggestion || "", status: item.applied ? "applied" : "open"
    })));
    if (state.handoff?.status) {
      if (!isUuid(state.handoff.id)) state.handoff.id = newId();
      await upsert("handoffs", { id: state.handoff.id, project_id: state.project.id, document_id: document.id, sender_id: user.id, recipient_text: state.handoff.recipient || "", message: state.handoff.message || "", status: state.handoff.status === "전달 완료" ? "sent" : "draft", additional_work_count: state.handoff.additionalWork || 0, estimated_effort: state.handoff.effort || "", schedule_impact: state.handoff.scheduleImpact || "" });
    }
    window.LingoStore?.set(state);
  }

  async function loadWorkspace() {
    if (!user) return false;
    const projects = await select("projects", `select=*&owner_id=eq.${user.id}&status=eq.active&order=updated_at.desc&limit=1`);
    const project = projects[0];
    if (!project) return false;
    const [profileRows, documents, tasks, handoffs] = await Promise.all([
      select("profiles", `select=*&id=eq.${user.id}`),
      select("documents", `select=*&project_id=eq.${project.id}&order=updated_at.desc&limit=1`),
      select("tasks", `select=*&project_id=eq.${project.id}&order=updated_at.desc`),
      select("handoffs", `select=*&project_id=eq.${project.id}&order=updated_at.desc&limit=1`)
    ]);
    const document = documents[0];
    const [requirements, reviews] = document ? await Promise.all([
      select("document_requirements", `select=*&document_id=eq.${document.id}&order=sort_order.asc`),
      select("review_items", `select=*&document_id=eq.${document.id}&order=created_at.asc`)
    ]) : [[], []];
    const profile = profileRows[0] || {};
    const handoff = handoffs[0];
    window.LingoStore?.update((draft) => {
      draft.setupComplete = true;
      draft.user = { name: profile.name || user.user_metadata?.full_name || user.email || "사용자", access: profile.access_level || "팀원", role: profile.primary_role || "기획자", responsibility: profile.responsibility || "" };
      draft.project = { ...draft.project, id: project.id, name: project.name, goal: project.goal, sources: draft.project.sources || [] };
      if (document) {
        draft.document = {
          ...draft.document, id: document.id, title: document.title, version: document.version, status: document.status,
          sections: { overview: document.overview || "", flow: document.user_flow || "", done: document.done_criteria || "", exceptions: draft.document.sections?.exceptions || [], requirements: requirements.map((item) => ({ dbId: item.id, id: item.requirement_code, title: item.title, body: item.body || "", confirmed: item.is_confirmed })) },
          confirmedNotes: draft.document.confirmedNotes || []
        };
      }
      draft.tasks = tasks.map((item) => ({ dbId: item.id, id: item.id, status: item.status, name: item.title, background: item.background || "", owner: draft.user.name, updated: "저장됨" }));
      draft.reviews = reviews.map((item) => ({ dbId: item.id, id: item.id, role: item.reviewer_role, target: item.target_code, title: item.title, reason: item.reason, impact: item.impact, evidence: item.evidence, suggestion: item.suggestion, applied: item.status === "applied" }));
      if (handoff) draft.handoff = { ...draft.handoff, id: handoff.id, status: handoff.status === "sent" ? "전달 완료" : "준비 중", recipient: handoff.recipient_text || "", message: handoff.message || "", additionalWork: handoff.additional_work_count || 0, effort: handoff.estimated_effort || "", scheduleImpact: handoff.schedule_impact || "" };
    });
    return true;
  }

  function autoSaveDebounced(key, callback, delay = 900) {
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => {
      callback();
      delete timers[key];
    }, delay);
  }

  window.LingoSupabase = { configured, initAuth, signInWithGoogle, signOut, getUser: () => user, getAccessToken: () => session?.access_token || "", syncState, loadWorkspace, autoSaveDebounced };
})();
