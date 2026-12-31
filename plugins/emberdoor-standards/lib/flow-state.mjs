/**
 * The states of a flow and of an element of the management system (ROADMAP 4.14.4). They are labels of a report: the
 * checks underneath still end with 0, 1 or 2. None of them says that a standard is met. Node standard library only.
 */
export const EXIT = Object.freeze({
  'evidence-complete': 0, 'no-occurrence': 0, 'not-applicable': 0, excluded: 0, attested: 0, undetermined: 0, gap: 1, 'could-not-measure': 2,
});
/** The worst first: a state further on never hides one before it. */
const ORDER = ['could-not-measure', 'gap', 'undetermined', 'attested', 'evidence-complete', 'no-occurrence', 'excluded', 'not-applicable'];

/** One state: what was found, which files hold the record, and what a person must answer. */
export const state = (name, { why = [], records = [], ask = [] } = {}) => ({ state: name, why: [].concat(why), records: [...new Set([].concat(records))], ask: [].concat(ask) });

/** Several records of one flow as one state. The reasons and the questions of all of them are kept. */
export function joined(parts) {
  if (!parts.length) return state('could-not-measure', { why: 'nothing says which record to look for' });
  const worst = ORDER.find((name) => parts.some((p) => p.state === name));
  const all = (key) => [...new Set(parts.flatMap((p) => p[key]))];
  return state(worst, { why: all('why'), records: all('records'), ask: all('ask') });
}

/** A question with no record behind it: nobody looked at anything. */
const unlooked = (s) => s.state === 'could-not-measure' || (s.state === 'undetermined' && !s.records?.length);
export const measured = (states) => states.some((s) => !unlooked(s));

/**
 * 2 wins over 1, and 1 over 0. A run in which nothing was measured ends with 2 (the maintainer, 2026-12-31): a 0 would read
 * as "all fine". One open question beside what was measured does not change the code.
 */
export const exitOf = (states) => (measured(states) ? Math.max(...states.map((s) => EXIT[s.state])) : 2);

const said = (f) => `${f.id ? `${f.id}: ` : ''}${f.field ? `${f.field} ` : ''}${f.message}${f.why ? ` (${f.why})` : ''}`;
const inPeriod = (project, day) => typeof day === 'string' && day.slice(0, 10) >= project.from && day.slice(0, 10) <= project.on;

/**
 * The state of a register. `date` names the field that dates an event: with rows but none in the period, nothing
 * happened, which is not the same as a missing record.
 */
export function registerState(project, read, { name, date } = {}) {
  if (read.undescribed) return state('could-not-measure', { why: read.unmeasured });
  if (read.absent) return state('gap', { why: `no record: the project keeps no "${name}"` });
  const records = read.file ? [read.file] : [];
  const wrong = [...(read.unmeasured ?? []), ...read.findings.map(said)];
  if (read.unmeasured?.length) return state('could-not-measure', { why: wrong, records });
  if (read.findings.length) return state('gap', { why: wrong, records });
  if (!read.rows.length) return state('no-occurrence', { why: `${name}: no rows, because ${read.emptyBecause}`, records });
  if (date && !read.rows.some((r) => inPeriod(project, r[date]))) return state('no-occurrence', { why: `${name}: nothing dated from ${project.from} to ${project.on}`, records });
  return state('evidence-complete', { records });
}
