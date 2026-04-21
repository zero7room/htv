# HTML Segmented Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local TypeScript CLI that serves a fixed-play HTML animation, records page-scoped video segments from Chromium via Playwright + CDP, encodes each segment with `ffmpeg`, and concatenates them into a final MP4.

**Architecture:** The project is a layered Node.js tool. A thin static server exposes the local HTML entry, Playwright launches Chromium and installs a bridge, a recorder state machine and CDP screencast recorder manage page-scoped segment capture, and an encoder module runs `ffmpeg` for per-segment encoding plus final concat. The demo page is the integration fixture and emits the `export:start`, `page:enter`, `page:leave`, and `export:end` protocol.

**Tech Stack:** Node.js 22+, TypeScript, Playwright, Chromium CDP, `ffmpeg`, Vitest

---

## Planned File Structure

### Root config

- Create: `/Users/eeo/code/test-cdp/.gitignore`
- Create: `/Users/eeo/code/test-cdp/package.json`
- Create: `/Users/eeo/code/test-cdp/tsconfig.json`
- Create: `/Users/eeo/code/test-cdp/vitest.config.ts`

### Source files

- Create: `/Users/eeo/code/test-cdp/src/cli/main.ts`
- Create: `/Users/eeo/code/test-cdp/src/cli/parse-args.ts`
- Create: `/Users/eeo/code/test-cdp/src/server/create-static-server.ts`
- Create: `/Users/eeo/code/test-cdp/src/types/export-config.ts`
- Create: `/Users/eeo/code/test-cdp/src/types/export-events.ts`
- Create: `/Users/eeo/code/test-cdp/src/bridge/normalize-event.ts`
- Create: `/Users/eeo/code/test-cdp/src/bridge/install-bridge.ts`
- Create: `/Users/eeo/code/test-cdp/src/recorder/recorder-state.ts`
- Create: `/Users/eeo/code/test-cdp/src/recorder/cdp-screencast-recorder.ts`
- Create: `/Users/eeo/code/test-cdp/src/encoder/segment-paths.ts`
- Create: `/Users/eeo/code/test-cdp/src/encoder/ffmpeg.ts`
- Create: `/Users/eeo/code/test-cdp/src/browser/session-controller.ts`
- Create: `/Users/eeo/code/test-cdp/src/browser/run-export-session.ts`

### Demo fixture

- Create: `/Users/eeo/code/test-cdp/demo/index.html`
- Create: `/Users/eeo/code/test-cdp/demo/app.js`
- Create: `/Users/eeo/code/test-cdp/demo/style.css`

### Tests

- Create: `/Users/eeo/code/test-cdp/tests/unit/bridge/normalize-event.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/recorder/recorder-state.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/encoder/ffmpeg.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/cli/parse-args.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/server/create-static-server.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/recorder/cdp-screencast-recorder.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/unit/browser/session-controller.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/integration/demo-bridge.test.ts`
- Create: `/Users/eeo/code/test-cdp/tests/integration/export-cli.test.ts`

## Task 1: Bootstrap The Repository And Tooling

**Files:**
- Create: `/Users/eeo/code/test-cdp/.gitignore`
- Create: `/Users/eeo/code/test-cdp/package.json`
- Create: `/Users/eeo/code/test-cdp/tsconfig.json`
- Create: `/Users/eeo/code/test-cdp/vitest.config.ts`

- [ ] **Step 1: Initialize Git and write the root config files**

```bash
git init
```

```gitignore
node_modules/
dist/
tmp/
coverage/
playwright-report/
test-results/
```

```json package.json
{
  "name": "html-segmented-export",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "bin": {
    "html-export": "./dist/cli/main.js"
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "render:demo": "tsx src/cli/main.ts --entry demo/index.html --output dist/demo.mp4 --width 1280 --height 720 --fps 30 --start-selector \"[data-export-start]\" --end-selector \"[data-export-end]\" --timeout 60000"
  },
  "dependencies": {
    "playwright": "^1.54.1"
  },
  "devDependencies": {
    "@types/node": "^22.15.3",
    "tsx": "^4.20.0",
    "typescript": "^5.8.3",
    "vitest": "^3.2.4"
  }
}
```

```json tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": ".",
    "outDir": "dist",
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "types": ["node", "vitest/globals"]
  },
  "include": ["src/**/*.ts", "tests/**/*.ts", "vitest.config.ts"]
}
```

```ts vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'html'],
    },
  },
});
```

- [ ] **Step 2: Install dependencies and verify the empty toolchain boots**

Run: `pnpm install`

Run: `pnpm test`

Expected: Vitest starts successfully and reports that no test files were found yet.

- [ ] **Step 3: Commit the bootstrap**

```bash
git add .gitignore package.json tsconfig.json vitest.config.ts
git commit -m "chore: bootstrap typescript render tool"
```

## Task 2: Add Export Event Types And Event Normalization

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/types/export-events.ts`
- Create: `/Users/eeo/code/test-cdp/src/bridge/normalize-event.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/bridge/normalize-event.test.ts`

- [ ] **Step 1: Write the failing bridge normalization tests**

```ts
import { describe, expect, it } from 'vitest';

