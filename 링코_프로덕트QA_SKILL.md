---
name: lingo-product-qa
description: Tests the current Lingo MVP against its PRD, design guide, and nine approved wireframe states. Use after screen implementation or before handoff to verify the complete onboarding-to-document-to-review-to-handoff flow, AI evidence and confirmation behavior, responsive UI, accessibility, and regressions.
---

# Lingo Product QA

Verify observable behavior against source documents. Do not treat a visually similar static screen as a pass.

## Establish the oracle

1. Read the latest PRD, design guide, relevant wireframe, and implementation diff.
2. Use the wireframe as the structural oracle and the design guide as the style and accessibility oracle.
3. Use the PRD as the oracle for data meaning, AI trust, MVP scope, and user value.
4. Record contradictions as requirement questions. Do not label a source conflict as a code defect.

## Test order

1. Run the full primary path with the `브리즈몰 모바일 앱 리뉴얼 프로젝트` fixture.
2. Test validation, loading, success, failure, empty, and retry states.
3. Verify persistence across navigation, refresh, and back/forward actions.
4. Verify that AI suggestions cite a real source or display `확인 필요`.
5. Verify role perspective, affected requirement, reason, impact, and proposed revision for every review issue.
6. Verify handoff recipient, attachments, message, additional work, effort, schedule impact, and success state.
7. Verify task list, filters, sort, list/board switch, next-task suggestions, and notification overlay.
8. Inspect 360, 768, 1024, 1280, and 1440px in a real browser.
9. Test keyboard navigation, focus order and return, accessible names, live regions, contrast, and non-color status cues.
10. Run relevant formatter, type check, lint, tests, and production build; inspect console and network failures.

## Data and product assertions

- Product name is `링코`; legacy `딸깍`, `코이브`, and `coyve-*` are defects unless explicitly retained as migration files.
- Access level and job role are separate fields.
- Task statuses are `진행 중`, `확인 대기`, `완료`, and `전달 완료`.
- AI inference and user-confirmed context are distinguishable.
- Source, version, and affected requirement remain traceable through drafting, review, and handoff.
- Conflicting versions are surfaced instead of silently resolved.
- Failed AI or handoff actions do not discard user content.
- Mock behavior is not represented as completed backend integration.

## Findings format

Order confirmed defects by `Blocker`, `High`, `Medium`, and `Low`. Include screen or route, precondition, reproduction steps, expected result, actual result, and evidence. Separate defects, source-document conflicts, and improvement suggestions. If no defect is found, state exactly which paths, states, widths, and checks passed.

## Per-screen acceptance

- Global home: `시작하기` enters onboarding; new users cannot enter populated project content; copy describes context connection.
- Setup 1/2: project name, goal, and source upload validate correctly; upload retry preserves fields; back, next, and close work with keyboard.
- Setup 2/2: name, access, role, and responsibility remain separate; selection and focus are visible; creation preserves both steps.
- Project home: active project and goal are visible; recommended work has a project-context basis; raw prompt instructions are absent.
- Draft: document remains primary; progress does not unnecessarily block reading; user edits survive AI actions; history and sources are reachable.
- Review: developer, designer, and QA checks are distinct and evidence-based; issues map to sections; applying a revision synchronizes document and issue state; alternative edits preserve control.
- Handoff: recipient, artifacts, message, and impact are reviewable; AI estimates are labeled; cancel/failure preserve content; `전달 완료` is set only after success.
- Dashboard: list/board, filter, sort, view filters, task status, and next-work recommendations behave consistently.
- Notifications: bell opens the overlay; close, Escape, focus entry/return, read state, and related-target navigation work.
- Cross-cutting: test long Korean titles, filenames, requirement IDs, empty lists, loading, errors, permission failures, and missing/conflicting evidence.
