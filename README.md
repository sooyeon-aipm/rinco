# Rinco | AI 협업 워크스페이스

기획자가 작성한 문서를 디자인·개발 담당자가 다시 해석하고 확인하는 과정을 줄이기 위한 팀 협업 서비스입니다. PRD 작성부터 직군별 검토, 하위 산출물 생성, 업무 전달까지 한 프로젝트에서 관리합니다.

[웹 프로토타입](https://rinco-ten.vercel.app) · [PRD](./링코PRD.md) · [IA 및 사용자 흐름](./docs/architecture/README.md)

## 제품 기획

- 대상: PM·기획자, 디자이너, 개발자
- 문제: 문서 변경 시 직군별 영향과 요구사항을 반복 확인해야 하는 협업 비용
- 문서 연결 정책: PRD의 요구사항을 기능명세·화면설계에 연결하며 REQ → FEAT → SCR ID를 보존
- 기획 기여: 요구사항, IA, 문서 연결 정책, AI 출력·검토 흐름, 기능 명세 및 QA 기준 설계와 구현

## 구현 범위

| 기능 | 내용 |
| --- | --- |
| 문서 작성 | AI 기반 PRD·기능명세서·화면설계서 작성 및 버전 관리 |
| 직군별 검토 | 기획·디자인·개발 관점 검토, 수정 이유 및 영향 표시 |
| 업무 관리 | 직접 추가 또는 AI 추천, 진행 상태 관리 |
| 프로젝트 저장 | Supabase 인증 및 문서 데이터 구조 |

기술 구성: HTML/CSS/JavaScript, Node.js, Potens AI API, Supabase.

최신 변경의 검증 범위와 제한은 [개발 체크포인트](./DEVELOPMENT_CHECKPOINT.md)를 참고합니다.

## 기획 자료

- [기능 명세서](./링코%28Rinco%29%20AI%20협업%20워크스페이스_기능명세서_2026-09-07%20%281%29.md)
- [문서 생성 구조 및 사용자 흐름](./docs/architecture/README.md)
- [데이터베이스 구조](./수파베이스%20테이블%20구조.md)
- [디자인 가이드](./디자인가이드.md)

## 실행

```bash
npm run dev
```

브라우저: http://localhost:8080

로컬 사용자 테스트는 로그인 없이 프로젝트·프로필 설정과 AI 기능을 사용할 수 있습니다. AI 요청은 실행 중인 서버로 전달됩니다. Google 로그인은 Supabase 동기화 및 사용자 데이터 검증에 사용합니다.

## 환경 변수

```text
POTENS_API_KEY=...
POTENS_API_KEY_FALLBACK=...
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=...
HOST=127.0.0.1
ALLOW_LOCAL_GUEST_AI=true
```

서버 전용 키는 Git에 포함되지 않는 .env에만 설정합니다. env.js는 클라이언트용 Supabase URL과 anon key만 사용합니다.

## Supabase 설정

1. supabase/migrations/20260907120000_initial_lingo_schema.sql 적용
2. supabase/migrations/20260909143000_auth_and_project_access.sql 적용
3. Authentication → Providers → Google에서 OAuth Client ID와 Secret 설정
4. URL Configuration에 http://localhost:8080?auth_callback=1 및 운영 도메인 콜백 등록
