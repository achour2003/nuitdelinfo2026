import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { Database } from '../src/db/database';
import { consoleFiles } from '../src/routes/admin';

const ADMIN = new URL('../admin/', import.meta.url);

describe('Chronoscope console files', () => {
  it('serves the console with a strict content security policy', async () => {
    const { app } = await buildApp({ db: await Database.open(':memory:'), config: { corsOrigins: [] } });
    const get = (url: string) => app.inject({ method: 'GET', url });

    const page = await get('/admin/');
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    expect(page.body).toContain('Chronoscope');

    expect((await get('/admin/logs')).body).toContain('Chronoscope');
    expect((await get('/admin')).headers.location).toBe('admin/');
    expect((await get('/admin/console.js')).headers['content-type']).toContain('javascript');
    expect((await get('/admin/js/core.js')).headers['content-type']).toContain('javascript');
    expect((await get('/admin/css/base.css')).headers['content-type']).toContain('css');
    expect((await get('/admin/favicon.svg')).headers['content-type']).toContain('svg');
    expect((await get('/admin/..%2Fsrc%2Fserver.ts')).statusCode).toBe(404);
    expect((await get('/admin/../package.json')).statusCode).toBe(404);
    expect((await get('/admin/secret.txt')).statusCode).toBe(404);
    await app.close();
  });

  it('serves only console assets, found when the app starts', () => {
    const files = consoleFiles(ADMIN);
    expect(files.get('index.html')).toContain('text/html');
    expect(files.get('js/core.js')).toContain('javascript');
    expect([...files.keys()].every((path) => /\.(html|css|js|svg)$/.test(path))).toBe(true);
    expect(consoleFiles(new URL('./no-such-dir/', ADMIN)).size).toBe(0);
  });

  it('links every stylesheet and module the page needs', async () => {
    const files = consoleFiles(ADMIN);
    const page = await readFile(new URL('index.html', ADMIN), 'utf8');
    const refs = [...page.matchAll(/(?:href|src)="([^"#][^"]*)"/g)].map((m) => m[1]);
    for (const [path, type] of files) {
      if (!type.includes('javascript')) continue;
      const dir = path.slice(0, path.lastIndexOf('/') + 1);
      const source = await readFile(new URL(path, ADMIN), 'utf8');
      refs.push(...[...source.matchAll(/(?:import|from) '\.\/([^']+)'/g)].map((m) => `${dir}${m[1]}`));
    }
    expect(refs.length).toBeGreaterThan(1);
    for (const ref of refs) expect(files.has(ref), ref).toBe(true);
  });

  it('never injects HTML from log data', async () => {
    for (const [path, type] of consoleFiles(ADMIN)) {
      if (!type.includes('javascript')) continue;
      const source = await readFile(new URL(path, ADMIN), 'utf8');
      expect(source, path).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    }
  });
});
