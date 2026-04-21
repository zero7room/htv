# 16:9 Auto-Play PPT Demo Redesign

Date: 2026-04-21

## Summary

Redesign the existing demo page into a 16:9 auto-play PPT-style presentation with 3 pages. The goal is to validate two things at once:

- Page-level segmentation using `page:enter` and `page:leave`
- Stable video export when each page contains continuous animation

The export pipeline itself does not change. This is a content and motion redesign for the demo page only.

## Goals

- Keep the existing export protocol and CLI unchanged
- Make the demo visually resemble a presentation deck rather than a generic animation page
- Ensure all 3 pages are 16:9 and auto-play
- Ensure each page has visible, continuous motion during its playback window
- Keep the total demo small enough for repeated testing

## Non-Goals

- Changing the core export architecture
- Adding audio
- Adding more than 3 pages
- Building an editor or slide authoring system

## Content Direction

The demo should look like a lightweight presentation used for testing, not a polished marketing site.

### Page 1: Cover

- Large title
- Smaller subtitle
- Presentation-style layout with strong hierarchy
- Background glow or gradient drift
- Title group enters smoothly, then subtle ambient motion continues

### Page 2: Key Points

- 3 content blocks or cards
- Staggered reveal on entry
- A continuous animated progress line, data bar, or indicator while the page stays visible
- Motion should remain readable and not visually noisy

### Page 3: Closing Page

- Closing statement or summary line
- Supporting subtext
- A horizontal moving keyword ribbon, orbiting highlight, or animated line system
- Background continues subtle motion while foreground has one clear repeated animation

## Layout Rules

- Canvas remains 16:9
- Content stays inside a presentation-safe area
- Each page should feel like a slide, not a full-screen website section
- Controls may remain in the DOM for export compatibility, but should not dominate the frame

## Timing

- 3 pages total
- Target about 4 seconds per page
- Total target playback about 12 seconds before export overhead
- Entry transitions should use only a small fraction of each page duration
- The rest of the time should still contain gentle motion so frame capture remains active

## Animation Rules

- Every page must have at least one ongoing visual animation after entry completes
- Avoid relying only on one-shot fade-ins
- Prefer smooth transforms, opacity, gradients, and simple repeated motion
- Keep motion loops stable and readable for export

## Export Contract

No protocol changes:

- `export:start`
- `page:enter`
- `page:leave`
- `export:end`

No change to:

- `window.start()`
- `window.stop()`
- Button-first control preference

## Validation

Success means:

- The demo plays automatically through 3 pages
- The output still exports to MP4 through the current CLI
- Each page produces a non-empty segment
- The resulting video is clearly longer than the earlier short demo and visually reads as a 3-slide presentation

## Scope Check

This is intentionally small and focused:

- Update `demo/index.html`
- Update `demo/style.css`
- Update `demo/app.js`
- Update tests only if event expectations or timing assumptions need adjustment
