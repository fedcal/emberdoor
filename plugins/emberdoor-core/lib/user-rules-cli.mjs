/**
 * `emberdoor rules` and the rows of `emberdoor gates report --rules` (ROADMAP M98).
 *
 *   emberdoor rules check     can the file be applied, and does each rule do what its examples say?
 *   emberdoor rules list      the rules in plain words, and which are in force today
 *   emberdoor rules example   a valid starting file on standard output
 *   emberdoor rules install   add the rules of a pack to the person's rules, or the project's (lib/rule-packs.mjs)
 *   emberdoor rules promote   the corrections that wait, or one as a rule for a person to accept (lib/rule-promotion.mjs)
 *   emberdoor rules audit     which rules of the CLAUDE.md files a gate enforces (lib/rules-audit.mjs)
 *
 * Exit codes follow the check convention: 0 every rule holds, 1 findings, 2 could not measure (no
 * file, one that cannot be read, or examples that take longer than the limit). Only `install` writes; the file is otherwise changed by a person,
 * or by an agent whose change a person confirms.
 */
import path from 'node:path';
import { policyChain } from './emberdoor.mjs';
import { stateName } from './state-folders.mjs';
import { changedPacks, installPack, meetingText, packsThatMeet } from './rule-packs.mjs';
import { promoteCommand } from './rule-promotion.mjs';
import { auditCommand } from './rules-audit.mjs';
import { gatesCommand, readGateLog, RULE_ID } from './gates-report.mjs';
import { GAVE_UP, RULES_FILE, readRulesFile, rulesFiles, expired, exampleFailures, patternClock } from './user-rules.mjs';

const USAGE = 'usage: emberdoor rules check|list [--file <path>] [--on YYYY-MM-DD] [--json] | example | audit [--json] [<file.md> ...] | install <pack.json> [--project] | promote [<candidate id> --rule <rule.json> --accepted-by "<name>"]';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The starting file: one rule of each kind, each with an example that stops and one that passes. */
export const EXAMPLE = Object.freeze({
  schema: 'rules.v1',
  rules: [
    {
      id: 'no-generated-edits', kind: 'path', action: 'block', paths: ['generated/**'],
      message: 'Files under generated/ are written by the build. Change the source and run the build.',
      reason: 'A hand edit is lost at the next build.',
      examples: { stops: ['generated/client.ts'], passes: ['src/client.ts'] },
    },
    {
      id: 'no-publish', kind: 'command', action: 'block', pattern: '\\bnpm\\s+publish\\b',
      message: 'Publishing is done by the release workflow, not from a session.',
      reason: 'A package version cannot be taken back.',
      examples: { stops: ['npm publish --access public'], passes: ['npm pack'] },
    },
    {
      id: 'no-console-log', kind: 'content', action: 'warn', paths: ['src/**'], except: ['src/**/*.test.js'], pattern: '\\bconsole\\.log\\(',
      message: 'Use the logger in place of console.log in src/.',
      reason: 'Console output is not collected in production.',
      examples: { stops: ['console.log(total)'], passes: ['logger.info(total)'] },
    },
    {
      id: 'review-writes-nothing', kind: 'mode', mode: 'review', action: 'block', except: ['docs/reviews/**'],
      message: 'The project is in review mode: read, and write only under docs/reviews/. A person leaves the mode by removing "mode" from .emberdoor/rules.json.',
      reason: 'A review that edits the code reviews its own work.',
      examples: { stops: ['src/app.js'], passes: ['docs/reviews/2026-01.md'] },
    },
  ],
});

function parse(args) {
  const [sub, ...rest] = args;
  const opt = { sub, json: false, file: null, on: undefined };
  if (!['check', 'list', 'example'].includes(sub)) return null;
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--json') opt.json = true;
    else if (rest[i] === '--file' && rest[i + 1]) { i += 1; opt.file = rest[i]; }
    else if (rest[i] === '--on' && DAY.test(rest[i + 1] ?? '') && !Number.isNaN(Date.parse(rest[i + 1]))) { i += 1; opt.on = rest[i]; }
    else return null;
  }
  return opt;
}

const short = (text) => { const one = String(text).replace(/\s+/g, ' '); return one.length > 80 ? `${one.slice(0, 77)}...` : one; };

