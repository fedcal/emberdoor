#!/usr/bin/env node
/**
 * PreToolUse(Bash) and PreSkillShellCommand(Bash) — block the small set of commands that
 * destroy work or history. Every block names the rule and the documented way out; nothing is a
 * dead end.
 *
 * PreToolUse never fires for a command a skill injects while it loads (`` !`cmd` `` or a ```!
 * block); Claude Code 2.1.332 added PreSkillShellCommand for those. On that event the response
 * uses the PreToolUse format, so hookEventName stays "PreToolUse" as the docs prescribe for a
 * script shared by both events. `ask`, `defer` and `updatedInput` are all treated as deny there:
 * the hook can block an injected command but never prompt for it. So `enforcement: "warn"`,
 * which softens these rules to `ask` on PreToolUse, cannot soften them here, and the reason says
 * so instead of emitting an `ask` that silently means deny.
 *
 * The same script is registered with matcher `PowerShell` on both events (M05): the PowerShell
 * tool on Windows used to run every one of these commands ungated. The dialect comes from
 * `tool_name`, never from which entry fired. For PowerShell, each rule's Bash test runs on the
 * normalised text AND its PowerShell twin from `lib/shell-pwsh.mjs` runs beside it, under the
 * same gate id, so one override covers an action whichever shell runs it.
 *
 * On PreToolUse the matcher names `Monitor` beside `Bash`: that tool runs a shell command too. From Claude Code
 * 2.1.314 a `Bash` matcher alone would fire for it too (hooks documentation, read 2026-12-24). Its input carries
 * `command` as a string (25 recorded calls, 2.1.332 to 2.1.358).
 *
 * Shell writes (ROADMAP M82). Claude Code's auto and bypassPermissions modes route many edits
 * through the shell, where the Write|Edit matcher of guard-write never fires. So every file a
 * command writes is found by lib/shell-writes.mjs and judged by the rules guard-write applies
 * (lib/write-rules.mjs, one list for both gates):
 *  - inline content (echo, printf, a heredoc, a here-string, a sed -i script) that trips a secret
 *    detector is DENIED, with no override, at every enforcement level, as guard-write denies it;
 *  - a target matching a protected path ESCALATES under the gate id `protected-path`, with the
 *    same override, as a Write to that path does. A skill-injected command cannot prompt, so
 *    there it is a deny that says so.
 * Both verdicts are computed before the mention-only exemption and before any rule's override
 * can end the run: `echo x > .github/workflows/ci.yml` is an echo stage, and an override for
 * `rm-recursive-force` must not wave a protected write through.
 *
 * Heredoc bodies (issue #166). A body that is data (`cat > notes.md <<'EOF'`) is text written to a
 * file, not commands, so the rules below do not read it: lib/heredoc-data.mjs takes it out of
 * the text they see, and only when the whole call is the heredoc's `cat`, `tee` or redirection
 * plus commands that cannot run text or a file. A heredoc fed to a shell or any other program,
 * piped onward, or written to a file the same call can run, is judged in full, as is anything
 * that module cannot classify. The shell-write rules above still read the FULL command: where
 * a data heredoc writes, and what secret its body holds, are judged as before.
 *
 * A person's decision (REQ-CONS-ORG-020). `emberdoor decide` records what a person decided, so a
 * command that runs it ESCALATES under the gate id `person-decision`, with the question and the
 * chosen answer in the reason (lib/decide-call.mjs). No override and no enforcement level softens
 * it, and it is asked together with a protected write in the same command, never instead of it.
 *
 * Ordinary work that can cost some (issue #270). Forced removal of a worktree or a branch, `git stash -u`, a commit on
 * the default branch and removal of the project's folder ESCALATE under gate ids of their own. Why each is a question
 * and not a refusal is in lib/shell-questions.mjs.
 *
 * Gates with a security level (ADR-0005, ROADMAP M97). A command that skips the hooks of git, or prints a file that holds
 * credentials, is only recorded unless the project sets a level. What a `git commit` would add is searched for
 * credentials (lib/commit-scan.mjs): one that is found is DENIED as a write of it is, with the file, the line and the kind.
 */
import {
  readGateInput, failClosedOnCrash, setGateCwd, toolInputOf, payloadCwd, failClosed, gatePolicy, projectRoot, policyOverride, decide, noOpinion, emit, addContext, recordMetric, idText,
} from '../lib/emberdoor.mjs';
import { gateRuntimeBlock, tellOncePerSession } from '../lib/preflight.mjs';
import { PWSH_TWINS, normalisePwsh, isPwshMentionOnly } from '../lib/shell-pwsh.mjs';
import { writesAnyLayer, writesOwnConfig } from '../lib/config-write-rule.mjs';
import { ASK, UNCHECKED } from '../lib/layer-command.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { HOOKS_OFF_WHY, endsPlugin, settingsHere, shellSwitchesOff, textOf } from '../lib/hooks-off.mjs';
import { ALWAYS_PROTECTED, isAlwaysAsked, isSwitchboardFile, secretReason, secretsScanned, protectedReason, shown } from '../lib/write-rules.mjs';
import { secondFolderReason } from '../lib/state-folder-rules.mjs';
import { hasState, stateName } from '../lib/state-folders.mjs';
import { commandRulesText } from '../lib/heredoc-data.mjs';
import { startBudget, step, withOwnSteps } from '../lib/judge-budget.mjs';
import { everyCommand, onlyPrints } from '../lib/run-options.mjs';
import { decideCall, decideReason } from '../lib/decide-call.mjs';
import { onlyCommits } from '../lib/only-reads.mjs';
import { placedCommands } from '../lib/placed-commands.mjs';
import { BYPASS, BYPASS_WHY, hookBypass } from '../lib/hook-bypass.mjs';
import { hasRulesFile } from '../lib/rules-places.mjs';
import { RECORD_STATE, isRecordFile, recordStateReason, strangeState } from '../lib/record-states.mjs';
import { SECRET_READ, SECRET_READ_WHY, secretRead, fromProject } from '../lib/secret-paths.mjs';
import { levelFor, levelNote } from '../lib/security-levels.mjs';
import { COMMIT, DISCARD, NOT_TOLD, REMOVAL, UNWATCHED, shellQuestions } from '../lib/shell-questions.mjs';
import { MESSAGE, MESSAGE_WHY, isConventional } from '../lib/commit-message.mjs';

