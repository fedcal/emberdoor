/**
 * A throwaway stack on the container tool of this machine, `docker compose`. Node standard library only.
 *
 *   containerStack({ root, env, file, name, limits }) ->
 *     fullName(image)               the same image with its registry written out: one image has several short names
 *     server()  { status: 'ok' } | { status: 'refused' | 'could-not-measure', reason }       whether the server of the tool is this machine
 *     images()  { status: 'ok', images: [text] } | { status: 'could-not-measure', reason }   what the file would start
 *     start()   { ok, reason }      never builds: an image that is built here is not the one that was tested
 *     remove()  { ok, reason }      containers, networks and the named volumes of this stack
 *     left()    { status: 'ok', left: [text] } | { status: 'could-not-measure', reason }     what still carries its name
 *
 * The tool puts the name on everything that it makes, as a label, and `left` asks for that label. So a volume or a network that the file
 * calls `external` is not of this stack, and is neither removed nor counted. No shell reads any of these arguments.
 */
import { spawnSync } from 'node:child_process';

const PROGRAM = 'docker';
const LABEL = 'label=com.docker.compose.project=';
/** Where the tool finds its server and the sign-in of the registry. `server` asks where that is before anything else is done. */
export const TOOL_VARIABLES = Object.freeze(['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG', 'XDG_RUNTIME_DIR']);
/** A socket or a pipe of this machine. An address with a port can lead anywhere, also through a tunnel. */
const isHere = (address) => /^(?:unix|npipe):\/\//.test(address);
const ASK_MS = 60_000;
const KINDS = [['container', ['ps', '--all', '--quiet']], ['volume', ['volume', 'ls', '--quiet']], ['network', ['network', 'ls', '--quiet']]];

/** `a/b` and `a` are short for the default registry; a first part with a dot, a port or `localhost` is a registry. */
function fullName(image) {
  const [first, ...rest] = image.split('/');
  if (rest.length && (/[.:]/.test(first) || first === 'localhost')) return image;
  return `docker.io/${rest.length ? '' : 'library/'}${image}`;
}

export function containerStack({ root, env, file, name, startMs }) {
  const run = (args, timeout, stdout = 'pipe') => spawnSync(PROGRAM, args, { cwd: root, env, encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 5_000_000, windowsHide: true, stdio: ['ignore', stdout, 2] });
  const compose = (...args) => ['compose', '--project-name', name, '--file', file, ...args];
  const why = (r, what) => (r.error?.code === 'ENOENT' ? 'the container tool was not found on this machine' : r.error?.code === 'ETIMEDOUT' ? `${what} did not end in time` : `${what} ended with exit ${r.status ?? r.signal ?? r.error?.code}`);
  const isGood = (r) => !r.error && r.status === 0;
  const linesOf = (r) => r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const answer = (r, what) => (isGood(r) ? { ok: true, reason: null } : { ok: false, reason: why(r, what) });
  return {
    fullName,
    server() {
      const r = env.DOCKER_HOST ? null : run(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], ASK_MS);
      if (r && !isGood(r)) return { status: 'could-not-measure', reason: why(r, 'asking the container tool where its server is') };
      // The address is not repeated: it can hold the name of a server and of a person.
      return isHere(r ? linesOf(r)[0] ?? '' : env.DOCKER_HOST) ? { status: 'ok' } : { status: 'refused', reason: `the container tool of this shell works on another machine, by ${env.DOCKER_HOST ? 'DOCKER_HOST' : 'its context'}: a throwaway stack is started on this one only` };
    },
    images() {
      const r = run(compose('config', '--images'), ASK_MS);
      return isGood(r) ? { status: 'ok', images: [...new Set(linesOf(r))].sort() } : { status: 'could-not-measure', reason: why(r, 'reading the stack file') };
    },
    start: () => answer(run(compose('up', '--detach', '--no-build', '--wait', '--wait-timeout', String(Math.ceil(startMs / 1000))), startMs + ASK_MS, 2), 'starting the stack'),
    remove: () => answer(run(compose('down', '--volumes', '--remove-orphans', '--timeout', '10'), 2 * ASK_MS, 2), 'removing the stack'),
    left() {
      const found = KINDS.map(([kind, args]) => [kind, run([...args, '--filter', `${LABEL}${name}`], ASK_MS)]);
      const bad = found.find(([, r]) => !isGood(r));
      return bad ? { status: 'could-not-measure', reason: why(bad[1], `asking for each ${bad[0]} of the stack`) } : { status: 'ok', left: found.flatMap(([kind, r]) => linesOf(r).map((id) => `${kind} ${id}`)) };
    },
  };
}