/** What the examples of one rule show, within the time left. */
function exampleFindings(rule, clock) {
  return exampleFailures(rule, clock).map(({ example, wanted, got }) => (got === 'timeout'
    ? { rule: rule.id, kind: 'pattern-too-slow', message: `the pattern ran out of time on its example "${short(example)}"` }
    : got === GAVE_UP ? { rule: rule.id, kind: 'pattern-gives-up', message: `the engine that runs the pattern stopped with an error on its example "${short(example)}"` }
    : { rule: rule.id, kind: 'example-does-not-hold', message: wanted === 'stops' ? `it does not match "${short(example)}", which it should stop` : `it matches "${short(example)}", which it should let pass` }));
}

/**
 * The findings of one file that can be applied, what is worth knowing without being wrong, and how
 * many rules were looked at whole. The rule during which the clock runs out is not one of them: its
 * examples were cut short, so a timeout there says nothing about its pattern.
 */
function examine({ rules, mode, packs }, on, clock) {
  const meetings = packsThatMeet(rules, clock);
  const findings = [
    ...rules.filter((r) => expired(r, on)).map((r) => ({ rule: r.id, kind: 'rule-expired', message: `it stopped applying after ${r.expires}; renew the date or remove the rule` })),
    ...(meetings ?? []).map((m) => ({ rule: null, kind: 'packs-meet', message: meetingText(m) })),
    ...changedPacks({ packs, rules }).map((name) => ({ rule: null, kind: 'pack-changed', message: `the rules of the pack "${name}" are not the ones that were installed; put them back, or take "pack" out of the ones that are now yours and the pack out of "packs"` })),
  ];
  let checked = 0;
  for (const rule of rules) {
    const found = clock.left() > 0 ? exampleFindings(rule, clock) : [];
    const whole = clock.left() > 0;
    findings.push(...found.filter((f) => whole || f.kind !== 'pattern-too-slow'));
    if (!whole) break;
    checked += 1;
  }
  const notes = [
    ...(mode && !rules.some((r) => r.kind === 'mode' && r.mode === mode) ? [{ rule: null, message: `the file says "mode": "${mode}", and no rule has that mode, so the mode changes nothing` }] : []),
    ...rules.filter((r) => !r.examples?.stops || !r.examples?.passes)
      .map((r) => ({ rule: r.id, message: 'it has no example that stops and one that passes, so nothing here shows that it works' })),
  ];
  return { findings, notes, checked };
}

/** One clock for a whole `rules check` or `doctor`, every file and every example together. */
export const CHECK_LIMIT_MS = 5000;

/** `{ code, status, findings, notes }` for one file as readRulesFile returned it. */
export function checkRules(read, on, clock = patternClock(CHECK_LIMIT_MS)) {
  if (read.state === 'absent' || read.state === 'unreadable') return { code: 2, status: 'could-not-measure', reasons: read.state === 'absent' ? ['there is no such file'] : read.problems, findings: [], notes: [] };
  if (read.state === 'invalid') return { code: 1, status: 'findings', findings: read.problems.map((message) => ({ rule: null, kind: 'cannot-be-applied', message })), notes: [] };
  const { findings, notes, checked } = examine(read, on, clock);
  if (checked < read.rules.length) {
    return { code: 2, status: 'could-not-measure', reasons: [`the time limit of ${CHECK_LIMIT_MS / 1000} s was reached after ${checked} of ${read.rules.length} rules`], findings, notes };
  }
  return { code: findings.length ? 1 : 0, status: findings.length ? 'findings' : 'clean', findings, notes };
}

const describe = (rule, mode, on) => {
  const does = rule.action === 'block' ? 'blocks' : 'warns about';
  const files = rule.paths ? ` in ${rule.paths.join(', ')}` : '';
  const except = rule.except ? `, except ${rule.except.join(', ')}` : '';
  const what = {
    path: () => `writes to ${rule.paths.join(', ')}${except}`,
    command: () => `shell commands that match /${rule.pattern}/${rule.ignoreCase ? 'i' : ''}`,
    content: () => `new text that matches /${rule.pattern}/${rule.ignoreCase ? 'i' : ''}${files}${except}`,
    mode: () => `every file write while the mode is "${rule.mode}"${except}`,
  }[rule.kind]();
  const state = expired(rule, on) ? `not in force: expired on ${rule.expires}`
    : rule.kind === 'mode' && rule.mode !== mode ? `not in force: the mode is ${mode ? `"${mode}"` : 'not set'}`
      : `in force${rule.expires ? ` until ${rule.expires}` : ''}`;
  return { id: rule.id, does: `${does} ${what}`, reason: rule.reason, state };
};

