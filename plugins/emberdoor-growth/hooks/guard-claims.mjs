#!/usr/bin/env node
/**
 * PreToolUse(Write|Edit) — advisory substantiation gate for outbound copy.
 *
 * emberdoor-growth produces the text strangers read first: landing pages, launch posts, decks,
 * press notes, profiles, outreach. The one failure that damages a user most is publishing a
 * claim they cannot back. This gate catches it at the moment of writing, while the evidence
 * (or its absence) is still in reach.
 *
 * Design constraints, all deliberate:
 *  - It never denies a write for what the copy says. Every hit is `ask`, because
 *    "unsubstantiated" is a judgement the author can settle in one sentence and a hook cannot.
 *    A gate that blocks honest copy gets disabled, and a disabled gate catches nothing. The one
 *    deny is for a call it cannot read at all (next point), which is not a judgement on copy.
 *  - Environmental claims are data (../data/environmental-claims.json). They ask unless an inventory of
 *    this project is named in the copy (a link settles nothing), and no message says what a law allows.
 *  - It only looks at outbound copy. Source, tests, fixtures and the Emberdoor authoring tree
 *    contain these exact words as data (this file included) and must never be flagged.
 *  - It fails closed on a payload it cannot read — empty or unparseable stdin, a non-object, a
 *    missing tool_name, tool_input or file_path, or (in scope) a Write/Edit whose new text is
 *    missing. Until 2026-12-05 it exited 0 in silence,
 *    which let any harness that imports .claude/ hooks with its own payload shape (Hazard H1)
 *    through ungated. The deny is exit 2 with the reason on stderr, after the off-switches, so a
 *    project that never ran `emberdoor init` or switched the gate off is still never blocked.
 *  - Node standard library only, and no import from emberdoor-core: a plugin may be installed
 *    without its siblings, so this file is entirely self-contained.
 *
 * Opt-in follows the kernel convention in plugins/emberdoor-core/hooks/guard-write.mjs:
 * silent until `.emberdoor/` exists (i.e. `emberdoor init` has run), off when
 * `.emberdoor/config.json` sets `enforcement: "off"` or `growth.claimGuard: false`, and
 * suppressed by an active, expiring override on gate `growth-claim-substantiation`.
 *
 * ---------------------------------------------------------------------------------------
 * WHEN NOT TO RELY ON THIS, and who owns what it excludes
 *
 * This is a lexical tripwire on five surface patterns, not a fact-checker. It cannot tell a
 * true "40% faster" from a false one; it can only notice that no source is standing next to
 * it. Treat a silent run as "nothing obvious", never as "substantiated".
 *
 *  - It does NOT judge whether a figure is arithmetically right. Financial projections, unit
 *    economics, break-even, NPV/IRR and TCO belong to emberdoor-economics (business-case-analyst,
 *    cost-engineer). Growth writes the argument; economics writes the numbers.
 *  - It does NOT give a legal opinion, and deliberately asserts no statute or article number.
 *    Marketing-consent, GDPR for a contact list, advertising-claims law, endorsement and
 *    sponsorship disclosure go to emberdoor-legal — flag and hand over, never improvise. The
 *    standard this file actually enforces is the honesty rules
 *    stated in the emberdoor-growth skills (no unverifiable external assertion, no
 *    fabricated social proof, every claim cites an artifact).
 *  - It does NOT read README, the documentation site or technical writing (emberdoor-research),
 *    CONTRIBUTING, governance or ADRs (emberdoor-oss, emberdoor-pmo), or roadmap and delivery
 *    reporting (emberdoor-pmo): none of those paths satisfy `inScope`. The one honest exception
 *    is a release note filed under a `launch/` directory, which does match — the path says
 *    outbound even though the artifact belongs to emberdoor-oss:release-communicator. Approve it,
 *    or move the file out of `launch/`.
 *  - It does NOT scan source, tests or fixtures — those belong to emberdoor-dev, and a test
 *    asserting that "trusted by" is refused must not itself be flagged, so code extensions
 *    never match and the excluded-path list covers test, spec and fixture trees.
 *  - It does NOT audit an outreach list for consent, and cannot: it sees one file write, not
 *    a recipient set. Scraped personal data, unsolicited bulk mail and identical mass-automated
 *    messages are refused by the growth skills by name, not caught here.
 *  - It does NOT distinguish a claim from a quotation of one. A positioning document that
 *    quotes "trusted by 10,000 developers" as an example of what not to write will be flagged;
 *    that is the correct trade for a lexical gate with no parser. Approve it and move on.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT — each line is checkable by piping a payload into this file:
 *  1. `permissionDecision` is `ask` or the hook is silent. It is never `deny`, and never any
 *     value outside the enum allow|deny|ask|defer verified in Claude Code 2.1.250.
 *  2. Exit code is 0 and stderr is empty on every readable payload. On an unreadable one in an
 *     initialised project with the gate on, exit code is 2 and stderr carries a reason saying the
 *     hook input was unreadable; with the gate off or before `emberdoor init`, exit 0 in silence.
 *  3. Malformed, empty, non-object or unexpectedly shaped stdin produces zero bytes of stdout,
 *     whichever of the two outcomes in item 2 applies.
 *  4. An in-scope file with no substantiation risk produces zero bytes of stdout.
 *  5. An out-of-scope path produces zero bytes of stdout even when it contains every trigger
 *     phrase in this file.
 *  6. At most 5 fragments are quoted, each at most 96 characters, each with a named remedy,
 *     and no single rule takes all 5 slots while another rule has an unreported finding.
 *  7. A 12 MB payload completes well inside the 10 s hooks.json timeout: at most 200_000
 *     characters are ever pattern-matched.
 *  8. There is no minimum text length: a 17-character write ("Trusted by Google") still fires.
 *  9. Silent unless `.emberdoor/` exists; silent under enforcement "off", growth.claimGuard
 *     false, or an unexpired override; still firing under an expired or expiry-less override.
 *
 * DEGRADATION: there is nothing to degrade to. The hook has no dependency on emberdoor-core,
 * on an MCP server, on `gh` or on network access. Unreadable config
 * and unwritable metrics resolve to the defaults and to silence; an unreadable PAYLOAD is the
 * one failure that denies (item 2), because silence there is the gate failing open.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { endHook, isHookEnd, writeAll } from './hook-end.mjs';
import { STATE_DIRS } from './names.mjs';
import { safeAppend, readPlain } from './safe-write.mjs';
import { hasState, stateBase, stateFiles, stateName } from './state-folders.mjs';

const GATE = 'growth-claim-substantiation';
const MAX_SCAN = 200_000;   // chars actually pattern-matched; bounds worst-case work
const MAX_FINDINGS = 5;     // the reason string stays readable, so it stays read
const FRAGMENT_CHARS = 96;  // per quoted fragment
const WINDOW = 140;         // chars either side of a number searched for its citation

/* ------------------------------------------------------------------ scoping */