// bash executes `r\m -rf x` as `rm -rf x`, so the escapes come out before anything matches.
const unescape = (cmd) => cmd.replace(/\\(?=[A-Za-z])/g, '');

// A separator ends a command: options that follow one belong to the next command, not this one.
const segments = (cmd) => unescape(cmd).split(/\|\||&&|[;|&\n]/);

// Quoting and substitution punctuation is stripped per token, so `sh -c "rm -rf /"` and
// `echo $(rm -rf /)` are both still read as the delete they are, and so is `cat <(rm -rf /)`.
const tokenise = (segment) =>
  segment.split(/\s+/).filter(Boolean).map((t) => t.replace(/^[<>=](?=\()/, '').replace(/^[$('"`]+|[)'"`]+$/g, '')).filter(Boolean);

const OPTION = /^-{1,2}[a-zA-Z][a-zA-Z-]*$/;
const isCommandWord = (token, name) => new RegExp(`^(?:[\\w./-]*/)?${name}$`).test(token);

/**
 * True when the option list carries any of `shorts` (in a cluster or alone) or `long`.
 * Compared per token rather than against the joined string, because `-[a-zA-Z]*[rR]`
 * over a joined list happily finds the `r` inside `--force`.
 */
const hasOption = (flags, shorts, long) =>
  flags.some((f) => (f.startsWith('--') ? f === long : [...shorts].some((s) => f.slice(1).includes(s))));

/**
 * True when some `rm` invocation carries both a recursive and a force option.
 * GNU rm accepts options after operands, so `rm ./build -rf` and `rm -r ./build -f` are the
 * same recursive forced delete as `rm -rf ./build`; every option after the command word counts,
 * up to a `--`. Computed in ONE right-to-left pass per segment: the earlier version rescanned
 * the rest of the segment for every `rm` token, which was quadratic in `rm rm rm ...` (appsec
 * review of 0873b87; a hook that times out lets the call through).
 */
const rmRecursiveForce = (cmd) => segments(cmd).some((segment) => {
  const tokens = tokenise(segment);
  let recursive = false;
  let force = false;
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const tok = tokens[i];
    if (tok === '--') { recursive = false; force = false; continue; }
    if (isCommandWord(tok, 'rm') && recursive && force) return true;
    if (OPTION.test(tok)) {
      recursive = recursive || hasOption([tok], 'rR', '--recursive');
      force = force || hasOption([tok], 'f', '--force');
    }
  }
  return false;
});

// Global options that consume the *next* token as their value, so the value is not mistaken
// for the subcommand: `git -C /path push --force` must still be read as a push.
const GIT_GLOBAL_TAKES_VALUE = /^(?:-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--config-env)$/;

/** Arguments of `git <name>`, skipping global options: `git -c user.name=x push …`. */
const gitSubcommand = (tokens, name) => {
  const g = tokens.findIndex((t) => isCommandWord(t, 'git'));
  if (g === -1) return null;
  let i = g + 1;
  while (i < tokens.length) {
    const t = tokens[i];
    if (GIT_GLOBAL_TAKES_VALUE.test(t)) { i += 2; continue; }          // `-C /path`, `-c a.b=c`
    if (OPTION.test(t) || /^--?[\w-]+=/.test(t) || /^[\w.]+=/.test(t)) { i += 1; continue; }
    break;
  }
  return tokens[i] === name ? tokens.slice(i + 1) : null;
};

const forEachGitSubcommand = (cmd, name, fn) =>
  segments(cmd).some((segment) => {
    const args = gitSubcommand(tokenise(segment), name);
    return args ? fn(args, args.filter((a) => OPTION.test(a))) : false;
  });

// Reading or describing a destructive command is not running one: `grep -rn "rm -rf" .` and
// `git commit -m "drop table users"` are ordinary work, and denying them is what makes a user
// switch enforcement off. The exemption used to reach only the two text-scanning rules, so
// grepping your own codebase for `rm -rf` was denied by the delete rule.
// It applies only when *every* stage of the pipeline is one of these commands: one
// destructive stage (`grep -l x . | xargs rm -rf`) keeps every rule armed.
// Quoted text, as bash reads it: nothing is an escape inside '…', a backslash escapes inside "…",
// and a backslash outside quotes makes the next character literal, so `\'` opens nothing. The
// earlier pair of regexes took a backslash as an escape inside single quotes too, and matched a
// single-quoted span across a double-quoted one: `echo '\' ; rm -rf x #'`, `echo \' && rm -rf x
// && echo \'` and `echo "it's $(rm -rf x) it's"` were each read as one harmless echo.
const QUOTE_OR_ESCAPE = /\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g;
const maskQuoted = (cmd) => cmd.replace(QUOTE_OR_ESCAPE, (m) => (m[0] === '\\' ? m : '""'));
const maskSingleQuoted = (cmd) => cmd.replace(QUOTE_OR_ESCAPE, (m) => (m[0] === "'" ? "''" : m));
const MENTIONS_ONLY = /^\s*(?:sudo\s+)?(?:grep|rg|ag|cat|less|more|head|tail|echo|printf|git\s+(?:grep|log|show|commit|tag)|gh\s+(?:issue|pr))\b/;
const isMentionOnly = (cmd) => {
  // Quoted text is masked first: the `|` in `grep "a|b" .` is data, not a pipe.
  const bare = maskQuoted(cmd);
  const stages = segments(bare).filter((s) => s.trim());
  // `<(…)`, `>(…)` and zsh's `=(…)` run a command too; in quotes of either kind they are text.
  if (/[<>=]\(/.test(bare)) return false;
  // A quote in a comment, in `$'…\'…'` or in a heredoc opens nothing, so what looks like quoted text
  // after it may be a command: then every rule reads the whole of it.
  if (/(?:^|[\s;|&()])#|\$""|<<(?!<)/.test(bare)) return false;
  // Substitution is looked for with only SINGLE-quoted text masked out. `$(…)` and backticks
  // are literal inside `'…'` but bash still expands them inside `"…"`, so masking both quote
  // kinds here made `echo "$(rm -rf /)"` read as a bare echo and exempted it from every rule.
  const substitutable = maskSingleQuoted(cmd);
  return stages.length > 0 && stages.every((s) => MENTIONS_ONLY.test(s)) && !/\$\(|`/.test(substitutable);
};

/**
 * A download piped into a shell, on one line: `curl ...| sh`, `wget ...| sudo bash`. Same meaning
 * as the regex it replaces, /\b(curl|wget)\b[^\n]*\|[^\n]*\b(sudo\s+)?(ba|z|k|da)?sh\b/, but
 * linear: per line, the first download word, the first `|` after it, then a shell word anywhere
 * after that. If any (download, pipe, shell) triple exists in order, this one does. The regex
 * backtracked over every `curl ... |` pair: 1500 of them took 3.4 s, and 3000 outlasted the
 * 15 s hook timeout, which lets the call through (appsec review of 0873b87).
 */
const DOWNLOAD_WORD = /\b(?:curl|wget)\b/;
const SHELL_WORD = /\b(?:ba|z|k|da)?sh\b/;
const downloadPipedToShell = (cmd) => cmd.split('\n').some((line) => {
  const d = line.search(DOWNLOAD_WORD);
  if (d === -1) return false;
  const pipe = line.indexOf('|', d);
  return pipe !== -1 && SHELL_WORD.test(line.slice(pipe + 1));
});

// A write to Emberdoor's switchboard (.emberdoor/ itself, config.json, overrides.json, approvals.json)
// is found by resolving each command's write targets, `cd` included: lib/switchboard-write.mjs.
// The configuration layers (M95) add to it and take nothing away: a command that touches one of them, inside or
// outside the project, without being known to only read is asked about (lib/layer-command.mjs), as a Write to that file
// is. Only what the rule for the team files names is refused.

// The governing project directories, for the rule on removing a directory above a layer file (#183).
let governing = [];
let sessionCwd = '';
/** Does it write one of the project's own files, or name one without a proof that it only reads it? */
const writesTeamFiles = (text, typed) => writesOwnConfig(typed, { pwsh: tool === POWERSHELL, text, cwd: sessionCwd });
/**
 * The files that joined the configuration with the layers (M95) and the project's rules (M98) are asked about, as a Write
 * to them is; the older ones are refused. ASK when the command is a hit only because of a newer name.
 */
const NEWER_FILES = /(config\.)local|rules(?=\.jso)/gi;
const withoutNewer = (text) => text.replace(NEWER_FILES, (_, config) => `${config ?? ''}other`);
function teamFilesHit(text, typed) {
  if (!writesTeamFiles(text, typed)) return false;
  const [older, olderTyped] = [withoutNewer(text), withoutNewer(typed)];
  return (older !== text || olderTyped !== typed) && !writesTeamFiles(older, olderTyped) ? ASK : true;
}
/** What the layer rule answers for a text: true, false, ASK or UNCHECKED. Asked once for each text. */
const layerVerdicts = new Map();
function layerVerdict(text, scope) {
  if (!layerVerdicts.has(text)) layerVerdicts.set(text, withOwnSteps(() => writesAnyLayer(text, sessionCwd, { scope, governing, pwsh: tool === POWERSHELL }), UNCHECKED));
  return layerVerdicts.get(text);
}

const RULES = [
  {
    id: 'emberdoor-config-write',
    // The session's cwd seeds the walk: Claude Code keeps a `cd .emberdoor` across Bash calls.
    // What names these files and is not proven to only read them is refused too.
    whole: true,
    test: (c) => teamFilesHit(c, command) === true
      || writeVerdicts.some((v) => v.held && isSwitchboardFile(withoutNewer(v.held.name))),
    // Harmless commands are refused too, and stay so: test/fixtures/known-false-alarms.json (issue #272).
    why: 'This command writes Emberdoor\'s own configuration (.emberdoor/config.json, the local layer beside it, overrides.json or approvals.json, the .emberdoor directory itself, or the global or managed configuration file outside the project), or the gate cannot prove that it does not, so a harmless command can be refused too. Create or edit an ordinary file whose text names these files with the Write or Edit tool; for an issue, a pull request or a commit, put the text in such a file and pass --body-file, or -F to git commit. The configuration decides whether every gate is on, so a person changes it, in an editor or in a reviewed commit. .emberdoor/decisions.jsonl is refused in the same way: only a person\'s own command writes it. To read one of these files, use the Read tool, or a plain `cat` in a command of its own; the same holds for a folder whose name only ends in `.emberdoor`. To move or remove a copy such as `config.json.bak`, do it in a call of its own, without another program.',
  },
  {
    id: 'rm-recursive-force',
    test: rmRecursiveForce,
    why: 'Recursive forced delete. Delete specific paths, or move them to a scratch directory first.',
  },
  {
    id: 'git-push-force',
    // `git push origin +main` is a forced update with or without a colon in the refspec.
    test: (cmd) => forEachGitSubcommand(cmd, 'push', (args, flags) =>
      hasOption(flags, 'f', '--force') || args.some((a) => a.length > 1 && a.startsWith('+'))),
    why: 'Force push rewrites shared history. Use --force-with-lease, and never on the default branch.',
  },
  {
    id: 'git-reset-hard-remote',
    // Only refs that discard *commits*. Bare `git reset --hard` and `git reset --hard HEAD`
    // throw away uncommitted work only and are deliberate, everyday cleanup.
    test: (cmd) => forEachGitSubcommand(cmd, 'reset', (args, flags) => {
      if (!flags.includes('--hard')) return false;
      const ref = args.find((a) => !OPTION.test(a));
      return Boolean(ref) && /^(?:origin|upstream)\/|^HEAD[~^]|^@\{u/.test(ref);
    }),
    why: 'Discards every local commit and working change down to that ref. Stash or branch first.',
  },
  {
    id: 'git-clean-force',
    // A dry run or an interactive run deletes nothing — and `git clean -n` is exactly what this
    // gate's own message tells the user to run first, so it must never be the thing that blocks.
    test: (cmd) => forEachGitSubcommand(cmd, 'clean', (args, flags) => {
      if (hasOption(flags, 'ni', '--dry-run') || flags.includes('--interactive')) return false;
      return hasOption(flags, 'dfxX', '--force');
    }),
    why: 'Deletes untracked and ignored files, including .env files. List them with `git clean -n` first.',
  },
  { id: 'db-drop', re: /\b(?:DROP\s+(?:DATABASE|SCHEMA|TABLE)|TRUNCATE\s+(?:TABLE\s+)?["'`[]?[A-Za-z_])/i, why: 'Destructive schema change. Route it through a reviewed migration.' },
  { id: 'chmod-777', re: /\bchmod\s+(-[a-zA-Z]+\s+)*0?777\b/, why: 'World-writable permissions. Grant the narrowest mode that works.' },
  { id: 'curl-pipe-shell', test: (cmd) => downloadPipedToShell(unescape(cmd)), why: 'Executes code nobody has read: a download piped into a shell or evaluator, or (PowerShell) an encoded command that cannot be decoded. Download or decode it, read it, then run it.' },
  { id: 'history-rewrite', re: /\bgit\s+(filter-branch|filter-repo)\b|\bbfg\b/, why: 'Rewrites the whole repository history. Coordinate with every collaborator first.' },
];

/**
 * Rules no override reaches (issue #169). `emberdoor-config-write` guards the three files that
 * decide whether every gate is on and which rules are overridden. An override for it turned
 * every shell write to them into a silent allow, so one approved exception let a shell command
 * rewrite overrides.json and switch the rest off. guard-write never consults an override for the
 * same files (its switchboard rule: always asked); this is the same decision for the shell.
 */
const CONFIG_RULE = RULES.find((r) => r.id === 'emberdoor-config-write');
const NEVER_OVERRIDABLE = new Set(['emberdoor-config-write']);
const NO_OVERRIDE = 'This rule has no override: the files it guards decide which rules can be overridden.';

/** The longest command the rules are run on; see the cap in the main flow below. */
const MAX_COMMAND_CHARS = 100_000;

const SKILL_EVENT = 'PreSkillShellCommand';
const SKILL_NAME_MAX = 80;
const WARN_CANNOT_PROMPT =
  'enforcement "warn" would ask you instead, but a command a skill injects while loading cannot prompt: ' +
  'Claude Code treats ask as deny on PreSkillShellCommand, so this is a deny.';

const CANNOT_PROMPT =
  'A command a skill injects while loading cannot prompt: Claude Code treats ask as deny on PreSkillShellCommand, so this is a deny.';
/** Asked, not refused: git, a patch or an index can change these files without naming them, in everyday commands too. */
const GIT_MAY_WRITE = 'This git command can put back, change or remove a configuration file of Emberdoor (the files in .emberdoor/ that switch the gates on and off), or start tracking your personal one, ' +
  'or the gate cannot tell. Say yes if you expect that. To leave the files alone, run it on the other paths, for example `git stash push -- src`, or commit them first.';
const LAYER_MAY_WRITE = 'This command writes a file that configures Emberdoor, or the gate cannot prove that it does not: one in .emberdoor/ (config.json, config.local.json, rules.json, overrides.json, approvals.json, decisions.jsonl), your own in ~/.config/emberdoor/, or the managed one. ' +
  'Those files decide which rules are on. Say yes if you expect that change. To read one of them, use the Read tool, or a plain `cat` in a command of its own.';
const UNCHECKED_WRITE =
  'This shell command names more write targets, a wider glob or more deeply nested shell commands than the gate can check, ' +
  'so it cannot tell whether a protected path is written. Confirm this is intended, or write the files one at a time.';
/** How to suspend a gate, naming the state folder this project has. */
const overrideHint = (gate) =>
  `If it is genuinely required, add an override to \`${stateName(root)}/overrides.json\`:\n` +
  `{"overrides":[{"gate":"${gate}","reason":"<why>","expires":"<YYYY-MM-DD>"}]}`;

// command_name is third-party text that lands in a reason Claude reads: keep it to a skill
// identifier's alphabet and length, so a skill cannot smuggle instructions in through its name.
const skillName = (raw) => String(raw ?? '').replace(/[^\w:.-]/g, '').slice(0, SKILL_NAME_MAX) || 'unnamed';

/** `at`: what the project's security level says of the rule (lib/security-levels.mjs), or null. */
const blockReason = (rule, fromSkill, skill, warn, at = null) => {
  const head = fromSkill
    ? `Emberdoor gate \`${rule.id}\` blocked a shell command that skill \`${skill}\` injected while loading.`
    : `Emberdoor gate \`${rule.id}\` blocked this command.`;
  const warnNote = fromSkill && warn ? `\n${at ? CANNOT_PROMPT : WARN_CANNOT_PROMPT}` : '';
  if (NEVER_OVERRIDABLE.has(rule.id)) return `${head}\n${rule.why}${warnNote}\n${NO_OVERRIDE}`;
  if (at && !at.override) return `${head}\n${rule.why}${warnNote}\n${levelNote(at)}`;
  return `${head}\n${rule.why}${warnNote}\n\n${overrideHint(rule.id)}`;
};

// Fail closed (Hazard H1, 2026-12-05): a payload that is not a JSON object, or carries no string
// `tool_input.command`, used to read as an empty command and pass every rule. It is now denied
// with a reason saying the input was unreadable — after the off-switches, so a project that never
// ran `emberdoor init`, or set `enforcement: "off"`, is still never gated. `enforcement: "warn"` does
// not soften this deny: warn turns the RULES below into ask (fact-0009), and an unreadable call
// matched no rule; an `ask` also needs the JSON channel a foreign harness may not read.
failClosedOnCrash('guard-bash');
const { input, problem, tooLarge } = await readGateInput();
setGateCwd(payloadCwd(input));
const commandField = toolInputOf(input)?.command;
const unreadable = problem || (typeof commandField === 'string' ? null : 'tool_input.command is missing or not a string');
const fromSkill = input.hook_event_name === SKILL_EVENT;
const POWERSHELL = 'PowerShell';
// Monitor runs its `command` in the same shell as Bash. Its other form watches a web socket (`ws`) and has no
// command: there is nothing to read then.
const MONITOR = 'Monitor';
const tool = [POWERSHELL, MONITOR].includes(input.tool_name) ? input.tool_name : 'Bash';
if (!problem && tool === MONITOR && commandField === undefined && toolInputOf(input)?.ws) noOpinion();

// The policy root, not projectRoot(): a nested `.git` must not switch the gate off (gatePolicy).
const policy = gatePolicy(payloadCwd(input));
sessionCwd = payloadCwd(input) || '';
governing = policy?.chain ?? [];

// M95 (D34): the configuration layers. A personal layer may switch gates off, so a shell write
// to a layer file is the one thing judged AHEAD of the two off-switches below:
//  - the global, the managed and the local file are asked about in every session, also in a project
//    that never ran `emberdoor init` (nothing is recorded there: recording would create .emberdoor/);
//  - every switchboard file stays asked about under `enforcement: "off"`, whichever layer set it.
// No override is consulted (NEVER_OVERRIDABLE). Everything else keeps the off-switches.
// A command over the length cap is not read, so it cannot be shown not to write a layer file:
// it is asked about here too (issue #229), in a project that never ran `emberdoor init` and under
// `enforcement: "off"` alike. An unreadable payload keeps the off-switches (failClosed below).
const unreadWhy = (why) => `The gate did not check this command to the end: ${why}, ` +
  'so nothing shows that it leaves the Emberdoor configuration files alone. Say yes if you know what it does; or have the commands ' +
  'written to a script file, read it, and run the script instead.';
const TOO_MANY_PATHS = 'it names more paths than a gate can compare inside its timeout';

/** The one rule that holds with the gates switched off. Ends the run with a question; a skill that loads cannot ask one. */
function judgeLayersOnly(scope) {
  const governed = policy?.root;
  const ask = (gate, why) => {
    if (governed) recordMetric(governed, { kind: fromSkill ? 'gate_blocked' : 'gate_escalated', gate, tool });
    decide('PreToolUse', fromSkill ? 'deny' : 'ask', `Emberdoor gate \`${gate}\`: ${why}\n${fromSkill ? CANNOT_PROMPT : UNWATCHED}`);
  };
  const unread = (why) => ask('command-too-long', unreadWhy(why));
  if (tooLarge) unread('its hook payload is larger than a gate may read');
  if (unreadable) return;
  if (commandField.length > MAX_COMMAND_CHARS) unread(`it is ${commandField.length} characters long, above the ${MAX_COMMAND_CHARS}-character limit a gate can check inside its timeout`);
  startBudget((past) => unread(past === 'time' ? 'it is too large to judge in the time a gate has' : 'it is too large to judge as one command'));
  const read = tool === POWERSHELL ? normalisePwsh(commandField) : commandRulesText(commandField);
  const verdict = layerVerdict(read, scope);
  if (verdict === UNCHECKED) unread(TOO_MANY_PATHS);
  if ((verdict && verdict !== ASK) || (scope === 'all' && writesTeamFiles(read, commandField))) ask(CONFIG_RULE.id, LAYER_MAY_WRITE);
  if (verdict === ASK) ask(CONFIG_RULE.id, GIT_MAY_WRITE);
}
if (!policy || policy.cfg.enforcement === 'off') {
  judgeLayersOnly(policy ? 'all' : 'personal');
  noOpinion();
}
const { root, cfg } = policy;
// M95: at `runtime.unsupported: "block"` a Claude Code version that does not run a protection
// this project switched on denies every gated call (lib/preflight.mjs). `enforcement: "warn"`
// does not soften it (fact-0009); at the default "warn" this line does nothing and starts nothing.
const runtimeBlock = gateRuntimeBlock(policy);
if (runtimeBlock) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'runtime-unsupported', tool: tool });
  decide('PreToolUse', 'deny', runtimeBlock.reason);
}
if (unreadable) failClosed(root, 'guard-bash', unreadable, input);
const command = commandField;
if (!command) noOpinion();
// Every rule below is linear in the command's length, and the cap bounds that length: a gate
// that outlasts its 15 s timeout lets the call through. A longer command is not judged at all,
// so it is denied (fail closed), with a way out that does not switch the gate off. The metric id
// is `command-too-long`; no override is consulted for it, on purpose (issue #158): an override
// would pass a command no rule has read.
if (command.length > MAX_COMMAND_CHARS) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'command-too-long', tool });
  decide('PreToolUse', 'deny',
    `Emberdoor gate \`guard-bash\` denied this command without checking it: it is ${command.length} characters long, ` +
    `above the ${MAX_COMMAND_CHARS}-character limit a gate can check inside its timeout.\n` +
    'Write the commands to a script file, read it, and run the script instead.\n' +
    'This limit has no override: an override would let through a command no rule has read.');
}

