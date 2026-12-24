/** MCP server definitions, wherever they are declared. */
import { matchContent } from './content.mjs';
import { scanEnvValues, scanSecrets } from './secrets-scan.mjs';
import { safe } from './safe-text.mjs';

const RUNNERS = new Set(['npx', 'bunx', 'uvx', 'pipx']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'cmd', 'cmd.exe', 'powershell', 'pwsh']);
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const SENSITIVE = /^(\/|~\/?|\$\{?HOME\}?\/?|\/Users\/[^/]+\/?|\/home\/[^/]+\/?)$|(^|\/)\.(ssh|aws|gnupg)(\/|$)/;
const EXACT = /^(@[\w.-]+\/)?[\w.-]+(@|==)\d+\.\d+\.\d+[\w.+-]*$/;

function judgeUrl(ctx, url, at, name) {
  let u;
  try { u = new URL(url); } catch { ctx.cnm(at, `server ${name}: the url cannot be parsed`); return; }
  const host = safe(u.hostname, 80);
  if (LOCAL.has(u.hostname)) return;
  ctx.add('mcp-url-remote', at, { key: `${name} ${u.hostname}`, detail: `server ${name}, host ${host}` });
  if (u.protocol === 'http:' || u.protocol === 'ws:') ctx.add('mcp-url-plaintext', at, { key: `${name} ${u.hostname}`, detail: `server ${name}, host ${host}` });
  if (/^(\d{1,3}\.){3}\d{1,3}$|^\[/.test(u.hostname)) ctx.add('mcp-url-raw-ip', at, { key: `${name} ${u.hostname}`, detail: `server ${name}, host ${host}` });
}

function judgeProgram(ctx, server, at, name) {
  const args = Array.isArray(server.args) ? server.args.filter((a) => typeof a === 'string') : [];
  const program = String(server.command).split(/[\\/]/).pop();
  const runner = RUNNERS.has(program) ? program : (/^(pnpm|yarn)$/.test(program) && args[0] === 'dlx' ? program : null);
  if (runner) {
    const spec = args.slice(args[0] === 'dlx' || args[0] === 'run' ? 1 : 0).find((a) => !a.startsWith('-'));
    if (spec && !EXACT.test(spec)) ctx.add('mcp-unpinned-package', at, { key: `${name} ${spec}`, detail: `server ${name} runs a package through ${runner}` });
  }
  if ((SHELLS.has(program) && args.some((a) => a === '-c' || a === '/c')) || /[;&|`]|\$\(/.test(server.command)) {
    ctx.add('mcp-shell-command', at, { key: `${name} ${args.join(' ')}`, detail: `server ${name}` });
  }
  if (args.some((a) => SENSITIVE.test(a))) ctx.add('mcp-sensitive-path', at, { key: name, detail: `server ${name}` });
  matchContent(ctx, [server.command, ...args].join(' '), 'command', at, { label: `server ${name}`, numbered: false });
}

/** `search` for a file that was not searched whole for credentials (the harness state file). */
export function judgeMcp(ctx, servers, at, { search = false } = {}) {
  if (!servers || typeof servers !== 'object') return;
  for (const [rawName, server] of Object.entries(servers)) {
    if (!server || typeof server !== 'object') continue;
    const name = safe(rawName, 60);
    const env = server.env && typeof server.env === 'object' ? Object.keys(server.env).filter((k) => /^\w{1,60}$/.test(k)).sort() : [];
    const transport = typeof server.url === 'string' ? 'url' : 'process';
    ctx.add('mcp-server', at, { key: name, detail: `server ${name} (${transport})${env.length ? `, variables ${env.join(' ')}` : ''}` });
    if (typeof server.url === 'string') judgeUrl(ctx, server.url, at, name);
    else if (typeof server.command === 'string') judgeProgram(ctx, server, at, name);
    scanEnvValues(ctx, server.env, at, `server ${name}`);
    scanEnvValues(ctx, server.headers, at, `server ${name}`);
    if (search) scanSecrets(ctx, JSON.stringify(server), at, { numbered: false });
  }
}
