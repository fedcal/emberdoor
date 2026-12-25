/**
 * Serves the window's own files at app://desktop/. Nothing else is reachable: the list is fixed, a
 * name outside it is a 404, and every answer carries the content security policy.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

/**
 * The runtime makes this global when somebody first asks for it, and its fetch library, which the answers below need,
 * asks once and does not load without it. On Linux that was seen to come too early, about once in 25 starts of the
 * tests: the app then ended before it had a window. Why it comes too early is not known. Here it is there before.
 */
globalThis.performance ??= performance;

export const ORIGIN = 'app://desktop';
export const START_PAGE = `${ORIGIN}/index.html`;

/**
 * The hash of no text at all. react-native-web keeps its rules in a style block that is empty when the
 * page is read, and fills it through the CSSOM. A block with any text in it, and any `style` attribute,
 * are still refused, and nothing changes for scripts.
 */
const EMPTY_STYLE_BLOCK = "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'", "script-src 'self'", `style-src 'self' ${EMPTY_STYLE_BLOCK}`, "img-src 'self'", "base-uri 'none'", "form-action 'none'",
  "frame-ancestors 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'",
].join('; ');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

/** The files of the window, made by scripts/window.mjs. */
export const PAGES = Object.freeze(['/index.html', '/base.css', '/app.js']);

export function createPageHandler(directory) {
  return async function handle(request) {
    const url = URL.canParse(request.url) ? new URL(request.url) : null;
    const page = url && url.host === 'desktop' && request.method === 'GET' ? PAGES.find((name) => name === url.pathname) : undefined;
    if (!page) return new Response('Not found', { status: 404 });
    return new Response(await readFile(path.join(directory, page)), {
      headers: { 'content-type': TYPES[path.extname(page)], 'content-security-policy': CONTENT_SECURITY_POLICY, 'x-content-type-options': 'nosniff' },
    });
  };
}