// And one amount of work for all that follows, under the same gate id: every loop that grows with the command
// asks for it.
startBudget((past) => {
  recordMetric(root, { kind: 'gate_blocked', gate: 'command-too-long', tool });
  decide('PreToolUse', 'deny',
    `Emberdoor gate \`guard-bash\` denied this command without checking all of it: it is too large to judge ${past === 'time' ? 'in the time a gate has' : 'as one command'}.\n` +
    (past === 'time' ? 'A machine or a disk that is very slow just now does this to a short command too: run it again.\n' : '') +
    'Split it: run its parts in separate calls, with fewer files, variables or nested commands in each. Or write the commands to a script file, read it, and run the script instead.\n' +
    'This limit has no override: an override would let through a command no rule has read.');
});

// `full` is the command as the shell receives it; `text` is what the RULES below read: for bash,
// the command without the heredoc bodies that are data (lib/heredoc-data.mjs).
const full = tool === POWERSHELL ? normalisePwsh(command) : command;
const text = tool === POWERSHELL ? full : commandRulesText(command);
// Each rule reads every one of these: the command as typed, without its comments, with its lines joined,
// and each command the shell runs inside it or an option starts, on its own (lib/run-options.mjs).
const texts = everyCommand(text, { pwsh: tool === POWERSHELL });
const skill = fromSkill ? skillName(input.command_name) : null;
// The log holds the name only when it is an id (M100 re-review N5); `skill` is for the message.
const skillFields = fromSkill ? { event: SKILL_EVENT, skill: idText(input.command_name ?? 'unnamed') } : {};

