/**
 * Facts computed from a transcript, for the default output of `foundry transcript` (M100).
 *
 * Nothing here returns text of the transcript. Every string returned is a member of a list written
 * in this file, so a credential in an input can only come out as one of those words, or as a small
 * number. No redactor is involved: a filter that knows shapes always misses some.
 */
import { BUILT_IN_GATES } from './gates-report.mjs';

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

/* ----------------------------------------------------------------- commands */

// M100 review F14: a verification is a RUNNER at the start of a command segment, not a command that
// contains the word "test" (`ls test/` ran nothing). Env assignments and wrappers are skipped first.
const SEGMENT_SPLIT = /&&|\|\||[;|\n]/;
// Wrappers that run the command after them (re-review N8): `uv run`, `bundle exec`, `timeout 60`,
// `docker compose run app`.
const SEGMENT_PREFIX = new RegExp(`^(?:(?:${[
  String.raw`[A-Za-z_][A-Za-z0-9_]*=\S*`, 'sudo', 'time', 'env', 'nice', 'command', 'exec', 'xvfb-run',
  String.raw`(?:uv|poetry|pipenv|pdm|rye|hatch)\s+run`, String.raw`bundle\s+exec`,
  String.raw`timeout(?:\s+-[ks]\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+[0-9.]+[smhd]?`,
  String.raw`docker[ -]compose\s+(?:run|exec)(?:\s+--?[\w-]+(?:=\S+)?)*\s+[\w.-]+`,
].join('|')})\\s+)*`);
// Flags a package manager takes before the script name.
const PM_FLAGS = String.raw`(?:\s+(?:(?:--prefix|--workspace|--filter|--dir|--cwd|-C|-F|-w)(?:=|\s+)\S+|-r|--recursive|--silent|-s))*`;
const ASKS_FOR_HELP = /\s--(?:help|version)(?:\s|$)/;
const RUNNER = new RegExp([
  String.raw`(?:npm|pnpm|yarn|bun)${PM_FLAGS}\s+(?:run\s+|run-script\s+)?(?:test|t|lint|check|build|verify|typecheck|type-check|e2e|ci|validate)(?![\w-])`,
  String.raw`(?:npx|bunx|pnpm\s+exec|pnpm\s+dlx|yarn\s+dlx)\s+(?:jest|vitest|mocha|playwright|eslint|tsc|prettier\s+--check|biome|stylelint|ava|tap)\b`,
  String.raw`(?:jest|vitest|mocha|playwright\s+test|eslint|tsc|pytest|tox|nox|ruff|mypy|flake8|pylint|rspec|phpunit|golangci-lint|clippy-driver|shellcheck|hadolint|ctest)\b`,
  String.raw`node\s+--test\b`, String.raw`node\s+\S*(?:validate|verify|check|lint|test)[\w-]*\.m?[jt]s\b`,
  String.raw`python[0-9.]*\s+-m\s+(?:pytest|unittest|mypy|ruff|tox)\b`,
  String.raw`(?:go\s+(?:test|vet|build)|cargo\s+(?:test|clippy|check|build|nextest)|dotnet\s+(?:test|build)|swift\s+(?:test|build)|deno\s+(?:test|check|lint)|bun\s+test|ng\s+(?:test|lint|build))\b`,
  String.raw`(?:mvn|\.\/mvnw|gradle|\.\/gradlew)\b[^\n]{0,120}?\b(?:test|verify|check|build|package|install)\b`,
  String.raw`rake\s+(?:test|spec|lint|check)\b`,
  String.raw`make\s+(?:-\S+\s+)*(?:test|tests|check|lint|build|verify|ci)\b`,
].map((r) => `^(?:${r})`).join('|'), 'i');

/** True when some segment of `command` starts with a test, build, lint or check runner. */
export function isVerificationCommand(command) {
  return String(command).split(SEGMENT_SPLIT).some((seg) => !ASKS_FOR_HELP.test(seg) && RUNNER.test(seg.trim().replace(SEGMENT_PREFIX, '')));
}

const KNOWN_PROGRAMS = new Set([
  'ansible', 'awk', 'aws', 'az', 'bash', 'biome', 'brew', 'bun', 'bunx', 'bundle', 'cargo', 'cat', 'cd', 'chmod', 'chown', 'claude', 'cmake', 'composer', 'cp', 'curl', 'cut',
  'date', 'deno', 'df', 'diff', 'docker', 'docker-compose', 'dotnet', 'du', 'echo', 'env', 'eslint', 'export', 'find', 'flutter', 'foundry', 'gcc', 'gcloud', 'gem', 'gh', 'git',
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
  for (const seg of (end === -1 ? text : text.slice(0, end)).split(SEGMENT_SPLIT)) {
    const rest = seg.trim().replace(SEGMENT_PREFIX, '');
    if (!rest || rest.startsWith('#')) continue;
    const word = /^\S{1,32}(?=\s|$)/.exec(rest)?.[0] ?? '';
    const label = KNOWN_PROGRAMS.has(word) ? word : 'other';
    if (!found.includes(label)) found.push(label);
    if (found.length === PROGRAMS_MAX) break;
  }
  return found;
}

/* ------------------------------------------------------------------ results */

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GATE_PATTERNS = BUILT_IN_GATES.map((g) => [g, new RegExp(`(?:^|[^A-Za-z0-9:-])${escapeRe(g)}(?![A-Za-z0-9-])`)]);

/** The built-in guard rule a result names, or null. */
export function ruleIdIn(text) {
  const t = String(text);
  return GATE_PATTERNS.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** The exit code Claude Code writes at the start of a failed command's result, or null. */
export function exitCodeOf(text) {
  const m = /^\s{0,8}(?:Error: )?Exit code ([0-9]{1,3})(?![0-9])/i.exec(String(text).slice(0, 64));
  return m && Number(m[1]) <= 255 ? Number(m[1]) : null;
}

// M100 review F10: result text that says the call was refused, not that it ran and failed.
const DENIAL_TEXT = /\b(?:denied|blocked|not allowed|disallowed|refused|rejected)\b/i;
// `bash: ./x.sh: Permission denied` is the operating system refusing a file, not a person or a gate.
const FILE_ERROR = /^(?!error:)[^\n:]{1,64}:[^\n]{1,512}: permission denied[ \t]*$|^zsh: permission denied: /gim;

/**
 * In order: the first test that matches names the class. What Claude Code or a gate says about the
 * call itself comes first, then causes with a wording of their own, then a refusal in general, so a
 * refused connection is not read as a refused call. A keyword match, not a judgement.
 */
const CLASS_TESTS = [
  ['user-rejected', /does(?:n['\u2019]t| not) want to proceed|tool use was rejected/i],
  ['blocked-by-guard', { test: (t) => ruleIdIn(t) !== null && DENIAL_TEXT.test(t) }],
  ['interrupted', /\brequest interrupted\b/i],
  ['not-read-yet', /\bfile has not been read yet\b/i],
  ['edit-mismatch', /\bstring to replace not found\b|\bfile has been (?:modified|unexpectedly modified)\b/i],
  ['authentication', /permission denied \((?:publickey|password|keyboard)|\bauthentication failed\b|\binvalid credentials\b|\b401 unauthorized\b|\bcould not read username\b/i],
  ['network', /\bconnection (?:refused|reset|closed)\b|\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN)\b|\bcould not resolve host\b|\bnetwork is unreachable\b/i],
  ['rate-limit', /\btoo many requests\b|\brate limit(?:ed)?\b/i],
  ['version-control-conflict', /! \[(?:remote )?rejected\]|\bnon-fast-forward\b|\bCONFLICT \(/],
  ['timeout', /\btimed out\b|\bETIMEDOUT\b/i],
  ['refused', { test: (t) => DENIAL_TEXT.test(t.replace(FILE_ERROR, '').replace(/\b(?:EACCES|EPERM)\b[^\n]{0,256}/g, '')) }],
  ['command-not-found', /\bcommand not found\b|\bis not recognized as (?:an internal|the name)\b/i],
  ['out-of-resources', /\b(?:ENOSPC|ENOMEM|EMFILE)\b|\bno space left\b|\bout of memory\b/i],
  ['module-not-found', /\bcannot find module\b|\bERR_MODULE_NOT_FOUND\b|\bModuleNotFoundError\b|\bno module named\b/i],
  ['syntax-or-type-error', /\bSyntaxError\b|\bTypeError\b|\berror TS[0-9]{1,6}\b|\bparse error\b/i],
  ['test-failure', /(?<![0-9])[1-9][0-9]{0,6} (?:tests? )?(?:failed|failing|failures?)\b|\bfail [1-9]|^FAIL\b|\bAssertionError\b/im],
  ['file-not-found', /\bENOENT\b|\bno such file or directory\b|\bfile does not exist\b/i],
  ['file-permission', /\b(?:EACCES|EPERM)\b|\bpermission denied\b|\boperation not permitted\b/i],
  ['invalid-input', /\bInputValidationError\b|\b(?:unknown|invalid|unrecognized) (?:option|argument|flag)\b/i],
  ['nonzero-exit', { test: (t) => (exitCodeOf(t) ?? 0) > 0 }],
];
export const ERROR_CLASSES = Object.freeze([...CLASS_TESTS.map(([c]) => c), 'unclassified']);
/** The classes that mean the call was refused rather than run: repeating it is the wrong advice. */
export const REFUSAL_CLASSES = Object.freeze(['user-rejected', 'blocked-by-guard', 'refused']);

export function errorClass(text) {
  const t = String(text);
  return CLASS_TESTS.find(([, re]) => re.test(t))?.[0] ?? 'unclassified';
}

/* --------------------------------------------------------------------- time */

const TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
const DAY_MS = 86_400_000;

/** A timestamp in the one form Claude Code writes that is also a real date. */
export const isTimestamp = (v) => typeof v === 'string' && TIMESTAMP.test(v) && Number.isFinite(Date.parse(v));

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
