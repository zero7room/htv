import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import ffmpegPathModule from 'ffmpeg-static';

export type EncodeSegmentOptions = {
  fps: number;
  framePattern: string;
  outputPath: string;
};

export type ConcatSegment = {
  index: number;
  videoPath: string;
};

const H264_QUALITY_ARGS = [
  '-c:v',
  'libx264',
  '-preset',
  'slow',
  '-crf',
  '18',
  '-tune',
  'animation',
  '-pix_fmt',
  'yuv420p',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-colorspace',
  'bt709',
];

export function buildEncodeSegmentArgs(options: EncodeSegmentOptions): string[] {
  return [
    '-y',
    '-framerate',
    String(options.fps),
    '-i',
    options.framePattern,
    ...H264_QUALITY_ARGS,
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

function ensureFfmpegPath(): string {
  const ffmpegPath = ffmpegPathModule as unknown as string | null;

  if (!ffmpegPath) {
    throw new Error('ffmpeg binary is unavailable');
  }

  return ffmpegPath;
}

function runFfmpeg(args: string[]): Promise<void> {
  const binary = ensureFfmpegPath();

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      stdio: 'inherit',
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`ffmpeg exited with code ${code}`));
    });
  });
}

export async function encodeSegment(options: {
  fps: number;
  segmentDir: string;
}): Promise<string> {
  const outputPath = `${options.segmentDir}.mp4`;

  await mkdir(dirname(outputPath), { recursive: true });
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
  tempDir?: string;
}): Promise<string> {
  if (options.segments.length === 0) {
    throw new Error('No segments to concatenate');
  }

  const manifestPath = join(
    options.tempDir ?? dirname(options.outputPath),
    'concat.txt',
  );

  await mkdir(dirname(options.outputPath), { recursive: true });
  await writeFile(manifestPath, buildConcatManifest(options.segments), 'utf8');
  await runFfmpeg([
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    manifestPath,
    ...H264_QUALITY_ARGS,
    '-movflags',
    '+faststart',
    options.outputPath,
  ]);

  return options.outputPath;
}
