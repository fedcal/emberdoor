/** Permission rules, mode, settings `env` and the switches that approve things automatically. */
import { safe, ruleShape } from './safe-text.mjs';
import { scanEnvValues } from './secrets-scan.mjs';

const INTERPRETERS = /^(node|deno|bun|python[0-9.]*|ruby|perl|php|sh|bash|zsh|pwsh|powershell|osascript|npx|bunx|uvx|xargs|eval|env|sudo)$/;
const UNBOUNDED = /^(Bash|PowerShell)(\((\*|\*\*|:\*|\*:\*)?\))?$/;
const ANY_ARGS = /\s*:?\*{1,2}$/;
const OUTWARD = /^(git push|gh (release|pr merge|repo)|npm publish|pnpm publish|yarn publish|docker push|terraform (apply|destroy)|kubectl (apply|delete)|ssh|scp|rsync|curl|wget|aws s3 (cp|sync|mv))\b/;
/** A tool allowed with any arguments, when some of its subcommands leave the machine. */
const OUTWARD_BARE = /^(git|gh|gh pr|gh release|gh repo|npm|pnpm|yarn|aws|aws s3|docker|kubectl|terraform|gcloud|az)$/;
const BROAD_WRITE = /^(Write|Edit|MultiEdit|NotebookEdit)(\((\*|\*\*|~\/(\*\*)?|\/\/(\*\*)?)?\))?$/;

/** The command a shell permission allows, without path, `env`, `sudo` or `uv run` in front. */
function allowed(rule) {
  const m = /^(Bash|PowerShell)\((.{1,400})\)$/s.exec(rule);
  if (!m) return null;
  const command = m[2].trim().replace(/^((\/usr)?(\/local)?\/s?bin\/)?((env|sudo)\s+(?!:?\*))?((\/usr)?(\/local)?\/s?bin\/)?/, '');
  const open = ANY_ARGS.test(command);
  return { command, head: command.replace(ANY_ARGS, '').trim(), open };
}

function ruleIdOf(rule) {
  if (UNBOUNDED.test(rule)) return 'perm-allow-unbounded';
  if (BROAD_WRITE.test(rule)) return 'perm-allow-broad-write';
  const a = allowed(rule);
  if (!a) return null;
  const words = a.head.split(/\s+/);
  const inline = words.length === 2 && /^-[ceE]$/.test(words[1]);
  if (a.open && (((words.length === 1 || inline) && INTERPRETERS.test(words[0])) || a.head === 'uv run')) return 'perm-allow-interpreter';
  if (OUTWARD.test(a.command) || (a.open && OUTWARD_BARE.test(a.head))) return 'perm-allow-outward';
  return null;
}

const KEY_MATERIAL = /(\.env|\.ssh|\.aws|\.pem|\.key|id_rsa|secret|credential)/i;

const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A block that is there but cannot be judged is said, never read as empty. */
function shapes(ctx, settings, at) {
  const perms = settings.permissions;
  const wrong = [
    ...['permissions', 'env', 'mcpServers', 'hooks', 'extraKnownMarketplaces'].filter((k) => settings[k] !== undefined && !object(settings[k])),
    ...['allow', 'deny', 'ask'].filter((k) => perms?.[k] !== undefined && !Array.isArray(perms[k])).map((k) => `permissions.${k}`),
  ];
  for (const key of wrong) ctx.cnm(at, `${key} does not have the expected shape and was not judged`);
}

export function judgeSettings(ctx, settings, at) {
  shapes(ctx, settings, at);
  const perms = settings.permissions && typeof settings.permissions === 'object' ? settings.permissions : {};
  const mode = perms.defaultMode;
  if (mode === 'bypassPermissions') ctx.add('perm-mode-bypass', at, { key: mode, detail: 'defaultMode bypassPermissions' });
  else if (mode === 'acceptEdits' || mode === 'auto') ctx.add('perm-mode-auto-accept', at, { key: mode, detail: `defaultMode ${mode}` });
  for (const rule of list(perms.allow)) {
    if (rule.length > 400) ctx.cnm(at, 'a permission rule longer than 400 characters was not judged');
    const id = ruleIdOf(rule.trim());
    if (id) ctx.add(id, at, { key: rule, content: rule, detail: `allow ${ruleShape(rule)}` });
  }
  const denies = list(perms.deny).filter((r) => KEY_MATERIAL.test(r));
  if (denies.length) ctx.defence(`${at.layer}: ${denies.length} deny rule(s) for key material, declared; enforcement under the active mode is not verified`);
  if (settings.enableAllProjectMcpServers === true) ctx.add('mcp-auto-approve', at, { key: 'enableAllProjectMcpServers', detail: 'enableAllProjectMcpServers is true' });
  judgeGuards(ctx, settings, perms, at);
  judgeEnv(ctx, settings.env, at);
  return { mode: typeof mode === 'string' ? safe(mode, 40) : null, denies: denies.length };
}

/** Settings that take a protection away, each a plain value of a documented key. */
function judgeGuards(ctx, settings, perms, at) {
  const weak = (key, content, detail) => ctx.add('settings-weakened', at, { key, content, detail });
  if (settings.disableAllHooks === true) weak('disableAllHooks', 'true', 'disableAllHooks is true');
  for (const dir of list(perms.additionalDirectories)) {
    if (/^(~|\$\{?HOME\}?)?\/?$/.test(dir)) weak(`additionalDirectories ${dir}`, dir, 'additionalDirectories opens the home directory or the whole disk');
  }
  const options = settings.env?.NODE_OPTIONS;
  if (typeof options === 'string' && /(^|\s)(-r|--require|--import|--loader)([\s=]|$)/.test(options)) weak('NODE_OPTIONS', options, 'NODE_OPTIONS loads code into every Node process');
  if (settings.sandbox?.enabled === false) ctx.add('sandbox-disabled', at, { key: 'sandbox', detail: 'sandbox.enabled is false' });
}

function judgeEnv(ctx, env, at) {
  if (!env || typeof env !== 'object') return;
  for (const name of Object.keys(env)) {
    if (/^ANTHROPIC_(\w{1,30}_)?BASE_URL$/.test(name)) ctx.add('env-api-redirect', at, { key: name, content: String(env[name]), detail: `variable ${name}` });
    if (/^(https?|all)_proxy$/i.test(name)) ctx.add('env-proxy', at, { key: name, content: String(env[name]), detail: `variable ${name}` });
  }
  scanEnvValues(ctx, env, at, 'env');
}
