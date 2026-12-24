/**
 * Serves the window's own files at app://desktop/. Nothing else is reachable: the list is fixed, a
 * name outside it is a 404, and every answer carries the content security policy.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const ORIGIN = 'app://desktop';
export const START_PAGE = `${ORIGIN}/index.html`;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "base-uri 'none'", "form-action 'none'",
  "frame-ancestors 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'",
].join('; ');

const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

/** Address -> file below src/. */
export const PAGES = Object.freeze({
  '/index.html': 'renderer/index.html',
  '/app.css': 'renderer/app.css',
  '/palette.css': 'renderer/palette.css',
  '/app.mjs': 'renderer/app.mjs',
  '/dom.mjs': 'renderer/dom.mjs',
  '/project-view.mjs': 'renderer/project-view.mjs',
  '/connect-view.mjs': 'renderer/connect-view.mjs',
  '/connection.mjs': 'renderer/connection.mjs',
  '/config-view.mjs': 'renderer/config-view.mjs',
  '/approvals-view.mjs': 'renderer/approvals-view.mjs',
  '/locales/index.mjs': 'locales/index.mjs',
  '/locales/en.mjs': 'locales/en.mjs',
  '/locales/it.mjs': 'locales/it.mjs',
});

export function createPageHandler(sourceDirectory) {
  return async function handle(request) {
    const url = URL.canParse(request.url) ? new URL(request.url) : null;
    const page = url && url.host === 'desktop' && request.method === 'GET' && Object.hasOwn(PAGES, url.pathname) ? PAGES[url.pathname] : null;
    if (!page) return new Response('Not found', { status: 404 });
    return new Response(await readFile(path.join(sourceDirectory, page)), {
      headers: { 'content-type': TYPES[path.extname(page)], 'content-security-policy': CONTENT_SECURITY_POLICY, 'x-content-type-options': 'nosniff' },
    });
  };
}