const filesOf = (root) => rulesFiles([...new Set([...policyChain(root), root])], root).map((f) => f.file);
/** A file as a person finds it: from the project, or whole when it is outside. */
const nameIn = (root) => (file) => { const rel = path.relative(root, file).split(path.sep).join('/'); return rel.startsWith('..') || path.isAbsolute(rel) ? file : rel; };

const BOUNDARY = 'A rule reads the call an agent makes. A program that the call starts, and a command put together while it runs, are not seen.';

/** Run `emberdoor rules <args>` and return the exit code. */
export function rulesCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  if (args[0] === 'install') {
    const files = args.slice(1).filter((a) => a !== '--project');
    if (files.length !== 1 || files[0].startsWith('--')) { errOut(USAGE); return 2; }
    const { code, lines } = installPack(path.resolve(files[0]), { root, project: args.includes('--project') });
    lines.forEach((line) => (code ? errOut : out)(line));
    return code;
  }
  if (args[0] === 'promote') return promoteCommand(args.slice(1), { root, out, errOut });
  if (args[0] === 'audit') return auditCommand(args.slice(1), { root, out, errOut });
  const opt = parse(args);
  if (!opt) { errOut(USAGE); return 1; }
  if (opt.sub === 'example') { out(JSON.stringify(EXAMPLE, null, 2)); return 0; }
  const files = opt.file ? [path.resolve(opt.file)] : filesOf(root);
  // Several governing directories: a directory without a file adds nothing, unless none has one.
  const all = files.map((file) => ({ file, read: readRulesFile(file) }));
  const present = all.filter(({ read }) => read.state !== 'absent');
  const shown = present.length ? present : all.slice(0, 1);
  const name = nameIn(root);
  const clock = patternClock(CHECK_LIMIT_MS);
  // A list says what the rules are. It runs no example, so a slow pattern is not its business.
  const look = (read) => (opt.sub === 'list' && read.rules.length ? { code: 0, status: 'listed', findings: [], notes: [] } : checkRules(read, opt.on, clock));
  const results = shown.map(({ file, read }) => ({ file: name(file), ...look(read), rules: read.rules.map((r) => describe(r, read.mode, opt.on)) }));
  const codes = results.map((r) => r.code);
  const code = codes.includes(2) ? 2 : Math.max(...codes);
  if (opt.json) { out(JSON.stringify({ command: `rules ${opt.sub}`, code, files: results, boundary: BOUNDARY }, null, 2)); return code; }
  for (const r of results) {
    if (r.status === 'could-not-measure' && !r.rules.length) { out(`could-not-measure: ${r.file}: ${r.reasons.join('; ')}\nStart one with: emberdoor rules example > ${stateName(root)}/${RULES_FILE}`); continue; }
    if (opt.sub === 'list') r.rules.forEach((d) => out(`${d.id}\n  ${d.does}\n  ${d.state}\n  why: ${d.reason}`));
    if (opt.sub === 'check' || !r.rules.length) {
      r.findings.forEach((f) => out(`${r.file}: ${f.rule ? `rule "${f.rule}": ` : ''}${f.message}  [${f.kind}]`));
      r.notes.forEach((n) => out(`note: ${n.rule ? `rule "${n.rule}": ` : ''}${n.message}`));
      if (r.status === 'could-not-measure') out(`could-not-measure: ${r.file}: ${r.reasons.join('; ')}`);
      out(`${r.file}: ${r.rules.length} rule(s), ${r.findings.length} finding(s)`);
      if (r.findings.some((f) => f.kind === 'cannot-be-applied')) out('While the file cannot be applied, the gates deny every write and every shell command.');
    }
  }
  out(BOUNDARY);
  return code;
}

