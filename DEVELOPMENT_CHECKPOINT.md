# Development Checkpoint

## 이번 체크포인트 작업 내용

### 문서 생성 / AI

- PRD 생성 프롬프트 경량화 및 기존 생성·저장 흐름 유지
- 기능명세서 생성 프롬프트 경량화 및 기존 출력 Schema·저장 구조 유지
- 직무별 Review 프롬프트 최적화 및 기획자·개발자·디자이너 기준 유지
- 화면설계서 화면 목록 제안과 선택 화면 생성·재생성 흐름 유지
- 화면 목록 제안과 선택 화면 생성은 각각 단일 `callFeature` 경로로 정적 확인
- 생성 버튼은 요청 직전에 비활성화되며, 성공·실패 시 기존 로딩/버튼 상태 처리를 유지
- AI 모델·API endpoint·DB schema는 이번 변경에서 수정하지 않음

### 문서 Flow

- PRD·기능명세서·화면설계서 탭 Navigation 구조 유지
- PRD 버전 기록 및 과거 버전 열기 흐름 유지
- 과거 PRD에 연결 관계가 확인되지 않는 최신 하위 문서를 자동 표시하지 않는 안전장치 유지
- 문서별 `document_id`·`document_type`·`version` 기준 확인 로직 유지
- 화면설계서 CTA는 현재 선택 화면 ID와 `screen_spec` type·생성 결과 version을 기준으로 Review에 연결
- 화면설계서 Review에서 기능정의서 문맥을 재사용하지 않도록 별도 메모리 Review 대상 사용
- 기존 문서 생성·저장·검토·내보내기 데이터 구조는 유지

### 관점별 검토

- PRD Review와 기능정의서 Review 데이터 분리 유지
- 기획자·개발자·디자이너 Review 탭 유지
- QA 역할은 사용자 UI에 노출하지 않으며 기존 QA 데이터는 삭제하지 않음
- 화면설계서 Review는 기존 `#view-role-review`와 `renderReviews(role)`를 재사용
- 화면설계서 선택 화면의 Review 결과를 기존 Review 카드·우선순위·이유·영향·반영·수정 버튼 형식으로 표시하도록 연결
- 실제 CTA 클릭·Review 표시·탭 전환은 실브라우저 미확인

### 업무 관리

- Home·Dashboard Task UI와 기존 상태값 유지
- Home ↔ Dashboard Task 상태 동기화 구조 유지
- 진행 중·검토 필요·완료 상태값 유지
- 직접 추가·AI 추천 생성 경로 구분 유지
- 활성 Task 최대 5개 정책 유지
- 새 작업 추가 모달의 입력·저장·취소·닫기 영역은 기존 저장 구조를 재사용
- 새 작업 모달의 실브라우저 입력·저장 결과는 미확인
- 업무전달·알림 기능은 신규 확장하지 않음

### UI / Navigation / 내보내기

- Primary·Tonal·Outline·Ghost 버튼 계열과 상태 배지 스타일을 국소 통일
- PRD·기능명세서 제목 영역에 기존 문서 데이터 기반 Markdown/PDF 내보내기 메뉴 연결
- 화면설계서 제목 영역에 현재 생성 화면 기준 내보내기 메뉴 연결
- PDF Print cleanup과 탭 복귀 cleanup 구조 유지
- 화면설계서 CTA를 기존 Review 화면으로 연결하고 문서 화면의 중복 CTA를 정리
- 화면설계서 미리보기 데이터·프레임 생성 로직은 유지하며, 관련 CSS에는 국소 정렬·반응형 규칙 변경이 포함됨
- Markdown/PDF 실제 다운로드와 Print 후 클릭 가능 여부는 실브라우저 미확인

## 검증 상태

- JavaScript 정적 구문 검사 통과
- 주요 HTML·JS·CSS 리소스 HTTP 200 확인
- `git diff --check` 통과
- 문서 ID·type·version Review 전달 로직 정적 확인
- 화면설계서 Review 공통 렌더러 연결 정적 확인
- 화면설계서 AI 생성 API 경로 및 버튼 비활성화 처리 정적 확인
- DB 관련 파일 변경 없음
- `.env`·`env.js`는 로컬 ignore 상태이며 tracked/staged/diff 대상 아님
- 실브라우저 직접 검증: 미실행

## Known Limitation

- PRD 버전별 기능정의서·화면설계서 전체 이력 체인은 MVP에서 완전 지원하지 않음
- 과거 PRD에는 연결 관계가 확인되지 않는 최신 하위 문서를 표시하지 않는 안전장치 중심으로 유지
- AI 생성 완료 시간은 API 응답·Structured Output·저장 처리 시간에 영향을 받을 수 있음
- 클라이언트에 AI 요청 timeout이 없어 API가 종료되지 않으면 장시간 대기할 수 있음
- 상태 변경 알림 레드닷 및 알림 최대 5개는 후속 작업 범위
- 화면설계서 미리보기의 실제 해상도·비율은 실브라우저 확인 필요

## Known Issue

- 실브라우저 제어 환경이 없어 화면설계서 CTA와 기존 Review 화면의 실제 연결을 확인하지 못함
- 화면설계서 Review의 역할 탭·카드·버튼 실제 표시를 확인하지 못함
- 화면설계서 AI 생성 완료 후 로딩 해제와 실제 소요 시간을 확인하지 못함
- 새 작업 추가 모달의 실제 입력·저장을 확인하지 못함
- Markdown/PDF 내보내기 및 내보내기 후 화면 클릭을 확인하지 못함
- 다른 브라우저 탭 복귀·F5·Console 오류를 확인하지 못함
- AI 추천 작업의 “기능정의서 생성” CTA Navigation 이슈는 별도 후속 확인 대상이며 이번 체크포인트에서 수정하지 않음

## 다음 작업

1. 실제 브라우저에서 화면설계서 CTA와 기존 Review UI 검증
2. 기획자·개발자·디자이너 Review 탭 및 카드 검증
3. 화면설계서 미리보기 해상도·배율 검증
4. 새 작업 추가 입력·저장 검증
5. PRD·기능명세서·화면설계서 Markdown/PDF 검증
6. 탭 복귀·F5·Console·Network 검증
7. 전체 E2E QA
8. Production 배포 및 Smoke Test

## Git 보안 및 커밋 대상

- 현재 브랜치: `main`
- 커밋 전 기준 HEAD 및 `origin/main`: `89f2b10`으로 일치
- 커밋 후 최신 HEAD와 `origin/main`은 최종 Git 보고에서 확인
- 체크포인트 문서 갱신 후 의도한 소스 파일과 이 문서만 커밋 대상
- `.env`·`.env.*`·`env.js`·`node_modules/`·로그·스크래치·임시 파일은 커밋하지 않음
- API Key·Secret·Token 실값은 문서·커밋 메시지·로그에 기록하지 않음
- 실브라우저 검증 미실행 상태를 배포 가능으로 표시하지 않음
