import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';

/**
 * The Chronoscope console: static files, no build step. Data comes from the admin API.
 * Found next to the bundle in production (dist/admin), or in backend/admin when run from src.
 */
const ADMIN_DIR = [new URL('./admin/', import.meta.url), new URL('../../admin/', import.meta.url)].find((dir) =>
  existsSync(new URL('index.html', dir)),
) ?? new URL('../../admin/', import.meta.url);

const FILES: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'console.css': 'text/css; charset=utf-8',
  'console.js': 'text/javascript; charset=utf-8',
  'favicon.svg': 'image/svg+xml',
};

const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-cache',
};

export async function adminRoutes(app: FastifyInstance) {
  async function serve(file: string) {
    return readFile(new URL(file, ADMIN_DIR));
  }

  // Relative, so it also works behind the reverse proxy's /api prefix.
  app.get('/admin', async (_request, reply) => reply.redirect('admin/'));

  // `/admin/logs` is the path named in docs/defis.md; it opens the same console.
  for (const path of ['/admin/', '/admin/logs']) {
    app.get(path, async (_request, reply) =>
      reply.headers(SECURITY_HEADERS).type(FILES['index.html']).send(await serve('index.html')),
    );
  }

  app.get<{ Params: { file: string } }>('/admin/:file', async (request, reply) => {
    const type = FILES[request.params.file];
    if (!type) return reply.status(404).send({ error: 'Not found' });
    return reply.headers(SECURITY_HEADERS).type(type).send(await serve(request.params.file));
  });
}
