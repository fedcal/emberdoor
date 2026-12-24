// Reads ROADMAP.md and docs/adr/README.md for the site generators (gen-roadmap, gen-decisions, gen-status).
// Pure functions of text: no file access, so tests feed them a small synthetic roadmap.
// Reuses scripts/lib/roadmap-parse.mjs for milestones. Node standard library only.
import { parseRoadmap, parseHeadings, plainHeading } from '../../../scripts/lib/roadmap-parse.mjs';
import { cell } from './table-cell.mjs';

export const REPO_URL = 'https://github.com/fedcal/emberdoor';
export const ROADMAP_URL = `${REPO_URL}/blob/main/ROADMAP.md`;

/** The five values the start-now table may use (ROADMAP.md §5.14.1). */
export const ORDER_STATES = ['now', 'after-track-v-gate', 'later', 'open'];
/** The four fixed states, and one family: after-mNN-measurement. */
export const isOrderState = (s) => ORDER_STATES.includes(s) || /^after-m\d+-measurement$/.test(s);

const lineList = (text) => text.replace(/\r\n/g, '\n').split('\n');

/** Cells of a Markdown table row, with `\|` unescaped. */
export function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

const isSeparator = (l) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l ?? '') && (l ?? '').includes('-');

/** Every table in `lines[from, to)`: { header, rows[], line } where rows are cell arrays with their line number. */
export function tablesIn(lines, from = 0, to = lines.length) {
  const tables = [];
  let fenced = false;
  for (let i = from; i < to; i += 1) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fenced = !fenced; continue; }
    if (fenced || !lines[i].startsWith('|') || !isSeparator(lines[i + 1])) continue;
    const table = { header: splitRow(lines[i]), rows: [], line: i + 1 };
    let j = i + 2;
    while (j < to && lines[j].startsWith('|')) { table.rows.push({ cells: splitRow(lines[j]), line: j + 1 }); j += 1; }
    tables.push(table);
    i = j - 1;
  }
  return tables;
}

/** [start, end) line range of the section a heading owns (up to the next heading of the same or a higher level). */
function sectionRange(headings, i, lineCount) {
  const next = headings.slice(i + 1).find((h) => h.level <= headings[i].level);
  return [headings[i].line + 1, next ? next.line : lineCount];
}

/* ------------------------------------------------------------------ progress */

/**
 * Boxes per `### 5.n` section by the roadmap's own rule: every line that starts, after optional spaces, with
 * `- [x]` or `- [ ]`, counted under the `### 5.n` heading it follows, until a `## ` heading other than § 5.
 */
