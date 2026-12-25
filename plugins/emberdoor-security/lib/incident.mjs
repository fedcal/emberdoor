/**
 * What the rows of one incident say together: silence in the timeline, hands that do not follow each other, and
 * something erased before it was saved. Pure: no file, no clock, no network.
 *
 *   timelineGaps({ incident, timeline, now, maxMinutes }, instant)   { findings, notes }
 *   custody({ evidence, handling }, instant)                         findings[]
 *   erasedTooEarly({ incident, timeline, evidence }, instant)        { findings, notes }
 *   futureTimes(rows, now, instant)                                  findings[]
 *
 * The order in which evidence disappears follows RFC 3227 section 2.1, and "do not shut down until you have completed
 * evidence collection" its section 2.2 (https://www.rfc-editor.org/rfc/rfc3227.txt).
 */

const MINUTE = 60_000;
const VOLATILE = 'memory-and-processes';
const same = (a, b) => String(a).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() === String(b).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const byTime = (instant, field) => (a, b) => instant(a[field]) - instant(b[field]);
const length = (ms) => (ms >= 120 * MINUTE ? `${(ms / MINUTE / 60).toFixed(1)} hours` : `${Math.floor(ms / MINUTE)} minutes`);

export function timelineGaps({ incident, timeline, now, maxMinutes }, instant) {
  const findings = [];
  const end = incident.state === 'closed' ? instant(incident.closedAt) : now;
  let covered = instant(incident.detectedAt);
  let last = 'the first sign';
  let silent = 0;
  const gap = (to, before, row) => {
    if (to - covered > maxMinutes * MINUTE) {
      findings.push({ id: row?.id ?? null, rule: 'gap-in-timeline', message: `${length(to - covered)} with nothing recorded between ${last} (${new Date(covered).toISOString()}) and ${before}. Find out what happened, or write a nothing-recorded entry that says why` });
    }
  };
  for (const row of [...timeline].sort(byTime(instant, 'at'))) {
    const at = instant(row.at);
    if (at > end) break; // entries after the closing do not fill a hole before it
    const until = row.kind === 'nothing-recorded' ? Math.min(instant(row.until), end) : at;
    if (until < covered) continue;
    if (at > covered) gap(at, `${row.id} (${row.at})`, row);
    if (row.kind === 'nothing-recorded') silent += until - Math.max(at, covered);
    covered = Math.max(covered, until);
    last = row.id;
  }
  gap(end, incident.state === 'closed' ? `the closing (${incident.closedAt})` : 'now');
  const rebuilt = timeline.filter((r) => r.basis === 'reconstructed').length;
  return {
    findings,
    notes: [
      ...(silent ? [`${length(silent)} are covered by entries that say nothing was recorded.`] : []),
      ...(rebuilt ? [`${rebuilt} of ${timeline.length} entries were put together afterwards.`] : []),
    ],
  };
}

export function custody({ evidence, handling }, instant) {
  const out = [];
  for (const item of evidence) {
    const find = (row, rule, message) => out.push({ id: row.id, rule, message });
    let holder = item.collectedBy;
    let gone = false;
    const steps = handling.filter((h) => same(h.evidence, item.id)).sort(byTime(instant, 'at'));
    steps.forEach((h, i) => {
      if (instant(h.at) < instant(item.collectedAt)) find(h, 'handled-before-collected', `${h.at} is before ${item.id} was collected (${item.collectedAt})`);
      if (i === 0 && h.action !== 'stored') find(h, 'custody-broken', `the first entry of ${item.id} must say where it was stored, and says ${h.action}`);
      if (gone) find(h, 'custody-broken', `${item.id} was already destroyed`);
      else if (!same(h.by, holder)) find(h, 'custody-broken', `${h.by} handled ${item.id} while ${holder} had it, and no handover between them is recorded`);
      if (h.action === 'handed-over') holder = h.to;
      if (h.action === 'destroyed') gone = true;
    });
  }
  return out;
}

export function erasedTooEarly({ incident, timeline, evidence }, instant) {
  const out = { findings: [], notes: [] };
  if (incident.compromiseSuspected === 'no') return out;
  for (const act of timeline.filter((r) => r.kind === 'action' && r.destroysEvidence === true)) {
    const saved = evidence.some((e) => e.layer === VOLATILE && same(e.asset, act.asset) && instant(e.collectedAt) <= instant(act.at));
    if (saved) continue;
    if (act.decidedBy && act.because) out.notes.push(`${act.id} erased ${act.asset} before its memory was saved, as ${act.decidedBy} decided: ${act.because}`);
    else out.findings.push({ id: act.id, rule: 'erased-before-saved', message: `${act.asset} was erased and no copy of its memory and processes was collected before ${act.at}. If somebody decided it, write who and why` });
  }
  return out;
}

const TIMES = ['detectedAt', 'awareAt', 'closedAt', 'at', 'until', 'collectedAt', 'judgedAt', 'startedAt', 'sentAt'];
/** The register engine accepts any hour of today. An incident is written in minutes, so an hour to come is a finding here. */
export const futureTimes = (rows, now, instant) => rows.flatMap((row) => TIMES.filter((f) => row[f] !== undefined && instant(row[f]) > now)
  .map((f) => ({ id: row.id, rule: 'in-the-future', message: `${f} ${row[f]} has not come yet` })));
