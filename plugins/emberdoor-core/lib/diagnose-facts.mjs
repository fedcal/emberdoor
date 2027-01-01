/**
 * Facts computed from a transcript, for the default output of `emberdoor transcript` (M100).
 *
 * Nothing here returns text of the transcript. Every string returned is a member of a list written
 * in this file, so a credential in an input can only come out as one of those words, or as a small
 * number. No redactor is involved: a filter that knows shapes always misses some.
 */
import { BUILT_IN_GATES } from './gates-report.mjs';
import { PRODUCT_NAMES } from './names.mjs';
import { isDay } from './plain-values.mjs';

/* -------------------------------------------------------------------- tools */

// Built-in tools: the table at https://code.claude.com/docs/en/tools-reference (read 2026-12-24),
// then names of earlier versions that older transcripts hold.
const KNOWN_TOOLS = new Set([
  'Agent', 'Artifact', 'AskUserQuestion', 'Bash', 'CodeHost', 'CronCreate', 'CronDelete', 'CronList', 'Edit', 'EndConversation', 'EnterPlanMode', 'EnterWorktree',
  'ExitPlanMode', 'ExitWorktree', 'Glob', 'Grep', 'ListAgents', 'ListConnectors', 'ListMcpResourcesTool', 'ListPlugins', 'ListSkills', 'LSP', 'McpEvents', 'Monitor',
  'NotebookEdit', 'PowerShell', 'PushNotification', 'Read', 'ReadMcpResourceTool', 'ReadNotifications', 'RemoteTrigger', 'REPL', 'ReportFindings', 'ScheduleWakeup',
  'SearchMcpRegistry', 'SearchPlugins', 'SearchSkills', 'SendFeedback', 'SendMessage', 'SendUserFile', 'ShareOnboardingGuide', 'Skill', 'SubagentHandback',
  'SuggestConnectors', 'SuggestPluginInstall', 'SuggestSkills', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskOutput', 'TaskStop', 'TaskUpdate', 'TodoWrite', 'ToolSearch',
  'WaitForMcpServers', 'WebFetch', 'WebSearch', 'Workflow', 'Write',
  'MultiEdit', 'NotebookRead', 'BashOutput', 'KillShell', 'KillBash', 'LS', 'Task', 'TodoRead', 'SlashCommand', 'StructuredOutput',
]);

/** A known tool name; `other (MCP)` for a tool of an MCP server; `other` for anything else. */
export function toolLabel(name) {
  if (typeof name !== 'string') return 'other';
  if (KNOWN_TOOLS.has(name)) return name;
  return name.startsWith('mcp__') ? 'other (MCP)' : 'other';
}

/* ----------------------------------------------------------------- patterns */

// Flags a package manager takes before the script name.
const PM_FLAGS = String.raw`(?:\s+(?:(?:--prefix|--workspace|--filter|--dir|--cwd|-C|-F|-w)(?:=|\s+)\S+|-r|--recursive|--silent|-s))*`;

/**
 * Every pattern this module applies to a transcript. They are in one table because the transcript is
 * untrusted: test/diagnose-review3.test.mjs runs each of them on hostile text with a time budget, and
 * fails when a pattern is written anywhere else in the file. A pattern that repeats must read any
 * character in one way only (third review B1: `-k` read as two kinds of flag made a 281-byte
 * transcript run for minutes).
 */