export function countSections(text) {
  const lines = lineList(text);
  const sections = [];
  let current = null;
  lines.forEach((line, index) => {
    const head = /^### (5\.\d+)\b(.*)$/.exec(line);
    if (head) {
      current = { number: head[1], title: plainHeading(`${head[1]}${head[2]}`), start: index, ticked: 0, total: 0 };
      sections.push(current);
      return;
    }
    if (/^## \d/.test(line) && !/^## 5/.test(line)) current = null;
    if (!current) return;
    if (/^ *- \[x\]/.test(line)) { current.ticked += 1; current.total += 1; }
    else if (/^ *- \[ \]/.test(line)) current.total += 1;
  });
  sections.forEach((s, k) => { s.end = sections[k + 1] ? sections[k + 1].start : lines.length; });
  return sections;
}

export const share = (ticked, total) => (total === 0 ? 0 : Math.round((100 * ticked) / total));

/** The hand-kept table under "Status by exit-criteria checkboxes": [{ label, ticked, total, share, line }]. */
export function progressTable(text) {
  const lines = lineList(text);
  const at = lines.findIndex((l) => /Status by exit-criteria checkboxes/.test(l));
  if (at < 0) return [];
  const table = tablesIn(lines, at, Math.min(lines.length, at + 60)).find((t) => /Boxes ticked/i.test(t.header[1] ?? ''));
  if (!table) return [];
  return table.rows.map(({ cells, line }) => {
    const count = /(\d+)\s+of\s+(\d+)/.exec(cells[1] ?? '');
    const pct = /(\d+)\s*%/.exec(cells[2] ?? '');
    return { label: cells[0], ticked: count ? Number(count[1]) : NaN, total: count ? Number(count[2]) : NaN, share: pct ? Number(pct[1]) : NaN, line };
  });
}

function sectionForRow(label, sections) {
  const plain = plainHeading(label);
  if (/^All of §5/i.test(plain)) return 'ALL';
  const explicit = /§(5\.\d+)\b/.exec(plain);
  if (explicit) return explicit[1];
  const find = (re) => sections.find((s) => re.test(s.title))?.number ?? null;
  const phase = /^Phase (\d+)\b/.exec(plain);
  if (phase) return find(new RegExp(`^5\\.\\d+ Phase ${phase[1]}:`));
  const track = /^Track ([A-Z])\b/.exec(plain);
  if (track) return find(new RegExp(`^5\\.\\d+ Track ${track[1]}:`));
  if (/^1\.0\.0$/.test(plain)) return find(/^5\.\d+ 1\.0\.0:/);
  return null;
}

/** Problems found when the hand-kept progress table disagrees with the recount. Empty when they agree. */
export function checkProgress(text) {
  const sections = countSections(text);
  const rows = progressTable(text);
  const problems = [];
  if (sections.length === 0) return ['no "### 5.n" sections found to recount'];
  if (rows.length === 0) return ['the progress table under "Status by exit-criteria checkboxes" was not found'];
  const total = sections.reduce((a, s) => ({ ticked: a.ticked + s.ticked, total: a.total + s.total }), { ticked: 0, total: 0 });
  const covered = new Set();
  for (const row of rows) {
    const key = sectionForRow(row.label, sections);
    const name = plainHeading(row.label).slice(0, 60);
    if (!key) { problems.push(`progress table line ${row.line}: cannot tell which section "${name}" counts`); continue; }
    const want = key === 'ALL' ? total : sections.find((s) => s.number === key);
    if (!want) { problems.push(`progress table line ${row.line}: "${name}" names a section that does not exist`); continue; }
    if (key !== 'ALL') {
      if (covered.has(key)) problems.push(`progress table line ${row.line}: section ${key} appears in two rows`);
      covered.add(key);
    }
    if (row.ticked !== want.ticked || row.total !== want.total) {
      problems.push(`progress table line ${row.line}: "${name}" says ${row.ticked} of ${row.total}, the recount is ${want.ticked} of ${want.total}`);
    } else if (row.share !== share(want.ticked, want.total)) {
      problems.push(`progress table line ${row.line}: "${name}" says ${row.share}%, the recount is ${share(want.ticked, want.total)}%`);
    }
  }
  for (const s of sections) {
    if (s.total > 0 && !covered.has(s.number)) problems.push(`section ${s.number} holds ${s.total} boxes and has no row in the progress table`);
  }
  return problems;
}

/* ------------------------------------------------------------------ milestones, order, not-now, questions */

/** Compress ids into ranges: M01, M02, M03, M07 -> "M01–M03, M07". */
export function compressIds(ids) {
  const parsed = ids.map((id) => ({ id, p: /^([A-Z]+)(\d+)$/.exec(id) })).filter((x) => x.p)
    .map((x) => ({ prefix: x.p[1], n: Number(x.p[2]), width: x.p[2].length }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix) || a.n - b.n);
  const out = [];
  let run = null;
  const flush = () => {
    if (!run) return;
    const f = (n) => `${run.prefix}${String(n).padStart(run.width, '0')}`;
    out.push(run.from === run.to ? f(run.from) : run.to === run.from + 1 ? `${f(run.from)}, ${f(run.to)}` : `${f(run.from)}–${f(run.to)}`);
  };
  for (const p of parsed) {
    if (run && run.prefix === p.prefix && p.n === run.to + 1) run.to = p.n;
    else { flush(); run = { prefix: p.prefix, from: p.n, to: p.n, width: p.width }; }
  }
  flush();
  return out.join(', ');
}

/** The start-now table of §5.14.1: [{ id, state, decision, note }]. Read from the file; no id is typed here. */
export function startNowTable(text) {
  const lines = lineList(text);
  const headings = parseHeadings(lines);
  const at = headings.findIndex((h) => /^5\.14\.1\b/.test(plainHeading(h.text)));
  if (at < 0) return [];
  const [from, to] = sectionRange(headings, at, lines.length);
  const table = tablesIn(lines, from, to).find((t) => /^Id$/i.test(t.header[0]) && /^State$/i.test(t.header[1]));
  if (!table) return [];
  return table.rows.map(({ cells }) => ({ id: cells[0], state: cells[1], decision: cells[2] ?? '—', note: cells[3] ?? '' }));
}

/** Ids of the form Mnn that appear outside parentheses in a "Depends on" text. */
export function dependencyIds(text) {
  if (!text) return [];
  let depth = 0;
  let bare = '';
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) bare += ch;
  }
  const ids = [];
  for (const m of bare.matchAll(/\b([MEV])(\d+)(?:\s*[–-]\s*(?:[MEV])?(\d+))?/g)) {
    const width = m[2].length;
    const to = m[3] === undefined ? Number(m[2]) : Number(m[3]);
    for (let n = Number(m[2]); n <= to; n += 1) ids.push(`${m[1]}${String(n).padStart(width, '0')}`);
  }
  return [...new Set(ids)];
}

