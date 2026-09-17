(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const state = () => window.LingoStore.get();
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const ISSUES = ["요구사항 변경", "의사결정 근거 부족", "담당자 확인 지연", "디자인/개발 해석 차이", "전달 보완 필요", "예상보다 공수 큼", "추가 논의 필요"];
  const ORIGINS = { manual: "직접 추가", ai_recommendation: "AI 추천", prd_derivation: "문서 기반", review_action: "관점별 검토" };
  let rows = [], projectId = "", loading = false, error = "", requestVersion = 0;
  let reviewPanel = null;

  async function refresh() {
    const id = state().project?.id || "";
    const version = ++requestVersion;
    projectId = id;
    rows = [];
    loading = true;
    error = "";
    render();
    try {
      const loaded = window.LingoSupabase?.getUser?.()
        ? await window.LingoSupabase.listTasks(id)
        : (state().tasks || []).filter((task) => task.projectId === id);
      if (version !== requestVersion || id !== state().project?.id) return;
      rows = loaded;
      const latest = state();
      latest.tasks = loaded;
      window.LingoStore.set(latest);
      window.renderProjectHome?.();
    } catch (cause) {
      if (version !== requestVersion) return;
      error = cause.message || "업무를 불러오지 못했습니다.";
    } finally {
      if (version === requestVersion) { loading = false; render(); }
    }
  }

  function action(task) {
    return `<button type="button" class="button ghost-btn task-action-button" data-task-review="${esc(task.id)}">${task.status === "완료" ? "완료 리뷰 보기" : "완료하기"}</button>`;
  }

  function statusSelect(task) {
    const statuses = ["진행 중", "검토 필요", "완료"];
    return `<select class="select task-status-select" data-task-status="${esc(task.id)}" aria-label="${esc(task.title)} 상태 변경">${statuses.map(status => `<option value="${status}" ${status === task.status ? "selected" : ""}>${status}</option>`).join("")}</select>`;
  }

  function statusClass(status) {
    return status === "진행 중" ? "doing" : (status === "검토 필요" ? "review" : "done");
  }

  function linkedDocuments(task) {
    const workspace = state();
    const ids = new Set([task.documentId, task.source?.id, ...(task.artifactDocumentIds || [])].filter(Boolean));
    if (workspace.handoff?.documentId && ids.has(workspace.handoff.documentId)) {
      (workspace.handoff.artifacts || []).forEach((artifact) => {
        if (artifact.documentId) ids.add(artifact.documentId);
      });
    }
    const documents = [workspace.document, workspace.prdDocument, ...(workspace.prdVersions || []), workspace.funcSpecDocument]
      .filter(Boolean);
    const results = [];
    ids.forEach((id) => {
      const document = documents.find((item) => item.id === id);
      if (document) {
        const type = document.docType === "PRD" ? "PRD" : "기능정의서";
        results.push({ id, type, label: `${type} ${document.version || ""}`.trim() });
        return;
      }
      if (workspace.screenSpec?.documentId === id) {
        results.push({ id, type: "화면설계서", label: `화면설계서 ${workspace.screenSpec.version || ""}`.trim() });
      }
    });
    return results.filter((item, index, array) => array.findIndex((candidate) => candidate.id === item.id) === index);
  }

  function openTaskDocument(documentId) {
    const workspace = state();
    if (workspace.screenSpec?.documentId === documentId) {
      window.navigate("screen-spec");
      return true;
    }
    const documents = [workspace.document, workspace.prdDocument, ...(workspace.prdVersions || []), workspace.funcSpecDocument]
      .filter(Boolean);
    const target = documents.find((item) => item.id === documentId);
    if (!target) {
      const status = $("#taskDatabaseStatus");
      if (status) status.textContent = "연결된 문서를 찾지 못했습니다. 프로젝트를 새로고침한 뒤 다시 시도해 주세요.";
      return false;
    }
    const next = state();
    next.document = structuredClone(target);
    next.reviews = structuredClone(target.reviews || []);
    window.LingoStore.set(next);
    window.navigate("document-draft");
    return true;
  }

  function documentLinks(task) {
    const documents = linkedDocuments(task);
    if (!documents.length) return '<span class="help">연결 문서 없음</span>';
    return `<div class="task-document-links">${documents.map((document) => `<button type="button" class="task-document-link" data-task-document="${esc(document.id)}">${esc(document.label)}</button>`).join("")}</div>`;
  }

  function render() {
    const list = $("#taskList"), board = $("#taskBoard");
    if (!list || !board) return;
    const current = projectId === state().project?.id
      ? (state().tasks || []).filter((task) => task.projectId === state().project?.id)
      : [];
    $("#summaryTotal").textContent = String(current.length);
    $("#summaryPending").textContent = String(current.filter(t => t.status !== "완료").length);
    $("#summaryDone").textContent = String(current.filter(t => t.status === "완료").length);
    const status = $("#taskDatabaseStatus");
    if (status) status.textContent = loading ? "업무를 불러오고 있어요..." : error || `${current.length}개의 저장된 업무`;
    const filter = $("#taskFilter")?.value || "전체";
    const scope = $("#taskScope")?.value || "전체";
    const userId = window.LingoSupabase?.getUser?.()?.id;
    let tasks = current.filter(t => (filter === "전체" || t.status === filter) &&
      (scope !== "내 업무" || t.assignee?.id === userId) && (scope !== "진행 중" || t.status === "진행 중"));
    if ($("#taskSort")?.value === "상태") tasks = [...tasks].sort((a, b) => a.status.localeCompare(b.status, "ko"));
    else tasks = [...tasks].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    const view = document.querySelector('#view-tasks button[data-view][aria-pressed="true"]')?.dataset.view || "list";
    const recentTaskId = state().handoff?.recentTaskId || "";
    list.classList.toggle("hidden", view !== "list");
    board.classList.toggle("hidden", view !== "board");
    list.innerHTML = `<table class="task-table"><thead><tr><th>업무명</th><th>연결 문서</th><th>생성 경로</th><th>담당자</th><th>상태</th><th>마감일</th></tr></thead><tbody>${tasks.map(t => {
      const primaryDocument = linkedDocuments(t)[0];
      const title = primaryDocument
        ? `<button type="button" class="task-title-link" data-task-document="${esc(primaryDocument.id)}">${esc(t.title)}</button>`
        : esc(t.title);
      return `<tr class="${t.id === recentTaskId ? "document-review-highlight" : ""}">
      <td>${title}${t.id === recentTaskId ? ' <span class="status-pill success">방금 전달됨</span>' : ""}</td><td>${documentLinks(t)}</td><td>${esc(ORIGINS[t.originType] || t.originType || "—")}</td>
      <td>${esc([t.assigneeName || t.assignee?.name, t.assigneeRole || t.assignee?.role].filter(Boolean).join(" · ") || "미지정")}</td>
      <td><span class="status-pill task-status-badge ${statusClass(t.status)}">${esc(t.status)}</span><br>${statusSelect(t)}<br>${action(t)}</td><td>${esc(t.dueDate || "—")}</td>
    </tr>`; }).join("") || '<tr><td colspan="6">표시할 업무가 없습니다.</td></tr>'}</tbody></table>`;
    board.innerHTML = `<div class="board">${["진행 중", "검토 필요", "완료"].map(status => `<section class="board-column"><h3>${status}</h3>${tasks.filter(t => t.status === status).map(t => {
      const primaryDocument = linkedDocuments(t)[0];
      return `<article class="task-card ${t.id === recentTaskId ? "document-review-highlight" : ""}"><h4>${primaryDocument ? `<button type="button" class="task-title-link" data-task-document="${esc(primaryDocument.id)}">${esc(t.title)}</button>` : esc(t.title)}${t.id === recentTaskId ? ' <span class="status-pill success">방금 전달됨</span>' : ""}</h4><p>${esc(t.owner)}</p>${documentLinks(t)}${action(t)}</article>`;
    }).join("")}</section>`).join("")}</div>`;
    [list, board].forEach(container => container.querySelectorAll("[data-task-document]").forEach(button => button.addEventListener("click", () => openTaskDocument(button.dataset.taskDocument))));
    [list, board].forEach(container => container.querySelectorAll("[data-task-review]").forEach(button => button.addEventListener("click", () => openReview(button.dataset.taskReview))));
    [list, board].forEach(container => container.querySelectorAll("[data-task-status]").forEach(select => select.addEventListener("change", async event => {
      const taskId = event.target.dataset.taskStatus;
      const previous = (state().tasks || []).find(task => task.id === taskId)?.status || "진행 중";
      if (event.target.value === "완료" && previous !== "완료") {
        event.target.value = previous;
        openReview(taskId);
        return;
      }
      try {
        await window.LingoTaskSync.updateTaskStatus(taskId, event.target.value);
      } catch (cause) {
        event.target.value = previous;
        alert(cause?.message || "업무 상태를 저장하지 못했습니다.");
      }
    })));
  }

  function showRecommendation(rec) {
    if (!rec) return;
    const modal = document.createElement("dialog");
    modal.className = "modal task-detail-modal";
    modal.setAttribute("aria-labelledby", "taskDetailTitle");
    modal.innerHTML = `<header class="modal-header"><h2 id="taskDetailTitle">${esc(rec.title)}</h2><button type="button" class="button ghost-btn" data-close aria-label="상세 닫기">닫기</button></header>
      <div class="modal-body"><p>${esc(rec.role)} · ${esc({ high: "높음", medium: "보통", low: "낮음" }[rec.priority] || "보통")}</p>
      <h3>해야 할 일</h3><p>${esc(rec.description)}</p><h3>왜 지금 해야 하는지</h3><p>${esc(rec.reason)}</p>
      <h3>근거 · Source</h3><ul>${rec.sources.map(s => `<li><strong>${esc(s.label)}</strong> · ${esc(s.type)} #${esc(s.id)}<p>${esc(s.evidence)}</p></li>`).join("")}</ul></div>`;
    document.body.append(modal);
    modal.querySelector("[data-close]").onclick = () => modal.close();
    modal.addEventListener("close", () => modal.remove(), { once: true });
    modal.showModal();
  }

  function openReview(id) {
    const task = rows.find(t => t.id === id) || (state().tasks || []).find(t => t.id === id);
    if (!task || task.projectId !== state().project?.id) return;
    const panel = $("#chatMessagesList");
    if (!panel) return;
    reviewPanel?.remove();
    const project = state().project.id;
    const done = task.status === "완료";
    const review = task.completionReview;
    const card = document.createElement("section");
    reviewPanel = card;
    card.className = "task-completion-review glass-panel";
    card.innerHTML = `<header><h3 tabindex="-1">업무 완료 여부 확인</h3><button type="button" class="button ghost-btn" data-close>아직 완료하지 않기</button></header>
      <strong>${esc(task.title)}</strong>
      ${done ? `<p class="help">${review ? "저장된 완료 리뷰입니다." : "저장된 완료 리뷰가 없습니다."}</p>
        <ul>${(review?.issues || []).map(issue => `<li>${esc(issue)}</li>`).join("")}</ul><p class="task-review-memo">${esc(review?.memo || "")}</p>
        <small>${esc(review?.completed_at ? new Date(review.completed_at).toLocaleString("ko-KR") : "")}</small>` : `<form>
        <fieldset><legend>업무 중 있었던 이슈를 선택해주세요. (선택)</legend>${ISSUES.map((issue, index) => `<label><input type="checkbox" name="issue" value="${index}"> <span>${issue}</span></label>`).join("")}</fieldset>
        <label>메모 (선택)<textarea class="textarea" name="memo" rows="4"></textarea></label>
        <p class="help">완료할 준비가 되었을 때만 아래 버튼을 누르세요. 닫으면 현재 상태가 유지됩니다.</p>
        <p role="status" class="help" data-review-status></p><button type="submit" class="button primary-btn">리뷰 저장 후 업무 완료</button></form>`}`;
    card.querySelector("[data-close]").onclick = () => { card.remove(); reviewPanel = null; };
    panel.prepend(card);
    $("#appFrame")?.classList.remove("sidebar-collapsed");
    $("#appSidebar")?.classList.remove("collapsed");
    card.scrollIntoView({ block: "nearest" });
    card.querySelector("h3").focus();
    const form = card.querySelector("form");
    if (!form) return;
    let saving = false;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saving) return;
      const message = card.querySelector("[data-review-status]");
      if (state().project?.id !== project) { message.textContent = "프로젝트가 변경되었습니다. 현재 업무 목록에서 다시 열어주세요."; return; }
      saving = true;
      const controls = [...card.querySelectorAll("button,input,textarea")];
      controls.forEach(control => { control.disabled = true; });
      message.textContent = "완료 리뷰를 저장하고 있어요...";
      try {
        const updated = window.LingoSupabase?.getUser?.()
          ? await window.LingoSupabase.completeTask(task.dbId || task.id, project, {
            issues: [...form.querySelectorAll('input[name="issue"]:checked')].map(input => ISSUES[Number(input.value)]),
            memo: form.elements.memo.value
          })
          : await window.LingoTaskSync.updateTaskStatus(task.id, "완료");
        // Invalidate older list requests so stale responses cannot undo the saved status.
        ++requestVersion;
        loading = false;
        if (state().project?.id === project) {
          rows = rows.map(row => row.id === updated.id ? updated : row);
          const latest = state();
          latest.tasks = (latest.tasks || []).map(row => (row.dbId || row.id) === updated.id ? updated : row);
          window.LingoStore.set(latest);
          window.renderProjectHome?.();
          render();
        }
        form.innerHTML = '<p role="status">완료 리뷰가 저장되고 업무가 완료되었습니다.</p>';
        card.querySelector("[data-close]").disabled = false;
      } catch (cause) {
        message.textContent = /completion_review/.test(cause.message || "")
          ? "완료 리뷰 DB 준비가 필요합니다. 입력은 유지되었으며 업무는 완료되지 않았습니다."
          : "저장하지 못했습니다. 입력은 유지되었으며 업무는 완료되지 않았습니다. 다시 시도해주세요.";
        controls.forEach(control => { control.disabled = false; });
      } finally { saving = false; }
    });
  }

  window.addEventListener("rinco:tasks-changed", refresh);
  window.addEventListener("hashchange", () => { reviewPanel?.remove(); reviewPanel = null; });
  window.LingoTaskDashboard = { refresh, render, openReview, openTaskDocument, showRecommendation };
})();
