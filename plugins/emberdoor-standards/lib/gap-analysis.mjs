/**
 * For each control of the adopted standards: what the flows and the shared records say of it. A control that nothing
 * records is a question, and a standard without a pack is named with "no checks", so that nobody takes silence for a yes.
 * Node standard library only.
 */
import { adoptedIn, strangeAdoptions } from './adopted.mjs';
import { flowState, FLOWS } from './flows.mjs';
import { joined, state } from './flow-state.mjs';
import { ELEMENTS } from './ims-elements.mjs';
import { soaState } from './soa.mjs';
import { CATALOGUE, readJson } from './standards-catalogue.mjs';

const elementsOf = (control) => (control.checks ?? []).filter((c) => c.target === 'scripts/ims-check.mjs').map((c) => c.args[1]);

/** The controls of a standard: those of its pack, and those of emberdoor-legal that the pack points at for the same one. */
function controlsOfPack(project, pack) {
  const own = [...project.controls.values()].filter((c) => c.pack === pack);
  const linked = own.flatMap((c) => c.mapsTo ?? []).map((l) => project.controls.get(l.controlId)).filter((c) => c?.controlId.startsWith(pack.replace(/^std-/, 'gbl-')));
  return [...new Set([...own, ...linked])];
}

function oneControl(project, control, flows, elements) {
  if (project.excluded.has(control.controlId)) return state('excluded', { why: `left out: ${project.excluded.get(control.controlId)}` });
  const from = [
    ...flows.flatMap((f) => f.controls.filter((c) => c.controlId === control.controlId).map((c) => ({ ...f, state: c.state, via: f.id }))),
    ...elementsOf(control).map((id) => ({ ...elements(id), via: id })),
    ...((control.checks ?? []).some((c) => c.target === 'scripts/soa-build.mjs') ? [{ ...soaState(project).state, via: 'soa' }] : []),
  ];
  if (from.length) return { ...joined(from), via: [...new Set(from.map((f) => f.via))] };
  return state('undetermined', { ask: `No flow records it. What shows it? ${(control.evidenceHints ?? []).slice(0, 2).join('; ')}` });
}

/** { rows, bare, why }: rows per control, and the adopted standards that have no pack. */
export function gapAnalysis(project) {
  const table = readJson(FLOWS);
  const catalogue = readJson(CATALOGUE);
  if (table.why || catalogue.why) return { why: table.why ?? catalogue.why };
  const strange = strangeAdoptions(catalogue.value.rows, project.facts);
  if (strange.length) return { why: `the project profile adopts ${strange.join(', ')}, which the catalogue does not know. The facts are listed by standards-list.mjs --json, field "adopts"` };
  const adopted = adoptedIn(catalogue.value.rows, project.facts);
  const flows = table.value.rows.map((r) => flowState(project, r));
  const done = new Map();
  const elements = (id) => { if (!done.has(id)) done.set(id, ELEMENTS[id].run(project)); return done.get(id); };
  const rows = adopted.filter((r) => r.pack.startsWith('shipped:')).flatMap((r) => controlsOfPack(project, r.pack.slice(8))
    .map((c) => ({ standard: r.number, edition: r.edition.value, certifiable: r.certifiable.value, id: c.controlId, title: c.instrument, ...oneControl(project, c, flows, elements) })));
  return { rows, bare: adopted.filter((r) => !r.pack.startsWith('shipped:')).map((r) => r.number), adopted: adopted.map((r) => ({ number: r.number, certifiable: r.certifiable.value })) };
}
