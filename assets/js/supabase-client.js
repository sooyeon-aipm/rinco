(function () {
  let supabaseClient = null;
  let isInitializing = false;
  let initPromise = null;

  // Supabase Client SDK 동적 로드 및 초기화
  async function initSupabase() {
    if (supabaseClient) return supabaseClient;
    if (initPromise) return initPromise;

    initPromise = new Promise((resolve) => {
      if (window.supabase) {
        supabaseClient = window.supabase.createClient(
          window.ENV.SUPABASE_URL,
          window.ENV.SUPABASE_ANON_KEY
        );
        resolve(supabaseClient);
        return;
      }

      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload = () => {
        if (window.supabase && window.ENV && window.ENV.SUPABASE_URL) {
          supabaseClient = window.supabase.createClient(
            window.ENV.SUPABASE_URL,
            window.ENV.SUPABASE_ANON_KEY
          );
        }
        resolve(supabaseClient);
      };
      script.onerror = () => {
        console.warn("[Supabase] CDN 로드 실패. 로컬스토리지 백업 모드로 작동합니다.");
        resolve(null);
      };
      document.head.appendChild(script);
    });

    return initPromise;
  }

  // 프로필 정보 저장
  async function saveProfile(profileData) {
    const client = await initSupabase();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from("profiles")
        .upsert(profileData, { onConflict: "id" })
        .select();

      if (error) {
        console.error("[Supabase Error: saveProfile]", error);
        return null;
      }
      return data;
    } catch (e) {
      console.error("[Supabase Exception: saveProfile]", e);
      return null;
    }
  }

  // 프로젝트 생성 및 저장
  async function saveProject(projectData) {
    const client = await initSupabase();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from("projects")
        .upsert(projectData, { onConflict: "id" })
        .select();

      if (error) {
        console.error("[Supabase Error: saveProject]", error);
        return null;
      }
      return data;
    } catch (e) {
      console.error("[Supabase Exception: saveProject]", e);
      return null;
    }
  }

  // 문서(기능정의서 등) 자동 저장
  async function saveDocument(docData) {
    const client = await initSupabase();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from("documents")
        .upsert(docData, { onConflict: "id" })
        .select();

      if (error) {
        console.error("[Supabase Error: saveDocument]", error);
        return null;
      }
      return data;
    } catch (e) {
      console.error("[Supabase Exception: saveDocument]", e);
      return null;
    }
  }

  // 태스크(할 일) 자동 저장
  async function saveTask(taskData) {
    const client = await initSupabase();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from("tasks")
        .upsert(taskData, { onConflict: "id" })
        .select();

      if (error) {
        console.error("[Supabase Error: saveTask]", error);
        return null;
      }
      return data;
    } catch (e) {
      console.error("[Supabase Exception: saveTask]", e);
      return null;
    }
  }

  // 디바운스 자동 저장 헬퍼
  const timers = {};
  function autoSaveDebounced(key, fn, delay = 800) {
    if (timers[key]) clearTimeout(timers[key]);
    timers[key] = setTimeout(() => {
      fn();
      delete timers[key];
    }, delay);
  }

  // 전역 LingoSupabase 객체 바인딩
  window.LingoSupabase = {
    initSupabase,
    saveProfile,
    saveProject,
    saveDocument,
    saveTask,
    autoSaveDebounced
  };

  // 초기화 미리 구동
  initSupabase();
})();
