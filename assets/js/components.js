(function () {
  const navItems = [
    ["홈", "index.html", `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>`, "home"],
    ["프로젝트", "pages/project-home.html", `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`, "project"],
    ["최근 작업", "pages/tasks.html", `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`, "tasks"]
  ];

  function pageHref(href) {
    const onHome = document.body.dataset.page === "home";
    const clean = href.replace(/^\.\.\//, "");
    if (onHome) return clean;
    if (clean === "index.html") return "../index.html";
    if (clean.startsWith("pages/")) return clean.replace("pages/", "");
    if (clean.startsWith("assets/")) return `../${clean}`;
    return clean;
  }

  function currentKey() {
    const page = document.body.dataset.page;
    if (page === "document-draft" || page === "role-review") return "docs";
    if (page === "onboarding-project" || page === "onboarding-role") return "home";
    return page || "home";
  }

  function navMarkup() {
    const current = currentKey();
    return `<ul class="nav-list">${navItems.map(([label, href, iconSvg, key]) => `
      <li>
        <a class="nav-link" href="${pageHref(href)}" ${current === key ? 'aria-current="page"' : ""} title="${label}">
          <span class="nav-icon" aria-hidden="true">${iconSvg}</span>
          <span class="nav-label">${label}</span>
        </a>
      </li>
    `).join("")}</ul>`;
  }

  function renderFrame() {
    const state = window.LingoStore.get();
    const unread = state.notifications.filter((item) => !item.read).length;
    const root = document.querySelector("[data-app-frame]");
    if (!root) return;
    const simplePages = ["home", "onboarding-project", "onboarding-role"];
    if (simplePages.includes(document.body.dataset.page)) {
      root.insertAdjacentHTML("afterbegin", `<a class="skip-link" href="#main">본문 바로가기</a>`);
      return;
    }

    const isCollapsed = localStorage.getItem("lingo_sidebar_collapsed") === "true";
    if (isCollapsed) {
      root.classList.add("sidebar-collapsed");
    }

    root.insertAdjacentHTML("afterbegin", `
      <a class="skip-link" href="#main">본문 바로가기</a>
      <aside class="sidebar" aria-label="주요 메뉴">
        <div class="sidebar-top">
          <div class="brand">
            <img src="${pageHref("assets/images/lingo-symbol.svg")}" alt="링코" onerror="this.style.display='none'">
            <span class="brand-title">링코</span>
          </div>
          <button class="sidebar-toggle-btn" type="button" data-sidebar-toggle aria-label="사이드바 접기/펼치기" title="사이드바 토글">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="9" y1="3" x2="9" y2="21"></line>
            </svg>
          </button>
        </div>
        
        <nav aria-label="메인 메뉴">
          ${navMarkup()}
        </nav>

        <div class="sidebar-footer">
          <button class="icon-button footer-action-btn" type="button" aria-label="프로필" title="프로필">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
          </button>
        </div>
      </aside>

      <div class="mobile-header">
        <button class="icon-button" type="button" data-menu-open aria-label="메뉴 열기">☰</button>
        <strong>링코</strong>
        <button class="icon-button" type="button" data-notify-open aria-label="알림 열기">🔔<span class="sr-only">${unread}개 미확인</span></button>
      </div>
      <div class="sheet-backdrop" data-menu-backdrop></div>
      <nav class="mobile-sheet" data-menu-sheet aria-label="모바일 메뉴" tabindex="-1">
        <div class="brand"><img src="${pageHref("assets/images/lingo-symbol.svg")}" alt=""><div><span class="brand-title">링코</span><span class="brand-subtitle">AI 협업 워크스페이스</span></div></div>
        ${navMarkup()}
      </nav>
    `);
    const main = root.querySelector(".main");
    if (main) {
      main.insertAdjacentHTML("afterbegin", `
        <header class="topbar">
          <p class="topbar-title">${state.project.name || "링코 AI 워크스페이스"}</p>
          <nav class="topbar-nav" aria-label="빠른 메뉴">
            <a href="${pageHref("pages/tasks.html")}" ${currentKey() === "tasks" ? 'aria-current="page"' : ""}>Tasks</a>
            <a href="${pageHref("pages/document-draft.html")}" ${currentKey() === "docs" ? 'aria-current="page"' : ""}>Docs</a>
            <a href="${pageHref("pages/handoff.html")}" ${currentKey() === "handoff" ? 'aria-current="page"' : ""}>Handoff</a>
          </nav>
          <input class="search" type="search" aria-label="프로젝트 검색" placeholder="프로젝트 문서 검색">
          <button class="icon-button" type="button" data-notify-open aria-label="알림 열기">🔔</button>
        </header>
      `);
    }
  }

  function renderNotifications() {
    const state = window.LingoStore.get();
    const unread = state.notifications.filter((item) => !item.read).length;
    document.body.insertAdjacentHTML("beforeend", `
      <div class="overlay-backdrop" data-notify-backdrop></div>
      <aside class="notify-panel" data-notify-panel aria-label="알림" aria-hidden="true" tabindex="-1">
        <div class="notify-header">
          <h2>알림 <span class="status-pill">${unread}</span></h2>
          <button class="icon-button" type="button" data-notify-close aria-label="알림 닫기">×</button>
        </div>
        <ul class="notification-list">
          ${state.notifications.map((item) => `
            <li class="notification ${item.read ? "read" : ""}">
              <strong>${item.actor}</strong>
              <span>${item.action}</span>
              <small>${item.target} · ${item.time} · ${item.read ? "읽음" : "읽지 않음"}</small>
              <a class="button ghost" href="${pageHref("pages/" + item.href)}" data-notification-link="${item.id}">대상으로 이동</a>
            </li>
          `).join("")}
        </ul>
        <div class="notify-footer">
          <button class="button ghost" type="button" data-mark-all>모두 읽음</button>
          <a class="button" href="${pageHref("pages/tasks.html")}">모든 알림 보기</a>
        </div>
      </aside>
    `);
  }

  function bindOverlays() {
    let returnFocus = null;
    const panel = document.querySelector("[data-notify-panel]");
    const backdrop = document.querySelector("[data-notify-backdrop]");
    const openNotify = (button) => {
      returnFocus = button;
      panel.classList.add("active");
      backdrop.classList.add("active");
      panel.setAttribute("aria-hidden", "false");
      document.body.classList.add("no-scroll");
      panel.focus();
    };
    const closeNotify = () => {
      panel.classList.remove("active");
      backdrop.classList.remove("active");
      panel.setAttribute("aria-hidden", "true");
      document.body.classList.remove("no-scroll");
      if (returnFocus) returnFocus.focus();
    };
    document.querySelectorAll("[data-notify-open]").forEach((button) => button.addEventListener("click", () => openNotify(button)));
    document.querySelector("[data-notify-close]")?.addEventListener("click", closeNotify);
    backdrop?.addEventListener("click", closeNotify);
    document.querySelector("[data-mark-all]")?.addEventListener("click", () => {
      window.LingoStore.update((state) => state.notifications.forEach((item) => { item.read = true; }));
      location.reload();
    });
    document.querySelectorAll("[data-notification-link]").forEach((link) => link.addEventListener("click", () => {
      const id = link.dataset.notificationLink;
      window.LingoStore.update((state) => {
        const item = state.notifications.find((notice) => notice.id === id);
        if (item) item.read = true;
      });
    }));
    const menu = document.querySelector("[data-menu-sheet]");
    const menuBackdrop = document.querySelector("[data-menu-backdrop]");
    document.querySelector("[data-menu-open]")?.addEventListener("click", () => {
      menu.classList.add("active");
      menuBackdrop.classList.add("active");
      menu.focus();
    });
    menuBackdrop?.addEventListener("click", () => {
      menu.classList.remove("active");
      menuBackdrop.classList.remove("active");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeNotify();
        menu?.classList.remove("active");
        menuBackdrop?.classList.remove("active");
      }
      if (event.key === "Tab" && panel.classList.contains("active")) {
        const focusable = panel.querySelectorAll("a, button, input, textarea, select, [tabindex]:not([tabindex='-1'])");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    document.querySelector("[data-sidebar-toggle]")?.addEventListener("click", () => {
      const root = document.querySelector("[data-app-frame]");
      if (!root) return;
      const collapsed = root.classList.toggle("sidebar-collapsed");
      localStorage.setItem("lingo_sidebar_collapsed", collapsed ? "true" : "false");
    });



    document.querySelector("[data-reset]")?.addEventListener("click", () => {
      window.LingoStore.reset();
      location.href = pageHref("index.html");
    });
  }

  window.LingoComponents = {
    init() {
      const simplePages = ["home", "onboarding-project", "onboarding-role"];
      renderFrame();
      if (!simplePages.includes(document.body.dataset.page)) {
        renderNotifications();
        bindOverlays();
      }
    }
  };
})();
