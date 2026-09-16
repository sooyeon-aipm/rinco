# Development Checkpoint

## 이번 체크포인트 작업 내용

### 문서 생성 / AI

- PRD 생성 프롬프트 경량화
- 기능명세서 생성 프롬프트 경량화
- 직무별 Review 프롬프트 최적화
- 기존 AI/DB/API 구조는 최대한 유지

### 문서 Flow

- PRD / 기능명세서 / 화면설계서 탭 이동 수정
- PRD 버전 기록 및 열기 기능 유지
- 과거 PRD에 최신 기능명세서/화면설계서가 잘못 연결되는 문서 혼합 방지
- 과거 PRD에서는 연결 확인이 불가능한 하위 문서를 차단하고 안내 표시
- 최신 PRD에서는 기존 최신 하위 문서 Flow 유지

### 관점별 검토

- PRD Review / 기능명세서 Review 데이터 분리
- 기획자 / 개발자 / 디자이너 Review 분리
- 선택한 역할 기준으로 Review 표시
- QA 역할 사용자 UI 노출 제거
- 기존 QA DB 데이터는 삭제하지 않음

### 업무 관리

- Home / Dashboard Task UI 정리
- Home ↔ Dashboard Task 상태 동기화
- 진행 중 / 검토 필요 / 완료 상태 유지
- 직접 추가 / AI 추천 생성 경로 구분
- 활성 Task 최대 5개 정책은 이번 변경에서 수정하지 않음

### UI / Navigation

- 문서 탭 Navigation 오류 수정
- 문서별 Review 화면 이동/표시 안정화
- Task 상태 UI 및 보드 레이아웃 정리

## 검증 상태

- JavaScript 정적 구문 검증 통과
- 주요 리소스 HTTP 200 확인
- 문서 혼합 방지 정적 검증 통과
- 일부 실브라우저 직접 확인 진행
- 전체 E2E 검증은 아직 완료되지 않음

## Known Limitation

- PRD 버전별 기능명세서/화면설계서 전체 이력 체인은 현재 MVP에서 지원하지 않음
- 대신 과거 PRD에 현재 최신 하위 문서가 잘못 연결되어 보이지 않도록 안전장치 적용

## Known Issue

- AI 추천 작업의 "기능정의서 생성" CTA 클릭 시 기능정의서 화면으로 이동하지 않는 현상
- 실브라우저에서 발견
- 이번 체크포인트에서는 수정하지 않음
- 다음 작업에서 우선 수정 예정

## 다음 작업

1. AI 추천 작업 → 기능정의서 CTA Navigation 수정
2. 해당 기능 실브라우저 검증
3. Markdown / PDF 문서 내보내기
4. 전체 E2E QA
5. Production 배포
6. Production Smoke Test

## Git 보안 확인

- `.env`, `.env.*`, `env.js`, `node_modules/`는 Commit 대상에서 제외
- API Key / Secret / Token 실값을 기록하거나 Commit하지 않음
- staged 변경 없음
