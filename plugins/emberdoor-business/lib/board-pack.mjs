/**
 * The form of a board pack, and a reader of it: six parts, entries under each, and labelled lines under each entry.
 * The form is this plugin's own, in English or Italian. Nothing here judges; scripts/board-pack-lint.mjs does.
 */
const label = (name, it, more = {}) => ({ name, said: [name, it].map((s) => s.toLowerCase()), ...more });
const REVIEW = label('Review on', 'Verifica il', { day: 'after' });
const OWNER = label('Owner', 'Responsabile');
const SOURCE = label('Source', 'Fonte');
const ON = label('On', 'Misurata il', { day: 'before' });

/**
 * `states`: whose figures must come from a source: `title`, or a label. What the board is asked to decide and what is
 * expected are wishes, and a dissent stays in the words of the person, so they are not in it. `sourced`: the part
 * whose entries carry a source, so the others may repeat their figures. `counts`: where a number must stand.
 */
export const PARTS = [
  { name: 'Since the last meeting', title: /^since the last meeting|^(what (has )?changed|changes) since|^dall['\u2019]ultima riunione|^(che )?cosa è cambiato/iu, labels: [], states: ['title'] },
  { name: 'Decisions asked', title: /^decisions? (asked|requested|needed)|^decision[ei] (richiest[ae]|da prendere)/iu, states: ['Why'],
    labels: [label('Options', 'Opzioni'), label('Why', 'Perché'), label('Expected result', 'Risultato atteso'), REVIEW, label('Proposed by', 'Proposta da')] },
  { name: 'Figures', title: /^(the |key )?figures(?!\p{L})|^(le )?cifre(?!\p{L})/iu, labels: [SOURCE, ON], states: [], sourced: true, counts: ['title'], never: true },
  { name: 'Objectives', title: /^(the )?objectives(?!\p{L})|^(gli )?obiettivi(?!\p{L})/iu, states: [], sourced: true, counts: ['From', 'Target', 'Now'],
    labels: [label('From', 'Da'), label('Target', 'Traguardo'), label('Now', 'Ora'), label('Due', 'Entro il', { day: 'any' }), OWNER, SOURCE, ON] },
  { name: 'Risks', title: /^(the |main |top )?risks(?!\p{L})|^(i )?(principali )?rischi(?!\p{L})/iu, labels: [label('Response', 'Risposta'), OWNER, REVIEW], states: ['title', 'Response'] },
  { name: 'Dissent', title: /^dissent(?!\p{L})|^(il )?dissens[oi](?!\p{L})/iu, labels: [label('Reason', 'Motivo')], states: [] },
];
export const HEAD = [label('Meeting', 'Riunione', { day: 'any' }), label('Last meeting', 'Riunione precedente', { day: 'before' })];

/** Comments and code blocks become empty lines, so that the number of every other line stays right. */
const blank = (s) => s.replace(/[^\n]/g, '');
const lines = (text) => text.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?(?:-->|$)/g, blank).replace(/^ {0,3}(```|~~~)[\s\S]*?(?:^ {0,3}\1.*$|$(?![\s\S]))/gm, blank).split('\n');

/** "**Source:** the export" as { name, text }, when the part knows the label. */
function labelled(text, labels) {
  const m = /^[*_]*([\p{L}'\u2019 ]+?)[*_]*\s*:[*_]*\s*(.*)$/u.exec(text);
  const known = m && labels.find((l) => l.said.includes(m[1].trim().toLowerCase()));
  return known ? { name: known.name, text: m[2] } : null;
}

/** One entry of a list: its pieces in order, each with its line, and the label it stands under (`title` for none). */
const entry = (line, text, indent) => ({ line, indent, pieces: [{ name: 'title', line, text }] });
export const pieces = (e, name) => e.pieces.filter((p) => p.name === name);

/** [{ part, title, line, entries, prose }]. `part` is null for a section the form does not know. */
export function readPack(text) {
  const sections = [];
  let now = null;
  let gap = false;
  lines(text).forEach((raw, i) => {
    const line = i + 1;
    const heading = /^ {0,3}(#{1,6})\s+(?:\d+[.)]\s*)?(.+?)\s*#*$/.exec(raw);
    if (heading) {
      const part = PARTS.find((p) => p.title.test(heading[2])) ?? null;
      const level = heading[1].length;
      if (!part && now?.part && level > now.level) { now.prose.push({ line, text: heading[2] }); now.entry = null; return; }
      now = { part, level, title: heading[2], line, entries: [], prose: [], entry: null };
      sections.push(now);
      return;
    }
    if (!raw.trim()) { gap = true; return; }
    if (!now) return;
    const flat = raw.replaceAll('\t', '    ');
    const indent = flat.search(/\S/);
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(flat);
    const said = (bullet ? bullet[1] : flat).trim();
    const own = labelled(said, now.part?.labels ?? []);
    const inside = now.entry && (own || indent > now.entry.indent || (!bullet && !gap));
    gap = false;
    if (inside && !said.startsWith('|')) now.entry.pieces.push(own ? { ...own, line } : { name: now.entry.pieces.at(-1).name, line, text: said, item: Boolean(bullet) });
    else if (bullet) { now.entry = entry(line, said, indent); now.entries.push(now.entry); } else { now.entry = null; now.prose.push({ line, text: said }); }
  });
  return sections;
}

/** The labelled lines above the first part: the day of this meeting and of the one before. */
export function readHead(sections) {
  const first = sections.findIndex((s) => s.part);
  return sections.slice(0, first < 0 ? undefined : first).flatMap((s) => [...s.prose, ...s.entries.flatMap((e) => e.pieces)])
    .flatMap((p) => { const l = labelled(p.text, HEAD); return l ? [{ ...l, line: p.line }] : []; });
}
