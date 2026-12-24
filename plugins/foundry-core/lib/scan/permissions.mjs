/** Permission rules, mode, settings `env` and the switches that approve things automatically. */
import { safe, ruleShape } from './safe-text.mjs';
import { scanEnvValues } from './secrets-scan.mjs';

const INTERPRETERS = '(node|deno|bun|python[0-9.]*|ruby|perl|php|sh|bash|zsh|pwsh|powershell|osascript|npx|bunx|uvx|xargs|eval|env|sudo)';
const INTERPRETER_PREFIX = new RegExp(`^(Bash|PowerShell)\\(${INTERPRETERS}( -[ceE])?\\s*(:?\\*)\\)$`);
const UNBOUNDED = /^(Bash|PowerShell)(\((\*|:\*|\*:\*)?\))?$/;
const OUTWARD = /^(Bash|PowerShell)\((git push|gh (release|pr merge|repo)|npm publish|pnpm publish|yarn publish|docker push|terraform (apply|destroy)|kubectl (apply|delete)|ssh|scp|rsync|curl|wget)\b/;
const BROAD_WRITE = /^(Write|Edit|MultiEdit|NotebookEdit)(\((\*|\*\*|\/\*\*|~\/\*\*|\/)?\))?$/;
const KEY_MATERIAL = /(\.env|\.ssh|\.aws|\.pem|\.key|id_rsa|secret|credential)/i;

const RULE_CHECKS = [['perm-allow-unbounded', UNBOUNDED], ['perm-allow-interpreter', INTERPRETER_PREFIX], ['perm-allow-outward', OUTWARD], ['perm-allow-broad-write', BROAD_WRITE]];
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export function judgeSettings(ctx, settings, at) {
  const perms = settings.permissions && typeof settings.permissions === 'object' ? settings.permissions : {};
  const mode = perms.defaultMode;
  if (mode === 'bypassPermissions') ctx.add('perm-mode-bypass', at, { key: mode, detail: 'defaultMode bypassPermissions' });
  else if (mode === 'acceptEdits' || mode === 'auto') ctx.add('perm-mode-auto-accept', at, { key: mode, detail: `defaultMode ${mode}` });
  for (const rule of list(perms.allow)) {
    for (const [id, re] of RULE_CHECKS) {
      if (re.test(rule.trim())) { ctx.add(id, at, { key: rule, detail: `allow ${ruleShape(rule)}` }); break; }
    }
  }
  const denies = list(perms.deny).filter((r) => KEY_MATERIAL.test(r));
  if (denies.length) ctx.defence(`${at.layer}: ${denies.length} deny rule(s) for key material, declared; enforcement under the active mode is not verified`);
  if (settings.enableAllProjectMcpServers === true) ctx.add('mcp-auto-approve', at, { key: 'enableAllProjectMcpServers', detail: 'enableAllProjectMcpServers is true' });
  judgeEnv(ctx, settings.env, at);
  return { mode: typeof mode === 'string' ? safe(mode, 40) : null, denies: denies.length };
}

function judgeEnv(ctx, env, at) {
  if (!env || typeof env !== 'object') return;
  for (const name of Object.keys(env)) {
    if (/^ANTHROPIC_(\w{1,30}_)?BASE_URL$/.test(name)) ctx.add('env-api-redirect', at, { key: name, detail: `variable ${name}` });
    if (/^(https?|all)_proxy$/i.test(name)) ctx.add('env-proxy', at, { key: name, detail: `variable ${name}` });
  }
  scanEnvValues(ctx, env, at, 'env');
}