/**
 * Outbound copy lives under one of these path segments, or carries one of these filename
 * markers. Everything else is out of scope by construction — this is the whole reason the
 * hook can afford aggressive patterns without becoming noise.
 */
const OUTBOUND_DIR = /(^|\/)(growth|marketing|launch|pitch|press|deck|decks|campaign|campaigns|outreach|landing|fundraising|brand)(\/|$)/;
const OUTBOUND_FILE = /(landing[-_.]?page|launch[-_.]?post|press[-_.]?release|pitch|one[-_.]?pager|announcement|testimonial|prospectus|sales[-_.]?copy|ad[-_.]?copy|positioning|personal[-_.]?brand|investor[-_.]?update)/i;

/** Code, tests, fixtures and Emberdoor's own authoring tree. Never scanned. */
const EXCLUDED_DIRS = [
  'node_modules', '.git', ...STATE_DIRS, 'plugins', 'scripts', 'site', 'dist', 'build', 'coverage', 'vendor',
  'test', 'tests', '__tests__', 'spec', 'fixtures', 'snapshots', 'examples',
];
const EXCLUDED_PATH = new RegExp(`(^|/)(${EXCLUDED_DIRS.map((d) => d.replace('.', '\\.')).join('|')})(/|$)`);

/** Prose only. A .ts or .py file under growth/ is code about growth, not copy. */
const PROSE_EXT = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm', '.rst', '.adoc', '.tex']);

function inScope(rel) {
  if (!rel || rel.startsWith('..')) return false;           // outside the project root
  if (EXCLUDED_PATH.test(rel)) return false;
  if (!PROSE_EXT.has(path.extname(rel).toLowerCase())) return false;
  return OUTBOUND_DIR.test(rel) || OUTBOUND_FILE.test(path.basename(rel));
}

/* ---------------------------------------------------------------- detectors */

/**
 * A quantitative claim is publishable when its source sits next to it. This is what
 * "next to it" is allowed to look like: an external URL, a source/measured/checked marker,
 * a footnote, a named benchmark, or a date that is explicitly the date of measurement.
 *
 * Two signals that look like citations were deliberately removed after they were shown to
 * silence the gate on exactly the file it exists for:
 *  - a bare `](` markdown link: a landing page's nav link `[Docs](/docs)` sitting near
 *    "10x faster" is not that number's source. An external link still qualifies, because
 *    `[text](https://…)` contains `https://` and matches on that.
 *  - a bare ISO date: `# Launch 2026-08-20` above "we are 10x faster" is a launch date, not
 *    a measurement date. A date now counts only when a verification verb introduces it.
 */
