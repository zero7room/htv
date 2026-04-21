import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { createStaticServer } from '../../../src/server/create-static-server.js';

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
