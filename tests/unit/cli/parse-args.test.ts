import { describe, expect, it } from 'vitest';

import { parseArgs } from '../../../src/cli/parse-args.js';

describe('parseArgs', () => {
  it('reads the required entry and output flags', () => {
    expect(
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--output',
        'dist/demo-rich.mp4',
      ]),
    ).toMatchObject({
      entry: 'demo-rich/index.html',
      output: 'dist/demo-rich.mp4',
      width: 1280,
      height: 720,
      fps: 30,
      timeout: 60000,
    });
  });

  it('fails when entry is missing', () => {
    expect(() => parseArgs(['--output', 'dist/demo-rich.mp4'])).toThrow(
      '--entry is required',
    );
  });

  it('rejects non-numeric values for numeric flags', () => {
    expect(() =>
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--output',
        'dist/demo-rich.mp4',
        '--fps',
        'abc',
      ]),
    ).toThrow('--fps must be a positive number');
  });

  it('rejects zero or negative values for numeric flags', () => {
    expect(() =>
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--output',
        'dist/demo-rich.mp4',
        '--width',
        '0',
      ]),
    ).toThrow('--width must be a positive number');
  });

  it('accepts an optional chrome executable path', () => {
    expect(
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--output',
        'dist/demo-rich.mp4',
        '--chrome-path',
        '/usr/bin/google-chrome',
      ]),
    ).toMatchObject({
      chromePath: '/usr/bin/google-chrome',
    });
  });

  it('defaults keepArtifacts to false', () => {
    expect(
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--output',
        'dist/demo-rich.mp4',
      ]),
    ).toMatchObject({ keepArtifacts: false });
  });

  it('treats --keep-artifacts as a bare boolean flag', () => {
    expect(
      parseArgs([
        '--entry',
        'demo-rich/index.html',
        '--keep-artifacts',
        '--output',
        'dist/demo-rich.mp4',
        '--fps',
        '24',
      ]),
    ).toMatchObject({
      entry: 'demo-rich/index.html',
      output: 'dist/demo-rich.mp4',
      fps: 24,
      keepArtifacts: true,
    });
  });
});
