/**
 * From a correction to an enforced rule (ROADMAP M98, REQ-K410E-015): `emberdoor rules promote`.
 *
 * A correction that a person gave is kept as a candidate (lib/corrections.mjs). This command joins it to a rule that
 * somebody drafted, runs the examples of the draft, and prints the rule with its origin: the candidate, the person who
 * accepted it and the day. It writes nothing. The rules file is one that the write gate asks a person about and that the
 * shell gate refuses, so the acceptance is that answer, and not a flag of a command that a program can type.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { correctionKey, listCandidates } from './corrections.mjs';
import { stateName } from './state-folders.mjs';
import { GAVE_UP, MAX_RULES_BYTES, RULES_FILE, exampleFailures, readRulesFile, rulesFiles, rulesProblems } from './user-rules.mjs';

const USAGE = 'usage: emberdoor rules promote [<candidate id> --rule <rule.json> --accepted-by "<name>"]';

/** The id of a correction: from its words, so that it is the same on every computer and however it was typed. */
export const candidateId = (sentence) => `c-${crypto.createHash('sha256').update(correctionKey(sentence)).digest('hex').slice(0, 12)}`;

function parse(args) {
  const opt = { id: args[0], rule: null, by: null };
  for (let i = 1; i < args.length; i += 2) {
    const value = args[i + 1]?.trim();
    if (args[i] === '--rule' && value) opt.rule = value;
    else if (args[i] === '--accepted-by' && value) opt.by = value;
    else return null;
  }
  return opt.rule && opt.by ? opt : null;
}

function readDraft(file) {
  try {
    if (fs.statSync(file).size > MAX_RULES_BYTES) return { problem: `it is larger than ${MAX_RULES_BYTES} bytes` };
    const rule = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return rule && typeof rule === 'object' && !Array.isArray(rule) ? { rule } : { problem: 'it is not one rule' };
  } catch (err) { return { problem: err instanceof SyntaxError ? `it is not valid JSON (${err.message})` : `it cannot be read (${err.code ?? err.name})` }; }
}

/** What is wrong with the rule, as sentences: its form, its id, and examples that do not do what they say. */
function problemsOf(rule, inForce) {
  if (rule.pack) return ['a rule that comes from a correction is not from a pack; take "pack" out'];
  const shape = rulesProblems({ schema: 'rules.v1', rules: [rule] });
  if (shape.length) return shape;
  if (inForce.some((r) => r.id === rule.id)) return [`the id "${rule.id}" is taken by a rule that is there already`];
  return exampleFailures(rule).map(({ example, wanted, got }) => (got === 'timeout' ? `the pattern ran out of time on "${example}"`
    : got === GAVE_UP ? `the engine that runs the pattern stopped with an error on "${example}"`
    : wanted === 'stops' ? `it does not match "${example}", which it should stop` : `it matches "${example}", which it should let pass`));
}

function list(candidates, inForce, out) {
  if (!candidates.length) { out('0 corrections are waiting.'); return 0; }
  for (const { sentence, at } of candidates) {
    const id = candidateId(sentence);
    const rule = inForce.find((r) => r.origin?.candidate === id);
    out(`${id}  ${String(at).slice(0, 10)}  ${sentence}${rule ? `  [enforced by the rule "${rule.id}"]` : ''}`);
  }
  out(`A correction becomes a rule when a person accepts it: ${USAGE.slice('usage: '.length)}`);
  return 0;
}

/** Run `emberdoor rules promote <args>`: 0 printed, 1 the rule is wrong, 2 not measured. */
export function promoteCommand(args, { root, out, errOut }) {
  const candidates = listCandidates(root);
  const files = rulesFiles([root], root).map(({ file }) => readRulesFile(file));
  const inForce = files.flatMap((f) => f.rules);
  if (!args.length) return list(candidates, inForce, out);
  const opt = parse(args);
  if (!opt) { errOut(USAGE); return 2; }
  const candidate = candidates.find((c) => candidateId(c.sentence) === opt.id);
  if (!candidate) { errOut(`could not measure: no correction with the id ${opt.id} is waiting here; emberdoor rules promote lists them`); return 2; }
  const broken = files.find((f) => f.state === 'unreadable' || f.state === 'invalid');
  if (broken) { errOut(`could not measure: ${broken.file} cannot be applied (${broken.problems[0]})`); return 2; }
  const { rule: draft, problem } = readDraft(path.resolve(opt.rule));
  if (problem) { errOut(`could not measure: ${opt.rule}: ${problem}`); return 2; }
  const rule = { ...draft, origin: { candidate: opt.id, acceptedBy: opt.by, on: new Date().toISOString().slice(0, 10) } };
  const wrong = problemsOf(rule, inForce);
  if (wrong.length) { wrong.forEach((w) => errOut(w)); return 1; }
  out(`The correction: ${candidate.sentence}`);
  out(JSON.stringify(rule, null, 2));
  out(`Nothing was written. The rule holds once it is in "rules" in ${stateName(root)}/${RULES_FILE}. An agent proposes that edit with the Edit tool and ${opt.by} confirms it, or a person makes it in an editor.`);
  return 0;
}