// Shell writes, judged as guard-write judges a Write (lib/shell-writes.mjs). PowerShell is read
// twice, normalised and as typed: normalising can change the text of a string literal.
const dialect = tool === POWERSHELL ? 'powershell' : 'bash';
const stateRoot = projectRoot(payloadCwd(input));
const settings = settingsHere({ cwd: sessionCwd });
const watched = Object.assign((file) => settings(file) ?? (isRecordFile(file) ? RECORD_STATE : null), { unplaced: settings.unplaced });
const writeVerdicts = [...new Set([full, command])].map((reading) => judgeShellWrites(reading, { policy, stateRoot, cwd: sessionCwd, dialect, watched }));
const secretWrite = writeVerdicts.map((v) => v.secret).find(Boolean) ?? null;
/** The files that no override covers: the tenant file and the settings. */
const noOverride = (hit) => isAlwaysAsked(hit) || ALWAYS_PROTECTED.includes(hit);
/** Of the readings' answers, one on such a file before the others. */
const strictest = (list) => list.find((w) => isAlwaysAsked(w?.hit)) ?? list.find((w) => noOverride(w?.hit)) ?? list.find(Boolean) ?? null;
const protectedWrite = strictest(writeVerdicts.map((v) => v.protected));
const heldWrite = strictest(writeVerdicts.map((v) => v.held));
const uncheckedWrite = writeVerdicts.some((v) => v.unchecked);

