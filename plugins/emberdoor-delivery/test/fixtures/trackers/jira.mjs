/**
 * The answers of Jira for test/conformance.test.mjs, each one as it was recorded (jira.json says where from). `fixture.mjs` and this one
 * give the same: what the suite asks of a tracker never depends on whose it is.
 *
 *   TRACKER    `tracker` of the delivery file         MODULE(url)  the adapter that is shipped, with the address of the test's server
 *   STATES     { ready, moved } the platform's own words for two states of the item
 *   answers(moment, more) -> (key) => route     `before` the item moved, or `after`; more = { limited, hang, broken, half }
 *              half = the moment of the second call, when the item changed between the two
 *   MISSING    a key that the platform does not have
 */
import fs from 'node:fs';
import * as jira from '../../../lib/adapters/jira-tracker.mjs';

const recorded = JSON.parse(fs.readFileSync(new URL('./jira.json', import.meta.url), 'utf8'));
export const TRACKER = { provider: 'jira', site: 'https://api.atlassian.com/ex/jira/00000000-0000-4000-8000-000000000000', project: 'ORD', credentials: { user: 'JIRA_EMAIL', token: 'JIRA_READ_TOKEN' } };
export const STATES = { ready: 'Open', moved: 'Waiting for review' };
export const MISSING = 'ORD-99999999';
export const MODULE = (url) => ({ ...jira, baseFor: (site) => (jira.baseFor(site) ? url : null) });

const PREFIX = '/ex/jira/00000000-0000-4000-8000-000000000000/rest/api/3/issue/';
/** The recording as it stood after so many of its changes. */
function asOf(count) {
  const { item, changelog } = structuredClone(recorded);
  const values = changelog.values.slice(0, count);
  const last = values.flatMap((v) => v.items).findLast((x) => x.fieldId === 'status');
  item.fields.status = { ...item.fields.status, ...(last ? { id: last.to, name: last.toString } : { id: '1', name: 'Open' }) };
  return { item, changelog: { ...changelog, values, total: values.length } };
}
const COUNT = { before: 1, after: 2, all: 7 };
export function answers(moment, { limited, hang, broken, half } = {}) {
  const [now, log] = [asOf(COUNT[moment]), asOf(COUNT[half ?? moment])];
  return (key) => {
    if (limited) return recorded.limited;
    if (hang) return { hang: true };
    const url = key.replace(/^GET /, '');
    if (!url.startsWith(`${PREFIX}ORD-142`)) return recorded.notFound;
    if (broken) return { json: { ...now.item, fields: { ...now.item.fields, status: 'Open' } } };
    return { json: url.includes('/changelog') ? log.changelog : now.item };
  };
}
