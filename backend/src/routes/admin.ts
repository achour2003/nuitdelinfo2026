import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';

/**
 * The Chronoscope console: static files, no build step. Data comes from the admin API.
 * Found next to the bundle in production (dist/admin), or in backend/admin when run from src.
 */
const ADMIN_DIR =
  [new URL('./admin/', import.meta.url), new URL('../../admin/', import.meta.url)].find((dir) =>
    existsSync(new URL('index.html', dir)),
  ) ?? new URL('../../admin/', import.meta.url);

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
};

/** Only the files that exist at startup are served: a path from the URL never reaches the disk. */
export function consoleFiles(dir: URL = ADMIN_DIR): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (prefix: string) => {
    if (!existsSync(new URL(prefix, dir))) return;
    for (const entry of readdirSync(new URL(prefix, dir), { withFileTypes: true })) {
      const path = `${prefix}${entry.name}`;
      if (entry.isDirectory()) walk(`${path}/`);
      const type = TYPES[entry.name.split('.').pop() ?? ''];
      if (entry.isFile() && type) files.set(path, type);
    }
  };
  walk('');
  return files;
}

const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-cache',
};

export async function adminRoutes(app: FastifyInstance) {
  const files = consoleFiles();
  // Relative, so it also works behind the reverse proxy's /api prefix.
  app.get('/admin', async (_request, reply) => reply.redirect('admin/'));

  // `/admin/logs` is the path named in docs/defis.md; it opens the same console.
  for (const path of ['/admin/', '/admin/logs']) {
    app.get(path, async (_request, reply) =>
      reply.headers(SECURITY_HEADERS).type(TYPES.html).send(await readFile(new URL('index.html', ADMIN_DIR))),
    );
  }

  app.get<{ Params: { '*': string } }>('/admin/*', async (request, reply) => {
    const path = request.params['*'];
    const type = files.get(path);
    if (!type) return reply.status(404).send({ error: 'Not found' });
    return reply.headers(SECURITY_HEADERS).type(type).send(await readFile(new URL(path, ADMIN_DIR)));
  });
}
