// M153 · what a person's word opens and closes, and what counts as tested: REQ-DELIV-041, -042.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { cannotPromote } from '../lib/decisions.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { nextRelease } from '../lib/release-rules.mjs';
import { status } from '../lib/status.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { PASSING, at, digestsOf, person, releaseFacts, taskFacts } from './fixtures/history.mjs';

after(cleanTemps);

/** The example file with the approval of acceptance and of production changed. */
const withApproval = (acceptance, production = 'platform', edit = () => {}) => tenant((t) => {
  Object.assign(t.environments[1], { approval: acceptance });
  Object.assign(t.environments[2], { approval: production });
  edit(t);
});
const PLATFORM = withApproval('platform');
const MANUAL = withApproval('manual');
const steps = (edit, t = PLATFORM, seams = PASSING) => replay({ kind: 'release', id: 'r-7', tenant: t, facts: releaseFacts(edit), seams });
const states = (...given) => steps(...given).map((s) => s.to);
const lastState = (...given) => states(...given).at(-1);
const tail = (n, ...given) => states(...given).slice(-n);
const rejection = (n, environment, more = {}) => ({ kind: 'rejected', environment, enforcement: 'stated', by: person('1001'), at: at(n), ref: `comment/${n}`, ...more });

describe('where the platform holds the job, only its own answer from a named person opens', () => {
  const words = [
    ['enforced, by an account', { enforcement: 'enforced', by: person('1001') }, true],
    ['enforced, by an account the file does not list', { enforcement: 'enforced', by: person('9999') }, true],
    ['enforced, by nobody', { enforcement: 'enforced', by: null }, false],
    ['stated, by an account', { enforcement: 'stated', by: person('1001') }, false],
    ['stated, by nobody', { enforcement: 'stated', by: null }, false],
    ['by hand, by an account', { enforcement: 'manual', by: person('1001') }, false],
  ];
  for (const [i, name, waiting] of [[0, 'acceptance', 'in_acceptance'], [1, 'production', 'awaiting_approval']]) {
    for (const [word, given, opens] of words) {
      test(`${name}: ${word} ${opens ? 'goes on' : 'waits'}`, () => assert.equal(lastState((f) => Object.assign(f.decisions[i], given)), opens ? 'live' : waiting));
    }
  }

  test('a word counts only for the environment and the step it names', () => {
    assert.equal(lastState((f) => { f.decisions[0].environment = 'production'; }), 'in_acceptance');
    assert.equal(lastState((f) => { f.decisions[0].kind = 'approved'; }), 'in_acceptance');
    assert.equal(lastState((f) => { f.decisions[1].environment = 'acceptance'; }), 'awaiting_approval');
    assert.equal(lastState((f) => { f.decisions[1].kind = 'accepted'; }), 'awaiting_approval');
    assert.equal(lastState((f) => { f.decisions[1].environment = null; }), 'awaiting_approval');
  });

  test('a word given before what it is about does not count', () => {
    // The checks passed at 103 and the functional tests at 105: 104 is before the tests were all there.
    assert.equal(lastState((f) => { f.decisions[0].at = at(104); }), 'in_acceptance');
    // Production was approved while acceptance was still being decided.
    assert.equal(lastState((f) => { f.decisions[1].at = at(110); }), 'awaiting_approval');
  });
});