/** `emberdoor doctor` lines: nothing without a file, a failure when one cannot be applied. */
export function doctorRulesChecks(root) {
  const clock = patternClock(CHECK_LIMIT_MS);
  return filesOf(root).map((file) => ({ file, read: readRulesFile(file) })).filter(({ read }) => read.state !== 'absent').flatMap(({ file, read }) => {
    const label = `own rules: ${nameIn(root)(file)}`;
    if (read.state !== 'ok') return { status: 'fail', label: `${label} cannot be applied, so the gates deny every write and every shell command`, detail: read.problems.join('\n') };
    const { findings, status, reasons } = checkRules(read, undefined, clock);
    const found = findings.length ? [{ status: 'fail', label: `${label}: ${findings.length} finding(s)`, detail: findings.map((f) => `rule "${f.rule}": ${f.message}`).join('\n') }] : [];
    if (status === 'could-not-measure') return [...found, { status: 'cnm', label: `${label}: the examples could not all be run`, detail: reasons.join('\n') }];
    return found.length ? found : { status: 'ok', label: `${label}: ${read.rules.length} rule(s)`, detail: '' };
  });
}

/* -------------------------------------------------------- gates report --rules */

const COLUMNS = Object.freeze({ gate_blocked: 'blocked', gate_warned: 'warned', gate_override_used: 'overrideUsed' });

/** Counts per rule of the current rules files. An id that no current rule has is counted, not shown. */
export function countRuleEvents(lines, ids) {
  const zero = () => ({ blocked: 0, warned: 0, overrideUsed: 0 });
  const known = new Map([...ids].sort().map((id) => [id, zero()]));
  let former = 0;
  for (const line of lines) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    const column = typeof event?.kind === 'string' && Object.hasOwn(COLUMNS, event.kind) ? COLUMNS[event.kind] : null;
    if (!column || typeof event.gate !== 'string' || !event.gate.startsWith('rule:') || !RULE_ID.test(event.gate)) continue;
    const row = known.get(event.gate.slice('rule:'.length));
    if (row) row[column] += 1; else former += 1;
  }
  return { rules: [...known].map(([id, counts]) => ({ id: `rule:${id}`, ...counts })), former };
}

/**
 * `emberdoor gates report`, with `--rules` adding one row per project rule. The plain report is made
 * to be pasted into a public issue and prints built-in ids only; a rule id is the project's own
 * words, so it is printed on request and with that said. A rules file that cannot be applied has no
 * readable ids: a table without them would look like rules that never fired, so none is printed.
 */
export function gatesWithRulesCommand(args, opts) {
  const { root, out = console.log } = opts;
  if (!args.includes('--rules')) return gatesCommand(args, opts);
  let text = '';
  const code = gatesCommand(args.filter((a) => a !== '--rules'), { ...opts, out: (t) => { text = t; } });
  if (code !== 0) { if (text) out(text); return code; }
  const files = filesOf(root).map(readRulesFile);
  const broken = files.filter((f) => f.state === 'unreadable' || f.state === 'invalid');
  if (broken.length) {
    const reasons = broken.map((f) => `${nameIn(root)(f.file)}: ${f.problems[0]}`);
    out(args.includes('--json') ? JSON.stringify({ ...JSON.parse(text), projectRules: null, projectRulesStatus: 'could-not-measure', reasons }, null, 2)
      : `${text}\n\nProject rules: could-not-measure\n${reasons.map((r) => `- ${r}`).join('\n')}\nemberdoor rules check prints every problem.`);
    return 2;
  }
  const ids = files.flatMap((f) => f.rules.map((r) => r.id));
  const log = readGateLog(root);
  const { rules, former } = countRuleEvents(log.ok ? log.lines : [], new Set(ids));
  if (args.includes('--json')) { out(JSON.stringify({ ...JSON.parse(text), projectRules: rules, formerRuleEvents: former }, null, 2)); return code; }
  const width = Math.max(12, ...rules.map((r) => r.id.length)) + 2;
  out([text, '', 'Project rules. The ids are your own words: read them before you share this.',
    `${'rule'.padEnd(width)}blocked  warned  override-used`,
    ...rules.map((r) => `${r.id.padEnd(width)}${String(r.blocked).padStart(7)}  ${String(r.warned).padStart(6)}  ${String(r.overrideUsed).padStart(13)}`),
    `events of rules no longer in the file: ${former}`].join('\n'));
  return code;
}
