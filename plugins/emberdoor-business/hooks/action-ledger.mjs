#!/usr/bin/env node
/**
 * PostToolUse(Bash|Write|Edit|WebFetch, and mcp__.* since M17) — machine-written ledger of outward
 * and irreversible actions.
 *
 * A fleet of agents acts on the world: it pushes, publishes, deploys, posts. The only trail
 * of that in the fleet this plugin was designed from was written by the agents themselves, by
 * hand, and it stopped after three days. A trail that depends on the actor remembering to write
 * it is a trail that ends. A PostToolUse hook receives the tool call and, when the call comes
 * from a subagent, that agent's identity, so the row can be written by the machine instead.
 *
 * Design constraints, all deliberate:
 *  - It RECORDS and never gates. PostToolUse runs after the tool and cannot block it.
 *    emberdoor-core:guard-bash already gates commands; a second gate with a different table on
 *    the same call would give two answers to one question.
 *  - It has no output channel at all. No stdout (additionalContext would put a line into the
 *    model's context on every outward action) and never stderr (stderr is the exit-2 blocking
 *    channel, which no Emberdoor hook uses). Its only effect is one appended line on disk.
 *  - On anything it does not understand — unparseable stdin, a non-object payload, a missing
 *    field, an unwritable directory — it exits 0 in silence and writes nothing. A hook that
 *    crashes on a payload is worse than no hook, and Claude Code treats a hook error as
 *    non-blocking, so a crash would be an invisible gap rather than a visible failure.
 *  - Node standard library only. The `enforcement` level is asked of emberdoor-core when it is
 *    installed beside this plugin (hooks/kernel-policy.mjs), so a personal or managed layer counts
 *    here as it does for the kernel's own gates (issue #248). Without it, the team file decides.
 *
 * Opt-in follows the kernel convention in plugins/emberdoor-core/hooks/guard-write.mjs:
 * silent until `.emberdoor/` exists (i.e. `emberdoor init` has run), off when `.emberdoor/config.json`
 * sets `enforcement: "off"`, off when it sets `business.actionLedger: false`. There is no
 * override arm: an override is the escape hatch of a gate, and this is not a gate. A lower
 * `enforcement` level ("warn") never switches the ledger off on its own — project memory
 * fact-0009 records the mistake of letting a level disable a gate whose own flag says it is on.
 *
 * ---------------------------------------------------------------------------------------
 * CLASSES
 *
 *   routine       reads, local writes inside the project, tests, builds. NOT RECORDED: a ledger
 *                 that records everything is a log nobody reads.
 *   outward       anything a third party can observe: `git push`, `gh` issue/PR/release/api
 *                 mutations, a package or image publish, an HTTP request that is not a GET, a
 *                 copy to a remote host or bucket.
 *   irreversible  history rewrite, force push, deploy and infrastructure apply, a destructive
 *                 database or filesystem command, an account or billing action.
 *
 * The built-in table is a floor, not a census. It is deliberately conservative and it WILL miss
 * a tool it has never heard of; the project extends it in `.emberdoor/config.json`:
 *
 *   "business": {
 *     "actionLedger": true,
 *     "actionClasses": {
 *       "routine":      ["^git push origin docs-preview$"],
 *       "outward":      [{ "tool": "Bash", "pattern": "\\bmycli\\s+announce\\b" }],
 *       "irreversible": ["\\bmycli\\s+wipe\\b"]
 *     },
 *     "authorisation": "ADR-0012"      // or { "irreversible": "ADR-0012", "outward": "..." }
 *   }
 *
 * Each entry is a case-insensitive regular expression matched against one simple command (for
 * Bash, after quote-aware splitting on `&&`, `||`, `;`, `|`, `&` and newlines), against the file
 * path (Write, Edit) or against the URL (WebFetch). A configured entry is consulted BEFORE the
 * built-in table, so a project can demote a default; if entries of several classes match, the most
 * severe wins. An entry that is not a valid expression is ignored, not fatal. A command is
 * classified by its most severe simple command.
 *
 * WHEN NOT TO RELY ON THIS, and who owns what it excludes
 *
 *  - It is not a gate. Refusing `git push --force` is emberdoor-core:guard-bash. This file only
 *    notes afterwards that it happened.
 *  - It reads the command text, not its effect. `./deploy.sh` is routine to this hook, because
 *    nothing in the text says otherwise; add it to `business.actionClasses` once you know.
 *    Absence of a row is therefore NOT evidence that nothing outward happened.
 *  - It sees tool calls made through Bash, Write, Edit, WebFetch and, since M17, MCP connector
 *    tools (`mcp__.*`, a separate matcher group). A connector call is classified by its NAME alone
 *    with `data/outward-tools.json` (a byte-identical copy of emberdoor-core's) and the project's
 *    `connectors.toolClasses`, exactly as emberdoor-core:connector-gate classifies it. A call the
 *    gate denied, or the user declined, never runs, so PostToolUse never fires and there is no row.
 *  - It does not decide whether an action was authorised. `authorisedBy` is the reference the
 *    project's config names, copied verbatim, or null. It is never inferred.
 *  - Redaction of the recorded command is best-effort pattern matching (bearer tokens, key
 *    prefixes, `password=`, inline URL credentials), not a guarantee. Keep secrets out of
 *    command lines.
 *  - Money belongs to emberdoor-economics; the legality of an action to emberdoor-legal; whether an
 *    outbound claim is substantiated to emberdoor-growth:guard-claims.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT — each line is checkable by piping a payload into this file:
 *  1. Stdout is always empty and stderr is always empty. The hook has no output channel.
 *  2. Exit code is 0 on every input, valid or not.
 *  3. Malformed, empty, non-object or unexpectedly shaped stdin (no tool_name, no tool_input)
 *     writes nothing.
 *  4. Silent unless `.emberdoor/` exists; silent under enforcement "off" and under
 *     business.actionLedger false; and STILL RECORDING under enforcement "warn" (fact-0009).
 *  5. A routine call (git status, a local Write, a GET WebFetch) appends nothing.
 *  6. An outward or irreversible call appends exactly one line to .emberdoor/audit/actions.jsonl:
 *     one JSON object with the keys ts, agent, agentId, sessionId, class, tool, action, target,
 *     permissionMode, outcome, authorisedBy, in that order, `action` at most 300 characters.
 *  7. `agent`/`agentId` are `agent_type`/`agent_id` from the payload when they are non-empty
 *     strings, else "main"/null. They are never guessed from anything else.
 *  8. `outcome` is "failed" on a PostToolUseFailure event or when the tool response says so,
 *     "ok" only on a PostToolUse event whose response is an object with no failure marker, and
 *     "pending" in every other case, including a response that is missing and a command that
 *     was moved to the background, which has not finished.
 *  9. `authorisedBy` is null unless config names a reference for the row's class.
 * 10. Append-only: the file is opened for append and never rewritten; a second run leaves the
 *     bytes of the first row unchanged. This hook never writes `supersedes`; a correction is a
 *     new row written by whoever corrects, carrying the superseded row's ts and agent.
 * 11. A 12 MB payload completes well inside the hooks.json timeout: only the command, path or
 *     URL fields are read, and at most 4_000 characters of a command are classified.
 * 12. On PreSkillShellCommand (a command a skill injects while loading, which PostToolUse never
 *     sees; matcher Bash|PowerShell, M05) the hook still returns no opinion. An outward or
 *     irreversible injected command appends exactly one row with the item-6 keys followed by
 *     `phase: "pre"`, `source: "skill-injection"` and `skill` (command_name cut to [\w:.-],
 *     at most 80 characters, "unnamed" when absent); `outcome` is "pending". A routine
 *     injected command appends nothing (item 5). PostToolUse rows never carry these keys.
 * 13. An `mcp__` call (M17) the table classifies outward or irreversible — an unknown name is
 *     outward — appends exactly one row with the item-6 keys followed by `source: "connector"`
 *     and `approvedBy` (the approver of an active `.emberdoor/approvals.json` attestation for the
 *     tool, else null). `action` is the tool name, `target` the server name. Nothing from
 *     `tool_input` or `tool_response` is written: counts and metadata only. A `local` (Emberdoor's
 *     own server) or `read` name appends nothing.
 *
 * DEGRADATION: without emberdoor-core the enforcement level comes from `.emberdoor/config.json` alone.
 * No dependency on an MCP server, gh or network access. Every failure resolves to silence, which is the same as not
 * being installed.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { layeredEnforcement, layeredStdin } from './kernel-policy.mjs';
import { loadOutwardTools, classifyTool, compileToolClasses, findApproval, readApprovals, validConnectors } from './outward-tools.mjs';
import { safeAppend, readPlain } from './safe-write.mjs';
import { maskText, recordable } from './command-redaction.mjs';
import { hasState, stateBase, stateFiles } from './state-folders.mjs';

// The connector table this plugin ships: a byte-identical copy of emberdoor-core's (M17), so the
// ledger classifies an mcp__ name exactly as the connector gate does, with no sibling installed.
const OUTWARD_TOOLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'outward-tools.json');

const MAX_ACTION = 300;      // chars of command / path / url kept in the row
const MAX_CLASSIFY = 4_000;  // chars of a command ever classified; bounds worst-case work
const MAX_FIELD = 200;       // identity fields come from the payload; bound them
const MAX_SEGMENTS = 64;     // simple commands examined per Bash call
const MAX_WRAP_DEPTH = 2;    // `bash -c "…"` inside `bash -c "…"`

const SEVERITY = { routine: 0, outward: 1, irreversible: 2 };
const CLASS_NAMES = Object.keys(SEVERITY);

/* ------------------------------------------------------------ hook plumbing */