describe('manual acceptance waits for a named person', () => {
  const said = (more) => (f) => Object.assign(f.decisions[0], { enforcement: 'stated', ...more });

  test('tests alone accept nothing', () => assert.equal(lastState((f) => { f.decisions.shift(); }, MANUAL), 'in_acceptance'));

  test('stated by a person of the file, it is accepted, and the step says who and that it was only stated', () => {
    const all = steps(said({}), MANUAL);
    assert.equal(all.at(-1).to, 'live');
    const [word] = all.find((s) => s.to === 'accepted').evidence;
    assert.deepEqual([word.kind, word.enforcement, word.account], ['decision', 'stated', person('1001')]);
  });

  test('stated by nobody, or by an account that the file does not list, it still waits', () => {
    for (const by of [null, person('9999'), person('1001', 'jira')]) assert.equal(lastState(said({ by }), MANUAL), 'in_acceptance', JSON.stringify(by));
  });

  describe('whose word it is, is asked every time', () => {
    let p;
    afterEach(async () => { await p?.close(); p = null; });
    const word = (n, by, ref) => ({ kind: 'accepted', environment: 'acceptance', enforcement: 'stated', by: person(by), at: at(n), ref });
    const functional = (n, more = {}) => ({ kind: 'functional', status: 'pass', ran: 3, skipped: 0, environment: 'acceptance', digests: digestsOf('r7'), at: at(n), ref: `run/${1000 + n}`, ...more });
    const accepted = releaseFacts((f) => { f.decisions = [word(120, '1001', 'comment/120')]; f.deployments.pop(); f.observations.pop(); f.tests = f.tests.slice(0, 2); });
    const release = { release: 'r-7' };
    const state = async (root) => (await reconcile(p.ctx(root), release)).subjects[0].state;

    // Several words can share a reference: a ticket, a run, a deployment that more than one person answers.
    for (const [who, ref, end] of [['9999', 'comment/120', 'awaiting_approval'], ['9999', 'comment/131', 'awaiting_approval'], ['1001', 'comment/120', 'live']]) {
      test(`a second acceptance, by ${who}, with the reference ${ref}`, async () => {
        p = await platform({ tenant: MANUAL, releases: { 'r-7': accepted } });
        const root = p.clone();
        assert.equal(await state(root), 'awaiting_approval');
        p.state.releases['r-7'] = releaseFacts((f) => { f.tests.push(functional(125, { skipped: 1 }), functional(130)); f.decisions = [word(120, '1001', 'comment/120'), word(131, who, ref), f.decisions[1]]; });
        assert.equal(await state(root), end);
      });
    }

    test('an account that was taken off the list no longer opens production, and the recorded steps stay', async () => {
      p = await platform({ tenant: MANUAL, releases: { 'r-7': accepted } });
      const root = p.clone();
      assert.equal(await state(root), 'awaiting_approval');
      p.changeTenant((t) => { t.environments[1].approvers = [person('1003')]; });
      p.state.releases['r-7'] = releaseFacts((f) => { f.decisions[0] = word(120, '1001', 'comment/120'); });
      const r = await reconcile(p.ctx(root), release);
      assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added], [0, 'awaiting_approval', []]);
      p.state.releases['r-7'] = releaseFacts((f) => { f.decisions = [word(120, '1001', 'comment/120'), word(130, '1003', 'comment/130'), f.decisions[1]]; });
      assert.equal(await state(root), 'live');
    });
  });

  test('a file that lists nobody takes nobody\'s word (test/approvers.test.mjs has every case)', () => {
    const none = withApproval('manual', 'platform', (t) => { delete t.environments[1].approvers; });
    for (const by of [person('1001'), person('9999'), null]) assert.equal(lastState(said({ by }), none), 'in_acceptance');
  });

  test('production done by hand is recorded when it is seen, and says that it was by hand', () => {
    const all = steps((f) => { f.decisions.pop(); }, withApproval('platform', 'manual'));
    assert.equal(all.at(-1).to, 'live');
    assert.equal(all.find((s) => s.to === 'deploying').evidence[0].enforcement, 'manual');
  });
});

