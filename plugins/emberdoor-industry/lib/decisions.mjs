/** The questions only a person answers (REQ-CONS-IND-010, -025): list them, and make the empty form. */
import fs from 'node:fs';
import path from 'node:path';

import { EXIT, the } from './project.mjs';

export function listDecisions(project, { json = false } = {}, out) {
  const rows = project.decisions.map((d) => ({ pack: d.pack, id: d.id, question: d.question, ownerRole: d.ownerRole, state: d.state, answer: d.state === 'recorded' ? d.record.answer : null, decidedBy: d.state === 'recorded' ? d.record.decidedBy : null, decidedOn: d.state === 'recorded' ? d.record.decidedOn : null, problem: d.problem, blocks: d.blocks }));
  if (json) out(JSON.stringify({ decisions: rows, disagree: project.disagree }, null, 2));
  else for (const r of rows) out(`${r.state.padEnd(15)} ${r.pack} ${r.id}  ${r.question}\n${' '.repeat(16)}${r.state === 'recorded' ? `"${r.answer}", ${r.decidedBy}, ${r.decidedOn}` : r.state === 'not-applicable' ? 'the facts of this project rule it out' : r.state === 'per-hazard' ? `for ${the(r.ownerRole)}, with --about <hazard id>; \`emberdoor industry hazards\` checks them` : `for ${the(r.ownerRole)}; ${r.problem}${r.blocks === 'nothing' ? '' : `; holds ${r.blocks === 'release' ? 'a release' : 'hardware commands'}`}`}`);
  for (const d of project.disagree) out(`disagree        ${d.fact}: the profile says ${d.profile}, the decision ${d.decision} says the opposite`);
  if (rows.some((r) => r.state === 'unreadable')) return EXIT.notMeasured;
  return rows.some((r) => r.state === 'open') || project.disagree.length ? EXIT.found : EXIT.clean;
}

export function newDecision(project, [pack, id], about, out, errOut) {
  const d = project.decisions.find((x) => x.pack === pack && x.id === id);
  if (!d) { errOut(`not a decision of the chosen packs: ${pack ?? ''} ${id ?? ''}. Known: ${project.decisions.map((x) => `${x.pack} ${x.id}`).join(', ') || 'none'}`); return EXIT.notMeasured; }
  const { kit, root } = project;
  const file = path.join(kit.stateBase(root), ...kit.DECISIONS_DIR, kit.decisionName(pack, id, about));
  const shown = path.relative(root, file);
  if (fs.existsSync(file)) { errOut(`${shown} is there already and was left as it is`); return EXIT.found; }
  const form = { pack, decision: id, ...(about ? { about } : {}), question: d.question, forThe: d.ownerRole, ...(d.answers ? { answers: d.answers } : {}), answer: '', decidedBy: '', decidedOn: '', basis: [], statement: project.lines };
  kit.writeFile(root, file, `${JSON.stringify(form, null, 2)}\n`, { exclusive: true });
  out(`${shown}: an empty form. For ${the(d.ownerRole)}, who writes the answer, their own name, the day and, under "basis", what they looked at. Until then the question is open.`);
  return EXIT.clean;
}
