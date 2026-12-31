/**
 * How each trade works. A tool has a few phrases, each a score (score.mjs) of one to three seconds, and an agent has a play:
 * the phrases it uses, in its own order. So two agents with the same tool do not move alike, and nothing is drawn twice.
 *
 * `tip` is the point of the tool that touches the work, `parts` the pieces on the desk that take part, as `name:kind`:
 * seen or not (o), as wide (x), high (y) or large (s), turned (r), moved (m), or in the hand (=).
 */
const repeat = (times, make) => Array.from({ length: times }, (_, i) => make(i)).join('');
/** Fingers of the two hands, one after the other. */
const type = (times, gap = 0.12) => repeat(times, (i) => `/${gap} @${[62, 58, 65, 60][i % 4]},108.5 q${[80, 84, 77][i % 3]},116.5/${gap} @${[62, 58, 65, 60][i % 4]},113.5 q${[84, 77, 80][i % 3]},111.5`);
/** A pen that writes from one point to another. */
const write = (x, y, end, times = 7) => repeat(times, (i) => `/.12 @${(x + ((end - x) * (i + 1)) / times).toFixed(1)},${y + (i % 2 ? 1.6 : -2)}`);
/** A key that is pressed. */
const press = (x, y, up = 0.22) => `/${up} @${x},${y - 5}/.1! @${x},${y + 0.5}`;

/** What anybody can do, whatever the tool. */
const ANYBODY = {
  z: '/.26 n0,-1/.2 n-10,2/.24 n-3/.2 n-9,1.5/.3 n-3', // nods
  o: '/.5 b4,-1 n9 e1.5,-.2 r-82/.26 r-62/.26 r-84/.26 r-66/.7/.5 b n-4 e r', // turns to the room, with an open hand
  c: '/.5 b4 n9 e1.6,.8/.7/.4 b-3 n-8 e/.4/.4 b3 n8 e1.6,.8/.4', // compares with the sheet on the other side
  k: '/.55 b5,-1 n8 e-.9,-.5/.9/.4 n3/.4 n7/.3', // leans back and thinks
  r: '/.45 b-5 n-9,2 e-1.9,-.3/.75 e-.3,-.2 n-4,2/.22 e-1.9,.2 n-9,2/.75 e-.3,.3 n-4,2/.22 e-1.9,.8 n-10,3/.6 e-.5,.9/.2', // comes close and reads
};

