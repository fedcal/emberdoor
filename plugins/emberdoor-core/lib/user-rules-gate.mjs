/**
 * The project's own rules inside the write gate and the shell gate (ROADMAP M98).
 *
 * `applyUserRules()` is called once by hooks/guard-write.mjs and hooks/guard-bash.mjs, when every
 * built-in rule has been judged: a built-in deny has already ended the hook, and a built-in question
 * is held. It denies at once when a `block` rule matches or when a rules file cannot be applied, and
 * otherwise returns `finish()`, which the gate calls last, just before "no opinion": it answers the
 * notes of the `warn` rules, for the gate to add to its own.
 *
 * The order is the safety property. No rules file, however slow or broken, stands before a built-in
 * deny. A held question comes after this module because a person's yes must not carry a call the
 * project blocks, and the clock below bounds how long it waits. A `warn` rule lets the call run and
 * adds a note, and answering the hook ends it: a note sent early would skip the held question. So
 * nothing but a deny leaves this module before `finish()`.
 *
 * The rules a person keeps for every project are read and compared first, in a time of their own, and
 * their notes come first. So nothing a repository holds, however slow, long or broken, can use up the
 * time of a person's rule, hide its note or keep it from being applied.
 *
 * `enforcement: "warn"` softens the built-in shell rules, not these: a rule carries its own action.
 * `enforcement: "off"` never reaches this module. An active override for `rule:<id>` releases one
 * rule, with the same reason and expiry as for a built-in gate.
 */
import os from 'node:os';
import path from 'node:path';
import { decide, recordMetric, policyOverride } from './emberdoor.mjs';
import { stateName } from './state-folders.mjs';
import { GAVE_UP, rulesFiles, rulesInForce, namesFrom, matchWrite, matchCommand, outcomeOf, patternClock } from './user-rules.mjs';

const MAX_NOTES = 10;
const MAX_RECORDED = 200;
const MAX_PROBLEMS = 5;

const posix = (p) => p.replace(/\\/g, '/');
const under = (dir, file) => { const rel = path.relative(dir, file); return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel); };

/** A target outside the project and inside the system's temporary folder: a mode leaves it alone. */
const isTemporary = ({ target, names }) => names.every((n) => n.startsWith('..') || path.isAbsolute(n))
  && [os.tmpdir(), '/tmp', '/private/tmp'].some((dir) => under(posix(dir), posix(target)));

/** The file of a rule as a person finds it: from the project, or whole when it is their own. */
const placeOf = ({ file, own }, root) => (own ? file : posix(path.relative(root, file)));

/** An override file belongs to a project, so it releases the rules of projects and never a person's own. */
const wayOut = (rule, root) => (rule.own ? `This rule is your own and holds in every project. To change it, edit ${rule.file} yourself.`
  : `If this has to go through once, a person can add an expiring override to ${stateName(root)}/overrides.json:\n`
    + `{"overrides":[{"gate":"rule:${rule.id}","reason":"<why>","expires":"<YYYY-MM-DD>"}]}`);

/** The words of the rule, marked as the project's or the person's: they are not Emberdoor's own. */
const inItsWords = (rule, root) => `A rule of ${rule.own ? 'the person who runs this session' : 'this project'} (${placeOf(rule, root)}) says: ${rule.message}\nIts reason: ${rule.reason}`;

function denyBroken({ root, top }, broken, tool) {
  const lines = broken.flatMap((b) => b.problems.slice(0, MAX_PROBLEMS).map((p) => `- ${placeOf(b, top)}: ${p}`)).slice(0, MAX_NOTES);
  recordMetric(root, { kind: 'gate_blocked', gate: 'unreadable-input', hook: 'user-rules', tool });
  decide('PreToolUse', 'deny',
    `Emberdoor denied this call because a rules file cannot be applied, so nothing shows that the call keeps the rules in it.\n${lines.join('\n')}\n` +
    'A person corrects the file in an editor, or you propose the correction with the Edit tool and they confirm it. `emberdoor rules check` prints every problem.');
}

/**
 * @param {object} policy  from gatePolicy()
 * @param {{ tool: string, configuration?: boolean, read: () => { command?: string[], unchecked?: boolean,
 *           writes: { target: string, rel: string, names: string[], added: string, replaced?: string, unnamed?: boolean }[] } }} call
 *        `read` lists what the call does, and runs only in a project that has rules. `command`: the
 *        spellings of a shell command. `unnamed`: the target is only known at run time. `unchecked`:
 *        the command writes more files than the gate can list. `configuration`: the target is a file
 *        of Emberdoor's own configuration, which a person confirms later in the gate, so a broken
 *        rules file does not stand in the way of its own correction. The other files hold all the same.
 */
