# PPT Demo Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the existing demo into a 16:9 three-slide auto-play PPT-style presentation while preserving the current export pipeline.

**Architecture:** Keep the exporter, bridge, recorder, and encoder unchanged at the interface level. Replace the demo markup, styling, and page animation choreography so the rendered output reads like a presentation deck, and validate that export still succeeds end to end.

**Tech Stack:** HTML, CSS, browser-side JavaScript, Vitest, Playwright, existing Playwright + CDP + ffmpeg export flow

---

## Planned File Structure

- Modify: `/Users/eeo/code/test-cdp/demo/index.html`
- Modify: `/Users/eeo/code/test-cdp/demo/style.css`
- Modify: `/Users/eeo/code/test-cdp/demo/app.js`
- Modify: `/Users/eeo/code/test-cdp/tests/integration/demo-bridge.test.ts`
- Modify: `/Users/eeo/code/test-cdp/tests/integration/export-cli.test.ts` only if timing assumptions need adjustment

## Task 1: Keep The Demo Contract Stable

**Files:**
- Modify: `/Users/eeo/code/test-cdp/tests/integration/demo-bridge.test.ts`

- [ ] **Step 1: Write the failing integration expectation if page ids or timing assumptions change**

Keep the event contract test anchored to:

```ts
[
  { type: 'export:start' },
  { type: 'page:enter', pageId: 'cover', index: 0 },
  { type: 'page:leave', pageId: 'cover', index: 0 },
  { type: 'page:enter', pageId: 'summary', index: 1 },
  { type: 'page:leave', pageId: 'summary', index: 1 },
  { type: 'page:enter', pageId: 'outro', index: 2 },
  { type: 'page:leave', pageId: 'outro', index: 2 },
  { type: 'export:end' },
]
```

- [ ] **Step 2: Run the integration test to confirm the baseline**

Run: `pnpm test tests/integration/demo-bridge.test.ts`

Expected: PASS before layout changes, so the protocol remains locked.

## Task 2: Rebuild The Demo As A 16:9 PPT

**Files:**
- Modify: `/Users/eeo/code/test-cdp/demo/index.html`
- Modify: `/Users/eeo/code/test-cdp/demo/style.css`
- Modify: `/Users/eeo/code/test-cdp/demo/app.js`

- [ ] **Step 1: Replace the current generic demo layout with slide-like markup**

Target structure:

```html
<main class="deck">
  <section class="slide slide-cover is-active" data-page-id="cover">
    <div class="slide-shell">
      <p class="eyebrow">EXPORT TEST DECK</p>
      <h1>HTML Presentation To MP4</h1>
      <p class="lede">Three slides. Automatic playback. Continuous motion for stable capture.</p>
      <div class="cover-band"></div>
    </div>
  </section>

  <section class="slide slide-summary" data-page-id="summary">
    <div class="slide-shell">
      <h2>Validation Goals</h2>
      <div class="bullet-grid">
        <article class="fact-card"><span>01</span><strong>16:9 slide layout</strong></article>
        <article class="fact-card"><span>02</span><strong>Page-level segment capture</strong></article>
        <article class="fact-card"><span>03</span><strong>Continuous per-slide animation</strong></article>
      </div>
      <div class="summary-track"><span></span></div>
    </div>
  </section>

  <section class="slide slide-outro" data-page-id="outro">
    <div class="slide-shell">
      <h2>Export Pipeline</h2>
      <p class="lede">Playwright drives the deck, CDP records frames, ffmpeg assembles the final video.</p>
      <div class="keyword-ribbon">
        <span>HTML</span><span>CDP</span><span>Frames</span><span>ffmpeg</span><span>MP4</span>
      </div>
    </div>
  </section>

  <div class="controls">
    <button data-export-start type="button">Start</button>
    <button data-export-end type="button">End</button>
  </div>
</main>
```

- [ ] **Step 2: Replace the current CSS with slide-oriented 16:9 styling**

The updated stylesheet should:

- Use a 1280x720 centered presentation canvas
- Keep controls visually secondary
- Give each slide a distinct but related treatment
- Add subtle background drift and one persistent foreground animation per page

Key classes to implement:

```css
.deck
.slide
.slide-shell
.slide-cover
.slide-summary
.slide-outro
.eyebrow
.lede
.cover-band
.bullet-grid
.fact-card
.summary-track
.keyword-ribbon
```

Animation requirements:

```css
@keyframes ambientShift
@keyframes cardFloat
@keyframes summarySweep
@keyframes ribbonMarquee
```

- [ ] **Step 3: Keep autoplay logic but tune page timing for deck playback**

Keep the same page ids and indexes, with a simple page list:

```js
const pages = [
  { id: 'cover', index: 0, duration: 4000 },
  { id: 'summary', index: 1, duration: 4000 },
  { id: 'outro', index: 2, duration: 4000 },
];
```

Preserve:

- `window.start()`
- `window.stop()`
- `export:start`
- `page:enter`
- `page:leave`
- `export:end`

- [ ] **Step 4: Run the bridge integration test**

Run: `pnpm test tests/integration/demo-bridge.test.ts`

Expected: PASS with the same event sequence as before.

## Task 3: Verify Export Still Works With The PPT Demo

**Files:**
- Modify only if needed: `/Users/eeo/code/test-cdp/tests/integration/export-cli.test.ts`

- [ ] **Step 1: Run the export CLI integration test**

Run: `pnpm test tests/integration/export-cli.test.ts`

Expected: PASS and final MP4 is created.

- [ ] **Step 2: Render the demo manually**

Run: `pnpm render:demo`

Expected: `/Users/eeo/code/test-cdp/dist/demo.mp4` is regenerated successfully.

- [ ] **Step 3: Run the full test suite**

Run: `pnpm test`

Expected: PASS

## Self-Review

### Spec coverage

- 16:9 slide presentation appearance: Task 2
- 3-page auto-play flow: Task 2
- Continuous per-page animation: Task 2
- Existing export contract retained: Tasks 1 and 2
- Export validation: Task 3

### Placeholder scan

- No placeholders remain.
- Exact files and commands are listed.

### Type consistency

- Page ids remain `cover`, `summary`, `outro`
- Event names remain unchanged
- Autoplay control hooks remain unchanged

## Execution Handoff

Plan complete and saved to `/Users/eeo/code/test-cdp/docs/superpowers/plans/2026-04-21-ppt-demo-redesign.md`.

Two execution options:

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

In this environment I will continue inline unless you explicitly ask for subagents.