// A secret is denied first and never softened: `warn` turns the RULES below into ask, and a
// leaked credential is not recoverable by moving fast. No override is consulted, as in guard-write.
if (secretWrite) {
  const { detector, rel } = secretWrite;
  recordMetric(root, { kind: 'gate_blocked', gate: `secret:${detector.id}`, tool, ...(rel && { file: rel }), ...skillFields });
  const subject = fromSkill ? `a shell command that skill \`${skill}\` injected while loading` : 'this shell command';
  decide('PreToolUse', 'deny',
    `${secretReason(detector, subject)}\n` +
    `The content a shell command writes${rel ? ` to \`${rel}\`` : ' to a file'} is scanned as a Write to that file is. This rule has no override.`);
}

// A second state folder beside the project's own, refused as guard-write refuses it.
const second = writeVerdicts.map((v) => v.second).find(Boolean) ?? null;
if (second) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'second-state-folder', tool, ...skillFields });
  decide('PreToolUse', 'deny', secondFolderReason(second));
}

// The state of a record, in what the command writes inline (lib/record-states.mjs).
let strangeRecord = null;
for (const { rel, contents } of writeVerdicts.flatMap((v) => v.watched).filter((w) => w.what === RECORD_STATE)) {
  const strange = strangeRecord ? null : await strangeState(contents.join('\n'));
  if (strange) strangeRecord = { rel, why: recordStateReason(strange, rel) };
}
function recordQuestion() {
  if (!strangeRecord) return null;
  recordMetric(root, { kind: 'gate_escalated', gate: RECORD_STATE, tool, file: strangeRecord.rel, ...skillFields });
  return { gate: RECORD_STATE, why: strangeRecord.why, wayOut: null };
}

// The simple commands of the call, read once and only when a check below needs them.
let placedOnce = null;
const placed = () => (placedOnce ??= placedCommands(text, sessionCwd, { pwsh: tool === POWERSHELL }));

// Three checks are loaded only for a command they can say something about: each one's own first test, made here (M95).
const bareText = text.replace(/["'\\]/g, '');
const { COMMIT_SECRET, UNREAD_NOTE, UNSCANNED, UNSCANNED_WHY, commitScan } = /commit/.test(bareText) ? await import('../lib/commit-scan.mjs') : { commitScan: () => null };
const { WORKTREE_FILES, sparedNote, worktreeLoss, worktreeWhy } = /worktree/.test(bareText) ? await import('../lib/worktree-files.mjs') : { worktreeLoss: () => null };
const { applyUserRules } = hasRulesFile(policy.chain) ? await import('../lib/user-rules-gate.mjs') : { applyUserRules: () => ({ finish: () => [] }) };

const commit = secretsScanned(cfg) ? commitScan(text, placed, sessionCwd) : null;
if (commit?.secret) {
  const { detector, file, line } = commit.secret;
  recordMetric(root, { kind: 'gate_blocked', gate: `secret:${detector.id}`, tool, file: shown(file), ...skillFields });
  decide('PreToolUse', 'deny', `${secretReason(detector, 'this commit')}\n${COMMIT_SECRET({ file: shown(file), line })}\nThis rule has no override.`);
}

let spared = null; // a worktree whose files are all on the project's list: said at the end
/** The checks whose answer is the level of their category, also where the project sets none (ADR-0005, answer 2). */
function levelledQuestions() {
  const bypass = hookBypass(text, placed);
  const read = secretsScanned(cfg) ? secretRead(text, placed, { more: fromProject(cfg.secretPaths, policy.chain) }) : null;
  const loss = worktreeLoss(text, placed, cfg.rebuildablePaths);
  spared = loss?.spared ? sparedNote(loss) : null;
  const checks = [
    loss && !spared && { gate: WORKTREE_FILES, why: worktreeWhy(loss), ask: loss.ask },
    bypass && { gate: BYPASS, why: BYPASS_WHY[bypass] },
    read && { gate: SECRET_READ, why: SECRET_READ_WHY(`\`${shown(read)}\``) },
    commit?.problem && { gate: UNSCANNED, why: UNSCANNED_WHY[commit.problem] },
  ].filter(Boolean);
  return checks.flatMap((check) => {
    const at = levelFor(policy, check.gate, { always: true });
    if (!at || at.decision === 'off') return [];
    if (at.decision === 'record') { recordMetric(root, { kind: 'gate_recorded', gate: check.gate, tool, ...skillFields }); return []; }
    const override = at.override ? policyOverride(policy, check.gate) : null;
    if (override) { recordMetric(root, { kind: 'gate_override_used', gate: check.gate, reason: override.reason }); return []; }
    // What a check only asks about stays a question, except at a level that no override opens.
    if (at.decision === 'deny' && !(check.ask && at.override)) {
      recordMetric(root, { kind: 'gate_blocked', gate: check.gate, tool, ...skillFields });
      decide('PreToolUse', 'deny', `Emberdoor gate \`${check.gate}\` blocked this command.\n${check.why}\n${at.override ? overrideHint(check.gate) : levelNote(at)}`);
    }
    recordMetric(root, { kind: 'gate_escalated', gate: check.gate, tool, ...skillFields });
    return [{ gate: check.gate, why: fromSkill ? check.why : `${check.why}\n${UNWATCHED}`, wayOut: at.override ? overrideHint(check.gate) : null }];
  });
}

