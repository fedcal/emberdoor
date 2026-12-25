/**
 * The stack table of start/limits.md: which stacks have a pack, and which have none (ROADMAP M104).
 * Built from the packs on disk and from the list of stacks the kernel recognises, so a pack that ships
 * leaves the "no pack" rows by itself. Node standard library only.
 */
export const START = '<!-- gen:stacks:start -->';
export const END = '<!-- gen:stacks:end -->';

const TEXT = {
  en: {
    intro: 'Generated from the `packs/` directories, `data/known-stacks.json` and `data/stacks.json`. "No pack" means that the stack is recognised and named, and that no check of its own runs: agents that know the stack may still exist. "Not recognised" means that `init` does not name it either.',
    head: ['Stack', 'Pack', 'Plugin', 'Planned in'], none: 'no pack', unseen: 'no pack, not recognised',notPlanned: 'not planned', shipped: 'shipped',
    count: (n, all) => `${n} of ${all} known stacks ${n === 1 ? 'has' : 'have'} a pack. A stack that is not in this table is not recognised at all.`,
  },
  it: {
    intro: 'Generata dalle cartelle `packs/`, da `data/known-stacks.json` e da `data/stacks.json`. "Nessun pacchetto" significa che lo stack è riconosciuto e nominato, e che nessun controllo suo viene eseguito: possono comunque esistere agenti che lo conoscono. "Non riconosciuto" significa che nemmeno `init` lo nomina.',
    head: ['Stack', 'Pacchetto', 'Plugin', 'Previsto in'], none: 'nessun pacchetto', unseen: 'nessun pacchetto, non riconosciuto',notPlanned: 'non previsto', shipped: 'distribuito',
    count: (n, all) => `${n} dei ${all} stack conosciuti ${n === 1 ? 'ha' : 'hanno'} un pacchetto. Uno stack che non è in questa tabella non viene riconosciuto affatto.`,
  },
};

const row = (cells) => `| ${cells.join(' | ')} |`;

/** `stacks` is the known list; `packs` is [{ plugin, id, name }] for every stack pack on disk. */
export function stacksRegion(loc, stacks, packs) {
  const t = TEXT[loc];
  const packOf = (s) => packs.find((p) => p.plugin === s.pack?.plugin && p.id === s.pack.id);
  const unlisted = packs.filter((p) => !stacks.some((s) => packOf(s) === p));
  const rows = [
    ...stacks.map((s) => ({ name: s.name, pack: packOf(s), planned: s.planned, unseen: s.detect === null })),
    ...unlisted.map((p) => ({ name: p.name, pack: p, planned: null })),
  ];
  const line = ({ name, pack, planned, unseen }) => (pack
    ? row([name, `\`${pack.id}\``, `\`${pack.plugin}\``, t.shipped])
    : row([name, unseen ? t.unseen : t.none,'', planned ? `${planned}` : t.notPlanned]));
  const ordered = [...rows.filter((r) => r.pack), ...rows.filter((r) => !r.pack).sort((a, b) => (a.name < b.name ? -1 : 1))];
  return [t.intro, '', t.count(rows.filter((r) => r.pack).length, rows.length), '', row(t.head), '|---|---|---|---|', ...ordered.map(line)].join('\n');
}

export function fillStacks(doc, region) {
  const from = doc.indexOf(START);
  const to = doc.indexOf(END);
  if (from < 0 || to < from) throw new Error(`the page lacks the ${START} and ${END} markers`);
  return `${doc.slice(0, from + START.length)}\n\n${region}\n\n${doc.slice(to)}`;
}
