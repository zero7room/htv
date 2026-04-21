# HTML Segmented Export Design

Date: 2026-04-20

## Summary

This project initializes a local Node.js CLI for exporting a fixed-play HTML animation into a final MP4 video.

The design follows a layered approach inspired by HyperFrames, but it intentionally does not implement a seekable timeline renderer. The HTML animation is treated as a real-time playback experience with explicit lifecycle hooks. Export is driven by:

- Local static file serving for the HTML entry
- Playwright controlling Chromium
- Chromium CDP-based real-time frame capture
- Page-scoped segmented recording
- `ffmpeg` encoding and final concatenation

The first version targets pure video output only. Audio is out of scope.

## Problem Statement

The source HTML page does not support seek or deterministic time control. It plays forward once and exposes start and end controls. The page also simulates pagination, where each page should become an individually recorded segment in the final output.

This changes the rendering model substantially:

- We cannot render by jumping to arbitrary timestamps
- We cannot rely on offline frame stepping driven by a virtual timeline
- We must record the actual playback in real time
- We must split capture by page lifecycle rather than by global duration

## Goals

- Initialize a runnable project in the current workspace
- Support a local HTML/CSS/JS entry served by the tool itself
- Drive playback by preferring button clicks over JavaScript hooks
- Support JavaScript hooks as a fallback control path
- Record page-level segments based on lifecycle hooks
- Encode each segment to an intermediate MP4
- Concatenate all segment videos into a final MP4
- Produce a minimal but extensible architecture similar in layering to HyperFrames

## Non-Goals

- Seek-based rendering
- Deterministic offline timeline simulation
- Audio capture or audio muxing
- Arbitrary visual editor features
- Full metadata authoring UI
- Distributed rendering or parallel render workers

## User Decisions Captured

The design incorporates the following explicit constraints:

- Source type: local HTML files only
- Playback control: support both buttons and JS hooks, with buttons preferred by the CLI
- End condition: explicit hooks are available; recording should be hook-driven rather than duration-driven
- Segmentation model: segmented recording and final concatenation are required
- Segment boundary: page lifecycle hooks are the official segment boundary
- Page identity: page hooks carry `pageId` and `index`
- Output scope: pure video only
- Page modification allowed: the page can add a small export bridge layer

## Architecture

## High-Level Pipeline

1. CLI starts a local static file server for the provided HTML directory
2. Playwright launches Chromium and opens the served page
3. A bridge is installed so Node can observe page lifecycle events
4. CLI starts playback by:
   - Clicking the configured start button if available
   - Falling back to `window.start()` if the button path fails
5. When the page emits `page:enter`, the recorder starts a new segment capture
6. When the page emits `page:leave`, the recorder closes that segment
7. Each segment is encoded to an intermediate MP4 with `ffmpeg`
8. When the page emits `export:end`, the session closes
9. All segment MP4 files are concatenated into the final MP4

## Layered Modules

### `src/cli`

Responsibilities:

- Parse command-line arguments
- Build the export configuration
- Orchestrate the end-to-end render session
- Report progress and failures

### `src/server`

Responsibilities:

- Serve the local HTML directory over HTTP
- Resolve the requested entry file into a browser URL
- Keep implementation minimal and predictable

This layer exists because browser automation is more reliable against an HTTP origin than a raw `file://` page, especially when assets and browser restrictions are involved.

### `src/browser`

Responsibilities:

- Launch Chromium via Playwright
- Configure viewport and device scale strategy
- Open the target page
- Create a Chromium CDP session for recording
- Handle start and optional stop interactions

### `src/bridge`

Responsibilities:

- Install a bridge between the page runtime and Node
- Normalize lifecycle events from the page
- Validate event payloads before they enter the recorder state machine

This is the contract boundary between business animation code and the export tool.

### `src/recorder`

Responsibilities:

- Maintain session state
- Open and close page-scoped segments
- Capture video frames in real time for the active segment
- Persist temporary frame artifacts

The recorder is page-driven rather than time-driven.

### `src/encoder`

Responsibilities:

- Encode a single segment frame directory into an intermediate MP4
- Build a concat list in page index order
- Produce the final MP4 from all encoded segments

### `src/types`

Responsibilities:

- Event definitions
- Config types
- Segment manifest types
- Recorder state types

## Runtime Contract

## Page Controls

The page must support both of the following:

- Visible start and end buttons that the CLI can target
- JavaScript fallback hooks:
  - `window.start()`
  - `window.stop()`

The CLI behavior is:

1. Prefer clicking the configured start button
2. Fall back to `window.start()` if no clickable button is found or the click fails
3. Prefer clicking the configured end button only when an explicit stop is required by the tool
4. Otherwise rely on lifecycle completion and only use `window.stop()` as a recovery path

In the first version, normal completion is driven by lifecycle events, not by an eager stop action from the CLI.

## Bridge Events

The page exports lifecycle events to the Node process through a normalized bridge.

Required events:

- `export:start`
- `export:end`
- `page:enter`
- `page:leave`

### Event Payloads

#### `export:start`

```ts
type ExportStartEvent = {
  type: 'export:start';
};
```

#### `export:end`

```ts
type ExportEndEvent = {
  type: 'export:end';
};
```

#### `page:enter`

```ts
type PageEnterEvent = {
  type: 'page:enter';
  pageId: string;
  index: number;
};
```

#### `page:leave`

```ts
type PageLeaveEvent = {
  type: 'page:leave';
  pageId: string;
  index: number;
};
```

### Event Ordering Rules

Expected normal flow:

1. `export:start`
2. `page:enter` for page 0
3. `page:leave` for page 0
4. `page:enter` for page 1
5. `page:leave` for page 1
6. Repeat as needed
7. `export:end`