const CITED = /https?:\/\/|\bsources?\s*[:=]|\bcited\b|\bmeasured\b|\bchecked\s*[:=]|\bbenchmark|\bevidence\b|\baccording to\b|\[\^|\b(?:as of|measured on|counted on|checked on|verified on|sampled on)\s+\d{4}-\d{2}-\d{2}\b/i;

/**
 * Benign collocations that would otherwise trip the superlative rule, including the
 * negated forms: a positioning document that says "we are not the fastest" is doing
 * exactly what this vertical asks for and must not be punished for it.
 */
const BENIGN_SUPERLATIVE = /best[- ]effort|best practice|at best|best of|best[- ]case|guaranteed to fail|\bnot\s+(?:the\s+)?(?:best|fastest|cheapest|easiest|simplest|only)\b|\bno\s+(?:ranking|comparison)\b/i;

/** A forward-looking sentence is fine once it is labelled as one. */
const LABELLED_PROJECTION = /\bprojection|\bprojected\b|\bestimat|\bforecast|\bwe expect\b|\bassum|\btarget\b|\bhypothes|\bscenario\b/i;

/**
 * Every pattern is linear-time by construction: bounded repetition, no nested quantifiers,
 * no alternation inside a repeated group. `g` for enumeration, `i` where prose case varies.
 */
const RULES = [
  {
    id: 'unsourced-number',
    label: 'a quantitative claim with no source, artifact or date beside it',
    remedy:
      'Cite the artifact that produced the number — a benchmark script and the machine it ran on, ' +
      'a counted list, a command whose output you actually read — with the date it was measured, in the ' +
      'same sentence. If no such artifact exists in this repository, cut the number; do not soften it into ' +
      'a vaguer version of the same unverified claim. If the figure is a projection rather than a ' +
      'measurement, that is a different fix: link the model or assumption set it comes out of, and let ' +
      'emberdoor-economics (business-case-analyst) own the arithmetic.',
    patterns: [
      /\b\d{1,3}(?:\.\d{1,2})?\s?%/g,
      /\b\d{1,4}(?:\.\d{1,2})?x\b/gi,
      /[$€£]\s?\d[\d,.]{0,15}(?:\s?[kmb]\b)?/gi,
      /\b(?:over|more than|upwards of)?\s?\d[\d,.]{0,12}(?:\s?[km]\+?)?\s+(?:users?|customers?|downloads?|installs?|stars?|developers?|companies|teams?|subscribers?|sign-?ups?|readers?|clients?)\b/gi,
    ],
    // A number is only a finding when nothing around it says where it came from.
    accept: (text, at, len) => !CITED.test(text.slice(Math.max(0, at - WINDOW), at + len + WINDOW)),
  },
  {
    id: 'unqualified-superlative',
    label: 'a superlative or absolute with no comparison behind it',
    remedy:
      'Name the comparison set, name the measurement that ranks you first in it, and link the artifact ' +
      'holding the result. Hedging is not a fix: "one of the fastest" with no benchmark asserts the same ' +
      'ranking as "the fastest". With no comparison artifact, cut the claim and say what the thing does.',
    patterns: [
      /\b(?:the\s+)?(?:best|fastest|cheapest|easiest|simplest|most\s+(?:powerful|advanced|secure|reliable|complete))\b/gi,
      /\bthe\s+only\b/gi,
      /#1\b|\bnumber\s+one\b/gi,
      /\bworld[- ]?class\b|\bunbeatable\b|\bindustry[- ]leading\b|\bstate[- ]of[- ]the[- ]art\b/gi,
      /\bguaranteed\b|\bzero[- ]risk\b|\brisk[- ]free\b|\b100%\s+(?:safe|secure|reliable|accurate)\b/gi,
      /\bnever\s+fails\b|\balways\s+(?:works|wins|correct|safe|available|up)\b/gi,
    ],
    accept: (text, at, len) => !BENIGN_SUPERLATIVE.test(text.slice(Math.max(0, at - 24), at + len + 24)),
  },
  {
    id: 'borrowed-credibility',
    label: 'credibility borrowed from people or brands who may not have agreed to lend it',
    remedy:
      'Each named user, logo, quote or press mention needs written permission on file and a link to the ' +
      'real thing — the actual post, the actual customer, the actual article. Invented testimonials, logos ' +
      'of non-users and unearned "as seen in" lines are refused, not rewritten: unlike an overstatement ' +
      'there is no honest smaller version of them. Consent for the contact list, endorsement disclosure ' +
      'and advertising-claims law belong to emberdoor-legal (privacy-engineer); hand them over rather than ' +
      'reasoning about them here.',
    patterns: [
      /\btrusted by\b/gi,
      /\bused by\s+(?:\d|thousands|hundreds|millions|over\b|more than\b|top\b|leading\b|teams? at\b|engineers? at\b)/gi,
      /\bas seen (?:in|on)\b|\bfeatured (?:in|on)\b/gi,
      /\bbacked by\b|\bin partnership with\b|\bendorsed by\b/gi,
      /\blogo (?:wall|list|strip)\b|\bcustomer logos\b/gi,
      /[“”"][^“”"\n]{20,240}[“”"]\s*[—–-]{1,2}\s*[A-Z][a-zA-Z.]/g,
    ],
  },
  {
    id: 'manufactured-urgency',
    label: 'urgency or scarcity that has to be true to be printable',
    remedy:
      'A deadline is publishable only if you will enforce it, and a remaining count only if you counted. ' +
      'If the date will pass without consequence, or nobody counted what is left, delete the line. Where ' +
      'something genuinely is limited — your own review hours, one cohort, one venue — say which, and why ' +
      'it is limited. That smaller true version is the one to ship.',
    patterns: [
      /\blimited\s+(?:spots?|seats?|places?|availability|time)\b/gi,
      /\bonly\s+\d{1,5}\s+(?:left|remaining|spots?|seats?|places?)\b/gi,
      /\boffer ends\b|\bends (?:today|tonight|tomorrow|soon)\b|\bexpires (?:today|tonight|soon)\b/gi,
      /\bact now\b|\blast chance\b|\bhurry\b|\bdon'?t miss out\b|\bwhile supplies last\b/gi,
      /\bcountdown\b|\bspots? (?:are )?filling (?:up )?fast\b/gi,
    ],
  },
  {
    id: 'forward-looking-as-fact',
    label: 'a prediction written in the grammar of a fact',
    remedy:
      'Label it a projection in the sentence itself and state the assumptions it rests on, or move the ' +
      'figure to emberdoor-economics (business-case-analyst) and cite its artifact: growth writes the ' +
      'argument, economics writes the arithmetic. Written in the present tense this is not a forecast but ' +
      'a promise, and it will be read as one.',
    patterns: [
      /\bwill\s+(?:save|reduce|cut|double|triple|increase|eliminate|guarantee|earn you|make you|pay for itself)\b/gi,
      /\bis going to\s+(?:be|become|change|replace)\b/gi,
      /\byou will\s+(?:save|get|see|earn|gain)\b/gi,
      /\bby\s+20\d{2},?\s+(?:we|this|the market)\s+will\b/gi,
    ],
    accept: (text, at, len) => !LABELLED_PROJECTION.test(text.slice(Math.max(0, at - WINDOW), at + len + WINDOW)),
  },
];

/* ------------------------------------------------------ environmental claims */

/** The words are data with a source and a day: ../data/environmental-claims.json. null when it cannot be read. */
function environmentalTerms() {
  try {
    const list = JSON.parse(fs.readFileSync(new URL('../data/environmental-claims.json', import.meta.url), 'utf8'));
    const pattern = (terms) => {
      const words = terms.sort((a, b) => b.length - a.length)
        .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-\\s\u2010-\u2013]*').replace(/ /g, '[-\\s\u2010-\u2013]+').replace(/'/g, "['\u2019]").replace(/CO2/, 'CO[2\u2082]'));
      return new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    };
    const kinds = Object.entries(list.kinds).map(([id, k]) => ({ id, needs: k.needs, pattern: pattern([...k.read, ...k.added]), except: k.except ? pattern([...k.except]) : null }));
    return { kinds, expires: list.expires };
  } catch {
    return null;
  }
}

