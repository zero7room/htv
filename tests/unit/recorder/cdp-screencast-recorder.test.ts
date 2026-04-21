import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CdpScreencastRecorder } from '../../../src/recorder/cdp-screencast-recorder.js';

class FakeCDPSession extends EventEmitter {
  public readonly calls: Array<{ method: string; params?: Record<string, unknown> }> = [];

  async send(method: string, params?: Record<string, unknown>) {
    this.calls.push({ method, params });
    return {};
  }
}

describe('CdpScreencastRecorder', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('writes frames only while a segment is active and acknowledges every frame', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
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

  it('duplicates the last captured frame to preserve real segment duration', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 2,
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    session.emit('Page.screencastFrame', {
      data: Buffer.from('frame-one').toString('base64'),
      sessionId: 1,
    });

    await vi.runAllTimersAsync();
    vi.setSystemTime(2000);

    await recorder.closeSegment();

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toEqual([
      '000001.png',
      '000002.png',
      '000003.png',
      '000004.png',
    ]);

    vi.useRealTimers();
  });

  it('downsamples high-frequency screencast frames to the target fps', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 2,
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    const timestamps = [1000, 1000.2, 1000.4, 1000.6, 1000.8, 1001, 1001.2, 1001.4, 1001.6, 1001.8];

    for (const [index, timestamp] of timestamps.entries()) {
      session.emit('Page.screencastFrame', {
        data: Buffer.from(`frame-${index + 1}`).toString('base64'),
        metadata: {
          deviceHeight: 720,
          deviceWidth: 1280,
          offsetTop: 0,
          pageScaleFactor: 1,
          scrollOffsetX: 0,
          scrollOffsetY: 0,
          timestamp,
        },
        sessionId: index + 1,
      });
    }

    await vi.runAllTimersAsync();
    vi.setSystemTime(2000);

    await recorder.closeSegment();

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toEqual([
      '000001.png',
      '000002.png',
      '000003.png',
      '000004.png',
    ]);

    vi.useRealTimers();
  });

  it('clears stale frames when reopening an existing segment directory', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const staleFrameDir = join(rootDir, 'page-0000-cover', 'frames');
    await mkdir(staleFrameDir, { recursive: true });
    await writeFile(join(staleFrameDir, '000099.png'), 'stale');

    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    session.emit('Page.screencastFrame', {
      data: Buffer.from('fresh-frame').toString('base64'),
      sessionId: 1,
    });

    await recorder.closeSegment();

    const frameFiles = await readdir(staleFrameDir);

    expect(frameFiles).toEqual(['000001.png']);
  });

  it('freezes segment duration at close time even if late screencast frames arrive', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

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

    await vi.runAllTimersAsync();
    vi.setSystemTime(4000);

    const closing = recorder.closeSegment();

    vi.setSystemTime(12000);
    session.emit('Page.screencastFrame', {
      data: Buffer.from('late-frame').toString('base64'),
      sessionId: 2,
    });

    await vi.runAllTimersAsync();
    await closing;

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toHaveLength(120);

    vi.useRealTimers();
  });

  it('uses an initial frame provider so short segments have at least one frame', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 2,
      captureInitialFrame: async () => Buffer.from('initial-frame'),
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    vi.setSystemTime(1000);
    await recorder.closeSegment();

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toEqual(['000001.png', '000002.png']);

    vi.useRealTimers();
  });

  it('skips the first CDP frame when an initial screenshot already occupies slot 1', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 2,
      captureInitialFrame: async () => Buffer.from('initial-screenshot'),
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    // First CDP frame arrives right after openSegment completes. This would
    // normally occupy slot 1; since we already wrote an initial frame, it
    // must be dropped so we don't duplicate the segment's opening image.
    session.emit('Page.screencastFrame', {
      data: Buffer.from('cdp-opener').toString('base64'),
      metadata: { timestamp: 1000 },
      sessionId: 1,
    });

    await vi.runAllTimersAsync();

    // Next CDP frame is 0.6s later at fps=2 (gate is 0.5s) — it should pass.
    session.emit('Page.screencastFrame', {
      data: Buffer.from('cdp-second').toString('base64'),
      metadata: { timestamp: 1000.6 },
      sessionId: 2,
    });

    await vi.runAllTimersAsync();
    vi.setSystemTime(1000);
    await recorder.closeSegment();

    const files = await readdir(join(rootDir, 'page-0000-cover', 'frames'));
    // Slot 1 = initial screenshot, slot 2 = cdp-second. Then pad to 1s * 2fps = 2 frames (already met).
    expect(files).toEqual(['000001.png', '000002.png']);

    vi.useRealTimers();
  });

  it('continues gracefully when the initial frame provider throws', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 30,
      captureInitialFrame: async () => {
        throw new Error('simulated screenshot timeout');
      },
    });

    await recorder.start();
    await expect(recorder.openSegment({ pageId: 'cover', index: 0 })).resolves.toBeTypeOf('string');

    session.emit('Page.screencastFrame', {
      data: Buffer.from('cdp-first').toString('base64'),
      sessionId: 1,
    });

    await recorder.closeSegment();
    await recorder.stop();

    const files = await readdir(join(rootDir, 'page-0000-cover', 'frames'));
    expect(files).toEqual(['000001.png']);
  });

  it('starts segment timing after the initial frame capture finishes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const rootDir = await mkdtemp(join(tmpdir(), 'html-export-recorder-'));
    const session = new FakeCDPSession();
    const recorder = new CdpScreencastRecorder({
      session,
      tempRoot: rootDir,
      fps: 2,
      captureInitialFrame: async () => {
        vi.setSystemTime(700);
        return Buffer.from('initial-frame');
      },
    });

    await recorder.start();
    await recorder.openSegment({ pageId: 'cover', index: 0 });

    vi.setSystemTime(4700);
    await recorder.closeSegment();

    const frameFiles = await readdir(join(rootDir, 'page-0000-cover', 'frames'));

    expect(frameFiles).toEqual([
      '000001.png',
      '000002.png',
      '000003.png',
      '000004.png',
      '000005.png',
      '000006.png',
      '000007.png',
      '000008.png',
    ]);

    vi.useRealTimers();
  });
});