/** The protected write to ask about, or null: judged as guard-write judges a Write. */
function protectedQuestion() {
  // An override covers all but the files that are always asked, written by name or held. What was not judged whole
  // is asked all the same: nothing says which file the override would let through.
  const at = levelFor(policy, 'protected-path');
  const covered = at?.override !== false && Boolean(policyOverride(policy, 'protected-path'));
  const left = [protectedWrite, heldWrite].filter((w) => w && (!covered || noOverride(w.hit)));
  if (!left.length && !uncheckedWrite) return null;
  const asked = strictest(left);
  const always = noOverride(asked?.hit);
  const denied = at?.decision === 'deny';
  recordMetric(root, { kind: denied ? 'gate_blocked' : 'gate_escalated', gate: 'protected-path', tool, ...(asked === protectedWrite && asked && { file: asked.rel }), ...skillFields });
  const why = asked?.possible
    ? `This shell command writes to a file whose name cannot be told before it runs, and it can be a protected one: ${protectedReason(asked)}\nWrite the file's name out in the command, or confirm that it is another file.`
    : asked && asked === protectedWrite
    ? `This shell command writes to a protected path, so it is judged as a Write to that file is.\n${protectedReason(protectedWrite)}`
    : asked && (always || !uncheckedWrite)
      ? `This shell command writes to a file whose name cannot be told before it runs, and it holds the name of a protected one: \`${asked.name}\`. Write the file's name out in the command, or confirm that it is another file.`
      : UNCHECKED_WRITE;
  if (denied) decide('PreToolUse', 'deny', `Emberdoor gate \`protected-path\` blocked this command.\n${why}\n${levelNote(at)}`);
  return { gate: 'protected-path', why, wayOut: always || uncheckedWrite ? null : overrideHint('protected-path') };
}

