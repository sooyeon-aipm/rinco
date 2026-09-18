(function () {
  function pageHref(href) {
    return href;
  }

  function renderNotifications() {
    if (document.querySelector("[data-notify-panel]")) return;
    const state = window.LingoStore.get();
    const unread = (state.notifications || []).filter((item) => !item.read).length;
    document.body.insertAdjacentHTML("beforeend", `
      <div class="overlay-backdrop" data-notify-backdrop></div>
      <aside class="notify-panel" data-notify-panel aria-label="알림" aria-hidden="true" tabindex="-1">
        <div class="notify-header">
          <h2>알림 <span class="status-pill">${unread}</span></h2>
          <button class="icon-button" type="button" data-notify-close aria-label="알림 닫기">×</button>
        </div>
        <ul class="notification-list">
          ${(state.notifications || []).map((item) => `
            <li class="notification ${item.read ? "read" : ""}">
              <strong>${item.actor}</strong>
              <span>${item.action}</span>
              <small>${item.target} · ${item.time} · ${item.read ? "읽음" : "읽지 않음"}</small>
              <a class="button ghost" href="#/${item.href.replace('pages/', '').replace('.html', '')}" data-notification-link="${item.id}">대상으로 이동</a>
            </li>
          `).join("")}
        </ul>
        <div class="notify-footer">
          <button class="button ghost" type="button" data-mark-all>모두 읽음</button>
          <a class="button" href="#/tasks">모든 알림 보기</a>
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
      if (panel && backdrop) {
        panel.classList.add("active");
        backdrop.classList.add("active");
        panel.setAttribute("aria-hidden", "false");
        document.body.classList.add("no-scroll");
        panel.focus();
      }
    };
    
    const closeNotify = () => {
      if (panel && backdrop) {
        panel.classList.remove("active");
        backdrop.classList.remove("active");
        panel.setAttribute("aria-hidden", "true");
        document.body.classList.remove("no-scroll");
        if (returnFocus) returnFocus.focus();
      }
    };

    document.querySelectorAll("[data-notify-open]").forEach((button) => {
      button.addEventListener("click", () => openNotify(button));
    });
    document.querySelector("[data-notify-close]")?.addEventListener("click", closeNotify);
    backdrop?.addEventListener("click", closeNotify);

    document.querySelector("[data-mark-all]")?.addEventListener("click", () => {
      window.LingoStore.update((state) => state.notifications.forEach((item) => { item.read = true; }));
      if (panel) {
        const badges = panel.querySelectorAll(".status-pill");
        badges.forEach(b => b.textContent = "0");
        panel.querySelectorAll(".notification").forEach(n => n.classList.add("read"));
      }
    });

    document.querySelectorAll("[data-notification-link]").forEach((link) => {
      link.addEventListener("click", () => {
        const id = link.dataset.notificationLink;
        window.LingoStore.update((state) => {
          const item = state.notifications.find((notice) => notice.id === id);
          if (item) item.read = true;
        });
        closeNotify();
      });
    });

    const menu = document.querySelector("[data-menu-sheet]");
    const menuBackdrop = document.querySelector("[data-menu-backdrop]");
    document.querySelector("[data-menu-open]")?.addEventListener("click", () => {
      menu?.classList.add("active");
      menuBackdrop?.classList.add("active");
      menu?.focus();
    });
    menuBackdrop?.addEventListener("click", () => {
      menu?.classList.remove("active");
      menuBackdrop?.classList.remove("active");
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeNotify();
        menu?.classList.remove("active");
        menuBackdrop?.classList.remove("active");
      }
      if (event.key === "Tab" && panel && panel.classList.contains("active")) {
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

    // Reset button
    document.querySelectorAll("[data-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (confirm("프로젝트 데이터를 초기화하고 처음으로 돌아가시겠습니까?")) {
          window.LingoStore.reset();
          location.hash = "#/home";
          location.reload();
        }
      });
    });
  }

  function bindAuth() {
    const authOpenButton = document.querySelector("[data-auth-open]");
    const loginButton = document.querySelector("[data-google-login]");
    const signOutButton = document.querySelector("[data-sign-out]");
    const authModal = document.querySelector("[data-auth-modal]");
    const authForm = document.querySelector("[data-auth-form]");
    const authToggle = document.querySelector("[data-auth-toggle]");
    const authTitle = document.getElementById("authModalTitle");
    const authSubmit = document.querySelector("[data-auth-submit]");
    const authStatus = document.querySelector("[data-auth-status]");
    const aiUsage = document.getElementById("aiUsage");
    const aiTokenLimit = Number(window.ENV?.AI_TOKEN_LIMIT || 0);
    let signUpMode = false;
    const refreshAiUsage = async () => {
      const signedIn = Boolean(window.LingoSupabase?.getUser());
      if (!aiUsage) return;
      if (!signedIn) {
        aiUsage.hidden = true;
        return;
      }
      try {
        const usage = await window.LingoSupabase?.getAiUsage?.();
        if (!usage) {
          aiUsage.hidden = true;
          return;
        }
        if (usage.isUnlimited) {
          aiUsage.textContent = "AI 사용량 · 제한 없음";
        } else if (aiTokenLimit > 0) {
          const percent = Math.min(100, Math.floor((usage.usedTokens / aiTokenLimit) * 100));
          aiUsage.textContent = `AI 사용량 ${percent}%`;
          aiUsage.title = `${usage.usedTokens.toLocaleString()} / ${aiTokenLimit.toLocaleString()}`;
        } else {
          aiUsage.hidden = true;
          return;
        }
        aiUsage.hidden = false;
      } catch (error) {
        aiUsage.hidden = true;
        console.warn("[AI usage] 조회 실패", error);
      }
    };
    const refresh = () => {
      const signedIn = Boolean(window.LingoSupabase?.getUser());
      if (authOpenButton) authOpenButton.hidden = signedIn;
      if (loginButton) loginButton.hidden = signedIn;
      if (signOutButton) signOutButton.hidden = !signedIn;
      refreshAiUsage();
    };
    authOpenButton?.addEventListener("click", () => {
      authStatus.textContent = "";
      authModal?.showModal();
    });
    document.querySelector("[data-auth-close]")?.addEventListener("click", () => authModal?.close());
    authToggle?.addEventListener("click", () => {
      signUpMode = !signUpMode;
      authTitle.textContent = signUpMode ? "이메일 회원가입" : "이메일 로그인";
      authSubmit.textContent = signUpMode ? "회원가입" : "로그인";
      authToggle.textContent = signUpMode ? "로그인으로 전환" : "회원가입으로 전환";
      authForm.querySelector("[name=password]")?.setAttribute("autocomplete", signUpMode ? "new-password" : "current-password");
      authStatus.textContent = "";
    });
    authForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(authForm);
      authSubmit.disabled = true;
      authStatus.textContent = signUpMode ? "회원가입 처리 중..." : "로그인 처리 중...";
      try {
        if (signUpMode) {
          const result = await window.LingoSupabase.signUpWithPassword(formData.get("email"), formData.get("password"));
          authStatus.textContent = result.requiresEmailConfirmation ? "가입 확인 이메일을 발송했습니다. 이메일 확인 후 로그인해주세요." : "회원가입이 완료되었습니다.";
          if (!result.requiresEmailConfirmation) authModal?.close();
        } else {
          await window.LingoSupabase.signInWithPassword(formData.get("email"), formData.get("password"));
          let workspaceSyncFailed = false;
          try {
            await window.LingoSupabase.reconcileLocalWorkspace?.();
          } catch (syncError) {
            workspaceSyncFailed = true;
            console.warn("[Auth] 로그인 후 프로젝트 동기화 실패", syncError);
            authStatus.textContent = "로그인은 완료됐지만 프로젝트 저장에 실패했습니다. 페이지를 새로고침해 다시 시도해 주세요.";
          }
          if (!workspaceSyncFailed) authModal?.close();
        }
        refresh();
      } catch (error) {
        authStatus.textContent = error.message || "인증에 실패했습니다.";
      } finally {
        authSubmit.disabled = false;
      }
    });
    loginButton?.addEventListener("click", () => {
      try {
        window.LingoSupabase?.signInWithGoogle();
      } catch (error) {
        alert(error.message || "Google 로그인을 시작할 수 없습니다.");
      }
    });
    signOutButton?.addEventListener("click", () => window.LingoSupabase?.signOut());
    refresh();
    window.LingoAuthUi = { refresh };
    window.LingoAiUsageUi = { refresh: refreshAiUsage };
  }

  let initialized = false;
  window.LingoComponents = {
    init() {
      if (initialized) return;
      initialized = true;

      // Update project name in topbar
      const state = window.LingoStore.get();
      const topbarTitle = document.getElementById("topbarProjectName");
      if (topbarTitle && state.project && state.project.name) {
        topbarTitle.textContent = state.project.name;
      }

      renderNotifications();
      bindOverlays();
      bindAuth();
    },
    updateProjectName(name) {
      const topbarTitle = document.getElementById("topbarProjectName");
      if (topbarTitle) topbarTitle.textContent = name || "링코 AI 워크스페이스";
    }
  };

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", () => window.LingoComponents.init());
  } else {
    window.LingoComponents.init();
  }
})();
