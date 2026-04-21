import type { ExportConfig } from '../types/export-config.js';

const DEFAULTS = {
  width: 1280,
  height: 720,
  fps: 30,
  startSelector: '[data-export-start]',
  timeout: 60_000,
};

const BOOLEAN_FLAGS = new Set<string>(['--keep-artifacts']);

function parsePositiveNumber(
  raw: string | undefined,
  fallback: number,
  flag: string,
): number {
  if (raw === undefined) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${flag} must be a positive number, received "${raw}"`);
  }

  return value;
}

export function parseArgs(argv: string[]): ExportConfig {
  const values = new Map<string, string>();
  const flags = new Set<string>();

  let index = 0;
  while (index < argv.length) {
    const key = argv[index];

    if (!key) {
      index += 1;
      continue;
    }

    if (BOOLEAN_FLAGS.has(key)) {
      flags.add(key);
      index += 1;
      continue;
    }

    const value = argv[index + 1];
    if (value !== undefined) {
      values.set(key, value);
    }

    index += 2;
  }

  const entry = values.get('--entry');
  const output = values.get('--output');

  if (!entry) {
    throw new Error('--entry is required');
  }

  if (!output) {
    throw new Error('--output is required');
  }

  const chromePath = values.get('--chrome-path') ?? process.env.CHROME_PATH;

  return {
    entry,
    output,
    width: parsePositiveNumber(values.get('--width'), DEFAULTS.width, '--width'),
    height: parsePositiveNumber(values.get('--height'), DEFAULTS.height, '--height'),
    fps: parsePositiveNumber(values.get('--fps'), DEFAULTS.fps, '--fps'),
    startSelector: values.get('--start-selector') ?? DEFAULTS.startSelector,
    timeout: parsePositiveNumber(values.get('--timeout'), DEFAULTS.timeout, '--timeout'),
    ...(chromePath ? { chromePath } : {}),
    keepArtifacts: flags.has('--keep-artifacts'),
  };
}