/**
 * The decision of a person this command would record, or null. Naming the command is not running it,
 * and for bash that is proven for one form of commit only (lib/only-reads.mjs): in doubt, ask.
 */
function personQuestion() {
  const call = tool === POWERSHELL ? decideCall(text, null) : decideCall(full);
  if (!call || (tool !== POWERSHELL && onlyCommits(full))) return null;
  recordMetric(root, { kind: 'gate_escalated', gate: 'person-decision', tool, ...skillFields });
  return { gate: 'person-decision', why: decideReason(call, root), wayOut: 'This rule has no override: only the person can answer.' };
}

/** A write to the settings of Claude Code that switches the hooks off, or does not say what it writes, or null. */
function hooksOffQuestion() {
  const [first = endsPlugin(text, placed) ? { off: 'program', rel: 'claude plugin' } : undefined] = writeVerdicts.flatMap((v) => v.watched).filter((w) => w.what !== RECORD_STATE).flatMap(({ target, rel, contents, what }) => {
    const off = shellSwitchesOff(command, what === 'file' ? textOf(target) : '', contents, what);
    return off ? [{ off, rel }] : [];
  });
  if (!first) return null;
  const at = levelFor(policy, 'hooks-off');
  const why = HOOKS_OFF_WHY[first.off](first.rel);
  if (at?.decision === 'deny') {
    recordMetric(root, { kind: 'gate_blocked', gate: 'hooks-off', tool, file: first.rel, ...skillFields });
    decide('PreToolUse', 'deny', `Emberdoor gate \`hooks-off\` blocked this command.\n${why}\n${levelNote(at)}`);
  }
  recordMetric(root, { kind: 'gate_escalated', gate: 'hooks-off', tool, file: first.rel, ...skillFields });
  return { gate: 'hooks-off', why: fromSkill ? why : `${why}\n${UNWATCHED}`, wayOut: null };
}

// What is ordinary work and can cost some: asked, not refused (lib/shell-questions.mjs says why, for each).
const work = shellQuestions(text, { cwd: sessionCwd, roots: [...new Set([...policy.chain, ...(hasState(stateRoot) ? [stateRoot] : [])])], commitLevel: cfg.defaultBranchCommit, pwsh: tool === POWERSHELL, typed: command });

/** The questions about ordinary work that no override covers. A commit that the project denies ends the run. */
function workQuestions() {
  return work.questions.flatMap((question) => {
    const { gate, why } = question;
    const at = gate === DISCARD ? levelFor(policy, gate) : null;
    const level = at?.decision ?? question.level;
    const override = gate === REMOVAL || at?.override === false ? null : policyOverride(policy, gate);
    if (override) { recordMetric(root, { kind: 'gate_override_used', gate: question.gate, reason: override.reason }); return []; }
    const wayOut = gate === REMOVAL ? 'This rule has no override: the folder holds the files that decide which rules can be overridden.' : overrideHint(gate);
    if (level === 'deny') {
      recordMetric(root, { kind: 'gate_blocked', gate: question.gate, tool, ...skillFields });
      decide('PreToolUse', 'deny', `Emberdoor gate \`${gate}\` blocked this command${at ? '.' : ', as this project\'s \`defaultBranchCommit\` says.'}\n${why}\n\n${at ? levelNote(at) : wayOut}`);
    }
    recordMetric(root, { kind: 'gate_escalated', gate: question.gate, tool, ...skillFields });
    return [{ gate, why: fromSkill ? why : `${why}\n${UNWATCHED}`, wayOut }];
  });
}

/**
 * M98: the project's own rules, after every built-in deny and before a question is put (lib/user-rules-gate.mjs says
 * why). A command that only mentions things is read without its quoted text: a commit message is not a command.
 */
