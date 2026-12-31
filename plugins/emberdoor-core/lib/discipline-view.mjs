/** The discipline matrix of `emberdoor doctor` (ROADMAP M93): discipline, level, the key that sets it, the layer it came from. */
import { configLayers } from './emberdoor.mjs';

const ROWS = [
  ['design', 'disciplines.design', 'before a source change with no approved design'],
  ['tests first', 'tdd.level', 'at the end of a turn, in the receipt'],
  ['debug', 'disciplines.debug', 'before one more fix after several failed ones'],
  ['completion', 'verifyOnStop', 'at the end of a turn'],
];
/** Checked by a script that a skill runs, so there is no level to set. */
const BY_SCRIPT = [['plan', 'emberdoor plan lint'], ['review', 'review-status.mjs'], ['finish', 'the finish-branch skill']];

export function disciplineMatrix(root) {
  const keys = new Map(configLayers(root, { asNewSession: true }).keys.map((k) => [k.key, k]));
  const off = keys.get('enforcement')?.value === 'off';
  return ROWS.map(([discipline, key, when]) => {
    const row = keys.get(key);
    const raw = row?.value;
    const level = key === 'verifyOnStop' ? (raw === false ? 'off' : 'gate') : raw ?? 'warn';
    // `enforcement: off` silences the hooks whatever the key says; the layer shown is then the one that did it.
    return off ? { discipline, level: 'off', key: 'enforcement', layer: keys.get('enforcement').origin, when } : { discipline, level, key, layer: row?.origin ?? 'default', when };
  });
}

export function doctorDisciplineCheck(root) {
  const cells = [['discipline', 'level', 'key', 'layer', 'when'], ...disciplineMatrix(root).map((r) => [r.discipline, r.level, r.key, r.layer, r.when]),
    ...BY_SCRIPT.map(([d, by]) => [d, 'no level', '-', '-', `only when ${by} is run`])];
  const widths = cells[0].map((_, i) => Math.max(...cells.map((c) => c[i].length)));
  return { status: 'note', label: 'disciplines', detail: cells.map((c) => c.map((x, i) => (i === c.length - 1 ? x : x.padEnd(widths[i]))).join('  ')).join('\n') };
}