/**
 * A denial of the claim: "not", then only words that lead straight to it. Any other word in between ("not only", "never
 * been so", "non solo") makes it a claim, and "why not" is an invitation.
 */
const LEADS = 'a|an|the|yet|currently|be|to|claim|say|that|we|are|is|un|una|uno|ancora|sono|siamo|\u00e8|di|essere|dichiariamo|diciamo|che';
const NEGATED = new RegExp(`(?<!\\bwhy\\s)(?<!\\bperch\u00e9\\s)(?:(?<![\\p{L}])(?:not|never|non)|n['\u2019]t)\\s+(?:(?:${LEADS})\\s+){0,5}$`, 'iu');
/** Markup as blanks of the same length, so words split by a tag, by ** or by &nbsp; stand together and every place stays right. */
const withoutMarkup = (text) => text.replace(/<[^<>]{0,500}>|&nbsp;|&#160;|[*_`~]+/g, (m) => ' '.repeat(m.length));

/** What an inventory named in the copy is worth: null when it binds the claim, or what is wrong with it. */
function inventoryProblem(haystack, roots) {
  let problem = 'the copy names no inventory file';
  for (const m of haystack.matchAll(/[\w./-]{1,200}\.json\b/g)) {
    for (const root of roots) {
      let found;
      try {
        const file = fs.realpathSync(path.resolve(root, m[0].replace(/^\/+/, '')));
        if (!file.startsWith(fs.realpathSync(root) + path.sep)) continue;
        found = JSON.parse(readPlain(file));
      } catch { continue; }
      if (!isObject(found) || found.format !== 'emissions-inventory.1') continue;
      if (found.partial === false && found.code === 0) return null;
      problem = `the inventory ${m[0].slice(-60)} is partial: ${Number(found.computed)} of ${Number(found.rows)} rows`;
    }
  }
  return problem;
}

/** Findings for environmental claims. `haystack` is the whole copy: an Edit may leave the reference where it was. */
function scanEnvironment(text, haystack, roots) {
  const terms = environmentalTerms();
  const id = 'environmental-claim';
  if (!terms) return [{ rule: { id, label: 'the list of environmental claims could not be read', remedy: 'This plugin is damaged: reinstall it. Until then read the copy for claims about climate and environment yourself.' }, fragment: 'environmental-claims.json' }];
  const old = terms.expires < new Date().toISOString().slice(0, 10) ? ` The list of words was due for a new reading on ${terms.expires}.` : '';
  const out = [];
  const problem = inventoryProblem(haystack, roots);
  if (!problem) return out;
  for (const kind of terms.kinds) {
    // The text as written too: a claim can stand inside a tag, in an alt or a content attribute.
    const readings = [withoutMarkup(text), text].map((t) => (kind.except ? t.replace(kind.except, (m) => ' '.repeat(m.length)) : t));
    const claim = readings.flatMap((t) => [...t.matchAll(kind.pattern)].filter((m) => !NEGATED.test(t.slice(Math.max(0, m.index - 80), m.index))))[0];
    if (!claim) continue; // one per kind: the same inventory settles every one of them
    out.push({ rule: { id, label: `an environmental claim (${kind.id}) that no inventory backs: ${problem}`, remedy: `${kind.needs} Whether it may be said at all is a question for a person who knows the rules on such claims.${old}` }, fragment: excerpt(text, claim.index, claim[0].length) });
  }
  return out;
}

/**
 * Collect at most MAX_FINDINGS hits PER RULE. The cap is deliberately per rule rather than
 * global: a landing page carrying thirty unsourced percentages would otherwise exhaust a
 * global budget on rule one and never reach the fabricated testimonial underneath it, which
 * is the more damaging of the two.
 */
function scan(text) {
  const findings = [];
  const seen = new Set();
  for (const rule of RULES) {
    let taken = 0;
    for (const re of rule.patterns) {
      if (taken >= MAX_FINDINGS) break;
      for (const m of text.matchAll(re)) {
        const raw = m[0];
        if (!raw || typeof m.index !== 'number') continue;
        if (rule.accept && !rule.accept(text, m.index, raw.length)) continue;
        const fragment = excerpt(text, m.index, raw.length);
        const key = `${rule.id}:${fragment.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({ rule, fragment });
        taken += 1;
        if (taken >= MAX_FINDINGS) break;
      }
    }
  }
  return findings;
}

/** The match plus just enough sentence around it to be recognisable, on one line. */
function excerpt(text, at, len) {
  const from = Math.max(0, at - 24);
  const slice = text.slice(from, at + len + 48).replace(/\s+/g, ' ').trim();
  return slice.length > FRAGMENT_CHARS ? `${slice.slice(0, FRAGMENT_CHARS - 1)}…` : slice;
}

/* -------------------------------------------------------------- hook plumbing */

/**
 * Read stdin completely. readFileSync(0) is synchronous and reliable on POSIX pipes; the
 * async iterator is the Windows-safe fallback. Either way, failure yields '' rather than throwing.
 */
async function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    try {
      const chunks = [];
      for await (const chunk of process.stdin) chunks.push(chunk);
      return Buffer.concat(chunks).toString('utf8');
    } catch {
      return '';
    }
  }
}

/** A decision that does not arrive whole leaves a gate open: see writeAll. */
function emit(payload) {
  writeAll(1, JSON.stringify(payload));
  endHook(0);
}

/** The catch-all at the bottom of the file: deny when armed, silence otherwise. */
function denyOnCrash(err) {
  let policy = null;
  try {
    policy = claimPolicy(crashCwd);
  } catch {
    policy = { root: process.cwd(), off: false };
  }
  if (!policy || policy.off) silent();
  const name = String((err && err.name) || 'Error').replace(/[^\w]/g, '').slice(0, 40);
  const reason = `Emberdoor gate \`guard-claims\` failed (${name}) while checking this call, so it denied it instead of letting it through.\n` +
    'This is a defect in the gate. Tell the person running this session; see https://emberdoor.federicocalo.dev/en/reference/hooks/.\n';
  writeAll(2, reason);
  endHook(2);
}

let crashCwd = '';

function silent() {
  endHook(0);
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A payload-supplied name cut to an identifier's alphabet and length before it is quoted. */
const safeName = (v) => String(v).replace(/[^\w.-]/g, '').slice(0, 40);

/**
 * `{ input, problem }`: the parsed object, or `{}` with a description of why stdin could not
 * be read as one. Self-contained twin of emberdoor-core's readGateInput().
 */
async function readPayload() {
  const raw = (await readStdin()).trim();
  if (!raw) return { input: {}, problem: 'stdin was empty' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { input: {}, problem: 'stdin is not valid JSON' };
  }
  if (!isObject(parsed)) {
    const kind = parsed === null ? 'null' : Array.isArray(parsed) ? 'an array' : `a ${typeof parsed}`;
    return { input: {}, problem: `stdin is JSON ${kind}, not an object` };
  }
  joinContext = parsed;
  return { input: parsed, problem: null };
}

/**
 * The one deny this gate ever issues: its hook input was unreadable, so it cannot tell whether
 * the write is outbound copy. Exit 2 with the reason on stderr and nothing on stdout — the deny
 * channel Claude Code documents for PreToolUse (https://code.claude.com/docs/en/hooks, "Exit
 * code 2" and "PreToolUse decision control": exit 2 "routes the same way as deny", stderr is the
 * reason) and the one other harnesses that import .claude/ hooks understand. The same channel
 * and wording as emberdoor-core's failClosed(), duplicated because this plugin imports nothing
 * from emberdoor-core. Only top-level field NAMES are quoted, never a value.
 */
function denyUnreadable(root, problem, input) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'unreadable-input', hook: 'guard-claims' });
  const keys = Object.keys(isObject(input) ? input : {}).map(safeName).filter(Boolean).slice(0, 12);
  const reason = `Emberdoor gate \`guard-claims\` denied this tool call because its hook input was unreadable: ${problem}.\n` +
    'A gate that cannot see what it is gating fails closed instead of letting the call through.\n' +
    (keys.length ? `Top-level fields received: ${keys.join(', ')}.\n` : '') +
    'Claude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks ' +
    '(its payload is not the Claude Code shape), Emberdoor\'s gates do not support that tool yet. ' +
    'Tell the person running this session; what they can do is described at https://emberdoor.federicocalo.dev/en/reference/hooks/.\n';
  writeAll(2, reason);
  endHook(2);
}

/** Same defaults and same file as the kernel: `config.json` in a state folder. */
function readConfig(file) {
  try {
    const raw = JSON.parse(readPlain(file));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** An override applies only while it is unexpired; one with no expiry never applied at all. */
function overridden(file, gateId) {
  try {
    const all = JSON.parse(readPlain(file));
    const entry = (all.overrides || []).find((o) => o && o.gate === gateId);
    if (!entry || typeof entry.expires !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.expires)) return false;
    const at = Date.parse(entry.expires); // 31 February parses, as 3 March
    if (Number.isNaN(at) || !new Date(at).toISOString().startsWith(entry.expires)) return false;
    return entry.expires >= new Date().toISOString().slice(0, 10);
  } catch {
    return false;
  }
}

/**
 * The `.emberdoor/` directories governing `cwd`, nearest first — the self-contained twin of
 * emberdoor-core's policyChain(). Every ancestor up to the OUTERMOST one holding a `.git` takes
 * part, so a nested `.git` (`mkdir x/.git`, a submodule, a nested clone) cannot resolve the gate
 * to a root with no `.emberdoor/` and switch it off (appsec review of 0873b87, 2026-12-05). With no
 * `.git` above, only the nearest `.emberdoor/` does, as before.
 */
function policyChain(cwd) {
  const start = path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const ancestors = [];
  for (let dir = start; ; dir = path.dirname(dir)) {
    ancestors.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  let top = -1;
  ancestors.forEach((d, i) => { if (fs.existsSync(path.join(d, '.git'))) top = i; });
  if (top === -1) {
    const nearest = ancestors.find(hasState);
    return nearest ? [nearest] : [];
  }
  return ancestors.slice(0, top + 1).filter(hasState);
}

/**
 * `{ root, off }` for this gate, or null before `emberdoor init`. Same invariant as
 * emberdoor-core's gatePolicy(): `root` (overrides, metrics) is the nearest `.emberdoor/` with a
 * config.json; the gate is off only when EVERY governing config.json switches it off, so nothing
 * planted below an initialised project, and nothing set above an inner one, can disarm it.
 */
function claimPolicy(cwd) {
  const chain = policyChain(cwd);
  if (!chain.length) return null;
  const configured = chain.filter((d) => fs.existsSync(path.join(stateBase(d), 'config.json')));
  const root = configured[0] || chain[0];
  // Every governing state folder votes, each one of a level that has several (state-folders.mjs);
  // one with no config.json counts as defaults (armed).
  const cfgs = chain.flatMap((d) => stateFiles(d, 'config.json')).map((file) => readConfig(file));
  const off = cfgs.every((c) => c.enforcement === 'off' || (c.growth && c.growth.claimGuard === false));
  return { root, chain, off };
}

// M100 join keys, as emberdoor-core's recordMetric adds them (REQ-BENCH-E-001); self-contained twin.
let joinContext = {};
// The NAME rule of emberdoor-core's recorder (lib/emberdoor.mjs says why): a name is kept whole, or stored
// as `other`. An e-mail address or a path is never a name.
const joinText = (v) => {
  if (typeof v !== 'string' || v === '') return '';
  return /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?(?!-|[A-Za-z]--)[A-Za-z0-9_][A-Za-z0-9._:-]{0,127}$/.test(v) ? v : 'other';
};
function joinKeys(root) {
  // readConfig reads a plain file only: a pipe in its place would hold the hook. A value from the
  // project reaches the log only when it is one of the known levels.
  const level = readConfig(path.join(stateBase(root), 'config.json')).enforcement;
  const enforcement = ['off', 'warn', 'gate'].includes(level) ? level : 'gate';
  let version = 'unknown';
  try { version = JSON.parse(fs.readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8')).version; } catch { /* unknown */ }
  return {
    session: joinText(joinContext.session_id) || 'none',
    agentType: joinText(joinContext.agent_type) || 'main',
    toolUseId: joinText(joinContext.tool_use_id) || 'none',
    rulesetVersion: `emberdoor-growth@${version}`,
    enforcement,
  };
}

// M100: this hook times itself as emberdoor-core's hooks do (lib/emberdoor.mjs installHookTimer):
// one `hook_timing` event, hook name, tool name, exit code and duration only.
let timedRoot = '';
process.once('exit', (code) => {
  try {
    if (!timedRoot) return;
    if (readConfig(path.join(stateBase(timedRoot), 'config.json')).hookTiming === false) return;
    recordMetric(timedRoot, {
      kind: 'hook_timing', hook: 'guard-claims', event: joinText(joinContext.hook_event_name) || 'unknown',
      tool: joinText(joinContext.tool_name) || 'none', exit: typeof code === 'number' ? code : 0,
      duration_ms: Math.round(performance.now() * 10) / 10,
    });
  } catch { /* telemetry must never break a session */ }
});

function recordMetric(root, event) {
  try {
    const keys = typeof event.kind === 'string' && event.kind.startsWith('gate_') ? joinKeys(root) : {};
    // Counts and ids only, as emberdoor-core's recordMetric (M100 review F4): a path becomes a hash.
    if (typeof event.file === 'string') {
      const { file: rel, ...rest } = event;
      event = { ...rest, fileHash: crypto.createHash('sha256').update(rel).digest('hex').slice(0, 16) };
    }
    // As emberdoor-core's recordMetric (M100 review F7, F15): timings in their own file. safeAppend
    // skips a log that is a link or not a plain file, and never waits on one.
    const name = event.kind === 'hook_timing' ? 'timings.jsonl' : 'events.jsonl';
    safeAppend(root, path.join(stateBase(root), 'metrics', name), `${JSON.stringify({ ts: new Date().toISOString(), ...keys, ...event })}\n`);
  } catch {
    /* telemetry must never break a session */
  }
}

/**
 * The text about to enter the file, per tool. Verified against the tool schemas in
 * Claude Code 2.1.250:
 *   Write — { file_path, content }
 *   Edit  — { file_path, old_string, new_string, replace_all }, and a batch form
 *           { file_path, edits: [{ old_string, new_string, replace_all }] }
 * For an Edit only the newly introduced lines count: an existing claim being re-indented is
 * not a new claim, and re-asking about it every time trains the user to click through.
 */
function newText(toolName, ti) {
  if (toolName === 'Write') return typeof ti.content === 'string' ? ti.content : '';
  if (toolName !== 'Edit') return '';
  const pairs = Array.isArray(ti.edits)
    ? ti.edits.filter((e) => e && typeof e === 'object')
    : [{ old_string: ti.old_string, new_string: ti.new_string }];
  const added = [];
  for (const e of pairs) {
    if (typeof e.new_string !== 'string') continue;
    const before = new Set(String(e.old_string ?? '').split('\n').map((l) => l.trim()));
    for (const line of e.new_string.split('\n')) {
      if (!before.has(line.trim())) added.push(line);
    }
  }
  return added.join('\n');
}

/* -------------------------------------------------------------------- main */

try {
  const { input, problem: parseProblem } = await readPayload();
  crashCwd = typeof input.cwd === 'string' ? input.cwd : '';
  const toolName = typeof input.tool_name === 'string' ? input.tool_name : null;
  const ti = isObject(input.tool_input) ? input.tool_input : null;
  // What this gate needs to place the write: a payload naming the tool and the file. Without
  // them it is unreadable, never "nothing to check" (Hazard H1, 2026-12-05).
  // This hook is registered on PreToolUse alone, so any other event name means a harness re-wired
  // it with a payload of its own (Gemini's BeforeTool, Copilot's preToolUse). That is unreadable,
  // not "not my business": the silent exit here let such payloads through (appsec review of
  // 0873b87).
  const problem = parseProblem
    || (typeof input.hook_event_name === 'string' && input.hook_event_name !== 'PreToolUse'
      ? `hook_event_name is "${safeName(input.hook_event_name)}", not PreToolUse` : null)
    || (toolName === null ? 'tool_name is missing or not a string' : null)
    || (toolName !== 'Write' && toolName !== 'Edit' ? null
      : !ti ? 'tool_input is missing or not an object'
        : typeof ti.file_path !== 'string' ? 'tool_input.file_path is missing or not a string' : null);
  if (!problem && toolName !== 'Write' && toolName !== 'Edit') silent();

  // Opt-in, kernel convention: nothing happens until `emberdoor init` created `.emberdoor/`.
  const policy = claimPolicy(typeof input.cwd === 'string' ? input.cwd : '');
  if (!policy || policy.off) silent();
  const { root } = policy;
  timedRoot = root;
  // An override counts only when every governing .emberdoor/ has it: a planted nested
  // overrides.json must not suspend the gate on its own (review of c50b36c).
  if (policy.chain.flatMap((d) => stateFiles(d, 'overrides.json')).every((file) => overridden(file, GATE))) silent();
  if (problem) denyUnreadable(root, problem, input);

  const file = ti.file_path;
  if (!file) silent();
  // In scope relative to ANY governing root: a planted nested `.emberdoor/` must not move the
  // outer project's outbound copy out of scope.
  const rels = policy.chain.map((d) => path.relative(d, path.resolve(d, file)).replace(/\\/g, '/'));
  const rel = rels.find(inScope);
  if (!rel) silent();
  // In scope, the text about to land must be readable as well: a Write without a string
  // `content`, or an Edit with neither `new_string` nor an `edits` batch, would scan as empty.
  if (toolName === 'Write' ? typeof ti.content !== 'string' : typeof ti.new_string !== 'string' && !Array.isArray(ti.edits)) {
    denyUnreadable(root, toolName === 'Write' ? 'tool_input.content is missing or not a string on a Write'
      : 'tool_input.new_string is missing or not a string on an Edit', input);
  }

  // No minimum length. An earlier draft skipped anything under 20 characters, which made the
  // hook silent on "Trusted by Google" (17 chars) — a fabricated endorsement, the single most
  // damaging thing this gate exists to catch, and the shortest.
  const text = newText(toolName, ti).slice(0, MAX_SCAN);
  if (!text) silent();

  let haystack = text;
  if (toolName === 'Edit') try { haystack += `\n${readPlain(path.resolve(root, file)).slice(0, MAX_SCAN)}`; } catch { /* a new file: only the new text */ }
  const findings = [...scan(text), ...scanEnvironment(text, haystack, policy.chain)];
  if (!findings.length) silent();

  // One finding per rule first, so five slots never all go to the same rule.
  const byRule = new Map();
  for (const f of findings) if (!byRule.has(f.rule.id)) byRule.set(f.rule.id, f);
  const chosen = [...byRule.values()];
  for (const f of findings) {
    if (chosen.length >= MAX_FINDINGS) break;
    if (!chosen.includes(f)) chosen.push(f);
  }
  const shown = chosen.slice(0, MAX_FINDINGS);

  recordMetric(root, { kind: 'gate_escalated', gate: GATE, file: rel, findings: shown.map((f) => f.rule.id) });

  const body = shown
    .map((f, i) => `${i + 1}. [${f.rule.id}] ${f.rule.label}\n   Found: "${f.fragment}"\n   Publishable when: ${f.rule.remedy}`)
    .join('\n\n');

  emit({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason:
        `Emberdoor growth gate \`${GATE}\` — ${shown.length} substantiation risk${shown.length === 1 ? '' : 's'} ` +
        `in outbound copy at \`${rel}\`.\n` +
        'Advisory, not a block: approve if each one already cites evidence that exists in this repository.\n\n' +
        `${body}\n\n` +
        'Retracting a published claim costs more than cutting an unpublished one.\n' +
        `To suspend this gate with a recorded reason and an expiry, add to \`${stateName(root)}/overrides.json\`:\n` +
        `{"overrides":[{"gate":"${GATE}","reason":"<why>","expires":"<YYYY-MM-DD>"}]}\n` +
        `An entry with no \`expires\` is ignored, by the same kernel rule that governs every Emberdoor gate. ` +
        `To turn it off permanently instead, set \`{"growth":{"claimGuard":false}}\` in \`${stateName(root)}/config.json\`.`,
    },
  });
} catch (err) {
  if (isHookEnd(err)) throw err;
  // An unforeseen error. hooks.json marks this entry `onFailure: "block"`, so letting it crash
  // would block even an uninitialised project; and silence here, in a project where the gate is
  // on, is the gate failing open. So: armed means deny, not armed means no opinion.
  denyOnCrash(err);
}
