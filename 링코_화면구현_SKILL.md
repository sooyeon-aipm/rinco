---
name: lingo-ui-implementation
description: Implements the current Lingo desktop MVP from its PRD, design guide, and approved wireframes. Use for the global home, two-step onboarding, project home, AI functional-spec drafting, role-based review, handoff, task dashboard, notification overlay, routing, state, and realistic prototype interactions.
---

# Lingo UI Implementation

Implement the approved prototype flow as a working vertical slice. Preserve the PRD's product intent even where the current wireframes emphasize document creation.

## Required context

Before editing code:

1. Inspect the repository, routes, components, tokens, assets, dependencies, and tests.
2. Read the current PRD and design guide in the repository.
3. Locate the matching wireframe image for the requested screen and use it as the structural reference.

Use this priority when sources conflict:

1. The user's latest explicit instruction
2. Latest approved wireframe for layout, content order, and interaction placement
3. Design guide for visual tokens, responsive behavior, and accessibility
4. PRD for product logic, data meaning, AI trust, and MVP boundaries
5. Existing code when it does not contradict the sources above

Do not silently resolve a consequential conflict. Record it and ask one focused question when it blocks implementation.

## Current prototype path

Implement and connect this path:

`신규 사용자 홈 → 프로젝트 설정 1/2 → 사용자·역할 설정 2/2 → 프로젝트 홈 → AI 기능정의서 작성 → 직무 관점별 검토 → 핸드오프 → 업무 대시보드 → 알림 오버레이`

Treat the wireframe's `브리즈몰 모바일 앱 리뉴얼 프로젝트` and `카카오 로그인 연동 기능정의서` as the canonical demo scenario unless the repository contains a newer fixture.

## Product boundaries

- Lingo is not merely an AI document generator. It connects project sources, decisions, changes, impacts, roles, and versions.
- Preserve source and version traceability in AI output and review feedback.
- Distinguish AI suggestions from user-confirmed project context.
- Never fabricate a document source, page, version, decision reason, or completed handoff.
- Keep external integrations and organization-wide permissions out of the three-week MVP unless explicitly requested.
- Replace legacy product labels such as `딸깍` or `코이브` with `링코`. Do not rename sample people or projects unless requested.

## Implementation workflow

1. Define the route, entry condition, success condition, and affected shared state.
2. Reuse the current stack and design-system primitives. Do not add a second UI framework.
3. Implement semantic structure and realistic Korean fixture data.
4. Make every visible primary action work, including back, next, close, filter, sort, select, AI revision, handoff, and notification open/close where shown.
5. Isolate mocked AI and persistence behind adapters so the UI can later connect to real services.
6. Add validation, loading, empty, error, disabled, and success states appropriate to the action.
7. Check 360, 768, 1024, 1280, and 1440px widths. Recompose mobile navigation; do not merely shrink desktop.
8. Run relevant format, type, lint, test, and build commands.
9. Verify the rendered path in a browser and inspect console errors.

## Shared state contract

- Project: name, goal, connected sources, participants
- User: name, access level, job role, responsibility description
- Artifact: title, type, version, source, status, author, updated time
- Context: decision, change, source, impact, role, version, confirmation state
- Task status: `진행 중`, `확인 대기`, `완료`, `전달 완료`
- Review issue: role perspective, affected section or requirement ID, reason, impact, proposed change, application state
- Handoff: recipient, attached artifacts, message, additional work count, estimated effort, schedule impact, delivery state
- Notification: actor or system, action, related target, time, read state

Use the repository's canonical types when they exist and map UI labels at the boundary.

## Screen contract

- Global home: explain project-context connection; `시작하기` enters onboarding.
- Setup 1/2: require project name, goal, and reference upload; preserve fields on validation or upload failure.
- Setup 2/2: require name, access level, job role, and responsibility. Access options are 관리자, 팀원, 게스트, 기타. Role options are 기획자, 개발자, 디자이너, QA, 사업, 기타.
- Project home: show the active project and goal, personalized prompt, primary `기능정의서 만들기`, and secondary 작업 정리, 회의 정리, 새 문서 actions. Never expose raw build prompts.
- Draft: use `카카오 로그인 연동 기능정의서` v0.9 for the demo. Keep the document primary and the AI assistant on the right. Include overview, flow, requirements, exceptions, completion conditions, progress, history, and reference sources.
- Role review: keep the document visible and separate developer, designer, and QA tabs. Every issue maps to a section or REQ item and supports `문서에 반영` and `다르게 수정`.
- Handoff: review recipient, artifacts, message, additional work, effort, and schedule impact before delivery. Update status only after success.
- Dashboard: support list/board, filter, sort, views, all four task statuses, and context-based next-work recommendations.
- Notifications: right overlay with actor/system, action, related target, time, and read state. Close, all-notifications, focus entry, and focus return must work.

## Product contract

- Primary-user candidate is a junior PM or planner, but this remains an unvalidated PRD hypothesis. Do not present it as fact.
- Must-have logic is project/role setup, source connection, AI context extraction, human correction/confirmation, project Q&A, role reconstruction, and evidence.
- AI-inferred context and user-confirmed context must be distinct.
- Missing evidence produces `확인 필요`; conflicting sources remain visible.
- The current wireframes emphasize creating and handing off a functional specification. Model source, decision, change, impact, role, and version as first-class data so the prototype still supports the PRD direction.

## Completion gate

Do not claim completion for a static imitation. Report the working outcome, changed files, verified routes and widths, automated checks, mocked boundaries, and unresolved source conflicts.
