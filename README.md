# 링코 웹 애플리케이션

## 실행

```bash
npm run dev
```

브라우저에서 아래 주소를 엽니다.

```text
http://localhost:8080
```

Google 로그인은 현재 접속한 주소를 콜백 주소로 사용합니다. 따라서 로그인 테스트 중에는 `npm run dev`를 실행한 터미널을 종료하지 말고, 반드시 `http://localhost:8080`에서 시작해야 합니다.

## 환경 변수

`.env`에 아래 값을 설정합니다. 이 파일은 Git에 포함되지 않습니다.

```text
POTENS_API_KEY=...
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=...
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