export const PATTERNS = Object.freeze({
  // Commands. M100 review F14: a verification is a RUNNER at the start of a command segment, not a
  // command that contains the word "test" (`ls test/` ran nothing).
  segment: /&&|\|\||[;|\n]/,
  space: /\s+/,
  assignment: /^[A-Za-z_][A-Za-z0-9_]*=/,
  duration: /^[0-9.]{1,16}[smhd]?$/,
  service: /^[\w.-]{1,128}$/,
  asksForHelp: /\s--(?:help|version)(?:\s|$)/,
  checkScript: /(?:validate|verify|check|lint|test)[\w-]{0,64}\.m?[jt]s$/i,
  runner: new RegExp([
    String.raw`(?:npm|pnpm|yarn|bun)${PM_FLAGS}\s+(?:run\s+|run-script\s+)?(?:test|t|lint|check|build|verify|typecheck|type-check|e2e|ci|validate)(?![\w-])`,
    String.raw`(?:npx|bunx|pnpm\s+exec|pnpm\s+dlx|yarn\s+dlx)\s+(?:jest|vitest|mocha|playwright|eslint|tsc|prettier\s+--check|biome|stylelint|ava|tap)\b`,
    String.raw`(?:jest|vitest|mocha|playwright\s+test|eslint|tsc|pytest|tox|nox|ruff|mypy|flake8|pylint|rspec|phpunit|golangci-lint|clippy-driver|shellcheck|hadolint|ctest)\b`,
    String.raw`node\s+--test\b`,
    String.raw`python[0-9.]{0,8}\s+-m\s+(?:pytest|unittest|mypy|ruff|tox)\b`,
    String.raw`(?:go\s+(?:test|vet|build)|cargo\s+(?:test|clippy|check|build|nextest)|dotnet\s+(?:test|build)|swift\s+(?:test|build)|deno\s+(?:test|check|lint)|bun\s+test|ng\s+(?:test|lint|build))\b`,
    String.raw`(?:mvn|\.\/mvnw|gradle|\.\/gradlew)\b[^\n]{0,120}?\b(?:test|verify|check|build|package|install)\b`,
    String.raw`rake\s+(?:test|spec|lint|check)\b`,
    String.raw`make\s+(?:-\S+\s+)*(?:test|tests|check|lint|build|verify|ci)\b`,
  ].map((r) => `^(?:${r})`).join('|'), 'i'),
  // Results.
  exitCode: /^\s{0,8}(?:Error: )?Exit code ([0-9]{1,3})(?![0-9])/i,
  emberdoorGate: new RegExp(`\\b(?:${PRODUCT_NAMES.join('|')}) gate\\b`, 'i'), // a transcript may predate a rename
  denial: /\b(?:denied|blocked|not allowed|disallowed|refused|rejected)\b/i,
  // Words of a refusal that name something else: `bash: ./x.sh: Permission denied` is the operating
  // system refusing a file, `Connection refused` a server, `[rejected]` git, `(publickey)` SSH.
  fileError: /^(?!error:)[^\n:]{1,64}:[^\n]{1,512}: permission denied[ \t]{0,8}$|^zsh: permission denied: /gim,
  otherRefusal: /\bconnection refused\b|\[(?:remote )?rejected\]|\bpermission denied \([^)\n]{1,80}\)|\b(?:EACCES|EPERM)\b[:,]? ?(?:permission denied|operation not permitted)?/gi,
  // What Claude Code says when a call did not run. Where each wording comes from: SKILL.md.
  harnessRefusal: /\bpermission to use\b|\bhook error:|\b(?:haven['\u2019]t|have not) granted it yet\b|\brequires approval\b|\bwas not reviewed and did not run\b|\bauto mode\b/i,
  'user-rejected': /\bdoes(?:n['\u2019]t| not) want to proceed\b|\btool use was rejected\b/i,
  interrupted: /\brequest interrupted\b/i,
  'context-limit': /\bprompt is too long\b|\bexceeded (?:the )?context window\b/i,
  'not-read-yet': /\bfile has not been read yet\b/i,
  'edit-mismatch': /\bstring to replace not found\b|\bfile has been (?:modified|unexpectedly modified)\b/i,
  authentication: /\bpermission denied \((?:publickey|password|keyboard)|\bauthentication failed\b|\binvalid credentials\b|\b401 unauthorized\b|\bcould not read username\b/i,
  network: /\bconnection (?:refused|reset|closed)\b|\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN)\b|\bcould not resolve host\b|\bnetwork is unreachable\b/i,
  'rate-limit': /\btoo many requests\b|\brate limit(?:ed)?\b/i,
  'version-control-conflict': /! \[(?:remote )?rejected\]|\bnon-fast-forward\b|\bCONFLICT \(/,
  timeout: /\btimed out\b|\bETIMEDOUT\b/i,
  'command-not-found': /\bcommand not found\b|\bis not recognized as (?:an internal|the name)\b/i,
  'out-of-resources': /\b(?:ENOSPC|ENOMEM|EMFILE)\b|\bno space left\b|\bout of memory\b/i,
  'module-not-found': /\bcannot find module\b|\bERR_MODULE_NOT_FOUND\b|\bModuleNotFoundError\b|\bno module named\b/i,
  'syntax-or-type-error': /\bSyntaxError\b|\bTypeError\b|\berror TS[0-9]{1,6}\b|\bparse error\b/i,
  'test-failure': /(?<![0-9])[1-9][0-9]{0,6} (?:tests? )?(?:failed|failing|failures?)\b|\bfail [1-9]|^FAIL\b|\bAssertionError\b/im,
  'file-not-found': /\bENOENT\b|\bno such file or directory\b|\bfile does not exist\b/i,
  'file-permission': /\b(?:EACCES|EPERM)\b|\bpermission denied\b|\boperation not permitted\b/i,
  'invalid-input': /\bInputValidationError\b|\b(?:unknown|invalid|unrecognized) (?:option|argument|flag)\b/i,
  timestamp: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/,
});
// end of PATTERNS

/* ----------------------------------------------------------------- commands */

const PASS_THROUGH = new Set(['sudo', 'time', 'env', 'nice', 'command', 'exec', 'xvfb-run']);
const RUN_WRAPPERS = new Set(['uv', 'poetry', 'pipenv', 'pdm', 'rye', 'hatch']);
const TIMEOUT_VALUE_FLAGS = new Set(['-k', '-s']);
const RUNNER_CHARS = 512;

/** The index after a run of flags from `i`; a flag in `withValue` also takes the next word. */
function skipFlags(words, i, withValue = new Set()) {
  let k = i;
  while (words[k]?.startsWith('-')) k += withValue.has(words[k]) ? 2 : 1;
  return k;
}

/** The index after the wrapper that starts at `i` and runs the command behind it, or `i`. */
function afterWrapper(words, i) {
  const [word, next] = [words[i], words[i + 1]];
  if (PASS_THROUGH.has(word) || PATTERNS.assignment.test(word)) return i + 1;
  if ((RUN_WRAPPERS.has(word) && next === 'run') || (word === 'bundle' && next === 'exec')) return i + 2;
  if (word === 'timeout') {
    const k = skipFlags(words, i + 1, TIMEOUT_VALUE_FLAGS);
    return PATTERNS.duration.test(words[k] ?? '') ? k + 1 : i;
  }
  const verb = word === 'docker-compose' ? i + 1 : word === 'docker' && next === 'compose' ? i + 2 : -1;
  if (verb !== -1 && (words[verb] === 'run' || words[verb] === 'exec')) {
    const k = skipFlags(words, verb + 1);
    return PATTERNS.service.test(words[k] ?? '') ? k + 1 : i;
  }
  return i;
}

/** The words of a command segment without the assignments and wrappers in front. One pass. */
function commandWords(segment) {
  const words = segment.trim().split(PATTERNS.space);
  let i = 0;
  for (let next = afterWrapper(words, 0); next !== i && next < words.length; next = afterWrapper(words, i)) i = next;
  return words.slice(i);
}

/** True when some segment of `command` starts with a test, build, lint or check runner. */
export function isVerificationCommand(command) {
  return String(command).split(PATTERNS.segment).some((seg) => {
    if (PATTERNS.asksForHelp.test(seg)) return false;
    const words = commandWords(seg);
    if (words[0] === 'node' && PATTERNS.checkScript.test((words[1] ?? '').slice(-RUNNER_CHARS))) return true;
    return PATTERNS.runner.test(words.join(' ').slice(0, RUNNER_CHARS));
  });
}

const KNOWN_PROGRAMS = new Set([
  'ansible', 'awk', 'aws', 'az', 'bash', 'biome', 'brew', 'bun', 'bunx', 'bundle', 'cargo', 'cat', 'cd', 'chmod', 'chown', 'claude', 'cmake', 'composer', 'cp', 'curl', 'cut',
  'date', 'deno', 'df', 'diff', 'docker', 'docker-compose', 'dotnet', 'du', 'echo', 'env', 'eslint', 'export', 'find', 'flutter', ...PRODUCT_NAMES, 'gcc', 'gcloud', 'gem', 'gh', 'git',
  'go', 'gradle', 'grep', 'head', 'helm', 'java', 'jest', 'jq', 'kill', 'kubectl', 'ln', 'ls', 'make', 'mkdir', 'mocha', 'mongosh', 'mv', 'mvn', 'mypy', 'mysql', 'ng', 'node',
  'npm', 'npx', 'openssl', 'php', 'pip', 'pip3', 'playwright', 'pnpm', 'poetry', 'prettier', 'printf', 'ps', 'psql', 'pwd', 'pytest', 'python', 'python3', 'rake', 'redis-cli',
  'rg', 'rm', 'rspec', 'rsync', 'ruby', 'ruff', 'rustc', 'scp', 'sed', 'sh', 'shellcheck', 'sleep', 'sort', 'source', 'sqlite3', 'ssh', 'swift', 'tail', 'tar', 'tee',
  'terraform', 'test', 'touch', 'tox', 'tr', 'tsc', 'unzip', 'uv', 'vitest', 'wc', 'wget', 'which', 'xargs', 'xcodebuild', 'yarn', 'zip', 'zsh',
]);
const PROGRAMS_MAX = 5;

/** The distinct programs a command starts, in order: closed-list names, `other` for the rest. */
export function programsOf(command) {
  const text = String(command);
  const heredoc = text.indexOf('<<');
  const end = heredoc === -1 ? -1 : text.indexOf('\n', heredoc);
  const found = [];
  for (const seg of (end === -1 ? text : text.slice(0, end)).split(PATTERNS.segment)) {
    const [word] = commandWords(seg);
    if (!word || word.startsWith('#')) continue;
    const label = KNOWN_PROGRAMS.has(word) ? word : 'other';
    if (!found.includes(label)) found.push(label);
    if (found.length === PROGRAMS_MAX) break;
  }
  return found;
}

/* ------------------------------------------------------------------ results */

/** The built-in guard rule a result names, or null. Plain search: a gate id is a fixed string. */
export function ruleIdIn(text) {
  const t = String(text);
  return BUILT_IN_GATES.find((id) => {
    for (let at = t.indexOf(id); at !== -1; at = t.indexOf(id, at + 1)) {
      if (!isIdChar(t[at - 1], ':') && !isIdChar(t[at + id.length])) return true;
    }
    return false;
  }) ?? null;
}
const ID_CHARS = new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-');
const isIdChar = (c, also) => c !== undefined && (ID_CHARS.has(c) || c === also);

/** The exit code Claude Code writes at the start of a failed command's result, or null. */
export function exitCodeOf(text) {
  const m = PATTERNS.exitCode.exec(String(text).slice(0, 64));
  return m && Number(m[1]) <= 255 ? Number(m[1]) : null;
}

/** The classes that mean the call was refused or stopped: repeating it is the wrong advice. */
export const REFUSAL_CLASSES = Object.freeze(['user-rejected', 'interrupted', 'blocked-by-guard', 'refused']);
// What went wrong in a call that ran, or that failed on its own. First match wins.
const CAUSES = Object.freeze(['context-limit', 'not-read-yet', 'edit-mismatch', 'authentication', 'network', 'rate-limit', 'version-control-conflict', 'timeout', 'command-not-found',
  'out-of-resources', 'module-not-found', 'syntax-or-type-error', 'test-failure', 'file-not-found', 'file-permission', 'invalid-input']);
export const ERROR_CLASSES = Object.freeze([...REFUSAL_CLASSES, ...CAUSES, 'nonzero-exit', 'unclassified']);

// Only the phrase goes: `Blocked by policy: EACCES: permission denied` is still a refusal.
const withoutPhrase = (m) => m.toLowerCase().replace('permission denied', '');

/**
 * The refusal class of a result, or null. Asked before any cause, because a refusal often quotes the
 * command or the reason, and their words name other classes (third review B2). A result that starts
 * with `Exit code N` ran, so its words are the program's, unless an Emberdoor gate or the user stopped it.
 */
function refusalClass(t, ran) {
  if (PATTERNS['user-rejected'].test(t)) return 'user-rejected';
  if (PATTERNS.interrupted.test(t)) return 'interrupted';
  const denied = PATTERNS.denial.test(t);
  if (denied && ruleIdIn(t) !== null && (!ran || PATTERNS.emberdoorGate.test(t))) return 'blocked-by-guard';
  if (ran) return null;
  if (PATTERNS.harnessRefusal.test(t)) return 'refused';
  const rest = t.replace(PATTERNS.fileError, withoutPhrase).replace(PATTERNS.otherRefusal, '');
  return denied && PATTERNS.denial.test(rest) ? 'refused' : null;
}

/** One word of ERROR_CLASSES for a failing result. A keyword match, not a judgement. */
export function errorClass(text) {
  const t = String(text);
  const code = exitCodeOf(t);
  return refusalClass(t, code !== null) ?? CAUSES.find((c) => PATTERNS[c].test(t)) ?? (code ? 'nonzero-exit' : 'unclassified');
}

/* --------------------------------------------------------------------- time */

const DAY_MS = 86_400_000;

/** A timestamp in the one form Claude Code writes that is also a real date. */
export const isTimestamp = (v) => typeof v === 'string' && PATTERNS.timestamp.test(v) && isDay(v.slice(0, 10)) && Number.isFinite(Date.parse(v));

/** Milliseconds from `from` to `to`, or null without two real timestamps in order within a week. */
export function elapsedMs(from, to) {
  if (!isTimestamp(from) || !isTimestamp(to)) return null;
  const ms = Date.parse(to) - Date.parse(from);
  return ms >= 0 && ms <= 7 * DAY_MS ? ms : null;
}

/** The computed facts of one failing result. `use` is its call, or null. */
export function failureFacts(text, use, timestamp) {
  return {
    tool: use?.name ?? 'unknown', programs: use?.programs ?? [], errorClass: errorClass(text), exitCode: exitCodeOf(text),
    resultLines: text === '' ? 0 : text.split('\n').length, resultChars: text.length, elapsedMs: elapsedMs(use?.timestamp, timestamp),
  };
}
