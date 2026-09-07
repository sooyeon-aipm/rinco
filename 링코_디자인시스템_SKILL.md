---
name: lingo-design-consistency
description: Applies Lingo's approved blue-lavender glassmorphism system and Korean UX-writing rules to the current wireframes. Use for styling, responsive adaptation, component states, accessibility, brand-name cleanup, visual polish, and removing generic or dated AI-generated UI patterns.
---

# Lingo Design Consistency

Use the wireframes for structure and the design guide for the visual layer. Do not mistake the monochrome wireframes for the final palette.

## Source priority

1. Read the latest design guide and brand assets.
2. Inspect the approved wireframe for layout and information order.
3. Inspect existing tokens and components before adding values.
4. Use the token contract below as the minimum implementation baseline.

Do not invent a new visual theme. Replace legacy `딸깍`, `코이브`, and `coyve-*` labels or assets with approved `링코` equivalents when available. If the final logo asset is missing, preserve a clearly marked placeholder rather than drawing a new logo.

## Visual rules

- Create a calm enterprise workspace, not a flashy AI landing page.
- Use glass only for meaningful surfaces such as the workspace sidebar, AI panel, recommendation panel, mobile header, or overlay.
- Establish hierarchy with typography, spacing, alignment, and dividers before adding cards.
- Keep the document canvas dominant on drafting and review screens.
- Keep the AI assistant secondary but continuously accessible.
- Avoid neon gradients, excessive glow, purple-blue blobs, oversized radii, pill-shaped everything, equal-weight dashboard cards, decorative 3D art, and needless animation.
- Do not put every text group inside a bordered card.

## Korean UX writing

- Use short result-oriented actions: `AI로 수정`, `문서에 반영`, `관점별 검토 시작`, `개발팀에 전달`.
- Do not expose raw prompts, internal instructions, model language, or technical placeholders in the product UI.
- Keep terms consistent: 프로젝트, 업무, 문서, 검토, 수정 필요 사항, 근거 문서, 핸드오프, 전달 완료.
- Keep Korean `word-break: keep-all`; provide safe breaking for IDs, URLs, and long filenames.
- Distinguish a user's role from access permission. For example, `기획자` is not a permission level.

## Responsive and accessibility gate

- Validate 360, 768, 1024, 1280, and 1440px.
- At 1023px and below, replace the fixed desktop sidebar with a mobile header and accessible sheet navigation.
- Do not rely on color alone for status, selection, AI inference, or errors.
- Preserve semantic headings, labels, `aria-current`, focus return for overlays, and visible 3px focus rings.
- Use `role="alert"` for errors and polite live status for progress and success.
- Respect reduced motion.

## Token contract

- Colors: page `#f4f5f8`; primary text/action `#202e46`; secondary `#465570`; muted `#68758d`; accent `#7085c4`; accent deep `#405784`; focus `#405fa7`; danger `#b42318`; success `#087443`.
- Glass: `rgba(255,255,255,.26)`; strong `.42`; solid `rgba(248,249,252,.94)`; `blur(24px) saturate(128%)`; `1px solid rgba(255,255,255,.62)`; shadow `0 18px 52px rgba(32,46,70,.12)`; hover lift at most `-3px`.
- Font: Pretendard Variable → Pretendard → system sans-serif. Heading sizes 40/32/24/19/17px; body 19/17/15/13px. Body line-height 1.5; heading 1.35. Default 400, emphasis 700, navigation/status 600 only.
- Spacing: 2/4/8/12/16/20/24/32/40/48/64/80px. Radius: 10/12/18/20px and 999px only for round elements.
- Desktop sidebar: 264px, collapsed 92px, 236px at 1279px. Main horizontal padding 28px, mobile 16px.
- Prompt: maximum 1,000 characters; under 10 characters shows `업무를 이해할 수 있도록 10자 이상 입력해 주세요.` and returns focus. Disable submit and show a spinner while loading.
- Recommendation cards are buttons. Selected state combines `aria-pressed`, border, background, and check icon.
- Do not introduce a dark-mode toggle in the current UI.

## Final visual review

Inspect the rendered screen for clipped Korean copy, accidental English, inconsistent icon styles, excessive containers, weak contrast on glass, broken sticky panels, layout jumps, and buttons without working states. Fix deviations before completion and list any deliberate exception.
