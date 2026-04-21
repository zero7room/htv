import { basename, dirname, resolve } from 'node:path';

import { parseArgs } from './parse-args.js';
import { createStaticServer } from '../server/create-static-server.js';
import { encodeSegment, concatSegments } from '../encoder/ffmpeg.js';
import { CdpScreencastRecorder } from '../recorder/cdp-screencast-recorder.js';
import { runExportSession } from '../browser/run-export-session.js';

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const entryPath = resolve(config.entry);
  const rootDir = dirname(entryPath);
  const entryFile = basename(entryPath);

  if (!entryFile) {
    throw new Error(`Invalid entry path: ${config.entry}`);
  }

  const server = await createStaticServer(rootDir);

  try {
    await runExportSession(
      config,
      `${server.origin}/${entryFile}`,
      {
        createRecorder: async ({ page, tempRoot }) => {
          const session = await page.context().newCDPSession(page);

          return new CdpScreencastRecorder({
            session,
            tempRoot,
            fps: config.fps,
            captureInitialFrame: async () =>
              page.screenshot({
                type: 'png',
                timeout: 2_000,
              }),
          });
        },
        encoder: {
          encodeSegment,
          concatSegments,
        },
        executablePath: config.chromePath,
      },
    );
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