/**
 * How long this hook waits for more stdin and how much it reads (ROADMAP M95): the `stdin` limits
 * it declares in data/hook-registry.json, or the defaults. Self-contained twin of emberdoor-core's
 * stdinLimits(), because the hook must read its input with no sibling installed.
 */
const STDIN_DEFAULTS = Object.freeze({ idleMs: 2000, maxBytes: 32 * 1024 * 1024 });
function stdinLimits() {
  try {
    const self = fileURLToPath(import.meta.url);
    const file = path.join(path.dirname(self), '..', 'data', 'hook-registry.json');
    const declared = JSON.parse(fs.readFileSync(file, 'utf8')).hooks[path.basename(self)].stdin;
    const ok = (v) => Number.isInteger(v) && v > 0;
    if (ok(declared.idleMs) && ok(declared.maxBytes)) return { idleMs: declared.idleMs, maxBytes: declared.maxBytes };
  } catch { /* the defaults then */ }
  return { ...STDIN_DEFAULTS };
}

/**
 * Read stdin to its end, inside the limits: `{ text, problem }`. `problem` is null unless the
 * pipe stayed open with no byte arriving for `idleMs`, or the payload passed `maxBytes`; stdin is
 * then destroyed so the open pipe cannot keep this process alive. A read error yields an empty
 * text rather than throwing. The earlier readFileSync(0) blocked for as long as the pipe was open.
 */
