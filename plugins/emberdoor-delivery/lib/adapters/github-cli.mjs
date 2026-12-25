/**
 * GitHub through the person's own `gh`, for reading. Node standard library only.
 *
 * The credential stays inside `gh`: this process never sees it, and never asks for it. `gh` is started
 * with a list of arguments, always with GET, and what it writes on its error output is never shown.
 *
 *   createGhSend({ env, spawn }) -> send(url, { method, headers, timeoutMs }) -> Response
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const MAX_OUTPUT = 16 * 1024 * 1024;
/** Settings that would colour the answer, print the headers of the request or change the host. */
const DROPPED = ['GH_FORCE_TTY', 'CLICOLOR_FORCE', 'GH_DEBUG', 'DEBUG', 'GH_HOST', 'GH_REPO'];
const NOT_SIGNED_IN = 4; // `gh help exit-codes`, read 2026-12-24

const stop = (reason) => Object.assign(new Error(reason), { reason });

/** The answer of `gh api --include`: a status line, the headers, an empty line, the body. */
function responseOf(text) {
  const [head] = /^HTTP\/[\d.]+ [\s\S]*?\r?\n\r?\n/.exec(text) ?? [];
  if (!head) return null;
  const [first, ...lines] = head.trimEnd().split(/\r?\n/);
  const status = Number(first.split(' ')[1]);
  if (!(status >= 200 && status <= 599)) return null;
  const headers = new Headers();
  for (const line of lines) {
    const colon = line.indexOf(':');
    // A header this process cannot hold is not one it reads.
    try { if (colon > 0) headers.append(line.slice(0, colon), line.slice(colon + 1).trim()); } catch { /* skipped */ }
  }
  return new Response([204, 205, 304].includes(status) ? null : text.slice(head.length), { status, headers });
}

export function createGhSend({ env = process.env, spawn = spawnSync } = {}) {
  const kept = Object.fromEntries(Object.entries(env).filter(([k]) => !DROPPED.includes(k.toUpperCase())));
  const quiet = { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1' };
  return async (url, { method, headers, timeoutMs }) => {
    if (method !== 'GET') throw stop('this version only reads through gh');
    const { hostname, pathname, search } = new URL(url);
    if (hostname !== 'api.github.com') throw stop('gh is asked about github.com only');
    const wanted = Object.entries(headers).filter(([k]) => ['accept', 'x-github-api-version'].includes(k)).flatMap(([k, v]) => ['--header', `${k}: ${v}`]);
    // Windows looks for the program in the current directory first: it must not be the project's.
    const r = spawn('gh', ['api', '--method', 'GET', '--include', '--hostname', 'github.com', ...wanted, `${pathname.slice(1)}${search}`], {
      cwd: path.dirname(process.execPath), env: { ...kept, ...quiet }, input: '', encoding: 'utf8', timeout: timeoutMs, maxBuffer: MAX_OUTPUT, windowsHide: true,
    });
    if (r.error?.code === 'ENOENT') throw stop('gh is not installed, and the delivery file names no variable with a token that is set');
    if (r.error?.code === 'ETIMEDOUT') throw Object.assign(new Error('time-out'), { name: 'TimeoutError' });
    if (r.error) throw stop('gh could not be started, or its answer was too large');
    const response = responseOf(r.stdout ?? '');
    if (response) return response;
    if (r.status === NOT_SIGNED_IN) throw stop('gh is not signed in. Sign in with gh yourself, then run this again');
    throw new Error('gh gave no answer');
  };
}