export function applyUserRules(policy, { tool, read, configuration = false }) {
  const { root } = policy;
  const files = rulesFiles(policy.chain, root);
  let known = null;
  const call = () => (known ??= listed(read()));
  const judged = [files.filter((f) => f.own), files.filter((f) => !f.own)].map((some) => judgeRules(policy, some, { tool, call, configuration }));
  const notes = judged.flatMap((j) => j.notes);
  const unseen = judged.some((j) => j.unseen);
  return {
    finish() {
      if (unseen) {
        recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', tool });
        decide('PreToolUse', 'ask', `This command writes more files than the gate can list, so nothing shows that it keeps this project's own rules. Confirm that it does.`);
      }
      for (const n of notes.slice(0, MAX_RECORDED)) recordMetric(root, { kind: 'gate_warned', gate: n.gate, tool, ...n.file });
      const left = notes.length - MAX_NOTES;
      return [...notes.slice(0, MAX_NOTES).map((n) => n.text), ...(left > 0 ? [`${left} more rule(s) have a note about this call that is not shown here.`] : [])];
    },
  };
}

/** What a call does, each write once. */
function listed({ command = [], writes, unchecked = false }) {
  return { command, unchecked, writes: writes.filter((w, i) => writes.findIndex((o) => o.target === w.target && o.unnamed === w.unnamed && o.added === w.added) === i)
    .map((w) => ({ ...w, namesOf: namesByHome(w) })) };
}

/** Compare the rules of some files, on a clock that starts here. Denies at once, or answers `{ notes, unseen }`. */
function judgeRules(policy, files, { tool, call, configuration }) {
  const reading = patternClock();
  const { rules, broken } = rulesInForce(files, undefined, reading);
  if (broken.length && !configuration) denyBroken(policy, broken, tool);
  if (!rules.length) return { notes: [], unseen: false };

  const { root } = policy;
  const { command, writes, unchecked } = call();
  const clock = patternClock(reading.left());
  const notes = [];
  // Every block is looked for before any note is kept, so a match later in the file still denies.
  for (const rule of rules) {
    const found = firstMatch(rule, { command, writes }, clock);
    if (!found) continue;
    const gate = `rule:${rule.id}`;
    const override = rule.own ? null : policyOverride(policy, gate);
    if (override) { recordMetric(root, { kind: 'gate_override_used', gate: `rule:${rule.id}`, reason: override.reason }); continue; }
    const file = found.write && !found.write.unnamed ? { file: found.write.rel } : {};
    const outcome = outcomeOf(rule, found.answer);
    if (outcome === 'block') {
      recordMetric(root, { kind: 'gate_blocked', gate: `rule:${rule.id}`, tool, ...file });
      const what = found.write ? (found.write.unnamed ? 'this write' : `this write to \`${found.write.rel}\``) : 'this command';
      const why = found.answer === 'timeout' ? 'The check of this rule ran out of time, and the rule blocks what it could not check.\n'
        : found.answer === GAVE_UP ? 'The engine that runs the pattern of this rule stopped with an error on this text, and the rule blocks what it could not check.\n' : '';
      decide('PreToolUse', 'deny', `Emberdoor gate \`${gate}\` blocked ${what}.\n${why}${inItsWords(rule, root)}\n\n${wayOut(rule, root)}`);
    }
    notes.push({ gate, file, text: outcome === 'warn'
      ? `Emberdoor gate \`${gate}\` let this call run and has a note about it.\n${inItsWords(rule, root)}`
      : `Emberdoor gate \`${gate}\` could not check this call: ${found.answer === GAVE_UP ? 'the engine that runs its pattern stopped with an error on this text' : 'it ran out of time'}.` });
  }

  return { notes, unseen: unchecked && rules.some((r) => (r.kind === 'path' || r.kind === 'mode') && r.action === 'block') };
}

/** The names of one write from a rule's own folder, worked out once for each folder. */
function namesByHome(write) {
  const known = new Map();
  return (home) => {
    if (write.unnamed) return [];
    if (!known.has(home)) known.set(home, namesFrom(home, write.target));
    return known.get(home);
  };
}

/** The first thing in the call that `rule` matches, a block-worthy hit before a timeout. */
function firstMatch(rule, { command, writes }, clock) {
  if (rule.kind === 'command') {
    const answer = command.length ? matchCommand(rule, command, clock) : null;
    return answer && { answer };
  }
  let timedOut = null;
  for (const write of writes) {
    if (rule.kind === 'mode' && !write.unnamed && isTemporary(write)) continue;
    const answer = matchWrite(rule, { names: write.namesOf(rule.home), added: write.added, replaced: write.replaced }, clock);
    if (answer === 'hit') return { answer, write };
    if (answer) timedOut ??= { answer, write };
  }
  return timedOut;
}
