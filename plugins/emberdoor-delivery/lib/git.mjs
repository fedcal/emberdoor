/**
 * git, through the kernel's one way to run it (emberdoor-core/lib/safe-git.mjs), so that nothing which the
 * project's own git settings name is started. Node standard library only.
 *
 *   createGit({ root, kernel, env, spawn }) -> git(args, { input, env, timeoutMs }) -> { ok, status, out }
 *   git.remote({ command, options, remote, refs }, repository)   the only way to a remote: the same, or { refused }
 *                                                                (emberdoor-core/lib/reach-remote.mjs says when)
 *
 * `out` is a Buffer. What git writes on its error output is never returned: it can hold the address of
 * the remote, and an address can hold a credential. The caller says in its own words what failed.
 */
const MAX_OUTPUT = 256 * 1024 * 1024;
export const LOCAL_MS = 60_000;
export const NETWORK_MS = 120_000;

export function createGit({ root, kernel, env, spawn }) {
  const git = (args, { input, env: extra, timeoutMs = LOCAL_MS } = {}) => kernel.askGit(root, args, { extra, input, timeoutMs, maxBuffer: MAX_OUTPUT, spawn });
  return Object.assign(git, { remote: (what, { accepts, ofItsHost }) => kernel.askRemote(root, what, { accepts, ofItsHost, env, timeoutMs: NETWORK_MS, maxBuffer: MAX_OUTPUT, spawn }) });
}
