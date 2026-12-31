/**
 * What the fixture platform says about one task and the release that contains it, from the item to
 * production, as neutral facts. Times are minutes after 08:00 of 2026-12-01.
 *
 *   taskFacts(edit)  releaseFacts(edit)   a fresh copy, changed by `edit` when given
 *   PASSING                               the two seams answering `pass`: M154 brings the real answers
 */
import { createHash } from 'node:crypto';

export const at = (minutes) => new Date(Date.UTC(2026, 11, 1, 8, minutes)).toISOString().replace('.000Z', 'Z');
export const sha = (name) => createHash('sha1').update(name).digest('hex');
const digest = (name) => `sha256:${createHash('sha256').update(name).digest('hex')}`;
export const digestsOf = (name) => ['api', 'web'].map((component) => ({ component, digest: digest(`${name}-${component}`) }));
export const person = (accountId, provider = 'github') => ({ provider, accountId });

export const PASSING = {
  receipt: (candidate) => ({ status: 'pass', ref: `receipt/${candidate.commit}`, at: candidate.at }),
  promotion: () => ({ status: 'pass', ref: 'promotion/r-7' }),
};

const test = (n, kind, status, more = {}) => ({ kind, status, ran: 12, skipped: 0, at: at(n), ref: `run/${1000 + n}`, ...more });
/** A rehearsal that counts: another version, and back again, some hours before the release. */
export const rehearsal = (more = {}) => ({ job: 'rehearsal', ended: 'good', onMain: true, by: person('1003'), before: digestsOf('r5'), asked: digestsOf('r6'), after: digestsOf('r5'), at: at(-600), ref: 'run/900', ...more });

const copy = (value, edit) => { const v = structuredClone(value); edit?.(v); return v; };

export const taskFacts = (edit) => copy({
  id: 'ORD-142', project: 'ORD',
  items: [
    { state: 'planned', assignee: null, at: at(0), ref: 'item/ORD-142' },
    { state: 'ready', assignee: person('557058:aa', 'jira'), at: at(5), ref: 'item/ORD-142' },
  ],
  branches: [{ at: at(10), ref: 'branch/feature/ORD-142' }],
  changes: [{
    at: at(20), ref: 'change/318', closed: null, merged: { commit: sha('merge'), at: at(80) },
    authors: [{ commit: sha('one'), by: person('1003'), at: at(20) }, { commit: sha('two'), by: person('1003'), at: at(40) }],
    heads: [{ commit: sha('one'), at: at(20) }, { commit: sha('two'), at: at(40) }],
    bases: [{ tree: sha('tree-one'), at: at(20) }, { tree: sha('tree-two'), at: at(40) }],
  }],
  candidates: [{ commit: sha('two'), tree: sha('tree-two'), digests: digestsOf('two'), at: at(50), ref: 'run/1050' }],
  tests: [
    test(30, 'unit', 'fail', { commit: sha('one') }),
    test(51, 'unit', 'pass', { commit: sha('two'), tree: sha('tree-two') }),
    test(55, 'end-to-end', 'pass', { commit: sha('two'), tree: sha('tree-two') }),
    test(65, 'verify', 'pass', { commit: sha('two'), environment: 'development', digests: digestsOf('two') }),
    test(70, 'functional', 'pass', { commit: sha('two'), environment: 'development', digests: digestsOf('two') }),
  ],
  deployments: [{ environment: 'development', status: 'succeeded', digests: digestsOf('two'), at: at(60), ref: 'deployment/501' }],
  observations: [{ environment: 'development', digests: digestsOf('two'), at: at(61), ref: 'run/1061' }],
}, edit);

/** A result against what is deployed. The example file names both kinds for acceptance, and `verify` for production. */
const deployedTest = (n, kind, environment) => test(n, kind, 'pass', { environment, digests: digestsOf('r7') });
const decision = (n, kind, environment, by) => ({ kind, environment, enforcement: 'enforced', by, at: at(n), ref: `approval/${n}` });
export const releaseFacts = (edit) => copy({
  id: 'r-7', commit: sha('merge'), tree: sha('tree-merge'), digests: digestsOf('r7'), previous: digestsOf('r6'),
  items: ['ORD-142'], at: at(90), ref: 'release/r-7',
  deployments: [
    { environment: 'acceptance', status: 'succeeded', digests: digestsOf('r7'), at: at(100), ref: 'deployment/601' },
    { environment: 'production', status: 'succeeded', digests: digestsOf('r7'), at: at(150), ref: 'deployment/602' },
  ],
  observations: [
    { environment: 'acceptance', digests: digestsOf('r7'), at: at(101), ref: 'run/1101' },
    { environment: 'production', digests: digestsOf('r7'), at: at(151), ref: 'run/1151' },
  ],
  tests: [
    deployedTest(103, 'verify', 'acceptance'), deployedTest(105, 'functional', 'acceptance'),
    deployedTest(152, 'verify', 'production'), deployedTest(185, 'verify', 'production'),
  ],
  decisions: [decision(120, 'accepted', 'acceptance', person('1001')), decision(140, 'approved', 'production', person('1002'))],
  displaced: [], successors: [],
}, edit);
