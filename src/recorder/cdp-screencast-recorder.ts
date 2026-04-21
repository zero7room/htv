import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { buildSegmentBaseName, type SegmentDescriptor } from '../shared/segment.js';

type ScreencastPayload = {
  data: string;
  metadata?: {
    timestamp?: number;
  };
  sessionId: number;
};

type CDPSessionLike = {
  on(event: 'Page.screencastFrame', listener: (payload: ScreencastPayload) => void): void;
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
};

type RecorderOptions = {
  session: CDPSessionLike;
  tempRoot: string;
  fps?: number;
  captureInitialFrame?: () => Promise<Buffer>;
};

export class CdpScreencastRecorder {
  private readonly session: CDPSessionLike;
  private readonly tempRoot: string;
  private readonly fps: number;
  private readonly captureInitialFrame?: () => Promise<Buffer>;
  private writeQueue: Promise<void> = Promise.resolve();
  private isStopped = false;
  private activeFrameDir: string | null = null;
  private isClosingSegment = false;
  private segmentStartedAt: number | null = null;
  private frameIndex = 0;
  private lastFrame: Buffer | null = null;
  private nextFrameTimestamp: number | null = null;
  private hasInitialFrame = false;

  constructor(options: RecorderOptions) {
    this.session = options.session;
    this.tempRoot = options.tempRoot;
    this.fps = options.fps ?? 30;
    this.captureInitialFrame = options.captureInitialFrame;
  }

  async start(): Promise<void> {
    this.session.on('Page.screencastFrame', (payload) => {
      const frameDir = this.activeFrameDir;
      const shouldSkipWrite = this.isClosingSegment || this.isStopped;

      this.writeQueue = this.writeQueue.then(async () => {
        try {
          await this.session.send('Page.screencastFrameAck', {
            sessionId: payload.sessionId,
          });
        } catch (error) {
          if (this.isStopped) {
            return;
          }

          throw error;
        }

        if (!frameDir || shouldSkipWrite) {
          return;
        }

        this.lastFrame = Buffer.from(payload.data, 'base64');

        if (!this.shouldWriteFrame(payload)) {
          return;
        }

        this.frameIndex += 1;
        const fileName = `${String(this.frameIndex).padStart(6, '0')}.png`;
        await writeFile(join(frameDir, fileName), this.lastFrame);
      });
    });

    await this.session.send('Page.startScreencast', {
      format: 'png',
      everyNthFrame: 1,
      quality: 100,
    });
  }

  async openSegment(segment: SegmentDescriptor): Promise<string> {
    const segmentDir = join(this.tempRoot, buildSegmentBaseName(segment));
    const frameDir = join(segmentDir, 'frames');

    this.activeFrameDir = null;
    this.isClosingSegment = false;
    this.frameIndex = 0;
    this.lastFrame = null;
    this.nextFrameTimestamp = null;
    this.hasInitialFrame = false;

    await rm(segmentDir, { force: true, recursive: true });
    await mkdir(frameDir, { recursive: true });

    this.activeFrameDir = frameDir;
    await this.writeInitialFrameIfAvailable(frameDir);
    this.segmentStartedAt = Date.now();

    return segmentDir;
  }

  async closeSegment(): Promise<void> {
    const activeFrameDir = this.activeFrameDir;
    const segmentStartedAt = this.segmentStartedAt;
    const closedAt = Date.now();

    this.isClosingSegment = true;
    await this.writeQueue;
    await this.padSegmentToElapsedDuration({
      activeFrameDir,
      lastFrame: this.lastFrame,
      segmentStartedAt,
      closedAt,
    });
    this.activeFrameDir = null;
    this.isClosingSegment = false;
    this.segmentStartedAt = null;
    this.frameIndex = 0;
    this.lastFrame = null;
    this.nextFrameTimestamp = null;
    this.hasInitialFrame = false;
  }

  async stop(): Promise<void> {
    this.isStopped = true;
    await this.writeQueue;
    await this.session.send('Page.stopScreencast');
  }

  private async padSegmentToElapsedDuration(options: {
    activeFrameDir: string | null;
    lastFrame: Buffer | null;
    segmentStartedAt: number | null;
    closedAt: number;
  }): Promise<void> {
    if (
      !options.activeFrameDir ||
      !options.lastFrame ||
      options.segmentStartedAt === null
    ) {
      return;
    }

    const elapsedSeconds = Math.max(
      0,
      (options.closedAt - options.segmentStartedAt) / 1000,
    );
    const expectedFrameCount = Math.max(1, Math.round(elapsedSeconds * this.fps));

    while (this.frameIndex < expectedFrameCount) {
      this.frameIndex += 1;
      const fileName = `${String(this.frameIndex).padStart(6, '0')}.png`;
      await writeFile(join(options.activeFrameDir, fileName), options.lastFrame);
    }
  }

  private async writeInitialFrameIfAvailable(frameDir: string): Promise<void> {
    if (!this.captureInitialFrame) {
      return;
    }

    let initialFrame: Buffer;
    try {
      initialFrame = await this.captureInitialFrame();
    } catch {
      // Initial frame is a best-effort segment opener. If the provider fails
      // (e.g. a Playwright screenshot timeout), fall back to letting the first
      // CDP screencast frame serve as slot 1.
      return;
    }

    this.lastFrame = initialFrame;
    this.frameIndex = 1;
    this.hasInitialFrame = true;
    await writeFile(join(frameDir, '000001.png'), initialFrame);
  }

  private shouldWriteFrame(payload: ScreencastPayload): boolean {
    const timestamp = payload.metadata?.timestamp;

    if (timestamp === undefined) {
      return true;
    }

    if (this.nextFrameTimestamp === null) {
      this.nextFrameTimestamp = timestamp + (1 / this.fps);
      // Skip this CDP frame if an initial screenshot already occupies slot 1;
      // otherwise the first captured second would duplicate its opening image.
      return !this.hasInitialFrame;
    }

    if (timestamp < this.nextFrameTimestamp) {
      return false;
    }

    while (timestamp >= this.nextFrameTimestamp) {
      this.nextFrameTimestamp += 1 / this.fps;
    }

    return true;
  }
}
