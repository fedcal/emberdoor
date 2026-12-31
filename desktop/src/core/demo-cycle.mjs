/**
 * The delivery cycle this window shows, with invented data.
 *
 * The real cycle is specified on branch work/delivery-cycle. Its adapter has to offer the same two
 * functions, and nothing else in the app knows where the data comes from:
 *
 *   read()   -> { source, tasks[], promotions[] }        safe to give to the window
 *                In the example each promotion has `viewer`, the invented person who is looking at it: the account of
 *                the computer is never part of the example.
 *   decide({ id, revision, decision, person }) -> promotion   given to core/approvals.mjs only
 *
 * Both may take their time. The names of environments, stages and tests are those the team uses, and no
 * list of them exists in the app. `result` is `passed`, `failed` or `missing`; another word is shown as it is.
 * `revision` changes whenever what a person was shown changes; `decide` refuses an old one.
 * `blockers` are the cycle's own reasons why a promotion cannot be approved yet.
 * `enforcedBy` names the platform that was seen to hold the release until a person approves, or is
 * null; `page` is then the https address where that person decides. A decision taken in this app is
 * never enforced, so `decide` is not called for a promotion that a platform holds.
 */
const TASKS = [
  { id: 'PAY-41', title: 'Refund a card payment', assignee: 'Dario Conti', stage: 'acceptance' },
  { id: 'PAY-44', title: 'Show the refund in the statement', assignee: 'Elisa Fontana', stage: 'development' },
  { id: 'PAY-47', title: 'Retry a failed settlement', assignee: 'Dario Conti', stage: 'review' },
];

const evidence = (unit, endToEnd, functional) => [
  { kind: 'Unit tests', result: unit }, { kind: 'End-to-end tests', result: endToEnd }, { kind: 'Functional tests', result: functional },
];

const PROMOTIONS = [
  { id: 'promo-3', version: '1.8.0', tasks: ['PAY-41'], from: 'acceptance', to: 'production', requestedBy: 'Dario Conti', approvers: ['Bianca Neri'], evidence: evidence('passed', 'passed', 'passed') },
  { id: 'promo-4', version: '1.9.0', tasks: ['PAY-44', 'PAY-47'], from: 'development', to: 'acceptance', requestedBy: 'Elisa Fontana', approvers: ['Bianca Neri', 'Carlo Riva'], evidence: evidence('passed', 'failed', 'missing') },
  { id: 'promo-5', version: '1.7.4', tasks: ['PAY-39'], from: 'acceptance', to: 'production', requestedBy: 'Dario Conti', approvers: ['Bianca Neri'], enforcedBy: 'GitHub', page: 'https://example.com/invented-release', evidence: evidence('passed', 'passed', 'passed') },
];

/** Who looks at the example: one of its approvers, never whoever uses this computer. */
const VIEWER = 'Bianca Neri';

const blockersOf = (promotion) => promotion.evidence.filter((e) => e.result !== 'passed').map((e) => e.kind);

export function createDemoCycle({ now = () => new Date().toISOString() } = {}) {
  let promotions = PROMOTIONS.map((p) => ({ enforcedBy: null, page: null, ...p, revision: 1, status: 'waiting', decidedBy: null, decidedAt: null }));

  const read = () => structuredClone({ source: 'demo', tasks: TASKS, promotions: promotions.map((p) => ({ ...p, viewer: VIEWER, blockers: blockersOf(p) })) });

  function decide({ id, revision, decision, person }) {
    const current = promotions.find((p) => p.id === id);
    if (!current || current.status !== 'waiting' || current.revision !== revision) throw new Error('stale');
    const decided = { ...current, status: decision === 'approve' ? 'approved' : 'rejected', revision: revision + 1, decidedBy: person, decidedAt: now() };
    promotions = promotions.map((p) => (p.id === id ? decided : p));
    return structuredClone(decided);
  }

  return { read, decide };
}