describe('a rejection closes, whenever and from wherever it was given', () => {
  for (const [name, t] of [['platform', PLATFORM], ['manual', MANUAL]]) {
    test(`${name}: given before the tests end`, () => {
      assert.deepEqual(states((f) => { f.decisions = [rejection(95, 'acceptance')]; }, t), ['cut', 'rejected']);
    });
    test(`${name}: given in the second of the last test`, () => {
      assert.equal(lastState((f) => { f.decisions = [rejection(105, 'acceptance')]; }, t), 'rejected');
    });
  }

  test('given after the acceptance, while the release waits to be promoted', () => {
    const noPromotion = { ...PASSING, promotion: () => ({ status: 'could-not-measure' }) };
    assert.deepEqual(tail(2, (f) => { f.decisions.push(rejection(130, 'acceptance')); }, PLATFORM, noPromotion), ['accepted', 'rejected']);
  });

  test('of the acceptance, given while production waits, or after the approval expired', () => {
    assert.deepEqual(tail(2, (f) => { f.decisions.push(rejection(130, 'acceptance')); }), ['awaiting_approval', 'rejected']);
    assert.deepEqual(tail(2, (f) => { f.decisions[1].kind = 'expired'; f.decisions.push(rejection(145, 'acceptance')); }), ['approval_expired', 'rejected']);
  });

  test('of production, given before anybody asked', () => {
    assert.deepEqual(states((f) => { f.decisions.push(rejection(110, 'production')); }), ['cut', 'in_acceptance', 'rejected']);
  });

  test('from any source: with no account, by hand, or about no environment', () => {
    for (const more of [{ by: null }, { enforcement: 'manual' }, { enforcement: 'enforced' }, { by: person('9999') }, { environment: null }]) {
      assert.equal(lastState((f) => { f.decisions.push(rejection(130, 'acceptance', more)); }), 'rejected', JSON.stringify(more));
    }
  });

  test('one about another environment, or from before the cut, is not about this release', () => {
    assert.equal(lastState((f) => { f.decisions.push(rejection(130, 'development')); }), 'live');
    assert.equal(lastState((f) => { f.decisions.push(rejection(89, 'acceptance')); }), 'live');
  });

  test('older than the present state, when the rules are asked from a later one', () => {
    // A replay meets every fact in order. Asked from a recorded step, the rule has to look back to the cut.
    const ctx = {
      enteredAt: at(120), cutAt: at(90), promotion: PASSING.promotion,
      acceptance: [PLATFORM.environments[1]], production: PLATFORM.environments[2],
    };
    const ask = (n) => nextRelease('accepted', releaseFacts((f) => { f.decisions.push(rejection(n, 'acceptance')); }), ctx).to;
    assert.equal(ask(110), 'rejected');
    assert.equal(ask(89), 'awaiting_approval');
  });

  test('in the same second as a yes, the no wins, whatever their references are', () => {
    for (const [i, environment] of [[0, 'acceptance'], [1, 'production']]) {
      for (const ref of ['approval/1', 'approval/999']) {
        assert.equal(lastState((f) => { f.decisions.push({ ...f.decisions[i], kind: 'rejected', environment, ref }); }), 'rejected', `${environment} ${ref}`);
      }
    }
  });

  test('an approval that expired in the second in which it was given has expired', () => {
    for (const ref of ['approval/1', 'approval/999']) assert.equal(lastState((f) => { f.decisions.push({ ...f.decisions[1], kind: 'expired', ref }); }), 'approval_expired', ref);
  });
});

describe('tested means every kind the environment names', () => {
  const only = (environment, ...kinds) => (f) => { f.tests = f.tests.filter((t) => t.environment !== environment || kinds.includes(t.kind)); };
  const lint = (n, environment, more = {}) => ({ ...releaseFacts().tests[0], kind: 'lint', environment, at: at(n), ref: `run/${2000 + n}`, ...more });

  test('acceptance: one passed result of another kind, or one of the two, is not enough', () => {
    assert.equal(lastState((f) => { only('acceptance')(f); f.tests.push(lint(105, 'acceptance')); }), 'cut');
    assert.equal(lastState(only('acceptance', 'verify')), 'cut');
    assert.equal(lastState(only('acceptance', 'functional')), 'cut');
  });

  test('the step names each result it rests on', () => {
    const { evidence } = steps().find((s) => s.to === 'in_acceptance');
    assert.deepEqual(evidence.filter((e) => e.kind === 'test').map((e) => e.ref).sort(), ['run/1103', 'run/1105']);
  });

  test('a red result of a kind that nobody named still rejects', () => {
    assert.deepEqual(states((f) => { f.tests.push(lint(104, 'acceptance', { status: 'fail' })); }), ['cut', 'rejected']);
  });

  test('production: another kind that passes does not make it live, nor hide that the checks stopped early', () => {
    assert.equal(lastState((f) => { only('production')(f); f.tests.push(lint(185, 'production')); }), 'verifying');
    assert.equal(lastState((f) => { f.tests.pop(); f.tests.push(lint(185, 'production')); }), 'verifying');
  });

  test('an environment that names no test never counts as tested', () => {
    for (const [i, state] of [[1, 'cut'], [2, 'verifying']]) {
      const t = withApproval('platform', 'platform', (x) => { delete x.environments[i].functional; delete x.environments[i].commands.verify; });
      assert.equal(lastState(() => {}, t), state);
    }
  });

  test('a task: the functional tests in development are asked for by name too', () => {
    const facts = taskFacts((f) => { f.changes[0].merged = null; f.tests.pop(); f.tests.push(lint(70, 'development', { digests: digestsOf('two') })); });
    assert.equal(replay({ kind: 'task', id: 'ORD-142', tenant: PLATFORM, facts, seams: PASSING }).at(-1).to, 'in_functional_test');
  });
});