async function readStdin() {
  const { idleMs, maxBytes } = await layeredStdin(path.basename(fileURLToPath(import.meta.url))) ?? stdinLimits();
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const chunks = [];
    let size = 0;
    let settled = false;
    let timer = null;
    const settle = (text, problem) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (problem) { try { stdin.destroy(); } catch { /* already closed */ } }
      resolve({ text, problem });
    };
    timer = setTimeout(() => settle('', `stdin was not closed within ${idleMs} ms`), idleMs);
    stdin.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) { settle('', `stdin is larger than the ${maxBytes}-byte limit this hook reads`); return; }
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      timer.refresh();
    });
    stdin.on('end', () => settle(Buffer.concat(chunks).toString('utf8'), null));
    stdin.on('error', () => settle('', null));
  });
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmptyString = (v) => typeof v === 'string' && v.trim() !== '';

/** Same file as the kernel: `config.json` in a state folder. Anything but an object reads as empty. */
function readConfig(base) {
  try {
    const raw = JSON.parse(readPlain(path.join(base, 'config.json')));
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Walk up for `.emberdoor` or `.git`, exactly as emberdoor-core's projectRoot does. */
function projectRoot(cwd) {
  const start = nonEmptyString(cwd) ? cwd : (process.env.CLAUDE_PROJECT_DIR || process.cwd());
  let dir = path.resolve(start);
  for (;;) {
    if (hasState(dir) || fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(start);
    dir = parent;
  }
}

/* ------------------------------------------------------------------ tokens */

/**
 * Quote-aware split into simple commands. Separators inside quotes do not split, so
 * `git commit -m "fix && push"` stays one command. Returns at most MAX_SEGMENTS strings.
 */
function splitSimpleCommands(cmd) {
  const out = [];
  let cur = '';
  let quote = null;
  const flush = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (let i = 0; i < cmd.length && out.length < MAX_SEGMENTS; i += 1) {
    const c = cmd[i];
    if (quote) {
      cur += c;
      if (c === '\\' && quote === '"' && i + 1 < cmd.length) { cur += cmd[i + 1]; i += 1; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '\\' && i + 1 < cmd.length) { cur += c + cmd[i + 1]; i += 1; continue; }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === '\n' || c === ';' || c === '|' || c === '&') {
      // `2>&1` and `>&2` are redirections, not a separator.
      if (c === '&' && (cmd[i - 1] === '>' || cmd[i - 1] === '<')) { cur += c; continue; }
      if ((c === '&' || c === '|') && cmd[i + 1] === c) i += 1;
      flush();
      continue;
    }
    cur += c;
  }
  flush();
  return out;
}

/** Quote-aware words of one simple command, quotes removed. */
function words(segment) {
  const out = [];
  let cur = '';
  let has = false;
  let quote = null;
  for (let i = 0; i < segment.length; i += 1) {
    const c = segment[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < segment.length) { cur += segment[i + 1]; i += 1; }
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; has = true; continue; }
    if (c === '\\' && i + 1 < segment.length) { cur += segment[i + 1]; i += 1; has = true; continue; }
    if (/\s/.test(c)) { if (has) out.push(cur); cur = ''; has = false; continue; }
    cur += c;
    has = true;
  }
  if (has) out.push(cur);
  return out;
}

const WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'builtin', 'time', 'nohup', 'exec', 'nice', 'ionice', 'stdbuf', 'setsid', 'timeout']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const ENV_ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;

/** Drop leading `VAR=x`, `sudo`, `env -i`, `timeout 5` so argv[0] is the real program. */
function stripPrefix(argv) {
  let a = argv.slice();
  for (let guard = 0; guard < 8 && a.length; guard += 1) {
    if (ENV_ASSIGN.test(a[0])) { a = a.slice(1); continue; }
    const base = path.basename(a[0]);
    if (!WRAPPERS.has(base)) break;
    a = a.slice(1);
    while (a.length && (a[0].startsWith('-') || ENV_ASSIGN.test(a[0]) || (base === 'timeout' && /^\d+[smhd]?$/.test(a[0])))) a = a.slice(1);
  }
  return a;
}

const programName = (argv) => (argv.length ? path.basename(argv[0]).replace(/\.(exe|cmd|bat)$/i, '').toLowerCase() : '');
const hasFlag = (args, ...flags) => args.some((t) => flags.includes(t));
const hasShortFlag = (args, letter) => args.some((t) => /^-[A-Za-z]+$/.test(t) && t.includes(letter));

/* ------------------------------------------------------- built-in classifier */

const SAFE_RM_TARGETS = /(^|\/)(node_modules|dist|build|out|coverage|\.cache|\.next|\.nuxt|\.turbo|target|tmp|temp|__pycache__|\.pytest_cache)\/?$/;
const SQL_DESTRUCTIVE = /\b(drop\s+(table|database|schema|index|view)|truncate\s+(table\s+)?\w+|delete\s+from|flushall|flushdb)\b/i;
const DB_CLIENTS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3', 'mongosh', 'mongo', 'redis-cli', 'sqlcmd', 'clickhouse-client']);
const HTTP_CLIENTS = new Set(['curl', 'wget', 'http', 'https', 'xh', 'httpie']);
const DEPLOY_VERBS = {
  vercel: ['deploy', 'promote', 'rollback', '--prod'],
  netlify: ['deploy'],
  firebase: ['deploy'],
  fly: ['deploy', 'destroy'],
  flyctl: ['deploy', 'destroy'],
  wrangler: ['deploy', 'publish', 'delete'],
  serverless: ['deploy', 'remove'],
  sls: ['deploy', 'remove'],
  sam: ['deploy', 'delete'],
  cdk: ['deploy', 'destroy'],
  pulumi: ['up', 'destroy'],
  terraform: ['apply', 'destroy', 'import'],
  tofu: ['apply', 'destroy', 'import'],
  terragrunt: ['apply', 'destroy', 'run-all'],
  helm: ['install', 'upgrade', 'uninstall', 'rollback', 'delete'],
  kubectl: ['apply', 'delete', 'replace', 'rollout', 'scale', 'patch', 'create', 'drain', 'cordon'],
  'ansible-playbook': [''],
  heroku: ['releases:rollback', 'apps:destroy', 'pipelines:promote', 'maintenance:on'],
};
const ACCOUNT_MUTATIONS = /^(create|delete|put|attach|detach|update|remove|close|enable|disable|invite|cancel|refund|capture|rotate|revoke)/;

function ghMethod(args) {
  const i = args.findIndex((t) => t === '-X' || t === '--method');
  const joined = args.find((t) => /^--method=/.test(t));
  const m = i >= 0 ? args[i + 1] : joined ? joined.split('=')[1] : '';
  return String(m || '').toUpperCase();
}

function httpMethod(prog, args) {
  const eq = args.find((t) => /^(--request|--method)=/i.test(t));
  const i = args.findIndex((t) => ['-X', '--request', '--method'].includes(t));
  const explicit = String((i >= 0 ? args[i + 1] : eq ? eq.split('=')[1] : '') || '').toUpperCase();
  if (explicit) return explicit;
  const bodyFlag = args.some((t) => /^(-d|--data(-[a-z]+)?|-F|--form(-string)?|-T|--upload-file|--json|--post-data|--post-file|--body-data|--body-file)(=|$)/.test(t))
    || args.some((t) => /^-d./.test(t));
  if (bodyFlag) return 'POST';
  if (prog === 'http' || prog === 'https' || prog === 'xh' || prog === 'httpie') {
    // httpie: `key=value` / `key:=json` items imply a POST body.
    if (args.some((t) => /^[A-Za-z_][\w.-]*(=|:=|@)[^=]/.test(t) && !t.includes('://'))) return 'POST';
  }
  return 'GET';
}

const urlOf = (args) => args.find((t) => /^[a-z][a-z0-9+.-]*:\/\/[^\s]+/i.test(t));

function hostOf(url) {
  try { return new URL(url).host || null; } catch { return null; }
}

/** `{ cls, target }` for one argv (already prefix-stripped); `cls` is a name from SEVERITY. */
function classifyArgv(argvIn, depth) {
  const argv = stripPrefix(argvIn);
  const prog = programName(argv);
  const args = argv.slice(1);
  const none = { cls: 'routine', target: null };
  if (!prog) return none;

  if (SHELLS.has(prog)) {
    const ci = args.findIndex((t) => /^-[a-z]*c$/.test(t));
    if (ci >= 0 && typeof args[ci + 1] === 'string' && depth < MAX_WRAP_DEPTH) return classifyCommandText(args[ci + 1], depth + 1);
    return none;
  }
  if (prog === 'eval' && args.length && depth < MAX_WRAP_DEPTH) return classifyCommandText(args.join(' '), depth + 1);
  if (prog === 'xargs') return classifyArgv(args.filter((t, i) => i > 0 || !t.startsWith('-')), depth);

  if (prog === 'git') return classifyGit(args);
  if (prog === 'gh') return classifyGh(args);

  if (['npm', 'pnpm', 'yarn', 'bun'].includes(prog)) {
    const sub = args.find((t) => !t.startsWith('-'));
    if (['unpublish', 'deprecate', 'token', 'owner', 'access'].includes(sub)) return { cls: 'irreversible', target: 'npm registry' };
    if (sub === 'publish' || (sub === 'npm' && args.includes('publish'))) return { cls: 'outward', target: 'npm registry' };
    return none;
  }
  if (prog === 'cargo') {
    const sub = args.find((t) => !t.startsWith('-'));
    if (sub === 'publish' || sub === 'yank' || sub === 'owner') return { cls: 'outward', target: 'crates.io' };
    return none;
  }
  if (prog === 'twine' && args.includes('upload')) return { cls: 'outward', target: 'package index' };
  if (prog === 'docker' || prog === 'podman') {
    const sub = args.find((t) => !t.startsWith('-'));
    if (sub === 'push') return { cls: 'outward', target: args.filter((t) => !t.startsWith('-')).pop() || null };
    if (sub === 'system' && args.includes('prune')) return { cls: 'irreversible', target: null };
    if (sub === 'volume' && (args.includes('rm') || args.includes('prune'))) return { cls: 'irreversible', target: null };
    return none;
  }

  if (HTTP_CLIENTS.has(prog)) {
    const method = httpMethod(prog, args);
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return none;
    const url = urlOf(args);
    return { cls: 'outward', target: url ? hostOf(url) : null };
  }
  if (['scp', 'sftp', 'rsync', 'ssh', 'sendmail', 'mail', 'mutt', 'msmtp'].includes(prog)) {
    const remote = args.find((t) => !t.startsWith('-') && (/^[^\s/@:]+@[^\s/:]+/.test(t) || /^[A-Za-z0-9.-]+:/.test(t)));
    if (['sendmail', 'mail', 'mutt', 'msmtp'].includes(prog)) return { cls: 'outward', target: args.find((t) => /@/.test(t)) || null };
    if (remote && !/^[A-Za-z]:[\\/]/.test(remote)) return { cls: 'outward', target: remote.replace(/^[^@]*@/, '').split(':')[0] };
    return none;
  }

  if (prog === 'rm' || prog === 'rmdir' || prog === 'shred') {
    const targets = args.filter((t) => !t.startsWith('-'));
    const recursive = prog === 'shred' || hasFlag(args, '--recursive') || hasShortFlag(args, 'r') || hasShortFlag(args, 'R');
    if (!recursive && prog === 'rm') return none;
    if (prog === 'rmdir') return none;
    if (targets.length && targets.every((t) => SAFE_RM_TARGETS.test(t))) return none;
    return { cls: 'irreversible', target: targets[0] || null };
  }
  if (prog === 'find' && (args.includes('-delete') || args.includes('-exec') && args.some((t) => t === 'rm'))) return { cls: 'irreversible', target: args[0] || null };
  if (prog === 'dd' && args.some((t) => /^of=\/dev\//.test(t))) return { cls: 'irreversible', target: args.find((t) => t.startsWith('of=')).slice(3) };
  if (prog.startsWith('mkfs') || prog === 'wipefs') return { cls: 'irreversible', target: args.find((t) => t.startsWith('/dev/')) || null };

  if (DB_CLIENTS.has(prog) && SQL_DESTRUCTIVE.test(args.join(' '))) return { cls: 'irreversible', target: null };
  if (prog === 'dropdb' || prog === 'dropuser') return { cls: 'irreversible', target: args.filter((t) => !t.startsWith('-')).pop() || null };
  if (prog === 'prisma' && ((args.includes('migrate') && (args.includes('reset') || args.includes('deploy'))) || (args.includes('db') && args.includes('push') && args.includes('--force-reset')))) return { cls: 'irreversible', target: null };

  if (prog === 'gcloud' || prog === 'az' || prog === 'aws' || prog === 'doctl' || prog === 'oci') return classifyCloud(prog, args);
  if (prog === 'stripe') {
    if (args.some((t) => ACCOUNT_MUTATIONS.test(t) || t === 'post' || t === 'delete')) return { cls: 'irreversible', target: 'stripe' };
    return none;
  }
  if (prog === 'gsutil' || prog === 'rclone' || prog === 'mc') {
    if (args.includes('rm') || args.includes('rb') || args.includes('purge') || args.includes('delete') || args.includes('sync')) return { cls: 'irreversible', target: args.find((t) => /:\/\//.test(t)) || null };
    if (args.includes('cp') || args.includes('mv') || args.includes('copy') || args.includes('move')) return { cls: 'outward', target: args.find((t) => /:\/\//.test(t)) || null };
    return none;
  }

  const verbs = DEPLOY_VERBS[prog];
  if (verbs) {
    if (verbs.includes('')) return { cls: 'irreversible', target: null };
    if (args.some((t) => verbs.includes(t))) return { cls: 'irreversible', target: null };
  }
  if (prog === 'cap' && args.includes('deploy')) return { cls: 'irreversible', target: null };
  return none;
}

function classifyGit(args) {
  // Skip global options: `-C <dir>`, `-c <k=v>`, `--git-dir=…`, `--no-pager`.
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += (args[i] === '-C' || args[i] === '-c') ? 2 : 1;
  const sub = args[i];
  const rest = args.slice(i + 1);
  const positional = rest.filter((t) => !t.startsWith('-'));
  const none = { cls: 'routine', target: null };
  switch (sub) {
    case 'push': {
      const remote = positional[0] || null;
      const forced = rest.some((t) => /^(-f|--force(-with-lease|-if-includes)?(=.*)?|--mirror|--delete|-d|--prune)$/.test(t))
        || (rest.some((t) => /^-[A-Za-z]*f[A-Za-z]*$/.test(t)))
        || positional.slice(1).some((t) => t.startsWith('+') || t.startsWith(':'));
      return { cls: forced ? 'irreversible' : 'outward', target: remote };
    }
    case 'filter-branch':
    case 'filter-repo':
    case 'rebase':
      return { cls: 'irreversible', target: null };
    case 'reset': return hasFlag(rest, '--hard') ? { cls: 'irreversible', target: null } : none;
    case 'commit': return hasFlag(rest, '--amend') ? { cls: 'irreversible', target: null } : none;
    case 'clean': return rest.some((t) => /^-[A-Za-z]*f/.test(t) || t === '--force') ? { cls: 'irreversible', target: null } : none;
    case 'branch': return hasFlag(rest, '-D') || (hasFlag(rest, '--delete') && hasFlag(rest, '--force')) ? { cls: 'irreversible', target: positional[0] || null } : none;
    case 'reflog': return rest.includes('expire') ? { cls: 'irreversible', target: null } : none;
    case 'gc': return rest.some((t) => /^--prune=now/.test(t)) ? { cls: 'irreversible', target: null } : none;
    case 'update-ref': return hasFlag(rest, '-d') ? { cls: 'irreversible', target: null } : none;
    default: return none;
  }
}

const GH_VALUE_FLAGS = new Set(['-X', '--method', '-f', '-F', '--field', '--raw-field', '-H', '--header', '--input', '-q', '--jq', '-t', '--template', '--hostname', '-R', '--repo', '-b', '--body', '-t', '--title']);

/** Positional words of a gh command: option values (`-X POST`) are not positional. */
function ghPositional(args) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (GH_VALUE_FLAGS.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) out.push(args[i]);
  }
  return out;
}

function classifyGh(args) {
  const pos = ghPositional(args);
  const [g, v] = pos;
  const repoIdx = args.findIndex((t) => t === '-R' || t === '--repo');
  const target = repoIdx >= 0 ? args[repoIdx + 1] || null : null;
  if (g === 'api') {
    const method = ghMethod(args);
    const bodyFields = args.some((t) => ['-f', '-F', '--field', '--raw-field', '--input'].includes(t));
    if (method === 'DELETE') return { cls: 'irreversible', target: pos[1] || null };
    if ((method && method !== 'GET') || (!method && bodyFields)) return { cls: 'outward', target: pos[1] || null };
    return { cls: 'routine', target: null };
  }
  if (g === 'repo' && ['delete', 'archive', 'transfer', 'rename'].includes(v)) return { cls: 'irreversible', target: pos[2] || target };
  if (g === 'release' && v === 'delete') return { cls: 'irreversible', target };
  if (g === 'secret' && ['delete', 'set'].includes(v)) return { cls: 'irreversible', target };
  if (g === 'auth' && ['logout', 'refresh'].includes(v)) return { cls: 'irreversible', target: null };
  if (g === 'ssh-key' || g === 'gpg-key') return v === 'list' ? { cls: 'routine', target: null } : { cls: 'irreversible', target: null };
  if (['issue', 'pr', 'release', 'gist', 'repo', 'workflow', 'label', 'project', 'discussion'].includes(g)) {
    const readOnly = ['view', 'list', 'status', 'diff', 'checks', 'download', 'clone', 'watch', 'ls'];
    if (!v || readOnly.includes(v)) return { cls: 'routine', target: null };
    if (g === 'pr' && v === 'checkout') return { cls: 'routine', target: null };
    return { cls: 'outward', target };
  }
  return { cls: 'routine', target: null };
}

function classifyCloud(prog, args) {
  const pos = args.filter((t) => !t.startsWith('-'));
  if (prog === 'aws') {
    if (pos[0] === 's3') {
      const dest = pos.find((t) => /^s3:\/\//.test(t)) || null;
      if (['rm', 'rb'].includes(pos[1])) return { cls: 'irreversible', target: dest };
      if (['cp', 'mv', 'sync'].includes(pos[1]) && dest) return { cls: 'outward', target: dest };
      return { cls: 'routine', target: null };
    }
    if (['iam', 'organizations', 'account', 'billing', 'budgets', 'ce'].includes(pos[0]) && ACCOUNT_MUTATIONS.test(pos[1] || '')) return { cls: 'irreversible', target: pos[0] };
    if (pos.slice(1, 3).some((t) => /^(delete|terminate|deploy|destroy|purge|deregister|remove)/.test(t))) return { cls: 'irreversible', target: pos[0] || null };
    return { cls: 'routine', target: null };
  }
  const destructive = pos.some((t) => /^(delete|deploy|destroy|remove|purge|terminate|rollback)$/.test(t));
  const billing = pos.some((t) => t === 'billing' || t === 'account') && pos.some((t) => ACCOUNT_MUTATIONS.test(t));
  if (destructive || billing) return { cls: 'irreversible', target: pos[0] || null };
  return { cls: 'routine', target: null };
}

/* ------------------------------------------------------------- classification */

function more(a, b) {
  return SEVERITY[b.cls] > SEVERITY[a.cls] ? b : a;
}

function classifyCommandText(text, depth = 0) {
  let best = { cls: 'routine', target: null };
  for (const seg of splitSimpleCommands(text)) {
    best = more(best, classifyArgv(words(seg), depth));
    if (best.cls === 'irreversible') break;
  }
  return best;
}

/**
 * Compile `business.actionClasses` into `[{ cls, tool|null, re }]`. A malformed table, a
 * non-string pattern or an expression that does not compile loses that entry only.
 */
function compileTable(cfg) {
  const table = isObject(cfg.business) && isObject(cfg.business.actionClasses) ? cfg.business.actionClasses : {};
  const out = [];
  for (const cls of CLASS_NAMES) {
    const list = Array.isArray(table[cls]) ? table[cls] : [];
    for (const entry of list) {
      const pattern = typeof entry === 'string' ? entry : (isObject(entry) ? entry.pattern : null);
      const tool = isObject(entry) && nonEmptyString(entry.tool) ? entry.tool : null;
      if (!nonEmptyString(pattern)) continue;
      try { out.push({ cls, tool, re: new RegExp(pattern, 'i') }); } catch { /* ignore this entry */ }
    }
  }
  return out;
}

/** The most severe configured class matching `text`, or null when nothing in the table does. */
function configured(table, tool, text) {
  let hit = null;
  for (const e of table) {
    if (e.tool && e.tool !== tool) continue;
    if (e.re.test(text) && (!hit || SEVERITY[e.cls] > SEVERITY[hit])) hit = e.cls;
  }
  return hit;
}

const SHELL_TOOLS = new Set(['Bash', 'PowerShell', 'Monitor']);
const SKILL_EVENT = 'PreSkillShellCommand';
const SKILL_NAME_MAX = 80;
const skillName = (raw) => String(raw ?? '').replace(/[^\w:.-]/g, '').slice(0, SKILL_NAME_MAX) || 'unnamed';

/**
 * A connector (MCP) call, classified from its NAME only by the M17 table, with the project's
 * `connectors.toolClasses` applied as the gate applies them. `local` and `read` are routine.
 * The tool input is never read: the row carries the tool name and the server, nothing else.
 */
function classifyConnector(tool, cfg) {
  const t = loadOutwardTools(OUTWARD_TOOLS);
  // The kernel's rule: a `connectors` key with any defect is ignored whole, by the gate and here alike.
  const toolClasses = validConnectors(cfg.connectors) ? cfg.connectors.toolClasses : null;
  const v = classifyTool(tool, t.table || null, compileToolClasses(toolClasses));
  if (!v) return null;
  return { cls: v.gated ? v.class : 'routine', target: v.server, action: tool, connector: true };
}

function classifyCall(tool, ti, table, root) {
  // External programs (git, gh, npm, curl) read the same under PowerShell as under Bash; Monitor runs a Bash command.
  if (SHELL_TOOLS.has(tool)) {
    const command = typeof ti.command === 'string' ? ti.command.slice(0, MAX_CLASSIFY) : '';
    if (!command.trim()) return null;
    let best = { cls: 'routine', target: null };
    for (const seg of splitSimpleCommands(command)) {
      const forced = configured(table, tool, seg);
      const found = forced ? { cls: forced, target: null } : classifyArgv(words(seg), 0);
      // A configured class replaces the default for that segment; the target still comes from the built-in reader.
      if (forced) found.target = classifyArgv(words(seg), 0).target;
      best = more(best, found);
    }
    return { ...best, action: command, shell: true };
  }
  if (tool === 'WebFetch') {
    const url = typeof ti.url === 'string' ? ti.url : '';
    if (!url) return null;
    const method = typeof ti.method === 'string' ? ti.method.toUpperCase() : 'GET';
    const forced = configured(table, tool, url);
    const cls = forced || (['GET', 'HEAD', 'OPTIONS'].includes(method) ? 'routine' : 'outward');
    return { cls, target: hostOf(url), action: url };
  }
  const file = typeof ti.file_path === 'string' ? ti.file_path : (typeof ti.notebook_path === 'string' ? ti.notebook_path : '');
  if (!file) return null;
  const abs = path.resolve(root, file);
  const rel = path.relative(root, abs).replace(/\\/g, '/');
  const display = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : abs;
  const forced = configured(table, tool, display) || configured(table, tool, abs.replace(/\\/g, '/'));
  return { cls: forced || 'routine', target: display, action: display };
}

/* -------------------------------------------------------------------- the row */

/** The only program names a row keeps when a command may hold a credential in an unknown shape. */
const NAMED_PROGRAMS = new Set([...SHELLS, ...DB_CLIENTS, ...HTTP_CLIENTS, ...Object.keys(DEPLOY_VERBS),
  'git', 'gh', 'npm', 'pnpm', 'yarn', 'bun', 'cargo', 'twine', 'docker', 'podman', 'scp', 'sftp', 'rsync', 'ssh', 'sendmail', 'mail',
  'mutt', 'msmtp', 'rm', 'find', 'dd', 'dropdb', 'dropuser', 'prisma', 'gcloud', 'az', 'aws', 'doctl', 'oci', 'stripe', 'gsutil', 'rclone',
  'vault', 'echo', 'printf', 'cat']);

const short = (v) => (nonEmptyString(v) ? v.trim().slice(0, MAX_FIELD) : null);

// Claude Code answers a command it moved to the background with a success that has not happened yet.
// `backgroundTaskId` marks it; the notice in the output is the second net, with the task id that a
// mere mention of the background does not have.
const BACKGROUND_NOTICE = /\b(?:running in (?:the )?background|moved to the background|backgrounded by user) with ID:/i;
const inBackground = (r) => nonEmptyString(r.backgroundTaskId)
  || [r.stdout, r.stderr].some((t) => typeof t === 'string' && BACKGROUND_NOTICE.test(t));

function outcomeOf(event, response) {
  if (event === 'PostToolUseFailure') return 'failed';
  if (isObject(response)) {
    const code = response.exit_code ?? response.exitCode ?? response.returncode;
    if (response.is_error === true || response.isError === true || response.success === false
      || response.interrupted === true || response.error || (typeof code === 'number' && code !== 0)) return 'failed';
    if (event === 'PostToolUse') return inBackground(response) ? 'pending' : 'ok';
  }
  return 'pending';
}

function authorisation(cfg, cls) {
  const a = isObject(cfg.business) ? cfg.business.authorisation : null;
  if (nonEmptyString(a)) return a.trim().slice(0, MAX_FIELD);
  if (isObject(a) && nonEmptyString(a[cls])) return a[cls].trim().slice(0, MAX_FIELD);
  return null;
}

/**
 * The approver an active `.emberdoor/approvals.json` attestation names for this tool, else null.
 * With several state folders every one must hold an active one, as the gate requires.
 */
function approverOf(root, tool) {
  const today = new Date().toISOString().slice(0, 10);
  const found = stateFiles(root, 'approvals.json').map((file) => findApproval(readApprovals(file), tool, today));
  return found.every((ap) => ap.state === 'active') ? short(String(found[0].entry.approver)) : null;
}

/** True when a configuration switches the ledger off: by its own flag, or with every gate (`level` when it is known). */
const silences = (cfg, level = null) => (level ?? cfg.enforcement) === 'off'
  // Only the ledger's own flag may switch it off beyond this point. `enforcement: "warn"`
  // softens Bash rules and nothing else (fact-0009), so it is deliberately not read here.
  || (isObject(cfg.business) && cfg.business.actionLedger === false);

/** The verdict under each configuration that governs the project, the most severe one winning. */
function strictestVerdict(cfgs, input, root) {
  const tool = input.tool_name;
  return cfgs
    .map((cfg) => (tool.startsWith('mcp__') ? classifyConnector(tool, cfg) : classifyCall(tool, input.tool_input, compileTable(cfg), root)))
    .filter(Boolean)
    .reduce((a, b) => (a && SEVERITY[a.cls] >= SEVERITY[b.cls] ? a : b), null);
}

/* ----------------------------------------------------------------------- main */

async function main() {
  // A pipe that is never closed, or a payload past the cap, is not a call this ledger can read.
  const { text, problem } = await readStdin();
  if (problem) return;
  const raw = text.trim();
  if (!raw) return;
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  if (!isObject(input)) return;
  if (!nonEmptyString(input.tool_name) || !isObject(input.tool_input)) return;

  const root = projectRoot(input.cwd);
  if (!hasState(root)) return;
  // One configuration per state folder, the one that holds the ledger first (state-folders.mjs).
  const cfgs = stateFiles(root).map(readConfig);
  // The level with every layer applied, where emberdoor-core can be asked; else what each team file says.
  const level = await layeredEnforcement(nonEmptyString(input.cwd) ? input.cwd : '', input.session_id);
  if (level === 'off' || cfgs.every((c) => silences(c, level))) return;
  const [cfg] = cfgs;

  const tool = input.tool_name;
  const verdict = strictestVerdict(cfgs, input, root);
  if (!verdict || verdict.cls === 'routine') return;

  const row = {
    ts: new Date().toISOString(),
    agent: short(input.agent_type) || 'main',
    agentId: short(input.agent_id),
    sessionId: short(input.session_id),
    class: verdict.cls,
    tool: tool.slice(0, MAX_FIELD),
    action: (verdict.shell ? recordable(verdict.action, NAMED_PROGRAMS) : maskText(verdict.action)).slice(0, MAX_ACTION),
    target: verdict.target ? maskText(verdict.target).slice(0, MAX_ACTION) : null,
    permissionMode: short(input.permission_mode),
    // Monitor answers while its command still runs: how that ends is not known here.
    outcome: tool === 'Monitor' && input.hook_event_name === 'PostToolUse' ? 'pending' : outcomeOf(input.hook_event_name, input.tool_response),
    authorisedBy: authorisation(cfg, verdict.cls),
    ...(input.hook_event_name === SKILL_EVENT && { phase: 'pre', source: 'skill-injection', skill: skillName(input.command_name) }),
    ...(verdict.connector && { source: 'connector', approvedBy: approverOf(root, tool) }),
  };

  const dir = path.join(stateBase(root), 'audit');
  fs.mkdirSync(dir, { recursive: true });
  // One write call per row on an append-mode descriptor: rows from concurrent subagents
  // interleave by whole line, never by byte.
  // Never through a link (safe-write.mjs). This hook is silent, so emberdoor-core's session start and
  // `emberdoor doctor` name a link at .emberdoor/audit.
  safeAppend(root, path.join(dir, 'actions.jsonl'), `${JSON.stringify(row)}\n`);
}

try {
  await main();
} catch {
  // Fail open and silent: an unwritable directory, a payload shape nobody foresaw.
}
// The hook ends by itself (as emberdoor-core lib/hook-end.mjs). What fails from here on, such as a
// reader that has gone away, does not change that.
process.exitCode = 0;
process.on('uncaughtException', () => {});
