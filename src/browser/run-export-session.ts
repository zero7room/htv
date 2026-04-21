import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { chromium, type Page } from 'playwright';

import { installBridge } from '../bridge/install-bridge.js';
import type { concatSegments, encodeSegment } from '../encoder/ffmpeg.js';
import { createSessionController } from './session-controller.js';
import type { ExportConfig } from '../types/export-config.js';

type RecorderInstance = {
  start(): Promise<void>;
  stop(): Promise<void>;
  openSegment(segment: { pageId: string; index: number }): Promise<string>;
  closeSegment(): Promise<void>;
};

type CreateRecorderContext = {
  page: Page;
  tempRoot: string;
};

type RunExportSessionDependencies = {
  createRecorder: (context: CreateRecorderContext) => Promise<RecorderInstance>;
  encoder: {
    encodeSegment: typeof encodeSegment;
    concatSegments: typeof concatSegments;
  };
  executablePath?: string;
};

export async function runExportSession(
  config: ExportConfig,
  pageUrl: string,
  dependencies: RunExportSessionDependencies,
): Promise<void> {
  await mkdir(dirname(resolve(config.output)), { recursive: true });

  const tempRoot = resolve('tmp/render', randomUUID());
  await mkdir(tempRoot, { recursive: true });

  const browser = await chromium.launch({
    executablePath: dependencies.executablePath,
    headless: true,
  });
  let recorder: RecorderInstance | null = null;

  try {
    const page = await browser.newPage({
      viewport: {
        width: config.width,
        height: config.height,
      },
    });

    recorder = await dependencies.createRecorder({ page, tempRoot });
    const controller = createSessionController({
      recorder,
      encoder: {
        encodeSegment: async ({ fps, segmentDir }) =>
          dependencies.encoder.encodeSegment({ fps, segmentDir }),
        concatSegments: async ({ outputPath, segments }) =>
          dependencies.encoder.concatSegments({
            outputPath,
            segments,
            tempDir: tempRoot,
          }),
      },
      fps: config.fps,
      outputPath: resolve(config.output),
      onSegmentEncoded: config.keepArtifacts
        ? undefined
        : async (segmentDir) => {
            await rm(segmentDir, { force: true, recursive: true });
          },
    });

    await installBridge(page, (event) => controller.handleEvent(event));
    await page.goto(pageUrl, { waitUntil: 'networkidle' });
    await recorder.start();

    await triggerExportStart(page, config.startSelector);

    await waitWithTimeout(
      controller.waitForCompletion(),
      config.timeout,
      `Export did not complete within ${config.timeout}ms`,
    );

    await recorder.stop();
    recorder = null;

    if (!config.keepArtifacts) {
      await rm(tempRoot, { force: true, recursive: true });
    }
  } finally {
    if (recorder) {
      await recorder.stop();
    }

    await browser.close();
  }
}

async function triggerExportStart(page: Page, selector: string): Promise<void> {
  const button = page.locator(selector).first();

  if ((await button.count()) > 0) {
    try {
      await button.click();
      return;
    } catch {
      // Button matched but could not be clicked (stale, covered, off-screen).
      // Fall through to window.start() so the page can still drive itself.
    }
  }

  await page.evaluate(() => {
    const scope = window as typeof window & { start?: () => Promise<void> | void };
    if (typeof scope.start !== 'function') {
      throw new Error('No start trigger available: selector did not match and window.start is not defined');
    }
    return scope.start();
  });
}

async function waitWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