describe('what is shown beside the state', () => {
  const shownFor = async (t, edit) => {
    const p = await platform({ tenant: t, releases: { 'r-7': releaseFacts(edit) } });
    try {
      const root = p.clone();
      const done = await reconcile(p.ctx(root), { release: 'r-7' });
      assert.equal(done.exitCode, 0, JSON.stringify(done));
      const read = status(p.ctx(root));
      return { now: done.subjects[0], later: read.releases[0], texts: [renderReconcile(done), renderStatus(read)] };
    } finally { await p.close(); }
  };

  test('nobody was asked yet: no word at all', async () => {
    const { now, later } = await shownFor(MANUAL, (f) => { f.decisions = []; });
    assert.deepEqual([now.enforcement, later.enforcement, later.decisions], [null, null, []]);
  });

  test('stated: the weakest word is shown, in both forms and in both commands', async () => {
    const { now, later, texts } = await shownFor(MANUAL, (f) => { f.decisions[0].enforcement = 'stated'; });
    assert.deepEqual([now.enforcement, later.enforcement], ['stated', 'stated']);
    assert.deepEqual(later.decisions, [
      { environment: 'acceptance', decision: 'accepted', enforcement: 'stated', account: person('1001'), listed: true, byAuthor: null },
      { environment: 'production', decision: 'approved', enforcement: 'enforced', account: person('1002'), listed: true, byAuthor: null },
    ]);
    for (const text of texts) assert.match(text, /stated: a person said so, and no platform enforced it/);
    assert.match(texts[1], /accepted in acceptance by github 1001, stated/);
  });

  test('an acceptance that was only stated: it is said that it does not open production, for as long as the release waits for it', async () => {
    const waits = (enforcement) => (f) => { f.decisions = [{ ...f.decisions[0], enforcement }]; };
    const open = await shownFor(MANUAL, waits('stated'));
    assert.deepEqual([open.now.state, open.now.cannotPromote, open.later.cannotPromote], ['awaiting_approval', 'stated-acceptance', 'stated-acceptance']);
    for (const text of open.texts) assert.match(text, /only stated, so it does not open production/);
    const held = await shownFor(MANUAL, waits('enforced'));
    assert.deepEqual([held.now.cannotPromote, held.later.cannotPromote], [null, null]);
    for (const text of held.texts) assert.doesNotMatch(text, /does not open production/);
    // With the promotion rule of this version nothing goes on from `accepted`, and it is said there too.
    assert.equal(cannotPromote('accepted', open.later.decisions), 'stated-acceptance');
    assert.equal(cannotPromote('approval_expired', open.later.decisions), 'stated-acceptance');
    assert.equal(cannotPromote('live', open.later.decisions), null);
  });

  test('by hand in production, with no person known', async () => {
    const { later, texts } = await shownFor(withApproval('platform', 'manual'), (f) => { f.decisions.pop(); });
    assert.deepEqual([later.enforcement, later.decisions.at(-1).account], ['manual', null]);
    assert.match(texts[1], /deployed in production by nobody known, manual/);
  });

  test('an account that the file does not list is pointed out', async () => {
    const { later, texts } = await shownFor(PLATFORM, (f) => { f.decisions[1].by = person('9999'); });
    assert.deepEqual([later.enforcement, later.decisions[1].listed], ['enforced', false]);
    assert.match(texts[1], /github 9999, enforced, not among the approvers of the delivery file/);
  });
});