let own = null;
let message = null;
const ownRules = () => applyUserRules(policy, { tool, read: () => {
  const lists = [...new Set([full, command])].map((reading) => judgeShellWrites(reading, { policy, stateRoot, cwd: sessionCwd, dialect, listed: true }));
  return {
    command: mentionOnly && tool !== POWERSHELL ? [maskQuoted(text)] : [...texts, ...texts.map(unescape)],
    writes: lists.flatMap((l) => l.writes), unchecked: lists.some((l) => l.unchecked),
  };
} });

/** The subject of a commit that does not follow the form of the project: refused where it says `deny`, else a note. */
function messageNote() {
  if (cfg.commitMessage === 'off' || work.subjects.every(isConventional)) return null;
  const override = policyOverride(policy, MESSAGE);
  if (override) { recordMetric(root, { kind: 'gate_override_used', gate: 'commit-message', reason: override.reason }); return null; }
  if (cfg.commitMessage === 'deny') {
    recordMetric(root, { kind: 'gate_blocked', gate: 'commit-message', tool, ...skillFields });
    decide('PreToolUse', 'deny', `Emberdoor gate \`commit-message\` blocked this command, as this project's \`commitMessage\` says.\n${MESSAGE_WHY}\n\n${overrideHint(MESSAGE)}`);
  }
  recordMetric(root, { kind: 'gate_warned', gate: 'commit-message', tool, ...skillFields });
  return `Emberdoor gate \`commit-message\` let this command run and has a note about it.\n${MESSAGE_WHY}`;
}

/** What the layer rule adds to the rule for the team files: a write to another layer, or what git or a patch would do to one. */
function layerQuestion() {
  const verdict = configHit ? false
    : layerVerdict(text, 'all') || Boolean(teamFilesHit(text, command)) || writeVerdicts.some((v) => v.held && isSwitchboardFile(v.held.name));
  if (!verdict) return null;
  const gate = verdict === UNCHECKED ? 'command-too-long' : CONFIG_RULE.id;
  const why = verdict === UNCHECKED ? unreadWhy(TOO_MANY_PATHS) : verdict === ASK ? GIT_MAY_WRITE : LAYER_MAY_WRITE;
  recordMetric(root, { kind: 'gate_escalated', gate, tool, ...skillFields });
  return { gate, why: fromSkill ? why : `${why}\n${UNWATCHED}`, wayOut: null };
}

/** Everything a person must be asked about this command, in one question; ends the run when there is something. */
function escalate(first = null) {
  const questions = [...levelledQuestions(), ...workQuestions(), hooksOffQuestion(), layerQuestion(), recordQuestion(), personQuestion(), protectedQuestion()].filter(Boolean);
  const asked = questions.map((q) => `Emberdoor gate \`${q.gate}\`: ${q.why}`);
  if (first) asked.unshift(first);
  const ask = () => {
    if (!asked.length) return;
    if (!fromSkill) decide('PreToolUse', 'ask', asked.join('\n\n'));
    decide('PreToolUse', 'deny', questions.map((q) =>
      `Emberdoor gate \`${q.gate}\` blocked a shell command that skill \`${skill}\` injected while loading.\n${q.why}\n${CANNOT_PROMPT}${q.wayOut ? `\n\n${q.wayOut}` : ''}`).join('\n\n'));
  };
  if (fromSkill) ask(); // nobody can be asked, so this is a deny too
  message = messageNote();
  own = ownRules();
  ask();
}
const finish = () => {
  escalate();
  // Said once in a session, and only here: a commit was let pass because nothing told which branch it goes to.
  const untold = work.untold && !fromSkill && !policyOverride(policy, COMMIT) && tellOncePerSession(root, input.session_id, NOT_TOLD) ? NOT_TOLD : null;
  const unread = commit?.unread ? UNREAD_NOTE({ ...commit.unread, files: commit.unread.files.map(shown) }) : null;
  const notes = [spared, unread, message, ...own.finish()].filter(Boolean);
  const told = [untold, unread].filter(Boolean); // to the person; the notes are for the model
  if (told.length) emit({ systemMessage: told.join('\n\n'), ...(notes.length && { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: notes.join('\n\n') } }) });
  if (notes.length) addContext('PreToolUse', notes.join('\n\n'));
  noOpinion();
};
// A rule with no entry in the twin table still runs its Bash test on the normalised text;
// test/powershell-gate.test.mjs fails until the twin is written.
const pwshTwin = (rule) => Boolean(PWSH_TWINS[rule.id]?.(text));
const reads = (rule) => (t) => { step(t.length); return rule.test ? rule.test(t) : rule.re.test(unescape(t)); };
const hits = (rule) => (rule.whole ? rule.test(text) : texts.some(reads(rule))) || (tool === POWERSHELL && pwshTwin(rule));
// Writing Emberdoor's own config is judged before the mention-only exemption: `echo … > file`
// is an echo stage, and the exemption would otherwise let it through unread.
// And only with options known to start nothing: `git grep -O…`, `less +!…` run a command.
const mentionOnly = tool === POWERSHELL ? isPwshMentionOnly(command) && onlyPrints(command, { others: true }) : isMentionOnly(text) && onlyPrints(text);
const configHit = hits(CONFIG_RULE);
const refuse = (rule, asks, at = null) => {
  recordMetric(root, { kind: 'gate_blocked', gate: rule.id, tool, ...skillFields });
  const reason = blockReason(rule, fromSkill, skill, asks, at);
  // Softened to a question: whatever else the command does is asked in the same one.
  if (asks && !fromSkill) escalate(reason);
  decide('PreToolUse', 'deny', reason);
};
const warn = cfg.enforcement === 'warn';
if (mentionOnly && !configHit) finish();
for (const rule of mentionOnly ? [CONFIG_RULE] : RULES) {
  const hit = rule === CONFIG_RULE ? configHit : hits(rule);
  if (!hit) continue;
  const at = levelFor(policy, rule.id);
  const override = NEVER_OVERRIDABLE.has(rule.id) || at?.override === false ? null : policyOverride(policy, rule.id);
  if (override) {
    recordMetric(root, { kind: 'gate_override_used', gate: rule.id, reason: override.reason });
    // The override covers this rule only: the rules after it, and a protected write in the same
    // command, still answer.
    continue;
  }
  refuse(rule, at ? at.decision === 'ask' : warn, at);
}
finish();
