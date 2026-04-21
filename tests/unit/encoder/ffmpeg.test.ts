import { describe, expect, it } from 'vitest';

import {
  buildConcatManifest,
  buildEncodeSegmentArgs,
} from '../../../src/encoder/ffmpeg.js';
import { buildSegmentBaseName } from '../../../src/shared/segment.js';

describe('segment naming and ffmpeg helpers', () => {
  it('builds stable page-scoped segment base names', () => {
    expect(buildSegmentBaseName({ pageId: 'Intro Slide', index: 1 })).toBe(
      'page-0001-intro-slide',
    );
  });

  it('builds ffmpeg arguments for segment encoding', () => {
    const args = buildEncodeSegmentArgs({
      fps: 30,
      framePattern: '/tmp/page-0001-intro/frames/%06d.png',
      outputPath: '/tmp/page-0001-intro.mp4',
    });

    expect(args.slice(0, 5)).toEqual([
      '-y',
      '-framerate',
      '30',
      '-i',
      '/tmp/page-0001-intro/frames/%06d.png',
    ]);
    expect(args[args.length - 1]).toBe('/tmp/page-0001-intro.mp4');
    expect(args).toContain('libx264');
    expect(args).toContain('yuv420p');
    expect(args).toEqual(expect.arrayContaining(['-crf', '18']));
    expect(args).toEqual(expect.arrayContaining(['-preset', 'slow']));
    expect(args).toEqual(expect.arrayContaining(['-tune', 'animation']));
    expect(args).toEqual(expect.arrayContaining(['-colorspace', 'bt709']));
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
