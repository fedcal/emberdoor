// Parser for ROADMAP.md, used by scripts/github-roadmap-sync.mjs.
//
// Everything here is a pure function of the roadmap text: no file, network or `gh` access.
// The parser is driven by the roadmap's own structure, not by a list of ids, so a revision that adds
// milestones (M92 and later) or rows to the §5.12 table needs no code change:
//   - every `#### Mnn · title` heading is a milestone;
//   - every `- [ ] **En. title.**` checkbox under a "Track E" heading is an evidence item;
//   - every table row whose first cell is `Vn` is a pre-registered validation test;
//   - the table under the "Target GitHub milestones" heading says which GitHub milestone holds what.
// Node standard library only.

export class RoadmapError extends Error {}

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(```|~~~)/;
const LABEL_NAME = /^[A-Za-z0-9][A-Za-z0-9:._-]*$/;
const ID = /^[MEV]\d+$/;

/* ------------------------------------------------------------------ headings */

/** Heading text as GitHub renders it: links to their text, emphasis and code marks dropped. */
export function plainHeading(text) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*~]/g, '')
    .trim();
}

/** GitHub's heading-anchor rule: lower-case, drop everything but letters, digits, marks, `_`, `-` and spaces, spaces to `-`. */
export function slugify(text) {
  return plainHeading(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

/** Every heading outside code fences, with its GitHub anchor (repeats get `-1`, `-2`, ... as GitHub does). */
export function parseHeadings(lines) {
  const seen = new Map();
  const headings = [];
  let fenced = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) { fenced = !fenced; return; }
    if (fenced) return;
    const m = HEADING.exec(line);
    if (!m) return;
    const base = slugify(m[2]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    headings.push({ line: index, level: m[1].length, text: m[2], anchor: n === 0 ? base : `${base}-${n}` });
  });
  return headings;
}

/** Index of the line where the section opened by `headings[i]` ends (next heading of the same or a higher level). */
function sectionEnd(headings, i, lineCount) {
  const next = headings.slice(i + 1).find((h) => h.level <= headings[i].level);
  return next ? next.line : lineCount;
}

/** End of the text a heading owns directly: the very next heading of any level. */
function ownEnd(headings, i, lineCount) {
  return headings[i + 1] ? headings[i + 1].line : lineCount;
}

/* ------------------------------------------------------------------ boxes and fields */

const BOX = /^- \[( |x|X)\] (.*)$/;

/**
 * Checkboxes at column 0 of `lines`, each with its continuation lines (indented, or blank lines that
 * precede an indented line) kept verbatim. Only column-0 boxes count: nested lists are part of their parent.
 */
export function parseBoxes(lines) {
  const boxes = [];
  let current = null;
  const close = () => {
    if (!current) return;
    while (current.lines.length > 1 && current.lines[current.lines.length - 1].trim() === '') current.lines.pop();
    boxes.push({ checked: current.checked, text: current.lines.join('\n') });
    current = null;
  };
  lines.forEach((line, i) => {
    const m = BOX.exec(line);
    if (m) {
      close();
      current = { checked: m[1] !== ' ', lines: [`- [${m[1] === ' ' ? ' ' : 'x'}] ${m[2]}`] };
      return;
    }
    if (!current) return;
    if (/^\s+\S/.test(line)) { current.lines.push(line); return; }
    if (line.trim() === '') {
      const nextLine = lines.slice(i + 1).find((l) => l.trim() !== '');
      if (nextLine !== undefined && /^\s+\S/.test(nextLine)) current.lines.push(line);
      else close();
      return;
    }
    close();
  });
  close();
  return boxes;
}

/** Text of a bold-led field (`**Outcome.** ...`) up to the next blank line, joined on one line. */
export function fieldParagraph(lines, label) {
  const start = lines.findIndex((l) => new RegExp(`^\\*\\*${label}[.:]?\\*\\*`).test(l));
  if (start < 0) return null;
  const out = [];
  for (let i = start; i < lines.length && lines[i].trim() !== ''; i += 1) out.push(lines[i].trim());
  return out.join(' ').replace(new RegExp(`^\\*\\*${label}[.:]?\\*\\*\\s*`), '').trim();
}

/** The lines of the "Exit criteria" block: from its label to the next bold-led field or heading. */
function exitLines(lines) {
  const start = lines.findIndex((l) => /^\*\*Exit criteria\b[^*]*\*\*/.test(l));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const stop = rest.findIndex((l) => /^\*\*[^*]+\*\*/.test(l) || HEADING.test(l));
  return stop < 0 ? rest : rest.slice(0, stop);
}

/* ------------------------------------------------------------------ the roadmap's own items */

function enclosing(headings, index, level) {
  for (let i = index - 1; i >= 0; i -= 1) if (headings[i].level === level) return headings[i];
  return null;
}

function phaseOrTrack(h) {
  if (!h) return null;
  const phase = /^\d+(?:\.\d+)* Phase (\d+): (.+?)(?: \(.*)?$/.exec(plainHeading(h.text));
  if (phase) return { key: `phase:${phase[1]}`, name: `Phase ${phase[1]}: ${phase[2]}` };
  const track = /^\d+(?:\.\d+)* Track ([A-Z]): (.+?)(?: \(.*)?$/.exec(plainHeading(h.text));
  if (track) return { key: `track:${track[1].toLowerCase()}`, name: `Track ${track[1]}: ${track[2]}` };
  const rev = /^\d+(?:\.\d+)* Revision (\w+) milestones?: (.+?)(?: \(.*)?$/.exec(plainHeading(h.text));
  if (rev) return { key: `rev:${rev[1].toLowerCase()}`, name: `Revision ${rev[1]}: ${rev[2]}`.slice(0, 100) };
  return null;
}

const PROPOSED = /\bis proposed\b|proposed,? not decided|proposal, not a decision/i;

function parseMilestones(lines, headings) {
  return headings.flatMap((h, i) => {
    const m = /^([M]\d+) · (.+?)(?: · target\b[:\s]*(.*))?$/.exec(h.text);
    if (h.level !== 4 || !m) return [];
    const section = lines.slice(h.line + 1, sectionEnd(headings, i, lines.length));
    const where = phaseOrTrack(enclosing(headings, i, 3));
    return [{
      kind: 'milestone',
      id: m[1],
      name: m[2],
      target: (m[3] ?? '').trim() || null,
      outcome: fieldParagraph(section, 'Outcome'),
      dependsOn: fieldParagraph(section, 'Depends on'),
      boxes: parseBoxes(exitLines(section)),
      anchor: h.anchor,
      group: where,
      proposed: PROPOSED.test(h.text) || PROPOSED.test(section.join('\n')),
      line: h.line + 1,
    }];
  });
}

function firstSentence(text) {
  const cut = text.search(/(?<=[.!?])\s/);
  const sentence = cut < 0 ? text : text.slice(0, cut);
  return sentence.length > 400 ? `${sentence.slice(0, 397)}...` : sentence;
}

function parseEvidence(lines, headings) {
  return headings.flatMap((h, i) => {
    const track = /^\d+(?:\.\d+)* Track E\b/.exec(plainHeading(h.text));
    if (!track) return [];
    const section = lines.slice(h.line + 1, ownEnd(headings, i, lines.length));
    return parseBoxes(section).flatMap((box) => {
      const m = /^- \[[ x]\] \*\*([E]\d+)\.\s+([^*]+?)\.?\*\*\s*([\s\S]*)$/.exec(box.text);
      if (!m) return [];
      const body = m[3].replace(/\n\s+/g, ' ').trim();
      return [{
        kind: 'evidence',
        id: m[1],
        name: m[2].trim(),
        target: null,
        outcome: body ? firstSentence(body) : m[2].trim(),
        dependsOn: null,
        boxes: [box],
        anchor: h.anchor,
        group: phaseOrTrack(h),
        proposed: false,
        line: h.line + 1,
      }];
    });
  });
}

function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function parseTests(lines, headings) {
  const tests = [];
  headings.forEach((h, i) => {
    const section = lines.slice(h.line + 1, ownEnd(headings, i, lines.length));
    const headerAt = section.findIndex((l) => /^\|\s*#\s*\|\s*Test\b/.test(l));
    if (headerAt < 0) return;
    const header = splitRow(section[headerAt]);
    section.slice(headerAt + 2).filter((l) => l.startsWith('|')).forEach((row) => {
      const cells = splitRow(row);
      if (!/^V\d+$/.test(cells[0] ?? '')) return;
      tests.push({
        kind: 'test',
        id: cells[0],
        name: plainHeading(cells[1] ?? '').replace(/\s*\(.*\)$/, ''),
        target: null,
        outcome: null,
        dependsOn: null,
        boxes: [],
        fields: header.slice(1).map((label, k) => ({ label, value: cells[k + 1] ?? '' })),
        anchor: h.anchor,
        group: phaseOrTrack(enclosing(headings, i, 3)),
        proposed: false,
        line: h.line + 1,
      });
    });
  });
  return tests;
}

/* ------------------------------------------------------------------ §5.12 table */

/** Expand `M01–M17, M67 and M68–M70` into ids, keeping the zero padding of the first token of a range. */
export function expandIds(text) {
  const ids = [];
  for (const m of text.matchAll(/\b([MEV])(\d+)(?:\s*[–-]\s*(?:[MEV])?(\d+))?/g)) {
    const width = m[2].length;
    const from = Number(m[2]);
    const to = m[3] === undefined ? from : Number(m[3]);
    for (let n = from; n <= to; n += 1) ids.push(`${m[1]}${String(n).padStart(width, '0')}`);
  }
  return [...new Set(ids)];
}

function parseTargetTable(lines, headings) {
  const at = headings.findIndex((h) => /Target GitHub milestones/i.test(h.text));
  if (at < 0) throw new RoadmapError('no "Target GitHub milestones" heading (§5.12) found');
  const h = headings[at];
  const section = lines.slice(h.line + 1, sectionEnd(headings, at, lines.length));
  const headerAt = section.findIndex((l) => /^\|\s*GitHub milestone title\b/i.test(l));
  if (headerAt < 0) throw new RoadmapError('the §5.12 table has no "GitHub milestone title" header row');
  const firstRow = h.line + 1 + headerAt + 2;
  const rows = section.slice(headerAt + 2).map((row, k) => ({ row, line: firstRow + k + 1 })).filter((x) => x.row.startsWith('|')).map(({ row, line }) => {
    const [titleCell, actionCell = '', issuesCell = ''] = splitRow(row);
    const title = /`([^`]+)`/.exec(titleCell)?.[1];
    const old = /retitle the existing\s+["“]([^"”]+)["”]/.exec(actionCell.replace(/`/g, ''))?.[1] ?? null;
    const issues = issuesCell.replace(/`/g, '');
    const closes = /^close\b/i.test(actionCell.trim());
    return {
      line,
      title,
      action: actionCell.replace(/`/g, '').trim(),
      oldTitle: old,
      close: closes,
      // A clause such as "no issue for M107 ..." or "... added to those milestones' existing issues" names ids that must NOT get an issue here.
      ids: expandIds(issues.split(';').filter((c) => !/\bno issue\b|existing issues|not opened/i.test(c)).join(';')),
      closeIssues: closes ? [...issues.matchAll(/#(\d+)/g)].map((x) => Number(x[1])) : [],
      existingIssues: [
        ...[...issues.matchAll(/#(\d+) becomes ([MEV]\d+)/g)].map((x) => ({ number: Number(x[1]), id: x[2] })),
        ...[...issues.matchAll(/#(\d+) \(it is ([MEV]\d+)\)/g)].map((x) => ({ number: Number(x[1]), id: x[2] })),
      ],
      labelled: [...issues.matchAll(/((?:\b[MEV]\d+(?:\s*[–-]\s*[MEV]?\d+)?(?:,\s*|\s+and\s+|\s+))+)labell?ed\s+([^\s,;.()]+)/g)]
        .flatMap((x) => expandIds(x[1]).map((id) => ({ id, label: x[2] }))),
      note: issuesCell.replace(/`/g, ''),
    };
  }).filter((r) => r.title);
  if (rows.length === 0) throw new RoadmapError('the §5.12 table has no rows');
  // A label name becomes an argument of `gh label create`: one that starts with `-` would be read as a flag.
  rows.forEach((r) => r.labelled.forEach((l) => {
    if (!LABEL_NAME.test(l.label)) throw new RoadmapError(`line ${r.line}: label "${l.label}" for ${l.id} does not match ${LABEL_NAME}`);
  }));
  return rows;
}

/* ------------------------------------------------------------------ whole document */

/** Parse the roadmap text. Throws RoadmapError when it cannot be understood at all. */
export function parseRoadmap(text) {
  if (typeof text !== 'string' || text.trim() === '') throw new RoadmapError('the roadmap is empty');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const headings = parseHeadings(lines);
  const table = parseTargetTable(lines, headings);
  const milestones = parseMilestones(lines, headings);
  const evidence = parseEvidence(lines, headings);
  const tests = parseTests(lines, headings);
  const items = [...milestones, ...evidence, ...tests];
  if (milestones.length === 0) throw new RoadmapError('no "#### Mnn · title" milestone headings found');
  const duplicates = items.map((x) => x.id).filter((id, i, all) => all.indexOf(id) !== i);
  if (duplicates.length) throw new RoadmapError(`duplicate roadmap ids: ${[...new Set(duplicates)].join(', ')}`);
  const groups = new Map();
  items.forEach((x) => { if (x.group) groups.set(x.group.key, x.group.name); });
  headings.forEach((h) => {
    const g = phaseOrTrack(h);
    if (g) groups.set(g.key, g.name);
  });
  // A revision may have several sections, each with a title of its own: the §5.12 table names the whole of it.
  table.forEach((row) => {
    const key = `rev:${/^Revision (\w+)\b/.exec(row.title)?.[1].toLowerCase()}`;
    if (groups.has(key)) groups.set(key, row.title.slice(0, 100));
  });
  const recognised = new Set(milestones.map((m) => m.line));
  const unmappedHeadings = headings
    .filter((h) => h.level === 4 && !recognised.has(h.line + 1) && !/^\d+\.\d+\.\d+/.test(plainHeading(h.text)))
    .filter((h) => /^(Phase \d+ gate|Track [A-Z] gate)/.test(plainHeading(h.text)))
    .map((h) => `${plainHeading(h.text)} (line ${h.line + 1})`);
  return { headings, table, items, groups: [...groups].map(([key, name]) => ({ key, name })), unmappedHeadings };
}

export function isRoadmapId(s) { return ID.test(s); }
