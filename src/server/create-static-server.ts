import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export async function createStaticServer(rootDir: string) {
  const safeRoot = resolve(rootDir);

  const server = createServer(async (request, response) => {
    const pathname = request.url === '/' ? '/index.html' : request.url ?? '/index.html';
    const relativePath = pathname.replace(/^\/+/, '');
    const filePath = resolve(join(safeRoot, relativePath));

    if (!filePath.startsWith(safeRoot)) {
      response.statusCode = 403;
      response.end('Forbidden');
      return;
    }

    try {
      await access(filePath);
    } catch {
      response.statusCode = 404;
      response.end('Not Found');
      return;
    }

    response.setHeader(
      'Content-Type',
      MIME_TYPES[extname(filePath)] ?? 'application/octet-stream',
    );
    response.setHeader('Connection', 'close');

    createReadStream(filePath).pipe(response);
  });

  server.keepAliveTimeout = 1;

  await new Promise<void>((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => resolvePromise());
  });

  const address = server.address();

  if (!address || typeof address === 'string') {
    throw new Error('Could not determine server address');
  }

  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: async () =>
      new Promise<void>((resolvePromise, rejectPromise) => {
        server.closeIdleConnections?.();
        server.close((error) => {
          if (error) {
            rejectPromise(error);
            return;
          }

          resolvePromise();
        });
      }),
  };
}