Protocol invariants:

- Only one page segment may be active at a time
- `page:leave` must match the current active page by both `pageId` and `index`
- A page must not enter twice without a matching leave
- `export:end` is only valid after all active segments have been closed

## Segment Recording Model

Each page becomes one segment.

Naming convention:

- Segment directory: `tmp/render/page-0001-intro/`
- Frame directory: `tmp/render/page-0001-intro/frames/`
- Segment video: `tmp/render/page-0001-intro.mp4`

Where:

- `0001` is derived from `index`, zero-padded
- `intro` is a sanitized version of `pageId`

The recorder starts frame capture on `page:enter` and stops on `page:leave`. Intermediate artifacts are kept on failure to simplify debugging.

## Recording Strategy

The implementation uses real-time capture from Chromium via CDP. The exact capture primitive may evolve during implementation, but the architecture assumes the recorder owns a frame stream from Chromium and converts that into image sequence artifacts for `ffmpeg`.

Key properties:

- Real-time, not virtual-time
- One active segment at a time
- Capture only while a page segment is active
- Encode per-segment before final concat

The design intentionally avoids claiming a frame-perfect offline rendering guarantee because the source page does not expose seek or frame stepping.

## Encoding Strategy

For each segment:

1. Frames are written to a dedicated directory
2. `ffmpeg` encodes them into a segment MP4

After all segments complete:

1. A concat manifest is written
2. `ffmpeg` concatenates segment MP4 files into the final MP4

The first version optimizes for correctness and debuggability over maximal throughput.

## CLI Surface

The first version exposes a minimal CLI:

```text
html-export \
  --entry demo/index.html \
  --output dist/output.mp4 \
  --width 1280 \
  --height 720 \
  --fps 30 \
  --start-selector "[data-export-start]" \
  --end-selector "[data-export-end]" \
  --timeout 60000
```

Required:

- `--entry`
- `--output`

Optional:

- `--width`
- `--height`
- `--fps`
- `--start-selector`
- `--end-selector`
- `--timeout`

Defaults can be chosen during implementation, but they must remain explicit in CLI help text.

## Project Layout

```text
demo/
  index.html
  app.js
  style.css

src/
  cli/
  server/
  browser/
  bridge/
  recorder/
  encoder/
  types/
  utils/

tests/
  unit/
  integration/
```

Additional generated directories:

```text
tmp/
  render/

dist/
```

## Demo Page Responsibilities

The included demo page should prove the contract end to end.

It should:

- Render a fixed-play animation
- Provide visible start and end controls
- Simulate multiple pages
- Emit the required lifecycle events
- Expose `window.start()` and `window.stop()`

The demo is not just a sample asset. It is the primary integration fixture for the export pipeline.

## Recorder State Machine

State model:

- `idle`
- `session-started`
- `recording-page`
- `session-ending`
- `completed`
- `failed`

State transitions:

- `idle -> session-started` on `export:start`
- `session-started -> recording-page` on `page:enter`
- `recording-page -> session-started` on `page:leave`
- `session-started -> session-ending` on `export:end`
- `session-ending -> completed` after concat succeeds
- Any state -> `failed` on protocol error, capture failure, or encode failure

Invalid transitions are treated as explicit protocol errors and should stop the session.

## Error Handling

The first version must handle these cases explicitly:

### Start control missing

- Try configured start button first
- If not found or interaction fails, call `window.start()`
- If both fail, stop the run with a clear startup error

### Page leave mismatch

If `page:leave` does not match the currently active page, fail immediately as a protocol violation.

### Page never leaves

If a page enters and no matching leave arrives before timeout, fail the run and preserve artifacts.

### Missing `export:end`

If all segments close but `export:end` never arrives, continue waiting until timeout. Do not silently treat the run as successful.

### Encoder failure

If segment encoding or final concat fails, report the command and preserve temporary artifacts for inspection.

### Missing dependencies

If Chromium, Playwright, or `ffmpeg` are unavailable, report an environment failure early and clearly.

## Testing Strategy

The implementation should follow TDD.

### Unit Tests

Focus:

- Event normalization
- Recorder state transitions
- Segment ordering
- Error conditions and invalid transitions

### Integration Tests

Focus:

- Start button preferred over JS hook
- JS hook fallback works
- Demo page produces multiple segments
- Final MP4 is written successfully

### Regression Tests

Focus:

- Timeout behavior
- Leave mismatch handling
- Missing end event behavior
- Empty segment list rejection

## Observability

The CLI should emit concise progress logs:

- Server started
- Browser launched
- Session started
- Page entered
- Segment encoded
- Page left
- Final concat completed

This is especially important because the pipeline is real-time and may run for the full animation duration.

## Open Implementation Choices

The following are intentionally left to implementation detail, because they do not change the external design:

- Exact package manager
- Exact CLI parsing library
- Exact static server library
- Exact CDP capture method and buffer handling
- Whether segment frames are written as PNG or another image format acceptable to `ffmpeg`

These choices should be made based on simplicity and reliability in the local environment.

## Recommended First Milestone

Milestone 1 should establish the entire vertical slice:

1. Minimal CLI project scaffold
2. Demo page with multiple pages and bridge events
3. Static file server
4. Browser launch and start-button interaction
5. Recorder state machine with mocked segment handling
6. Segment encoding via `ffmpeg`
7. Final concat into one MP4

After that works, iteration can improve frame capture robustness and developer ergonomics.

## Spec Self-Review

This spec is intentionally scoped to a single implementation plan:

- No seekable renderer requirements remain
- No audio or editor features are included
- Segment boundary is defined in one place only: `page:enter` and `page:leave`
- Final success requires `export:end`; segment closure alone is insufficient

The contract is explicit enough to implement without further protocol invention.
