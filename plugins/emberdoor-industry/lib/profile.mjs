/**
 * What the repository suggests about its industry, and the questions that follow (REQ-CONS-IND-004, -016, -021).
 * It sets no fact. `--apply` moves the answers a person wrote in the form into the profile, with their name, the day and the reason.
 */
import path from 'node:path';

import { EXIT, STATEMENT } from './project.mjs';

const formOf = (kit, root) => path.join(kit.stateBase(root), ...kit.DECISIONS_DIR, 'answers.json');

/** A "false" with no person, day and reason lets nothing pass (lib/industry.mjs of the kernel), so it is asked again. */
function valueOf(kit, profile, fact) {
  const value = kit.factValue(profile, fact);
  return value === false && !kit.decidedNo(profile, fact) ? { value: 'unknown', assumedNo: true } : { value };
}

export function profileSector({ kit, root, packIds, apply, json }, out, errOut) {
  const all = kit.industryPacks().map((p) => ({ id: p.id, doc: p.industry }));
  const cfg = kit.config(root);
  const chosen = packIds.length ? packIds : kit.chosenPacks(cfg);
  const { packs: asked, missing } = kit.packsById(chosen);
  if (missing.length) { errOut(`could-not-measure: no installed plugin holds the pack ${missing.join(', ')}`); return EXIT.notMeasured; }
  const profile = kit.readFacts(root);
  if (profile.problem) { errOut(`could-not-measure: the profile ${profile.problem}: ${path.relative(root, profile.file)}`); return EXIT.notMeasured; }
  const { ids: suggested, evidence } = kit.suggestedPacks(root, all);
  const inScope = asked.length ? asked : kit.packsById(suggested).packs;
  const questions = new Map(inScope.flatMap((p) => p.doc.questions.map((x) => [x.fact, x])));
  const rows = [...questions.values()].map((x) => ({ ...x, ...valueOf(kit, profile, x.fact), decidedBy: profile.provenance[x.fact]?.decidedBy ?? null, evidence: evidence.filter((e) => e.fact === x.fact) }));
  if (apply) return applyAnswers({ kit, root, profile, rows }, out, errOut);
  if (json) { out(JSON.stringify({ suggestedPacks: suggested, chosenPacks: chosen, facts: rows }, null, 2)); return rows.some((r) => r.value === 'unknown') ? EXIT.found : EXIT.clean; }
  out(suggested.length ? `The files suggest: ${suggested.join(', ')}. None is switched on by this.` : 'No file here suggests an industry pack. That does not mean that none applies.');
  if (!rows.length) { out(`Packs you can choose: ${all.map((p) => p.id).sort().join(', ')}`); return EXIT.notMeasured; }
  for (const r of rows) {
    out(`${String(r.value).padEnd(8)} ${r.fact}${r.value !== 'unknown' && !r.decidedBy ? '  (nobody is named as having decided it)' : ''}`);
    if (r.assumedNo) out('         the profile says false, without a person, a day and a reason: it does not count');
    if (r.value === 'unknown') out(`         ${r.question}\n         Who can answer: ${r.whoAnswers}. What follows: ${r.changes}`);
    for (const e of r.evidence) out(`         seen: ${e.file} (${e.why})`);
  }
  const open = rows.filter((r) => r.value === 'unknown').length;
  out(`${open} of ${rows.length} facts are unknown.${open ? ' A person answers: `emberdoor industry profile --apply` makes the form and later reads it.' : ''}`);
  return open ? EXIT.found : EXIT.clean;
}

function applyAnswers({ kit, root, profile, rows }, out, errOut) {
  const file = formOf(kit, root);
  const shown = path.relative(root, file);
  const { value: form, problem } = kit.readJson(root, file);
  if (problem) { errOut(`could-not-measure: ${shown} ${problem}`); return EXIT.notMeasured; }
  const unknown = rows.filter((r) => r.value === 'unknown');
  if (form === null) {
    if (!unknown.length) { out('Every fact of the chosen packs has a value.'); return EXIT.clean; }
    kit.writeFile(root, file, `${JSON.stringify({ statement: STATEMENT, answers: unknown.map((r) => ({ fact: r.fact, question: r.question, askedOf: r.whoAnswers, answer: null, decidedBy: '', decidedOn: '', reason: '' })) }, null, 2)}\n`, { exclusive: true });
    out(`${shown}: ${unknown.length} questions. A person writes true or false, their name, the day and, for a false, the reason; then run this again. The profile was not changed.`);
    return EXIT.found;
  }
  const today = kit.localToday();
  const known = new Set(rows.map((r) => r.fact));
  const answers = Array.isArray(form.answers) ? form.answers : [];
  const judged = answers.map((a) => ({ a, why: !known.has(a?.fact) ? 'not a fact of the chosen packs' : typeof a.answer !== 'boolean' ? 'no answer: true or false' : kit.personProblem(a.decidedBy) ?? kit.dayProblem(a.decidedOn, today) ?? (a.answer === false && kit.reasonProblem(a.reason) ? 'a false needs its reason, in a few words' : null) }));
  const ready = judged.filter((j) => !j.why).map((j) => j.a).filter((a) => profile.facts[a.fact] !== a.answer || !profile.provenance[a.fact] || (a.answer === false && !kit.decidedNo(profile, a.fact)));
  for (const { a, why } of judged.filter((j) => j.why)) out(`missing  ${a?.fact ?? 'a row with no fact'}: ${why}`);
  const missing = judged.length - judged.filter((j) => !j.why).length;
  if (!ready.length) { out(`The profile was not changed: ${missing ? 'no complete answer is new' : 'it holds these answers already'}.`); return missing || !answers.length ? EXIT.found : EXIT.clean; }
  const before = kit.readJson(root, profile.file).value ?? {};
  const values = Object.fromEntries(ready.map((a) => [a.fact, a.answer]));
  const nested = before.facts && typeof before.facts === 'object' && !Array.isArray(before.facts);
  const next = { ...before, ...(nested ? { facts: { ...before.facts, ...values } } : values), provenance: { ...profile.provenance, ...Object.fromEntries(ready.map((a) => [a.fact, { decidedBy: a.decidedBy, decidedOn: a.decidedOn, ...(a.reason ? { reason: a.reason } : {}) }])) } };
  kit.writeFile(root, profile.file, `${JSON.stringify(next, null, 2)}\n`);
  for (const a of ready) out(`${path.relative(root, profile.file)}: ${a.fact} = ${a.answer} (${a.decidedBy}, ${a.decidedOn})`);
  return missing ? EXIT.found : EXIT.clean;
}
