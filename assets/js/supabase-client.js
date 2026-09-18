(function () {
  const AUTH_KEY = "lingo.supabase.session";
  const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
  const newId = () => crypto.randomUUID();
  const env = window.ENV || {};
  const baseUrl = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey = env.SUPABASE_ANON_KEY || "";
  const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;
  const UT_SESSION_KEY = "rinco.ut.session-id";
  const UT_EVENT_NAMES = new Set([
    "prd_intake_opened",
    "prd_intake_submitted",
    "document_generation_started",
    "document_generation_completed",
    "document_generation_failed",
    "review_session_started",
    "review_session_ended",
    "recommendation_shown"
  ]);
  const UT_METADATA_KEYS = new Set([
    "duration_ms",
    "answered_count",
    "document_type",
    "failure_stage",
    "error_type",
    "http_status",
    "review_session_id",
    "recommendation_count",
    "recommendation_batch_id"
  ]);
  const UT_FAILURE_STAGES = new Set(["request", "ai_response", "parse", "validation", "save", "unknown"]);
  let session = null;
  let user = null;
  let refreshPromise = null;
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

  function persistSession(nextSession) {
    session = nextSession;
    localStorage.setItem(AUTH_KEY, JSON.stringify(nextSession));
  }

  function clearSession() {
    localStorage.removeItem(AUTH_KEY);
    session = null;
    user = null;
    window.LingoAuthUi?.refresh?.();
  }

  function readStoredSession() {
    try {
      return JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    } catch (_) {
      localStorage.removeItem(AUTH_KEY);
      return null;
    }
  }

  function getUtSessionId() {
    try {
      const existing = sessionStorage.getItem(UT_SESSION_KEY);
      if (isUuid(existing)) return existing;
      const sessionId = newId();
      sessionStorage.setItem(UT_SESSION_KEY, sessionId);
      return sessionId;
    } catch (error) {
      return newId();
    }
  }

  function safeUtMetadata(metadata = {}) {
    return Object.fromEntries(Object.entries(metadata).filter(([key, value]) => {
      if (!UT_METADATA_KEYS.has(key)) return false;
      return typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null;
    }).map(([key, value]) => [
      key,
      key === "failure_stage" && !UT_FAILURE_STAGES.has(value) ? "unknown" : value
    ]));
  }

  async function trackUtEvent({ eventName, projectId, documentId = null, attemptId = null, metadata = {} }) {
    if (!UT_EVENT_NAMES.has(eventName) || !user || !isUuid(projectId)) return false;
    try {
      await request("/rest/v1/ut_events", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          event_name: eventName,
          session_id: getUtSessionId(),
          user_id: user.id,
          project_id: projectId,
          document_id: isUuid(documentId) ? documentId : null,
          attempt_id: isUuid(attemptId) ? attemptId : null,
          metadata: safeUtMetadata(metadata)
        })
      });
      return true;
    } catch (error) {
      console.warn("[UT event] 저장에 실패했습니다.", { eventName, status: error.status || 0 });
      return false;
    }
  }

  function needsTokenRefresh() {
    return Boolean(session?.access_token) && (!session.expires_at || Date.now() >= Number(session.expires_at) - TOKEN_REFRESH_BUFFER_MS);
  }

  async function refreshAccessToken() {
    if (!configured() || !session?.refresh_token) {
      const error = new Error("로그인 세션이 만료되었습니다.");
      error.code = "session_expired";
      throw error;
    }
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
      const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.access_token) {
        const error = new Error("로그인 세션을 갱신하지 못했습니다.");
        error.code = "session_expired";
        error.status = response.status;
        throw error;
      }

      persistSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: Date.now() + Number(data.expires_in || 3600) * 1000
      });
      return session.access_token;
    })();

    try {
      return await refreshPromise;
    } catch (error) {
      clearSession();
      throw error;
    } finally {
      refreshPromise = null;
    }
  }

  async function getAccessToken() {
    if (!session?.access_token) return "";
    return needsTokenRefresh() ? refreshAccessToken() : session.access_token;
  }

  async function request(path, options = {}) {
    await getAccessToken();
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { ...authHeaders(), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(data?.message || data?.error_description || `Supabase HTTP ${response.status}`);
      error.status = response.status;
      error.code = data?.code || data?.error || "supabase_request_failed";
      throw error;
    }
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
    persistSession(nextSession);
    history.replaceState({}, document.title, `${location.pathname}${location.search.replace(/[?&]auth_callback=1/, "") || ""}#/home`);
    return nextSession;
  }

  async function initAuth() {
    if (!configured()) return null;
    session = readCallbackSession() || readStoredSession();
    if (!session?.access_token) return null;
    try {
      await getAccessToken();
      user = await request("/auth/v1/user");
      return user;
    } catch (error) {
      clearSession();
      return null;
    }
  }

  function signInWithGoogle() {
    if (!configured()) throw new Error("Supabase 환경 설정이 필요합니다.");
    const redirectTo = `${location.origin}${location.pathname}?auth_callback=1`;
    location.assign(`${baseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`);
  }

  async function signInWithPassword(email, password) {
    if (!configured()) throw new Error("Supabase 환경 설정이 필요합니다.");
    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.access_token) {
      throw new Error(data?.error_description || data?.msg || "이메일 또는 비밀번호를 확인해주세요.");
    }
    persistSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token || "",
      expires_at: Date.now() + Number(data.expires_in || 3600) * 1000
    });
    user = await request("/auth/v1/user");
    window.LingoAuthUi?.refresh?.();
    return user;
  }

  async function signUpWithPassword(email, password) {
    if (!configured()) throw new Error("Supabase 환경 설정이 필요합니다.");
    const response = await fetch(`${baseUrl}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error_description || data?.msg || "회원가입에 실패했습니다.");
    }
    if (data?.access_token) {
      persistSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token || "",
        expires_at: Date.now() + Number(data.expires_in || 3600) * 1000
      });
      user = data.user || await request("/auth/v1/user");
      window.LingoAuthUi?.refresh?.();
      return { user, requiresEmailConfirmation: false };
    }
    return { user: data?.user || null, requiresEmailConfirmation: true };
  }

  async function signOut() {
    if (session?.access_token) {
      await request("/auth/v1/logout", { method: "POST" }).catch(() => null);
    }
    clearSession();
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

  async function getAiUsage() {
    if (!user) return null;
    const rows = await select("ai_usage", "select=used_tokens,is_unlimited&limit=1");
    const usage = Array.isArray(rows) ? rows[0] : null;
    return {
      usedTokens: Number.isFinite(Number(usage?.used_tokens)) ? Number(usage.used_tokens) : 0,
      isUnlimited: Boolean(usage?.is_unlimited)
    };
  }

  function dbId(item) {
    if (!isUuid(item.dbId)) item.dbId = newId();
    return item.dbId;
  }

  async function saveScreenSpec(state) {
    if (!user || !isUuid(state?.project?.id) || !state?.screenSpec) return false;
    if (!isUuid(state.screenSpec.documentId)) state.screenSpec.documentId = newId();
    const proposal = state.screenSpec.proposal || {};
    const screens = Array.isArray(proposal.screens) ? proposal.screens.filter((screen) => screen.included) : [];
    const selected = screens.find((screen) => screen.id === state.screenSpec.selectedScreenId) || screens[0];
    const generated = selected ? state.screenSpec.generatedScreens?.[selected.id] : null;
    const version = generated?.screenInfo?.version || state.screenSpec.version || "v1.0";
    const title = `${state.project.name || "링코 프로젝트"} 화면설계서`;
    await upsert("projects", {
      id: state.project.id,
      owner_id: user.id,
      name: state.project.name,
      goal: state.project.goal || "",
      status: "active",
      screen_spec: state.screenSpec
    });
    await upsert("documents", {
      id: state.screenSpec.documentId,
      project_id: state.project.id,
      created_by: user.id,
      title,
      document_type: "화면설계서",
      version,
      status: "draft",
      overview: `${screens.length}개 화면 설계`,
      user_flow: "",
      done_criteria: "",
      content: { screenSpec: state.screenSpec }
    });
    return true;
  }

  async function saveTask(task, state) {
    if (!user) return false;
    let projectId = task.projectId || state?.project?.id || "";
    if (!isUuid(projectId)) {
      if (!state?.project?.name) throw new Error("업무를 저장할 프로젝트가 없습니다.");
      await syncState(state);
      projectId = state.project.id;
      task.projectId = projectId;
    }
    if (!isUuid(task.dbId) && isUuid(task.id)) task.dbId = task.id;
    const taskId = dbId(task);
    const assigneeName = String(task.assigneeName ?? task.assignee?.name ?? "").trim();
    await upsert("tasks", {
      id: taskId,
      project_id: projectId,
      document_id: isUuid(task.documentId) ? task.documentId : (isUuid(state?.document?.id) ? state.document.id : null),
      assignee_id: isUuid(task.assignee?.id) ? task.assignee.id : null,
      assignee_name: assigneeName && assigneeName !== "미지정" ? assigneeName : null,
      assignee_role: task.assigneeRole || task.assignee?.role || null,
      title: task.title || task.name,
      background: task.background || "",
      status: task.status || "진행 중",
      due_date: /^\d{4}-\d{2}-\d{2}$/.test(task.dueDateIso || task.dueDate || "") ? (task.dueDateIso || task.dueDate) : null,
      priority: task.priority || "보통",
      origin_type: task.originType || "manual",
      is_completed: Boolean(task.isCompleted),
      sort_order: Number(task.sortOrder || 0)
    });
    return true;
  }

  function taskFromRow(item) {
    const profile = item.assignee || {};
    return {
      id: item.id, dbId: item.id, projectId: item.project_id, documentId: item.document_id,
      title: item.title, name: item.title, background: item.background || "",
      status: item.status, isCompleted: Boolean(item.is_completed),
      owner: [item.assignee_name || profile.name, item.assignee_role || profile.primary_role].filter(Boolean).join(" · ") || "미지정",
      assigneeName: item.assignee_name || profile.name || "",
      assigneeRole: item.assignee_role || profile.primary_role || "",
      assignee: { id: item.assignee_id, name: item.assignee_name || profile.name || "", role: item.assignee_role || profile.primary_role || "", initial: (item.assignee_name || profile.name || "?").slice(0, 1) },
      updatedAt: item.updated_at, updated: item.updated_at ? new Date(item.updated_at).toLocaleString("ko-KR") : "—",
      priority: item.priority || "보통", originType: item.origin_type || "manual",
      sortOrder: item.sort_order || 0, dueDate: item.due_date || "", completionReview: item.completion_review || null
    };
  }

  async function listTasks(projectId) {
    if (!user || !isUuid(projectId)) throw new Error("로그인 후 저장된 프로젝트의 업무를 조회할 수 있습니다.");
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const page = await select("tasks", `select=*,assignee:profiles!tasks_assignee_id_fkey(name,primary_role)&project_id=eq.${projectId}&order=updated_at.desc,id.asc&limit=500&offset=${offset}`);
      rows.push(...page);
      if (page.length < 500) break;
    }
    return rows.map(taskFromRow);
  }

  async function completeTask(taskId, projectId, review) {
    if (!user || !isUuid(taskId) || !isUuid(projectId)) throw new Error("로그인 및 저장된 업무 정보를 확인해주세요.");
    const rows = await request(`/rest/v1/tasks?id=eq.${taskId}&project_id=eq.${projectId}&status=neq.완료&select=*,assignee:profiles!tasks_assignee_id_fkey(name,primary_role)`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "완료", is_completed: true, completion_review: {
        issues: review.issues, memo: review.memo, completed_by: user.id, completed_at: new Date().toISOString()
      } })
    });
    if (!rows?.length) throw new Error("업무가 이미 완료되었거나 수정 권한이 없습니다. 목록을 다시 확인해주세요.");
    return taskFromRow(rows[0]);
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
    await Promise.all((state.project.sources || []).map((source) => upsert("project_sources", {
      id: dbId(source), project_id: state.project.id, uploaded_by: user.id,
      file_name: source.name, file_type: source.type || null, file_size: Number(source.size || 0),
      extracted_text: source.extracted_text || null
    })));
    const document = state.document;
    const documents = [...(state.prdVersions || []), state.prdDocument, state.funcSpecDocument, document]
      .filter(Boolean)
      .reduce((items, item) => {
        const type = ["기능명세서", "기능정의서", "feature_spec"].includes(item.docType) ? "기능정의서" : "PRD";
        item.docType = type;
        const itemKey = type === "PRD" ? `${type}:${item.id || item.version || "v1.0"}` : type;
        const index = items.findIndex((candidate) => {
          const candidateType = candidate.docType || "PRD";
          const candidateKey = candidateType === "PRD" ? `${candidateType}:${candidate.id || candidate.version || "v1.0"}` : candidateType;
          return candidateKey === itemKey;
        });
        if (index === -1) items.push(item); else items[index] = item;
        return items;
      }, []);
    await Promise.all(documents.map((item) => {
      if (!isUuid(item.id)) item.id = newId();
      const databaseStatus = item.status === "완결" || item.finalizedAt
        ? "approved"
        : (String(item.status || "").includes("검토") ? "reviewing" : "draft");
      return upsert("documents", {
        id: item.id, project_id: state.project.id, created_by: user.id, title: item.title || `${state.project.name} ${item.docType || "PRD"}`,
        document_type: item.docType || "PRD", version: item.version || "v1.0", status: databaseStatus,
        overview: item.sections?.overview || "", user_flow: item.sections?.flow || "", done_criteria: item.sections?.done || "",
        content: {
          markdownContent: item.markdownContent || "",
          renderedHtml: item.renderedHtml || null,
          sections: item.sections || {},
          confirmedNotes: item.confirmedNotes || [],
          prdInterview: item.prdInterview || null,
          uiStatus: item.status || "초안",
          finalizedAt: item.finalizedAt || null,
          finalizedByUser: Boolean(item.finalizedByUser)
        }
      });
    }));
    window.dispatchEvent(new CustomEvent("rinco:workspace-synced", {
      detail: {
        projectId: state.project.id,
        documentId: state.document.id,
        documentType: state.document.docType === "PRD" ? "prd" : "feature_spec"
      }
    }));
    await Promise.all((document.sections?.requirements || []).map((item, index) => upsert("document_requirements", {
      document_id: document.id, requirement_code: item.id, title: item.title, body: item.body || "", is_confirmed: Boolean(item.confirmed), sort_order: index
    }, "document_id,requirement_code")));
    await Promise.all((state.tasks || []).filter(item => !item.projectId || item.projectId === state.project.id).map(item => saveTask(item, state)));
    await Promise.all((state.reviews || []).map((item) => upsert("review_items", {
      id: dbId(item), document_id: document.id, reviewer_role: item.role, target_code: item.target || "", title: item.title,
      reason: item.reason || "", impact: item.impact || "", evidence: item.evidence || "", suggestion: item.suggestion || "", status: item.applied ? "applied" : "open"
    })));
    if (state.handoff?.status) {
      if (!isUuid(state.handoff.id)) state.handoff.id = newId();
      const primaryDocumentId = isUuid(state.handoff.documentId) ? state.handoff.documentId : document.id;
      await upsert("handoffs", { id: state.handoff.id, project_id: state.project.id, document_id: primaryDocumentId, sender_id: user.id, recipient_text: state.handoff.recipient || "", message: state.handoff.message || "", status: state.handoff.status === "전달 완료" ? "sent" : "draft", additional_work_count: state.handoff.additionalWork || 0, estimated_effort: state.handoff.effort || "", schedule_impact: state.handoff.scheduleImpact || "", sent_at: state.handoff.status === "전달 완료" ? (state.handoff.sentAt || new Date().toISOString()) : null });
      await Promise.all((state.handoff.artifacts || []).map((artifact) => upsert("handoff_artifacts", {
        id: dbId(artifact),
        handoff_id: state.handoff.id,
        artifact_type: artifact.type || artifact.docType || "document",
        artifact_title: artifact.title || "전달 문서",
        document_id: isUuid(artifact.documentId) ? artifact.documentId : null,
        source_id: isUuid(artifact.sourceId) ? artifact.sourceId : null
      })));
    }
    window.LingoStore?.set(state);
  }

  async function listProjects() {
    if (!user) return [];
    return select("projects", `select=id,name,goal,status,updated_at&status=eq.active&order=updated_at.desc`);
  }

  async function reconcileLocalWorkspace() {
    if (!user) return false;
    const localState = window.LingoStore?.get?.();
    if (!localState?.setupComplete || !localState.project?.name) return false;
    const projects = await listProjects();
    const existing = projects.find((project) => project.id === localState.project.id);
    if (existing) return loadWorkspace(existing.id);
    await syncState(localState);
    return true;
  }

  async function ensureCurrentProjectAccess(state) {
    if (!user) {
      const error = new Error("로그인이 필요합니다.");
      error.status = 401;
      error.code = "not_authenticated";
      throw error;
    }
    if (!state?.project?.name || !isUuid(state.project.id)) {
      const error = new Error("현재 프로젝트 정보가 올바르지 않습니다.");
      error.status = 400;
      error.code = "invalid_project";
      throw error;
    }
    const projects = await select("projects", `select=id&id=eq.${state.project.id}&status=eq.active&limit=1`);
    if (projects[0]) return true;
    await syncState(state);
    const persisted = await select("projects", `select=id&id=eq.${state.project.id}&status=eq.active&limit=1`);
    if (persisted[0]) return true;
    const error = new Error("현재 프로젝트에 접근할 수 없습니다.");
    error.status = 403;
    error.code = "project_access_denied";
    throw error;
  }

  async function loadWorkspace(projectId) {
    if (!user) return false;
    if (!isUuid(projectId)) return false;
    const projects = await select("projects", `select=*&id=eq.${projectId}&status=eq.active&limit=1`);
    const project = projects[0];
    if (!project) return false;
    const [profileRows, documents, tasks, handoffs, sourceRows] = await Promise.all([
      select("profiles", `select=*&id=eq.${user.id}`),
      select("documents", `select=*&project_id=eq.${project.id}&order=updated_at.desc`),
      listTasks(project.id),
      select("handoffs", `select=*&project_id=eq.${project.id}&order=updated_at.desc&limit=1`),
      select("project_sources", `select=*&project_id=eq.${project.id}&order=created_at.asc`)
    ]);
    const prdDocuments = documents.filter((item) => item.document_type === "PRD");
    const versionRank = (value) => {
      const match = String(value || "").match(/^v?(\d+)\.(\d+)$/i);
      return match ? Number(match[1]) * 1000000 + Number(match[2]) : 0;
    };
    const document = [...prdDocuments].sort((a, b) => versionRank(b.version) - versionRank(a.version))[0] || documents[0];
    const requirements = document
      ? await select("document_requirements", `select=*&document_id=eq.${document.id}&order=sort_order.asc`)
      : [];
    const reviewRowsByDocument = await Promise.all(documents.map(async (item) => ({
      documentId: item.id,
      rows: await select("review_items", `select=*&document_id=eq.${item.id}&order=created_at.asc`)
    })));
    const mapReviews = (rows, item) => (rows || []).map((review) => ({
      dbId: review.id,
      id: review.id,
      documentId: item?.id || null,
      documentType: item?.document_type || null,
      version: item?.version || null,
      role: review.reviewer_role,
      target: review.target_code,
      title: review.title,
      reason: review.reason,
      impact: review.impact,
      evidence: review.evidence,
      suggestion: review.suggestion,
      applied: review.status === "applied"
    }));
    const reviewsByDocument = new Map(reviewRowsByDocument.map(({ documentId, rows }) => {
      const item = documents.find((candidate) => candidate.id === documentId);
      return [documentId, mapReviews(rows, item)];
    }));
    const reviews = reviewsByDocument.get(document?.id) || [];
    const profile = profileRows[0] || {};
    const handoff = handoffs[0];
    const handoffArtifacts = handoff
      ? await select("handoff_artifacts", `select=*&handoff_id=eq.${handoff.id}&order=created_at.asc`)
      : [];
    window.LingoStore?.update((draft) => {
      draft.setupComplete = true;
      const primaryRole = profile.primary_role || draft.user.role || "기획자";
      const cachedRoles = Array.isArray(draft.user.roles) ? draft.user.roles.filter(Boolean) : [];
      draft.user = { name: profile.name || user.user_metadata?.full_name || user.email || "사용자", access: profile.access_level || "팀원", role: primaryRole, roles: cachedRoles.length ? cachedRoles : [primaryRole], responsibility: profile.responsibility || "" };
      draft.project = {
        ...draft.project, id: project.id, name: project.name, goal: project.goal,
        sources: sourceRows.map((item) => ({ dbId: item.id, id: item.id, name: item.file_name, type: item.file_type || "", size: item.file_size || 0, extracted_text: item.extracted_text || "" }))
      };
      if (project.screen_spec && typeof project.screen_spec === "object" && !Array.isArray(project.screen_spec)) {
        draft.screenSpec = structuredClone(project.screen_spec);
      }
      if (document) {
        const content = document.content && typeof document.content === "object" ? document.content : {};
        draft.document = {
          ...draft.document, id: document.id, title: document.title, docType: document.document_type || "PRD", version: document.version, status: content.uiStatus || (document.status === "approved" ? "완결" : "초안"),
          markdownContent: content.markdownContent || "", renderedHtml: content.renderedHtml || null,
          sections: content.sections || { overview: document.overview || "", flow: document.user_flow || "", done: document.done_criteria || "", exceptions: [], requirements: requirements.map((item) => ({ dbId: item.id, id: item.requirement_code, title: item.title, body: item.body || "", confirmed: item.is_confirmed })) },
          reviews,
          confirmedNotes: content.confirmedNotes || [],
          prdInterview: content.prdInterview || null,
          finalizedAt: content.finalizedAt || null,
          finalizedByUser: Boolean(content.finalizedByUser)
        };
      }
      draft.prdVersions = prdDocuments
        .filter((item) => item.id !== document?.id)
        .map((item) => {
          const content = item.content && typeof item.content === "object" ? item.content : {};
          return {
            id: item.id,
            title: item.title,
            docType: "PRD",
            version: item.version || "v1.0",
            status: content.uiStatus || (item.status === "approved" ? "완결" : "초안"),
            markdownContent: content.markdownContent || "",
            renderedHtml: content.renderedHtml || null,
            sections: content.sections || { overview: item.overview || "", flow: item.user_flow || "", done: item.done_criteria || "", exceptions: [], requirements: [] },
            reviews: reviewsByDocument.get(item.id) || [],
            confirmedNotes: content.confirmedNotes || [],
            prdInterview: content.prdInterview || null,
            finalizedAt: content.finalizedAt || null,
            finalizedByUser: Boolean(content.finalizedByUser)
          };
        });
      const featureDocument = documents.find((item) => ["기능명세서", "기능정의서", "feature_spec"].includes(item.document_type));
      if (document?.document_type === "PRD") draft.prdDocument = structuredClone(draft.document);
      if (featureDocument) {
        const content = featureDocument.content && typeof featureDocument.content === "object" ? featureDocument.content : {};
        draft.funcSpecDocument = {
          id: featureDocument.id, title: featureDocument.title, docType: "기능정의서", version: featureDocument.version, status: content.uiStatus || (featureDocument.status === "approved" ? "완결" : "초안"),
          markdownContent: content.markdownContent || "", renderedHtml: content.renderedHtml || null,
          sections: content.sections || { overview: featureDocument.overview || "", flow: featureDocument.user_flow || "", done: featureDocument.done_criteria || "", exceptions: [], requirements: [] },
          reviews: reviewsByDocument.get(featureDocument.id) || [],
          confirmedNotes: content.confirmedNotes || [],
          finalizedAt: content.finalizedAt || null,
          finalizedByUser: Boolean(content.finalizedByUser)
        };
      }
      draft.tasks = tasks;
      draft.reviews = reviews;
      if (handoff) draft.handoff = {
        ...draft.handoff,
        id: handoff.id,
        documentId: handoff.document_id || null,
        status: handoff.status === "sent" ? "전달 완료" : "준비 중",
        recipient: handoff.recipient_text || "",
        message: handoff.message || "",
        additionalWork: handoff.additional_work_count || 0,
        effort: handoff.estimated_effort || "",
        scheduleImpact: handoff.schedule_impact || "",
        sentAt: handoff.sent_at || null,
        artifacts: handoffArtifacts.map((artifact) => ({
          dbId: artifact.id,
          id: artifact.id,
          type: artifact.artifact_type,
          title: artifact.artifact_title,
          documentId: artifact.document_id,
          sourceId: artifact.source_id
        }))
      };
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

  window.LingoSupabase = { configured, initAuth, signInWithGoogle, signInWithPassword, signUpWithPassword, signOut, getUser: () => user, getAccessToken, getAiUsage, syncState, reconcileLocalWorkspace, ensureCurrentProjectAccess, saveScreenSpec, saveTask, listTasks, completeTask, listProjects, loadWorkspace, autoSaveDebounced, trackUtEvent };
})();
