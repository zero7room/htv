import { describe, expect, it, vi } from 'vitest';

async function pollUntil(predicate: () => boolean, attempts = 20): Promise<void> {
  for (let index = 0; index < attempts; index += 1) {
    if (predicate()) {
      return;
    }

    await Promise.resolve();
  }

  throw new Error('Condition was not met in time');
}

import { createSessionController } from '../../../src/browser/session-controller.js';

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

  it('queues event processing and only resolves completion after concat finishes', async () => {
    const recorder = {
      openSegment: vi.fn(async () => '/tmp/page-0000-cover'),
      closeSegment: vi.fn(async () => {}),
    };

    const releaseConcatRef: { current: (() => void) | null } = { current: null };
    const encoder = {
      encodeSegment: vi.fn(async () => '/tmp/page-0000-cover.mp4'),
      concatSegments: vi.fn(
        () =>
          new Promise<string>((resolve) => {
            releaseConcatRef.current = () => resolve('/tmp/output.mp4');
          }),
      ),
    };

    const controller = createSessionController({
      recorder,
      encoder,
      fps: 30,
      outputPath: '/tmp/output.mp4',
    });

    void controller.handleEvent({ type: 'export:start' });
    void controller.handleEvent({ type: 'page:enter', pageId: 'cover', index: 0 });
    void controller.handleEvent({ type: 'page:leave', pageId: 'cover', index: 0 });
    void controller.handleEvent({ type: 'export:end' });

    const completion = controller.waitForCompletion();

    let settled = false;
    void completion.then(() => {
      settled = true;
    });

    await pollUntil(
      () => encoder.concatSegments.mock.calls.length === 1 && releaseConcatRef.current !== null,
    );

    expect(settled).toBe(false);

    releaseConcatRef.current?.();
    await completion;

    expect(settled).toBe(true);
  });

  it('calls onSegmentEncoded after each encode for opt-in cleanup', async () => {
    const recorder = {
      openSegment: vi.fn(async ({ index }: { index: number }) => `/tmp/page-${index}`),
      closeSegment: vi.fn(async () => {}),
    };

    const encoder = {
      encodeSegment: vi.fn(async ({ segment }: { segment: { index: number } }) => `/tmp/page-${segment.index}.mp4`),
      concatSegments: vi.fn(async () => '/tmp/output.mp4'),
    };

    const cleaned: string[] = [];

    const controller = createSessionController({
      recorder,
      encoder,
      fps: 30,
      outputPath: '/tmp/output.mp4',
      onSegmentEncoded: async (segmentDir) => {
        cleaned.push(segmentDir);
      },
    });

    await controller.handleEvent({ type: 'export:start' });
    await controller.handleEvent({ type: 'page:enter', pageId: 'cover', index: 0 });
    await controller.handleEvent({ type: 'page:leave', pageId: 'cover', index: 0 });
    await controller.handleEvent({ type: 'page:enter', pageId: 'outro', index: 1 });
    await controller.handleEvent({ type: 'page:leave', pageId: 'outro', index: 1 });
    await controller.handleEvent({ type: 'export:end' });

    expect(cleaned).toEqual(['/tmp/page-0', '/tmp/page-1']);
  });

  it('starts encoding on page:leave and lets the next page:enter proceed without waiting', async () => {
    const recorder = {
      openSegment: vi.fn(async ({ index }: { index: number }) => `/tmp/page-${index}`),
      closeSegment: vi.fn(async () => {}),
    };

    const pendingResolvers = new Map<number, (value: string) => void>();

    const encoder = {
      encodeSegment: vi.fn(
        ({ segment }: { segment: { index: number } }) =>
          new Promise<string>((resolve) => {
            pendingResolvers.set(segment.index, resolve);
          }),
      ),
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

    // Encoding has started (kicked off during page:leave) but is not yet complete.
    expect(encoder.encodeSegment).toHaveBeenCalledTimes(1);
    expect(encoder.concatSegments).not.toHaveBeenCalled();

    // The next page:enter must proceed even while the previous encode is still pending.
    await controller.handleEvent({ type: 'page:enter', pageId: 'summary', index: 1 });
    expect(recorder.openSegment).toHaveBeenLastCalledWith({ pageId: 'summary', index: 1 });
    expect(encoder.concatSegments).not.toHaveBeenCalled();

    await controller.handleEvent({ type: 'page:leave', pageId: 'summary', index: 1 });
    expect(encoder.encodeSegment).toHaveBeenCalledTimes(2);

    // export:end awaits all pending encodes before concatenating.
    const endPromise = controller.handleEvent({ type: 'export:end' });

    let ended = false;
    void endPromise.then(() => {
      ended = true;
    });

    await pollUntil(() => pendingResolvers.size === 2);
    expect(ended).toBe(false);
    expect(encoder.concatSegments).not.toHaveBeenCalled();

    pendingResolvers.get(0)?.('/tmp/page-0.mp4');
    pendingResolvers.get(1)?.('/tmp/page-1.mp4');

    await endPromise;

    expect(encoder.concatSegments).toHaveBeenCalledWith({
      outputPath: '/tmp/output.mp4',
      segments: expect.arrayContaining([
        { index: 0, videoPath: '/tmp/page-0.mp4' },
        { index: 1, videoPath: '/tmp/page-1.mp4' },
      ]),
    });
  });

  it('propagates encode errors through export:end', async () => {
    const recorder = {
      openSegment: vi.fn(async ({ index }: { index: number }) => `/tmp/page-${index}`),
      closeSegment: vi.fn(async () => {}),
    };

    const encoder = {
      encodeSegment: vi.fn(async () => {
        throw new Error('ffmpeg boom');
      }),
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

    await expect(
      controller.handleEvent({ type: 'export:end' }),
    ).rejects.toThrow('ffmpeg boom');

    expect(encoder.concatSegments).not.toHaveBeenCalled();
  });
});
