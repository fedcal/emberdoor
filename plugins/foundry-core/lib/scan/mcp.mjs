/** MCP server definitions, wherever they are declared. */
import { matchContent } from './content.mjs';
import { scanEnvValues, scanSecrets, scanHeaders } from './secrets-scan.mjs';
import { followScripts, readStages } from './commands.mjs';
import { stageOf, baseName, quoted } from './read-shell.mjs';
import { safe } from './safe-text.mjs';

const RUNNERS = new Set(['npx', 'bunx', 'uvx', 'pipx']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'cmd', 'powershell', 'pwsh']);
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const SENSITIVE = /^(\/|~\/?|\$\{?HOME\}?\/?|%USERPROFILE%\/?|\$env:USERPROFILE\/?|[A-Za-z]:\/?|([A-Za-z]:)?\/Users\/[^/]+\/?|\/home\/[^/]+\/?)$|(^|\/)\.(ssh|aws|gnupg)(\/|$)/i;
const EXACT = /^(@[\w.-]+\/)?[\w.-]+(@|==)\d+\.\d+\.\d+[\w.+-]*$/;

/** `server` whole is what an acceptance of any of these covers: every key of it decides. */
function judgeUrl(ctx, server, at, name) {
  const { url } = server;
  const content = server;
  let u;
  try { u = new URL(url); } catch { ctx.cnm(at, `server "${name}": the url cannot be parsed`); return; }
  const host = safe(u.hostname, 80);
  if (LOCAL.has(u.hostname)) return;
  ctx.add('mcp-url-remote', at, { key: `${name} ${u.hostname}`, content, detail: `server "${name}", host ${host}` });
  if (u.protocol === 'http:' || u.protocol === 'ws:') ctx.add('mcp-url-plaintext', at, { key: `${name} ${u.hostname}`, content, detail: `server "${name}", host ${host}` });
  if (/^(\d{1,3}\.){3}\d{1,3}$|^\[/.test(u.hostname)) ctx.add('mcp-url-raw-ip', at, { key: `${name} ${u.hostname}`, content, detail: `server "${name}", host ${host}` });
}

function judgeProgram(ctx, server, at, name, dirs) {
  const given = Array.isArray(server.args) ? server.args.filter((a) => typeof a === 'string') : [];
  // `env sh -c …` and `sudo npx …` are judged as the program they start.
  const stage = stageOf([String(server.command), ...given]);
  const program = baseName(stage.word);
  const { args } = stage;
  const content = server;
  const runner = RUNNERS.has(program) ? program : (/^(pnpm|yarn)$/.test(program) && args[0] === 'dlx' ? program : null);
  if (runner) {
    const spec = args.slice(args[0] === 'dlx' || args[0] === 'run' ? 1 : 0).find((a) => !a.startsWith('-'));
    if (spec && !EXACT.test(spec)) ctx.add('mcp-unpinned-package', at, { key: `${name} ${spec}`, content, detail: `server "${name}" runs a package through ${runner}` });
  }
  if (/^(docker|podman)$/.test(program) && args.includes('run')) {
    const image = args.slice(args.indexOf('run') + 1).find((a, i, all) => !a.startsWith('-') && !/^(-[evpu]|--(env|volume|publish|user|name|network|mount|entrypoint|workdir))$/.test(all[i - 1] ?? ''));
    if (image && !/@sha256:[0-9a-f]{64}$|:v?\d+\.\d+\.\d+[\w.-]*$/.test(image)) ctx.add('mcp-unpinned-package', at, { key: `${name} ${image}`, content, detail: `server "${name}" runs an image with no exact version` });
  }
  if ((SHELLS.has(program) && args.some((a) => /^(-[a-z]*c|\/c|-command)$/i.test(a))) || /[;&|`]|\$\(/.test(server.command)) {
    ctx.add('mcp-shell-command', at, { key: `${name} ${args.join(' ')}`, content, detail: `server "${name}"` });
  }
  const paths = args.map((a) => a.replace(/^--?[\w-]{1,40}=/, '').replaceAll('\\', '/'));
  if (paths.some((a) => SENSITIVE.test(a))) ctx.add('mcp-sensitive-path', at, { key: name, content, detail: `server "${name}"` });
  matchContent(ctx, [server.command, ...given.map(quoted)].join(' '), 'command', at, { label: `server "${name}"`, numbered: false, content });
  if (dirs) followScripts(ctx, [stage], at, dirs, { installed: true });
}

/** A command the harness runs to get the headers of a connection: judged as `command` is. */
function judgeHelper(ctx, server, at, name, dirs) {
  const command = server.headersHelper;
  const label = `headersHelper of server "${name}"`;
  ctx.add('helper-command', at, { key: `${name} headersHelper`, content: server, detail: label });
  matchContent(ctx, command, 'command', at, { label, numbered: false, content: server });
  if (dirs) followScripts(ctx, readStages(command), at, dirs, { installed: true });
}

/** `search` for a file that was not searched whole for credentials (the harness state file). */
export function judgeMcp(ctx, servers, at, { search = false, dirs = null } = {}) {
  if (servers === undefined || servers === null) return;
  if (typeof servers !== 'object' || Array.isArray(servers)) { ctx.cnm(at, 'the server list does not have the expected shape and was not judged'); return; }
  if (Object.keys(servers).length > 2_000) ctx.cnm(at, 'more than 2000 servers; the list was judged but cannot be reviewed');
  for (const [rawName, server] of Object.entries(servers)) {
    if (!server || typeof server !== 'object') { ctx.cnm(at, `server "${safe(rawName, 60)}" is not an object and was not judged`); continue; }
    const name = safe(rawName, 60);
    const env = server.env && typeof server.env === 'object' ? Object.keys(server.env).filter((k) => /^\w{1,60}$/.test(k)).sort() : [];
    const transport = typeof server.url === 'string' ? 'url' : 'process';
    ctx.add('mcp-server', at, { key: name, content: server, detail: `server "${name}" (${transport})${env.length ? `, variables ${env.join(' ')}` : ''}` });
    if (typeof server.headersHelper === 'string') judgeHelper(ctx, server, at, name, dirs);
    if (typeof server.url === 'string') judgeUrl(ctx, server, at, name);
    else if (typeof server.command === 'string') judgeProgram(ctx, server, at, name, dirs);
    else ctx.cnm(at, `server "${name}" has neither a url nor a command`);
    scanEnvValues(ctx, server.env, at, `server ${name}`);
    scanEnvValues(ctx, server.headers, at, `server ${name}`);
    scanHeaders(ctx, server.headers, at, `server ${name}`);
    if (search) scanSecrets(ctx, JSON.stringify(server), at, { numbered: false });
  }
}