/** "Not now" rows of §9: [{ item, reason, revisit }]. */
export function notNowTable(text) {
  const lines = lineList(text);
  const headings = parseHeadings(lines);
  const at = headings.findIndex((h) => h.level === 2 && /^9\. Not now/.test(plainHeading(h.text)));
  if (at < 0) return [];
  const [from, to] = sectionRange(headings, at, lines.length);
  const table = tablesIn(lines, from, to)[0];
  return table ? table.rows.map(({ cells }) => ({ item: cells[0], reason: cells[1] ?? '', revisit: cells[2] ?? '' })) : [];
}

/** Revision dates from §11 headings "### Revision 2f, 2026-12-08: ...". */
export function revisions(text) {
  const lines = lineList(text);
  const headings = parseHeadings(lines);
  return headings.flatMap((h, i) => {
    const m = /^Revision (\S+?), (\d{4}-\d{2}-\d{2})\b/.exec(plainHeading(h.text));
    if (!m || h.level !== 3) return [];
    const [from, to] = sectionRange(headings, i, lines.length);
    return [{ name: m[1], date: m[2], body: lines.slice(from, to).join('\n') }];
  });
}

export const newestRevisionDate = (text) => revisions(text).map((r) => r.date).sort().pop() ?? null;

/** Open questions of §7.2: rows whose first cell is `Qn`, in tables that are not the "Closed by" tables. */
export function openQuestions(text) {
  const lines = lineList(text);
  const headings = parseHeadings(lines);
  const at = headings.findIndex((h) => /^7\.2\b/.test(plainHeading(h.text)));
  if (at < 0) return { ids: [], anchor: null };
  const [from, to] = sectionRange(headings, at, lines.length);
  const ids = tablesIn(lines, from, to)
    .filter((t) => /^#$/.test(t.header[0]) && /^Question/i.test(t.header[1] ?? '') && !t.header.some((c) => /Closed by/i.test(c)))
    .flatMap((t) => t.rows.map((r) => r.cells[0]).filter((c) => /^Q\d+$/.test(c)));
  return { ids: [...new Set(ids)], anchor: headings[at].anchor };
}

/* ------------------------------------------------------------------ the whole roadmap, as the pages need it */

export function status(item) {
  const total = item.boxes.length;
  const ticked = item.boxes.filter((b) => b.checked).length;
  const kind = total === 0 ? 'reserved' : ticked === total ? 'done' : ticked === 0 ? 'not-started' : 'in-progress';
  return { kind, ticked, total };
}

export function buildRoadmapModel(text) {
  const parsed = parseRoadmap(text);
  const sections = countSections(text);
  const milestones = parsed.items.filter((i) => i.kind === 'milestone');
  const order = new Map(startNowTable(text).map((r) => [r.id, r]));
  const headingAnchor = new Map(parseHeadings(lineList(text)).map((h) => [h.line + 1, h.anchor]));
  const withSection = milestones.map((m) => {
    const section = sections.find((s) => m.line - 1 >= s.start && m.line - 1 < s.end) ?? null;
    return {
      id: m.id,
      name: m.name,
      target: m.target ?? '',
      dependsOn: m.dependsOn,
      deps: dependencyIds(m.dependsOn),
      status: status(m),
      anchor: headingAnchor.get(m.line) ?? m.anchor,
      section: section?.number ?? null,
      order: order.get(m.id) ?? null,
      p0: /\bP0\b/.test(m.target ?? ''),
    };
  });
  const totals = sections.reduce((a, s) => ({ ticked: a.ticked + s.ticked, total: a.total + s.total }), { ticked: 0, total: 0 });
  return {
    sections,
    totals,
    milestones: withSection,
    startNow: [...order.values()],
    notNow: notNowTable(text),
    questions: openQuestions(text),
    revision: newestRevisionDate(text),
    progressProblems: checkProgress(text),
  };
}

/** Problems that make the generator refuse to write: a progress table out of date, or a start-now table that does not match the milestones. */
export function modelProblems(model) {
  const problems = [...model.progressProblems];
  const ids = new Set(model.milestones.map((m) => m.id));
  const rowIds = model.startNow.map((r) => r.id);
  if (rowIds.length === 0) problems.push('the start-now table of §5.14.1 was not found');
  const seen = new Set();
  for (const id of rowIds) {
    if (seen.has(id)) problems.push(`the start-now table lists ${id} twice`);
    seen.add(id);
    if (!ids.has(id)) problems.push(`the start-now table lists ${id}, which has no milestone heading`);
  }
  for (const m of model.milestones) if (!seen.has(m.id)) problems.push(`${m.id} is missing from the start-now table`);
  for (const r of model.startNow) if (!isOrderState(r.state)) problems.push(`the start-now table gives ${r.id} the state "${r.state}", which is not one of ${ORDER_STATES.join(', ')} or after-mNN-measurement`);
  if (model.notNow.length === 0) problems.push('the "Not now" table of §9 was not found');
  if (!model.revision) problems.push('no "### Revision N, YYYY-MM-DD" heading found in §11');
  return problems;
}

/* ------------------------------------------------------------------ decisions and ADRs */

/**
 * Decisions of §7.2: the first table whose header holds "Decision", with the supersession links read from
 * the "Superseded, not deleted" table and from "supersedes" / "superseded by" sentences in the rows.
 */
export function decisionLog(text) {
  const lines = lineList(text);
  const headings = parseHeadings(lines);
  const at = headings.findIndex((h) => /^7\.2\b/.test(plainHeading(h.text)));
  if (at < 0) return { decisions: [], anchor: null };
  const [from, to] = sectionRange(headings, at, lines.length);
  const tables = tablesIn(lines, from, to);
  const main = tables.find((t) => t.header[0] === '#' && /Decision/i.test(t.header[2] ?? ''));
  if (!main) return { decisions: [], anchor: headings[at].anchor };
  const log = revisions(text);
  const dateFromLog = (id) => log.filter((r) => new RegExp(`\\b${id}\\b`).test(r.body)).map((r) => r.date).sort()[0] ?? null;
  const decisions = main.rows.filter((r) => /^D\d+$/.test(r.cells[0])).map((r) => {
    const [id, was = '', decision = '', applied = ''] = r.cells;
    return {
      id,
      n: Number(id.slice(1)),
      date: /(\d{4}-\d{2}-\d{2})/.exec(was)?.[1] ?? dateFromLog(id),
      topic: was,
      decision,
      applied,
      supersededBy: [],
      supersedes: [],
      notes: [],
    };
  });
  const byId = new Map(decisions.map((d) => [d.id, d]));
  const edge = (older, newer, note) => {
    const a = byId.get(older);
    const b = byId.get(newer);
    if (!a || !b || a === b) return;
    if (!a.supersededBy.includes(newer)) a.supersededBy.push(newer);
    if (!b.supersedes.includes(older)) b.supersedes.push(older);
    if (note && !a.notes.includes(note)) a.notes.push(note);
  };
  // The "Superseded, not deleted" table: earlier decision | where | superseded by | what still holds.
  const table = tables.find((t) => /^Earlier decision/i.test(t.header[0]));
  for (const row of table?.rows ?? []) {
    const earlier = plainHeading(row.cells[0]);
    const olders = [...new Set(earlier.split(',')[0].match(/\bD\d+\b/g) ?? [])].filter((id) => byId.has(id));
    if (olders.length === 0) continue;
    const by = plainHeading(row.cells[2] ?? '');
    const still = plainHeading(row.cells[3] ?? '');
    const note = `${by}${still ? `. Still holds: ${still}` : ''}`;
    const ids = [...new Set(by.match(/\bD\d+\b/g) ?? [])];
    for (const older of olders) {
      byId.get(older).partialText = `${byId.get(older).partialText ?? ''} ${earlier} ${by}`;
      if (ids.length === 0) { byId.get(older).notes.push(note); byId.get(older).narrowedOnly = true; }
      ids.forEach((newer) => edge(older, newer, note));
    }
  }
  // Sentences inside the rows: "Supersedes the breadth clause of D24 and D26", "Superseded by D30 (revision 2f)", "amends D29".
  for (const d of decisions) {
    const own = plainHeading(`${d.decision} ${d.applied}`);
    for (const m of own.matchAll(/\bSupersedes\b([^.]*)/g)) for (const o of new Set(m[1].match(/\bD\d+\b/g) ?? [])) edge(o, d.id, '');
    for (const m of own.matchAll(/\b[Ss]uperseded by\b\s*(D\d+)/g)) edge(d.id, m[1], '');
    for (const o of new Set((plainHeading(d.topic).match(/\bamends (D\d+)/g) ?? []).map((x) => x.slice(7)))) edge(o, d.id, '');
  }
  const PARTIAL = /\bin part\b|\bin timing only\b|\bin scope only\b|\bbreadth clause\b|\bnarrowed\b|\bfor the phas|\bamend/i;
  for (const d of decisions) {
    const touched = d.supersededBy.length > 0 || d.narrowedOnly;
    d.state = !touched ? 'current' : d.narrowedOnly || PARTIAL.test(`${d.notes.join(' ')} ${d.partialText ?? ''}`) ? 'partial' : 'superseded';
    d.supersededBy.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    d.supersedes.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  }
  decisions.forEach((d) => { delete d.partialText; });
  decisions.sort((a, b) => a.n - b.n);
  return { decisions, anchor: headings[at].anchor };
}

/** ADR index rows of docs/adr/README.md: [{ number, file, title, status, date, supersedes }]. */
export function adrIndex(text) {
  const lines = lineList(text);
  const table = tablesIn(lines).find((t) => /Title/i.test(t.header[1] ?? '') && /Status/i.test(t.header[2] ?? ''));
  if (!table) return [];
  return table.rows.flatMap(({ cells }) => {
    const m = /^\[(\d{4})\]\(([^)]+)\)$/.exec(cells[0]);
    if (!m) return [];
    return [{ number: m[1], file: m[2], title: cells[1], status: cells[2], date: cells[3], supersedes: cells[4] ?? '—' }];
  });
}

/* ------------------------------------------------------------------ text for pages */

/** Roadmap Markdown cell text made safe for a site table: links point at GitHub, pipes are escaped, no line breaks. */
export function cellText(text) {
  return cell(String(text ?? '')
    .replace(/\]\(([^)\s]+)\)/g, (m, u) => (/^(https?:|mailto:)/.test(u) ? m : u.startsWith('#') ? `](${ROADMAP_URL}${u})` : `](${REPO_URL}/blob/main/${u.replace(/^\.\//, '')})`))
    .split(/(`[^`]*`)/).map((seg, i) => (i % 2 === 0 ? seg.replace(/</g, '&lt;') : seg)).join(''));
}

export const issueSearchUrl = (id) => `${REPO_URL}/issues?q=in%3Atitle+%22${id}+%C2%B7%22`;
export const roadmapSectionUrl = (anchor) => `${ROADMAP_URL}#${anchor}`;