export const TOOLS = {
  laptop: {
    tip: [62, 113], parts: 'line-1:x line-2:x line-3:x',
    t: `/.35 b-4 n-8,1 1:0 2:0 3:0${type(4)} ~1:1${type(4)} ~2:1 b-3 n-6${type(3)} ~3:1`, // writes
    f: `/.25 b-4 n-8,1 2:0 3:0${type(5, 0.095)} ~2:1 b-5${type(4, 0.095)} ~3:1 n-7,1`, // writes fast
    h: '/.4 b-5 n-11,2 3:0/.34 @58,102/.13! @58,113.5 b-5,1/.3/.34 q77,105/.13! q77,116.5/.3/.34 @65,102/.13! @65,113.5 ~3:1/.25', // one key at a time
    e: '/.45 q85,97 b3,-1 n0/.2! q81,117 b-5,1 n-10,2/.35/.4 b0 n-4', // the last key
    p: '/.5 @55,95 b-5 n-8/.6 @46,96/.25 @55,101/.6 @45,101/.3', // follows a line with a finger
    s: `/.4 @50,102 b-3 n-7${repeat(3, () => '/.24 @49,91 n-3/.22 @50,102 n-8')}`, // turns the pages
  },
  board: {
    tip: [49.5, 101.8], parts: 'line-1:o line-2:o line-3:o',
    a: '/.45 @34,93 b-4 w8/.13 @38,97.5/.2 @44,89 1:1/.3 @50,86 w-14', // ticks
    b: '/.4 @34,101 b-4 w8/.13 @38,105.5/.2 @44,97 2:1/.3 @50,94 w-14',
    w: `/.4 @37,111 b-5 n-10,1 w4 3:0${write(37, 111, 51)} ~3:1/.25 @54,106 w-8`, // writes
    u: repeat(3, (i) => `/.3 @42,${90 + i * 8} b-3/.12! @42,${95 + i * 8} n${-9 - i},1/.2 @43,${90 + i * 8}`), // counts
    l: '/.55 @62,86 w34 b6,-1 n8 e.8,-.9/.22 w12/.22 w36/.22 w14/.22 w32/.5', // thinks with the pen
    x: '/.4 @33,91 w12 b-2/.2! @54,97 b-6/.35 @33,100 b-2/.2! @54,106 b-6/.3', // crosses out
  },
  chart: {
    tip: [67, 106], parts: 'bar-1:y bar-2:y bar-3:y trend:o',
    a: '/.45 @46,109 b-5 n-9 1:.05/.6 @44,99 1:1/.15', // brings the columns up
    b: '/.3 @49,109 2:.05/.6 @48,92 2:1 n-6/.15',
    d: '/.3 @58,109 3:.05/.65 @56,86 3:1 b-1,-2 n-3/.2',
    t: '/.4 @46,98 b-5 4:0/.8 @66,82 4:1 b2,-1 n0/.3', // follows the line
    m: repeat(2, () => '/.32 @48,93 n-10 b-4/.12/.32 @58,88 n-4 b-1/.12'), // one, and the other
  },
  tubes: {
    tip: [58.5, 98], parts: 'tube:=',
    h: '/.35 @58.5,98 b-3/.6 @56,75 1= b4,-2 n7 e-1.5,-.9/.24 w16 1=/.22 w-14 1=/.22 w14 1=/.22 w-9 1=/.3 w0 1=/.7 n10/.5 @58.5,95 1= b-3 n-8/.13! @58.5,98 1= b-4,1/.2', // holds a tube to the light
    t: repeat(3, (i) => `/.28 @${[56, 50, 45][i]},84 b-3 n${-6 - i * 2}/.1! @${[56, 49, 44][i]},90/.2 @${[56, 50, 45][i]},84`), // taps them one by one
  },
  books: {
    tip: [53, 93], parts: 'line-1:x line-2:x',
    w: `/.45 @36,91 b-4 n-10,1 1:0 2:0${write(36, 91, 56)} ~1:1/.4 @35,95 n-11,1${write(35, 95, 53)} ~2:1/.25 @57,90 w-12`, // two lines
    l: '/.6 @68,86 w30 b6,-1 n9 e.9,-1/.7 w38/.3 w22/.3 w34/.4', // thinks with the feather
    d: '/.35 @38,88 w14 b-1/.22! @56,97 b-5/.35 @35,97/.3 @57,94 w-16 b0', // a flourish
  },
  lens: {
    tip: [50, 92], parts: '',
    s: '/.5 @37,99 b-6 n-11,2/1 @56,101 n-5,2/.4 @36,110 n-12,3/1 @57,112 n-6,3/.3', // from one book to the other
    f: '/.2 b2,-3 n-2/.3 @44,103 b-9 n-13,3/.5/.16 @44,100/.16 @44,104/.5', // found
  },
  square: {
    tip: [55.5, 111.8], parts: 'line-1:s',
    d: '/.5 @37,87 b-5 n-8 1:.05/.2/1 @60,111 1:1 b-2 n-10,2/.3 @66,106 w-14', // draws along the edge
    s: '/.65 @58,74 w62 b6,-1 n8 e-1.6,-.8/.7/.3 w50/.3 w66/.5', // measures at arm's length
    m: repeat(3, (i) => `/.3 @${36 + i * 6},${89 + i * 7} b-4/.1! @${33 + i * 6},${92 + i * 7}/.2 @${38 + i * 6},${88 + i * 7}`), // marks the lengths
  },
  lock: {
    tip: [50, 107], parts: 'shackle:m',
    i: '/.4 @58,107 b-2/.35 @46,106 b-6 n-11,2/.26 w-14/.26 w14/.26 w-12/.16! w4 1:0,-7 b3,-3 n-1/.6/.35 @58,107 w0/.14! 1:0,0 b-4,1/.25', // the key, and it opens
    t: `/.45 @50,87 b-4 n-9${repeat(2, () => '/.16 @50,82 1:0,-2.5 b-1,-1/.12! @50,87 1:0,0 b-4')}/.2`, // pulls to try it
    g: '/.5 b3,-1 n12 e1.7,-.2/.6/.7 b-2,-1 n-9 e-1.8,-.2/.5', // looks to both sides
  },
  shield: {
    tip: [61, 103], parts: 'check-1:o check-2:o check-3:o',
    a: '/.45 @46,88 b-5/.12! @41,94 1:1/.22 @47,89',
    b: '/.3 @58,87 b-3/.12! @56,93 2:1/.22 @61,88',
    d: '/.3 @57,98 b-3 n-10,1/.12! @55,104 3:1/.22 @60,99',
    h: `/.35 @60,97 b-1${repeat(3, () => '/.09! @51,97 b-4/.17 @60,96 b-1')}/.3`, // knocks on it
  },
  target: {
    tip: [56, 101], parts: 'mark-1:o mark-2:o mark-3:o',
    a: '/.5 @62,92 b4,-1 n-3/.25/.13! @39,90 b-7 n-10,1 1:1/.35', // aims, and hits
    b: '/.45 @66,86 b4,-1 n-3/.2/.13! @54,92 b-6 n-9,1 2:1/.35',
    d: '/.45 @66,100 b4,-1 n-3/.2/.13! @51,105 b-7 n-11,2 3:1/.35',
  },
  calc: {
    tip: [60.5, 108], parts: 'digit-1:o digit-2:o digit-3:o',
    n: `/.3 b-4 n-10,1 1:0 2:0 3:0${press(46, 101)} 1:1${press(42, 108)}${press(54, 101)} 2:1${press(46, 108)} 3:1`, // enters a number
    f: `/.25 b-6 n-11,2 2:0 3:0${press(46, 101, 0.17)}${press(55, 101, 0.17)}${press(44, 108, 0.17)} 2:1${press(47, 108, 0.17)}${press(46, 101, 0.17)}${press(55, 108, 0.17)} 3:1`,
    e: '/.45 @58,90 b3,-1 n0/.14! @55,109 b-6,1 n-12,2/.4/.35 @60,100 b0', // the sum
    l: '/.5 b5,-1 n9 e.9,-1 r-34/.2 r-20/.2 r-36/.2 r-20/.2 r-36/.4', // counts in the head
  },
  parcel: {
    tip: [60, 103], parts: 'ribbon:s label:o',
    t: '/.4 @52,91 b-5 1:.5/.3 @44,83 w-14 b-1,-1 1:1.25/.2 @50,88 1:.95/.3 @58,82 w12 1:1.15 b-2,-1/.25 @52,90 w0 1:1 b-4', // ties the bow
    l: '/.4 @66,92 b1 2:0/.13! @58,102 2:1 b-6,1/.2/.2 @63,102/.2 @55,102/.2 @63,102', // the label, and smooths it
    p: repeat(2, () => '/.36 @47,80 b2,-2 n-2/.13! @47,89 b-7,1 n-11,2/.25'), // presses the lid
  },
  scales: {
    tip: [67, 107], parts: 'beam:r',
    w: '/.45 @63,92 b1,-1/.2! @62,103 1:10 b-5 n5/.28 1:5/.28 1:8 n3/.3/.35 @69,98 1:-6 b0 n-7/.28 1:3.5/.28 1:-1.5/.28 1:0 n-3', // a weight, and it settles
    u: '/.4 @64,108 b-3/.4 @62,95 1:-9 n-10/.45/.4 @66,106 1:5 n2/.3 1:-2/.3 1:0', // lifts one side
  },
  horn: {
    tip: [46, 102], parts: 'sound-1:o sound-2:o',
    v: '/.55 @55,96 w12 b6,-2 n5 1:0 2:0/.15/.22! @42,99 w-5 b-7 n-10/.12 w3 1:1/.14 w-4 2:1/.12 w3/.12 w-3/.5 w0/.3 1:0 2:0', // breathes in, and calls
    s: '/.4 @47,90 w16 1:0 b-2/.2 1:1/.9 @43,110 w-16 b-5/.2 2:1/.3', // to one side and the other
    l: '/.45 @52,113 w-12 b5 n12 e1.3,-.5 1:0 2:0/1/.3 n6', // listens
  },
  sketch: {
    tip: [58, 110], parts: 'arrow:o',
    m: '/.3 @58,103 b-3/.6 @49,96 1:0/.13! @49,101 b-5,1/.45/.3 @50,95 b-2/.6 @58,106 1:1/.13! @58,110/.2', // tries a box elsewhere
    q: '/.55 b6,-1 n12 e-1.2,-.4/.7/.5 n-6/.6', // steps back, head to one side and the other
  },
  folder: {
    tip: [60, 92], parts: 'page:= cover:x',
    p: '/.35 @60,92 b-3 2:0/.55 @60,79 1= b2,-1 n-6/.4 n-10,1/.45 2:1 n-6,1/.4/.5 @60,89 1= b-2/.13! @60,92 1= b-4,1/.2', // takes a sheet out, covers a name, puts it back
  },
  bell: {
    tip: [55, 86], parts: 'sound-1:o sound-2:o bell:r',
    b: '/.45 @62,70 b4,-2 n3 1:0 2:0/.13! @51,83 b-5 n-9,1 3:-4/.14 @60,74 3:4 1:1/.16 3:-3 2:1/.16 3:2/.2 3:0/.3 1:0 2:0', // rings
  },
};
for (const tool of Object.values(TOOLS)) for (const [name, score] of Object.entries(ANYBODY)) tool[name] ??= score;

