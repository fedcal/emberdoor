/**
 * git, through the kernel's one way to run it (emberdoor-core/lib/safe-git.mjs), so that nothing which the
 * project's own git settings name is started. Node standard library only.
 *
 *   createGit({ root, kernel, env, spawn }) -> git(args, { input, env, timeoutMs, network }) -> { ok, status, out }
 *   git.namesTransport()   do the project's own settings name a program that reaching a remote would start?
 *
 * `out` is a Buffer. What git writes on its error output is never returned: it can hold the address of
 * the remote, and an address can hold a credential. The caller says in its own words what failed.
 */
const MAX_OUTPUT = 256 * 1024 * 1024;
export const LOCAL_MS = 60_000;
export const NETWORK_MS = 120_000;

export function createGit({ root, kernel, env, spawn }) {
  const git = (args, { input, env: extra, timeoutMs = LOCAL_MS, network = false } = {}) => kernel.askGit(root, args, { env, extra, input, timeoutMs, maxBuffer: MAX_OUTPUT, network, spawn });
  return Object.assign(git, { namesTransport: () => kernel.namedByProject(root, kernel.TRANSPORT_PROGRAMS) });
}
