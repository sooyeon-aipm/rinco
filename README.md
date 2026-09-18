# 링코 웹 애플리케이션

## 제품 구조 기준

문서 연결, 사용자 흐름, IA의 기준 자료는 [docs/architecture](./docs/architecture/README.md)에 있습니다. 문서 추적 경로는 `REQ → FEAT → SCR`을 사용합니다.

## 실행

```bash
npm run dev
```

브라우저에서 아래 주소를 엽니다.

```text
http://localhost:8080
```

로컬 사용자 테스트에서는 Google 로그인 없이 프로젝트 설정, 프로필 설정, AI 기능을 사용할 수 있습니다. 폴더의 `index.html`을 직접 열어도 AI 요청은 실행 중인 `http://localhost:8080` 서버로 전달됩니다. 두 방식 모두 AI를 사용하려면 `npm run dev`를 실행한 터미널을 유지해야 합니다.

Google 로그인은 Supabase 동기화와 로그인 사용자 데이터 검증이 필요할 때 사용합니다. 로그인 테스트는 콜백 주소가 등록된 `http://localhost:8080`에서 시작합니다.

## 환경 변수

`.env`에 아래 값을 설정합니다. 이 파일은 Git에 포함되지 않습니다.

```text
POTENS_API_KEY=...
POTENS_API_KEY_FALLBACK=...
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=...
HOST=127.0.0.1
ALLOW_LOCAL_GUEST_AI=true
```

`env.js`에는 클라이언트에 필요한 Supabase URL과 anon key만 둡니다. Potens API 키는 서버 전용 `.env`에만 보관합니다.

## Supabase 설정

1. `supabase/migrations/20260907120000_initial_lingo_schema.sql`을 적용합니다.
2. `supabase/migrations/20260909143000_auth_and_project_access.sql`을 적용합니다.
3. Authentication → Providers → Google에서 Google OAuth Client ID와 Secret을 입력합니다.
4. Authentication → URL Configuration에 아래 Redirect URL을 추가합니다.

```text
http://localhost:8080?auth_callback=1
```

운영 배포 후에는 운영 도메인의 동일한 콜백 URL도 추가해야 합니다.