/** The play of each agent, one letter for each phrase. */
export const PLAYS = {
  'emberdoor-orchestrator': 'bobc', 'memory-curator': 'bkbz', 'runbook-author': 'bcoz',
  'context-broker': 'sfcz', 'requirements-analyst': 'uabw', 'roadmap-planner': 'wlau', 'backlog-manager': 'xuab', 'risk-manager': 'laub', 'tracker-operator': 'abcw',
  'github-operator': 'awbz', 'delivery-reporter': 'wow', 'flow-analyst': 'ulw', 'scrum-facilitator': 'oaob', 'slack-operator': 'wolx', 'ux-architect': 'mqmz',
  'solution-architect': 'dsm', 'python-engineer': 'trte', 'angular-engineer': 'tptz', 'spring-engineer': 'ttke', 'fastapi-engineer': 'feft', 'accessibility-engineer': 'rptr', 'database-architect': 'hkhe', 'migration-engineer': 'hchz',
  'persistence-engineer': 'trez', 'domain-modeler': 'ktkp', 'integration-architect': 'ctce', 'protocol-engineer': 'crhc', 'service-versioning-engineer': 'tchz', 'frontend-performance-engineer': 'fsfe', 'typescript-engineer': 'tpez',
  'appsec-reviewer': 'tgt', 'security-architect': 'abdh', 'identity-engineer': 'iz', 'supply-chain-guardian': 'igt',
  'test-strategist': 'abdk', 'e2e-engineer': 'thz', 'contract-tester': 'hc', 'performance-engineer': 'tth', 'observability-engineer': 'rht', 'sre-planner': 'khz', 'code-reviewer': 'rtk',
  'technical-writer': 'wdr', 'docs-architect': 'lwz', 'domain-researcher': 'rwl', 'evidence-verifier': 'rcwk', 'tech-scout': 'wol',
  'release-engineer': 'tlo', 'pipeline-engineer': 'pptl', 'container-engineer': 'ptz', 'kubernetes-engineer': 'ltc', 'cloud-architect': 'ktl', 'iac-engineer': 'plz',
  'privacy-engineer': 'pzpk', 'licence-analyst': 'wrz', 'compliance-engine': 'wuz', 'ai-governance-analyst': 'ukw', 'accessibility-compliance-analyst': 'rwc',
  'positioning-strategist': 'kvz', 'launch-strategist': 'vvo', 'audience-builder': 'svl', 'collaborator-scout': 'ovl', 'fundraising-strategist': 'vkov', 'personal-brand-strategist': 'vzs',
  'cost-engineer': 'nenl', 'business-case-analyst': 'nkez', 'finops-analyst': 'ffe', 'ai-cost-controller': 'lncn', 'funding-analyst': 'ncre',
  'data-analyst': 'abdt', 'ml-engineer': 'mktd', 'model-evaluator': 'mcmz', 'mlops-engineer': 'tabz',
  'agent-architect': 'kabd', 'prompt-engineer': 'rtk', 'rag-engineer': 'cbdm', 'llm-evaluator': 'mrz',
  'community-manager': 'lov', 'issue-triager': 'lzsv', 'release-communicator': 'vsz', 'governance-architect': 'kovz',
  'fleet-architect': 'kwuo', 'decision-steward': 'labz', 'evidence-grader': 'rabx',
};
