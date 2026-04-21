import { applyRecorderEvent, createRecorderState } from '../recorder/recorder-state.js';
import type { SegmentDescriptor } from '../shared/segment.js';
import type { ExportBridgeEvent } from '../types/export-events.js';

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
  onSegmentEncoded?: (segmentDir: string) => Promise<void>;
};

export function createSessionController(options: ControllerOptions) {
  let state = createRecorderState();
  let activeSegmentDir: string | null = null;
  const encodedSegments: Array<{ index: number; videoPath: string }> = [];
  const pendingEncodes: Array<Promise<void>> = [];
  let eventChain: Promise<void> = Promise.resolve();

  let resolveSession!: () => void;
  let rejectSession!: (err: unknown) => void;
  const sessionCompletion = new Promise<void>((resolve, reject) => {
    resolveSession = resolve;
    rejectSession = reject;
  });
  // Silence unhandled-rejection noise: consumers that care await the promise,
  // but tests and early error paths may not attach a handler in time.
  sessionCompletion.catch(() => {});
  let sessionSettled = false;

  function settleResolve(): void {
    if (sessionSettled) return;
    sessionSettled = true;
    resolveSession();
  }

  function settleReject(err: unknown): void {
    if (sessionSettled) return;
    sessionSettled = true;
    rejectSession(err);
  }

  async function runEncodeAndCleanup(
    segment: SegmentDescriptor,
    segmentDir: string,
  ): Promise<void> {
    const videoPath = await options.encoder.encodeSegment({
      fps: options.fps,
      segment,
      segmentDir,
    });

    encodedSegments.push({
      index: segment.index,
      videoPath,
    });

    if (options.onSegmentEncoded) {
      await options.onSegmentEncoded(segmentDir);
    }
  }

  async function processEvent(event: ExportBridgeEvent): Promise<void> {
    try {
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

        const segmentDir = activeSegmentDir;
        activeSegmentDir = null;

        await options.recorder.closeSegment();

        if (!segmentDir) {
          throw new Error('Missing active segment directory');
        }

        const encodePromise = runEncodeAndCleanup(segment, segmentDir);
        encodePromise.catch(() => {});
        pendingEncodes.push(encodePromise);

        return;
      }

      if (event.type === 'export:end') {
        await Promise.all(pendingEncodes);

        if (encodedSegments.length === 0) {
          throw new Error('No encoded segments were produced');
        }

        await options.encoder.concatSegments({
          outputPath: options.outputPath,
          segments: encodedSegments,
        });

        settleResolve();
      }
    } catch (err) {
      settleReject(err);
      throw err;
    }
  }

  return {
    handleEvent(event: ExportBridgeEvent): Promise<void> {
      eventChain = eventChain.then(() => processEvent(event));
      return eventChain;
    },

    waitForCompletion(): Promise<void> {
      return sessionCompletion;
    },
  };
}