import { normalizeBridgeEvent } from '../../../src/bridge/normalize-event';

describe('normalizeBridgeEvent', () => {
  it('accepts page lifecycle events with pageId and index', () => {
    expect(
      normalizeBridgeEvent({
        type: 'page:enter',
        pageId: 'intro',
        index: 0,
      }),
    ).toEqual({
      type: 'page:enter',
      pageId: 'intro',
      index: 0,
    });
  });

  it('accepts top-level export lifecycle events', () => {
    expect(normalizeBridgeEvent({ type: 'export:start' })).toEqual({
      type: 'export:start',
    });
  });

  it('rejects malformed page lifecycle events', () => {
    expect(() =>
      normalizeBridgeEvent({
        type: 'page:leave',
        pageId: '',
        index: -1,
      }),
    ).toThrow('Invalid page lifecycle event');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/unit/bridge/normalize-event.test.ts`

Expected: FAIL because `/Users/eeo/code/test-cdp/src/bridge/normalize-event.ts` does not exist yet.

- [ ] **Step 3: Write the minimal event types and normalizer**

```ts
export type ExportStartEvent = {
  type: 'export:start';
};

export type ExportEndEvent = {
  type: 'export:end';
};

export type PageEnterEvent = {
  type: 'page:enter';
  pageId: string;
  index: number;
};

export type PageLeaveEvent = {
  type: 'page:leave';
  pageId: string;
  index: number;
};

export type ExportBridgeEvent =
  | ExportStartEvent
  | ExportEndEvent
  | PageEnterEvent
  | PageLeaveEvent;
```

```ts
import type { ExportBridgeEvent } from '../types/export-events';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function normalizeBridgeEvent(input: unknown): ExportBridgeEvent {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid export event');
  }

  const event = input as Record<string, unknown>;

  if (event.type === 'export:start' || event.type === 'export:end') {
    return { type: event.type };
  }

  if (
    (event.type === 'page:enter' || event.type === 'page:leave') &&
    isNonEmptyString(event.pageId) &&
    isValidIndex(event.index)
  ) {
    return {
      type: event.type,
      pageId: event.pageId,
      index: event.index,
    };
  }

  throw new Error('Invalid page lifecycle event');
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/unit/bridge/normalize-event.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the event contract**

```bash
git add src/types/export-events.ts src/bridge/normalize-event.ts tests/unit/bridge/normalize-event.test.ts
git commit -m "feat: add export event normalization"
```

## Task 3: Add The Recorder State Machine

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/recorder/recorder-state.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/recorder/recorder-state.test.ts`

- [ ] **Step 1: Write the failing recorder state tests**

```ts
import { describe, expect, it } from 'vitest';

import { applyRecorderEvent, createRecorderState } from '../../../src/recorder/recorder-state';

describe('recorder state', () => {
  it('walks a complete happy-path session', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, { type: 'page:enter', pageId: 'intro', index: 0 });
    state = applyRecorderEvent(state, { type: 'page:leave', pageId: 'intro', index: 0 });
    state = applyRecorderEvent(state, { type: 'export:end' });

    expect(state.status).toBe('session-ending');
    expect(state.segments).toEqual([{ pageId: 'intro', index: 0 }]);
  });

  it('rejects a mismatched page leave event', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, { type: 'page:enter', pageId: 'intro', index: 0 });

    expect(() =>
      applyRecorderEvent(state, { type: 'page:leave', pageId: 'outro', index: 1 }),
    ).toThrow('Active segment does not match page:leave event');
  });

  it('rejects export:end while a page segment is still active', () => {
    let state = createRecorderState();

    state = applyRecorderEvent(state, { type: 'export:start' });
    state = applyRecorderEvent(state, { type: 'page:enter', pageId: 'intro', index: 0 });

    expect(() => applyRecorderEvent(state, { type: 'export:end' })).toThrow(
      'Cannot end export while a page segment is active',
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/unit/recorder/recorder-state.test.ts`

Expected: FAIL because `/Users/eeo/code/test-cdp/src/recorder/recorder-state.ts` does not exist yet.

- [ ] **Step 3: Write the minimal recorder state machine**

```ts
import type { ExportBridgeEvent, PageEnterEvent } from '../types/export-events';

export type SegmentDescriptor = {
  pageId: string;
  index: number;
};

export type RecorderStatus =
  | 'idle'
  | 'session-started'
  | 'recording-page'
  | 'session-ending'
  | 'completed'
  | 'failed';

export type RecorderState = {
  status: RecorderStatus;
  activeSegment: SegmentDescriptor | null;
  segments: SegmentDescriptor[];
};

export function createRecorderState(): RecorderState {
  return {
    status: 'idle',
    activeSegment: null,
    segments: [],
  };
}

function toSegment(event: PageEnterEvent): SegmentDescriptor {
  return {
    pageId: event.pageId,
    index: event.index,
  };
}

export function applyRecorderEvent(
  state: RecorderState,
  event: ExportBridgeEvent,
): RecorderState {
  if (event.type === 'export:start') {
    if (state.status !== 'idle') {
      throw new Error('Export has already started');
    }

    return {
      ...state,
      status: 'session-started',
    };
  }

  if (event.type === 'page:enter') {
    if (state.activeSegment) {
      throw new Error('Cannot enter a new page while another page is active');
    }

    return {
      ...state,
      status: 'recording-page',
      activeSegment: toSegment(event),
    };
  }

  if (event.type === 'page:leave') {
    if (
      !state.activeSegment ||
      state.activeSegment.pageId !== event.pageId ||
      state.activeSegment.index !== event.index
    ) {
      throw new Error('Active segment does not match page:leave event');
    }

    return {
      ...state,
      status: 'session-started',
      activeSegment: null,
      segments: [...state.segments, state.activeSegment],
    };
  }

  if (event.type === 'export:end') {
    if (state.activeSegment) {
      throw new Error('Cannot end export while a page segment is active');
    }

    return {
      ...state,
      status: 'session-ending',
    };
  }

  return state;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/unit/recorder/recorder-state.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the recorder state machine**

```bash
git add src/recorder/recorder-state.ts tests/unit/recorder/recorder-state.test.ts
git commit -m "feat: add recorder state machine"
```

## Task 4: Add Segment Naming And FFmpeg Command Builders

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/encoder/segment-paths.ts`
- Create: `/Users/eeo/code/test-cdp/src/encoder/ffmpeg.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/encoder/ffmpeg.test.ts`

- [ ] **Step 1: Write the failing encoder helper tests**

```ts
import { describe, expect, it } from 'vitest';

import {
  buildConcatManifest,
  buildEncodeSegmentArgs,
} from '../../../src/encoder/ffmpeg';
import { buildSegmentBaseName } from '../../../src/encoder/segment-paths';

describe('segment naming and ffmpeg helpers', () => {
  it('builds stable page-scoped segment base names', () => {
    expect(buildSegmentBaseName({ pageId: 'Intro Slide', index: 1 })).toBe(
      'page-0001-intro-slide',
    );
  });

  it('builds ffmpeg arguments for segment encoding', () => {
    expect(
      buildEncodeSegmentArgs({
        fps: 30,
        framePattern: '/tmp/page-0001-intro/frames/%06d.png',
        outputPath: '/tmp/page-0001-intro.mp4',
      }),
    ).toEqual([
      '-y',
      '-framerate',
      '30',
      '-i',
      '/tmp/page-0001-intro/frames/%06d.png',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '/tmp/page-0001-intro.mp4',
    ]);
  });

  it('builds concat manifests in page index order', () => {
    expect(
      buildConcatManifest([
        { index: 1, videoPath: '/tmp/page-0001-intro.mp4' },
        { index: 0, videoPath: '/tmp/page-0000-cover.mp4' },
      ]),
    ).toBe("file '/tmp/page-0000-cover.mp4'\nfile '/tmp/page-0001-intro.mp4'\n");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/unit/encoder/ffmpeg.test.ts`

Expected: FAIL because the encoder helpers do not exist yet.

- [ ] **Step 3: Write the segment path builder and ffmpeg helpers**

```ts
import type { SegmentDescriptor } from '../recorder/recorder-state';

function sanitizePageId(pageId: string): string {
  return pageId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildSegmentBaseName(segment: SegmentDescriptor): string {
  const index = String(segment.index).padStart(4, '0');
  const pageId = sanitizePageId(segment.pageId);

  return `page-${index}-${pageId}`;
}
```

```ts
export type EncodeSegmentOptions = {
  fps: number;
  framePattern: string;
  outputPath: string;
};

export type ConcatSegment = {
  index: number;
  videoPath: string;
};

export function buildEncodeSegmentArgs(options: EncodeSegmentOptions): string[] {
  return [
    '-y',
    '-framerate',
    String(options.fps),
    '-i',
    options.framePattern,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    options.outputPath,
  ];
}

export function buildConcatManifest(segments: ConcatSegment[]): string {
  return segments
    .slice()
    .sort((left, right) => left.index - right.index)
    .map((segment) => `file '${segment.videoPath}'`)
    .join('\n')
    .concat('\n');
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/unit/encoder/ffmpeg.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the encoder helpers**

```bash
git add src/encoder/segment-paths.ts src/encoder/ffmpeg.ts tests/unit/encoder/ffmpeg.test.ts
git commit -m "feat: add segment path and ffmpeg helpers"
```

## Task 5: Add CLI Argument Parsing And The Static Server

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/types/export-config.ts`
- Create: `/Users/eeo/code/test-cdp/src/cli/parse-args.ts`
- Create: `/Users/eeo/code/test-cdp/src/server/create-static-server.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/cli/parse-args.test.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/server/create-static-server.test.ts`

- [ ] **Step 1: Write the failing CLI parsing and static server tests**

```ts
import { describe, expect, it } from 'vitest';

import { parseArgs } from '../../../src/cli/parse-args';

describe('parseArgs', () => {
  it('reads the required entry and output flags', () => {
    expect(
      parseArgs([
        '--entry',
        'demo/index.html',
        '--output',
        'dist/demo.mp4',
      ]),
    ).toMatchObject({
      entry: 'demo/index.html',
      output: 'dist/demo.mp4',
      width: 1280,
      height: 720,
      fps: 30,
      timeout: 60000,
    });
  });

  it('fails when entry is missing', () => {
    expect(() => parseArgs(['--output', 'dist/demo.mp4'])).toThrow('--entry is required');
  });
});
```

```ts
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { afterEach, describe, expect, it } from 'vitest';

import { createStaticServer } from '../../../src/server/create-static-server';

describe('createStaticServer', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    await Promise.all(closers.splice(0).map((close) => close()));
  });

  it('serves files from the provided root directory', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-'));
    await writeFile(join(rootDir, 'index.html'), '<h1>hello</h1>');

    const server = await createStaticServer(rootDir);
    closers.push(server.close);

    const response = await fetch(`${server.origin}/index.html`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('hello');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test tests/unit/cli/parse-args.test.ts tests/unit/server/create-static-server.test.ts`

Expected: FAIL because the config parser and static server do not exist yet.

- [ ] **Step 3: Write the config type, parser, and static server**

```ts
export type ExportConfig = {
  entry: string;
  output: string;
  width: number;
  height: number;
  fps: number;
  startSelector: string;
  endSelector: string;
  timeout: number;
};
```

```ts
import type { ExportConfig } from '../types/export-config';

const DEFAULTS = {
  width: 1280,
  height: 720,
  fps: 30,
  startSelector: '[data-export-start]',
  endSelector: '[data-export-end]',
  timeout: 60_000,
};

export function parseArgs(argv: string[]): ExportConfig {
  const values = new Map<string, string>();

  for (let index = 0; index < argv.length; index += 2) {
    values.set(argv[index]!, argv[index + 1]!);
  }

  const entry = values.get('--entry');
  const output = values.get('--output');

  if (!entry) {
    throw new Error('--entry is required');
  }

  if (!output) {
    throw new Error('--output is required');
  }

  return {
    entry,
    output,
    width: Number(values.get('--width') ?? DEFAULTS.width),
    height: Number(values.get('--height') ?? DEFAULTS.height),
    fps: Number(values.get('--fps') ?? DEFAULTS.fps),
    startSelector: values.get('--start-selector') ?? DEFAULTS.startSelector,
    endSelector: values.get('--end-selector') ?? DEFAULTS.endSelector,
    timeout: Number(values.get('--timeout') ?? DEFAULTS.timeout),
  };
}
```

```ts
import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export async function createStaticServer(rootDir: string) {
  const safeRoot = resolve(rootDir);

  const server = createServer(async (request, response) => {
    const pathname = request.url === '/' ? '/index.html' : request.url ?? '/index.html';
    const filePath = resolve(join(safeRoot, pathname));

    if (!filePath.startsWith(safeRoot)) {
      response.statusCode = 403;
      response.end('Forbidden');
      return;
    }

    try {
      await access(filePath);
    } catch {
      response.statusCode = 404;
      response.end('Not Found');
      return;
    }

    response.setHeader('Content-Type', MIME_TYPES[extname(filePath)] ?? 'application/octet-stream');
    createReadStream(filePath).pipe(response);
  });

  await new Promise<void>((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => resolvePromise());
  });

  const address = server.address();

  if (!address || typeof address === 'string') {
    throw new Error('Could not determine server address');
  }

  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: async () =>
      new Promise<void>((resolvePromise, rejectPromise) => {
        server.close((error) => {
          if (error) {
            rejectPromise(error);
            return;
          }

          resolvePromise();
        });
      }),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test tests/unit/cli/parse-args.test.ts tests/unit/server/create-static-server.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the server and parser**

```bash
git add src/types/export-config.ts src/cli/parse-args.ts src/server/create-static-server.ts tests/unit/cli/parse-args.test.ts tests/unit/server/create-static-server.test.ts
git commit -m "feat: add cli parsing and static server"
```

## Task 6: Add The Browser Bridge And Demo Page Fixture

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/bridge/install-bridge.ts`
- Create: `/Users/eeo/code/test-cdp/demo/index.html`
- Create: `/Users/eeo/code/test-cdp/demo/app.js`
- Create: `/Users/eeo/code/test-cdp/demo/style.css`
- Test: `/Users/eeo/code/test-cdp/tests/integration/demo-bridge.test.ts`

- [ ] **Step 1: Write the failing Playwright integration test for the demo bridge**

```ts
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
import { afterEach, describe, expect, it } from 'vitest';

import { installBridge } from '../../src/bridge/install-bridge';
import { createStaticServer } from '../../src/server/create-static-server';
import type { ExportBridgeEvent } from '../../src/types/export-events';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '../..');

describe('demo export bridge', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    await Promise.all(closers.splice(0).map((close) => close()));
  });

  it('emits the expected lifecycle events when the start button is clicked', async () => {
    const server = await createStaticServer(resolve(projectRoot, 'demo'));
    closers.push(server.close);

    const browser = await chromium.launch();
    closers.push(() => browser.close());

    const page = await browser.newPage();
    const events: ExportBridgeEvent[] = [];

    await installBridge(page, (event) => {
      events.push(event);
    });

    await page.goto(`${server.origin}/index.html`);
    await page.click('[data-export-start]');
    await page.waitForTimeout(1300);

    expect(events).toEqual([
      { type: 'export:start' },
      { type: 'page:enter', pageId: 'cover', index: 0 },
      { type: 'page:leave', pageId: 'cover', index: 0 },
      { type: 'page:enter', pageId: 'summary', index: 1 },
      { type: 'page:leave', pageId: 'summary', index: 1 },
      { type: 'export:end' },
    ]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/integration/demo-bridge.test.ts`

Expected: FAIL because the bridge installer and demo files do not exist yet.

- [ ] **Step 3: Write the bridge installer and the demo fixture**

```ts
import type { Page } from 'playwright';

import type { ExportBridgeEvent } from '../types/export-events';
import { normalizeBridgeEvent } from './normalize-event';

type EventCallback = (event: ExportBridgeEvent) => void | Promise<void>;

export async function installBridge(page: Page, onEvent: EventCallback): Promise<void> {
  await page.exposeFunction('__codexOnExportEvent', async (input: unknown) => {
    await onEvent(normalizeBridgeEvent(input));
  });

  await page.addInitScript(() => {
    const scope = window as typeof window & {
      __codexOnExportEvent?: (event: unknown) => Promise<void>;
      __EXPORT_RECORDER__?: { emit: (event: unknown) => void };
    };

    scope.__EXPORT_RECORDER__ = {
      emit(event: unknown) {
        window.dispatchEvent(new CustomEvent('codex:export-event', { detail: event }));
        void scope.__codexOnExportEvent?.(event);
      },
    };
  });
}
```

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Segmented Export Demo</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <main class="stage">
      <section class="page is-active" data-page-id="cover">
        <h1>Cover</h1>
        <p>Fixed-play page transition demo.</p>
      </section>
      <section class="page" data-page-id="summary">
        <h1>Summary</h1>
        <p>Second page for segment splitting.</p>
      </section>
      <div class="controls">
        <button data-export-start type="button">Start</button>
        <button data-export-end type="button">End</button>
      </div>
    </main>
    <script type="module" src="./app.js"></script>
  </body>
</html>
```

```css
html,
body {
  margin: 0;
  min-height: 100%;
  background: radial-gradient(circle at top, #19324d 0%, #08111b 70%);
  color: #f3f7fb;
  font-family: "Avenir Next", "Helvetica Neue", sans-serif;
}

.stage {
  min-height: 100vh;
  display: grid;
  place-items: center;
  gap: 24px;
}

.page {
  width: 960px;
  min-height: 540px;
  padding: 64px;
  border-radius: 32px;
  background: rgba(255, 255, 255, 0.08);
  opacity: 0;
  transform: translateY(24px) scale(0.98);
  transition: opacity 200ms linear, transform 200ms linear;
}

.page.is-active {
  opacity: 1;
  transform: translateY(0) scale(1);
}

.controls {
  display: flex;
  gap: 12px;
}
```

```js
const pages = [
  { id: 'cover', index: 0, duration: 450 },
  { id: 'summary', index: 1, duration: 450 },
];

const pageElements = Array.from(document.querySelectorAll('.page'));
const startButton = document.querySelector('[data-export-start]');
const endButton = document.querySelector('[data-export-end]');

let running = false;
let stopRequested = false;

function emit(event) {
  window.__EXPORT_RECORDER__?.emit(event);
}

function showPage(pageId) {
  for (const element of pageElements) {
    element.classList.toggle('is-active', element.dataset.pageId === pageId);
  }
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

window.start = async function start() {
  if (running) {
    return;
  }

  running = true;
  stopRequested = false;
  emit({ type: 'export:start' });

  for (const page of pages) {
    if (stopRequested) {
      break;
    }

    showPage(page.id);
    emit({ type: 'page:enter', pageId: page.id, index: page.index });
    await wait(page.duration);
    emit({ type: 'page:leave', pageId: page.id, index: page.index });
  }

  emit({ type: 'export:end' });
  running = false;
}

window.stop = function stop() {
  stopRequested = true;
};

startButton?.addEventListener('click', () => {
  void window.start();
});

endButton?.addEventListener('click', () => {
  window.stop();
});
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/integration/demo-bridge.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the demo and bridge**

```bash
git add src/bridge/install-bridge.ts demo/index.html demo/app.js demo/style.css tests/integration/demo-bridge.test.ts
git commit -m "feat: add browser bridge and demo fixture"
```

## Task 7: Add The CDP Screencast Recorder

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/recorder/cdp-screencast-recorder.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/recorder/cdp-screencast-recorder.test.ts`

- [ ] **Step 1: Write the failing CDP recorder tests**

```ts
import { EventEmitter } from 'node:events';
import { mkdtemp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { describe, expect, it } from 'vitest';

import { CdpScreencastRecorder } from '../../../src/recorder/cdp-screencast-recorder';

class FakeCDPSession extends EventEmitter {
  public readonly calls: Array<{ method: string; params?: Record<string, unknown> }> = [];

  async send(method: string, params?: Record<string, unknown>) {
    this.calls.push({ method, params });
    return {};
  }
}

describe('CdpScreencastRecorder', () => {
  it('writes frames only while a segment is active and acknowledges every frame', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 30,
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    session.emit('Page.screencastFrame', {
      data: Buffer.from('frame-one').toString('base64'),
      sessionId: 1,
    });

    await recorder.closeSegment();

    session.emit('Page.screencastFrame', {
      data: Buffer.from('frame-two').toString('base64'),
      sessionId: 2,
    });

    await recorder.stop();

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toEqual(['000001.png']);
    expect(session.calls).toContainEqual({
      method: 'Page.screencastFrameAck',
      params: { sessionId: 1 },
    });
    expect(session.calls).toContainEqual({
      method: 'Page.screencastFrameAck',
      params: { sessionId: 2 },
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/unit/recorder/cdp-screencast-recorder.test.ts`

Expected: FAIL because the CDP screencast recorder does not exist yet.

- [ ] **Step 3: Write the minimal CDP screencast recorder**

```ts
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { buildSegmentBaseName } from '../encoder/segment-paths';
import type { SegmentDescriptor } from './recorder-state';

type ScreencastPayload = {
  data: string;
  sessionId: number;
};

type CDPSessionLike = {
  on(event: 'Page.screencastFrame', listener: (payload: ScreencastPayload) => void): void;
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
};

type RecorderOptions = {
  session: CDPSessionLike;
  tempRoot: string;
  fps: number;
};

export class CdpScreencastRecorder {
  private readonly session: CDPSessionLike;
  private readonly tempRoot: string;
  private readonly fps: number;
  private writeQueue: Promise<void> = Promise.resolve();
  private activeFrameDir: string | null = null;
  private frameIndex = 0;

  constructor(options: RecorderOptions) {
    this.session = options.session;
    this.tempRoot = options.tempRoot;
    this.fps = options.fps;
  }

  async start(): Promise<void> {
    this.session.on('Page.screencastFrame', (payload) => {
      this.writeQueue = this.writeQueue.then(async () => {
        await this.session.send('Page.screencastFrameAck', { sessionId: payload.sessionId });

        if (!this.activeFrameDir) {
          return;
        }

        this.frameIndex += 1;
        const fileName = `${String(this.frameIndex).padStart(6, '0')}.png`;
        await writeFile(join(this.activeFrameDir, fileName), Buffer.from(payload.data, 'base64'));
      });
    });

    await this.session.send('Page.startScreencast', {
      format: 'png',
      everyNthFrame: 1,
      quality: 100,
      maxWidth: 0,
      maxHeight: 0,
    });
  }

  async openSegment(segment: SegmentDescriptor): Promise<string> {
    const segmentDir = join(this.tempRoot, buildSegmentBaseName(segment));
    this.activeFrameDir = join(segmentDir, 'frames');
    this.frameIndex = 0;
    await mkdir(this.activeFrameDir, { recursive: true });
    return segmentDir;
  }

  async closeSegment(): Promise<void> {
    await this.writeQueue;
    this.activeFrameDir = null;
    this.frameIndex = 0;
  }

  async stop(): Promise<void> {
    await this.writeQueue;
    await this.session.send('Page.stopScreencast');
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/unit/recorder/cdp-screencast-recorder.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the CDP recorder**

```bash
git add src/recorder/cdp-screencast-recorder.ts tests/unit/recorder/cdp-screencast-recorder.test.ts
git commit -m "feat: add cdp screencast recorder"
```

## Task 8: Add Session Orchestration

**Files:**
- Create: `/Users/eeo/code/test-cdp/src/browser/session-controller.ts`
- Create: `/Users/eeo/code/test-cdp/src/browser/run-export-session.ts`
- Test: `/Users/eeo/code/test-cdp/tests/unit/browser/session-controller.test.ts`

- [ ] **Step 1: Write the failing session controller tests**

```ts
import { describe, expect, it, vi } from 'vitest';

import { createSessionController } from '../../../src/browser/session-controller';

describe('session controller', () => {
  it('opens segments, encodes them, and concatenates on export:end', async () => {
    const recorder = {
      openSegment: vi.fn(async () => '/tmp/page-0000-cover'),
      closeSegment: vi.fn(async () => {}),
    };
    const encoder = {
      encodeSegment: vi.fn(async () => '/tmp/page-0000-cover.mp4'),
      concatSegments: vi.fn(async () => '/tmp/output.mp4'),
    };

    const controller = createSessionController({
      recorder,
      encoder,
      fps: 30,
      outputPath: '/tmp/output.mp4',
    });

    await controller.handleEvent({ type: 'export:start' });
    await controller.handleEvent({ type: 'page:enter', pageId: 'cover', index: 0 });
    await controller.handleEvent({ type: 'page:leave', pageId: 'cover', index: 0 });
    await controller.handleEvent({ type: 'export:end' });

    expect(recorder.openSegment).toHaveBeenCalledWith({ pageId: 'cover', index: 0 });
    expect(encoder.encodeSegment).toHaveBeenCalledWith({
      fps: 30,
      segment: { pageId: 'cover', index: 0 },
      segmentDir: '/tmp/page-0000-cover',
    });
    expect(encoder.concatSegments).toHaveBeenCalledWith({
      outputPath: '/tmp/output.mp4',
      segments: [{ index: 0, videoPath: '/tmp/page-0000-cover.mp4' }],
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/unit/browser/session-controller.test.ts`

Expected: FAIL because the session controller does not exist yet.

- [ ] **Step 3: Write the session controller and browser runner**

```ts
import type { ExportBridgeEvent } from '../types/export-events';
import { applyRecorderEvent, createRecorderState, type SegmentDescriptor } from '../recorder/recorder-state';

type RecorderPort = {
  openSegment(segment: SegmentDescriptor): Promise<string>;
  closeSegment(): Promise<void>;
};

type EncoderPort = {
  encodeSegment(options: {
    fps: number;
    segment: SegmentDescriptor;
    segmentDir: string;
  }): Promise<string>;
  concatSegments(options: {
    outputPath: string;
    segments: Array<{ index: number; videoPath: string }>;
  }): Promise<string>;
};

type ControllerOptions = {
  recorder: RecorderPort;
  encoder: EncoderPort;
  fps: number;
  outputPath: string;
};

export function createSessionController(options: ControllerOptions) {
  let state = createRecorderState();
  let activeSegmentDir: string | null = null;
  const encodedSegments: Array<{ index: number; videoPath: string }> = [];

  return {
    async handleEvent(event: ExportBridgeEvent): Promise<void> {
      state = applyRecorderEvent(state, event);

      if (event.type === 'page:enter') {
        activeSegmentDir = await options.recorder.openSegment({
          pageId: event.pageId,
          index: event.index,
        });
        return;
      }

      if (event.type === 'page:leave') {
        const segment = {
          pageId: event.pageId,
          index: event.index,
        };

        await options.recorder.closeSegment();
        const videoPath = await options.encoder.encodeSegment({
          fps: options.fps,
          segment,
          segmentDir: activeSegmentDir ?? '',
        });

        encodedSegments.push({
          index: event.index,
          videoPath,
        });

        activeSegmentDir = null;
        return;
      }

      if (event.type === 'export:end') {
        await options.encoder.concatSegments({
          outputPath: options.outputPath,
          segments: encodedSegments,
        });
      }
    },
  };
}
```

```ts
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { chromium } from 'playwright';

import { installBridge } from '../bridge/install-bridge';
import type { ExportConfig } from '../types/export-config';
import { createSessionController } from './session-controller';

type RunExportSessionDependencies = {
  createRecorder: (page: Awaited<ReturnType<typeof chromium.launch>> extends never ? never : any) => Promise<{
    start(): Promise<void>;
    stop(): Promise<void>;
    openSegment(segment: { pageId: string; index: number }): Promise<string>;
    closeSegment(): Promise<void>;
  }>;
  encoder: {
    encodeSegment(options: {
      fps: number;
      segment: { pageId: string; index: number };
      segmentDir: string;
    }): Promise<string>;
    concatSegments(options: {
      outputPath: string;
      segments: Array<{ index: number; videoPath: string }>;
    }): Promise<string>;
  };
};

export async function runExportSession(
  config: ExportConfig,
  pageUrl: string,
  dependencies: RunExportSessionDependencies,
): Promise<void> {
  await mkdir(dirname(resolve(config.output)), { recursive: true });

  const browser = await chromium.launch();

  try {
    const page = await browser.newPage({
      viewport: {
        width: config.width,
        height: config.height,
      },
    });

    const recorder = await dependencies.createRecorder(page);
    const controller = createSessionController({
      recorder,
      encoder: dependencies.encoder,
      fps: config.fps,
      outputPath: resolve(config.output),
    });

    await installBridge(page, (event) => controller.handleEvent(event));
    await page.goto(pageUrl);
    await recorder.start();

    const startButton = page.locator(config.startSelector).first();

    if (await startButton.count()) {
      await startButton.click();
    } else {
      await page.evaluate(() => window.start());
    }

    await page.waitForTimeout(config.timeout);
    await recorder.stop();
  } finally {
    await browser.close();
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test tests/unit/browser/session-controller.test.ts`

Expected: PASS

- [ ] **Step 5: Commit the session orchestration**

```bash
git add src/browser/session-controller.ts src/browser/run-export-session.ts tests/unit/browser/session-controller.test.ts
git commit -m "feat: add export session orchestration"
```

## Task 9: Add The FFmpeg Executor And End-To-End CLI Export

**Files:**
- Modify: `/Users/eeo/code/test-cdp/src/encoder/ffmpeg.ts`
- Create: `/Users/eeo/code/test-cdp/src/cli/main.ts`
- Test: `/Users/eeo/code/test-cdp/tests/integration/export-cli.test.ts`

- [ ] **Step 1: Write the failing end-to-end CLI export test**

```ts
import { access, mkdtemp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '../..');

describe('html-export CLI', () => {
  it('renders the demo page into a final mp4', async () => {
    const tempDir = await mkdtemp(resolve(tmpdir(), 'html-export-cli-'));
    const outputPath = resolve(tempDir, 'demo.mp4');

    await execFileAsync(
      'pnpm',
      [
        'tsx',
        'src/cli/main.ts',
        '--entry',
        'demo/index.html',
        '--output',
        outputPath,
        '--width',
        '1280',
        '--height',
        '720',
        '--fps',
        '30',
        '--timeout',
        '2500',
      ],
      { cwd: projectRoot },
    );

    await expect(access(outputPath)).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test tests/integration/export-cli.test.ts`

Expected: FAIL because the CLI entry point and `ffmpeg` executor are not wired yet.

- [ ] **Step 3: Extend the encoder with execution helpers and add the CLI entry**

```ts
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type EncodeSegmentOptions = {
  fps: number;
  framePattern: string;
  outputPath: string;
};

export type ConcatSegment = {
  index: number;
  videoPath: string;
};

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, {
      stdio: 'inherit',
    });

    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`ffmpeg exited with code ${code}`));
    });
  });
}

export function buildEncodeSegmentArgs(options: EncodeSegmentOptions): string[] {
  return [
    '-y',
    '-framerate',
    String(options.fps),
    '-i',
    options.framePattern,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    options.outputPath,
  ];
}

export function buildConcatManifest(segments: ConcatSegment[]): string {
  return segments
    .slice()
    .sort((left, right) => left.index - right.index)
    .map((segment) => `file '${segment.videoPath}'`)
    .join('\n')
    .concat('\n');
}

export async function encodeSegment(options: {
  fps: number;
  segment: { pageId: string; index: number };
  segmentDir: string;
}): Promise<string> {
  const outputPath = `${options.segmentDir}.mp4`;

  await runFfmpeg(
    buildEncodeSegmentArgs({
      fps: options.fps,
      framePattern: join(options.segmentDir, 'frames', '%06d.png'),
      outputPath,
    }),
  );

  return outputPath;
}

export async function concatSegments(options: {
  outputPath: string;
  segments: ConcatSegment[];
}): Promise<string> {
  const manifestPath = join(
    options.segments[0]?.videoPath ? options.segments[0].videoPath + '.manifest' : process.cwd(),
    '..',
    'concat.txt',
  );

  await writeFile(manifestPath, buildConcatManifest(options.segments), 'utf8');
  await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', manifestPath, '-c', 'copy', options.outputPath]);

  return options.outputPath;
}
```

```ts
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { parseArgs } from './parse-args';
import { createStaticServer } from '../server/create-static-server';
import { encodeSegment, concatSegments } from '../encoder/ffmpeg';
import { CdpScreencastRecorder } from '../recorder/cdp-screencast-recorder';
import { runExportSession } from '../browser/run-export-session';

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const entryPath = resolve(config.entry);
  const rootDir = dirname(entryPath);
  const server = await createStaticServer(rootDir);

  try {
    await mkdir(dirname(resolve(config.output)), { recursive: true });

    await runExportSession(
      config,
      `${server.origin}/${entryPath.split('/').pop()}`,
      {
        createRecorder: async (page) => {
          const session = await page.context().newCDPSession(page);

          return new CdpScreencastRecorder({
            session,
            tempRoot: resolve('tmp/render'),
            fps: config.fps,
          });
        },
        encoder: {
          encodeSegment,
          concatSegments,
        },
      },
    );
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

- [ ] **Step 4: Run the full test suite and build**

Run: `pnpm test`

Expected: PASS

Run: `pnpm build`

Expected: PASS

- [ ] **Step 5: Commit the vertical slice**

```bash
git add src/encoder/ffmpeg.ts src/cli/main.ts tests/integration/export-cli.test.ts
git commit -m "feat: add end-to-end html video export cli"
```

## Self-Review

### Spec coverage

- Static local HTML serving: Task 5
- Button-first start control with JS fallback: Tasks 6, 8, 9
- Page-level `page:enter` and `page:leave` segmentation: Tasks 2, 3, 6, 8
- Real-time CDP frame capture: Task 7
- Per-segment encoding plus final concat: Tasks 4 and 9
- Pure video only: Tasks 4, 7, 9
- Demo fixture and integration validation: Tasks 6 and 9

No spec sections are left without a task.

### Placeholder scan

- No `TODO`, `TBD`, or “appropriate handling” placeholders remain.
- Every task names exact files.
- Every code step includes concrete code.

### Type consistency

- Event names are consistent across tasks: `export:start`, `export:end`, `page:enter`, `page:leave`
- Segment identity is consistently `pageId` plus `index`
- Session controller and encoder ports use the same segment shape across tasks

## Execution Handoff

Plan complete and saved to `/Users/eeo/code/test-cdp/docs/superpowers/plans/2026-04-20-html-segmented-export.md`.

Two execution options:

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

In this environment I can only use subagents if you explicitly ask for them. Otherwise I will continue inline.
