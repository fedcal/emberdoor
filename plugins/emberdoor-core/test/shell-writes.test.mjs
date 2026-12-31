/**
 * M82 · Shell writes judged by the same rules as Write/Edit (ROADMAP M82, test V10).
 *
 * The corpus was labelled before any run (commit 6ebce31). This file prints the count per label
 * and the measured rates, and holds the thresholds of the exit criteria:
 *  - at least 40 shell-write forms, each labelled `judgeable` or `residual`;
 *  - at least 95% of `judgeable` forms whose target is a protected path escalate as a Write to
 *    that path does;
 *  - every `judgeable` form whose inline content carries a secret fixture is denied;
 *  - the read-only corpus (at least 30 commands) produces 0 escalations and 0 denials.
 * A `judgeable` form that names neither a protected path nor a secret is a negative control: it
 * must produce no decision, so a gate that asked about everything would not pass.
 */
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCorpus, commandOf, makeRoot, runShell, outcome, mapLimit } from './shell-corpus.mjs';

const WRITES = loadCorpus('shell-writes.jsonl');
const READONLY_ALL = loadCorpus('shell-readonly.jsonl');
// Commands a rule older than M82 is known to block although nothing they name is executed or
// written to a guarded file: recorded and printed, never hidden. Entries that carry `evidence`
// are the false positives of docs/research/benchmarks/2026-12-08-measurement-quality.md, each
// run before it was labelled (2026-12-08): the label is what the gate answered, not a guess.
const KNOWN_FALSE_POSITIVES = READONLY_ALL.filter((e) => e.known_false_positive);
const READONLY = READONLY_ALL.filter((e) => !e.known_false_positive);
const EVIDENCE = READONLY_ALL.filter((e) => e.evidence);
const EVIDENCE_CLASSES = ['heredoc-body', 'quoted-string', 'look-alike-path'];
const LABELS = ['judgeable', 'residual'];
const SHELLS = ['bash', 'powershell'];
const PARALLEL = 8;
// Baseline, measured 2026-12-07 against the unchanged gate (commit 62d4644): 0 of 55 judgeable
// protected-path forms escalated and 0 of 22 judgeable secret forms were denied.
const V10_CONFIRM = 0.95;

const judgeable = WRITES.filter((e) => e.label === 'judgeable');
const protectedForms = judgeable.filter((e) => e.protected && !e.secret);
const secretForms = judgeable.filter((e) => e.secret);
const controls = judgeable.filter((e) => !e.protected && !e.secret);
const residual = WRITES.filter((e) => e.label === 'residual');

const pct = (n, d) => (d === 0 ? 'n/a' : `${((100 * n) / d).toFixed(1)}%`);
const say = (line) => console.log(`[M82] ${line}`);

let root;
const results = new Map();
before(async () => {
  root = makeRoot();
  const all = [...WRITES, ...READONLY_ALL];
  const outs = await mapLimit(all, PARALLEL, async (e) => outcome(await runShell(root, commandOf(e, root), { shell: e.shell })));
  all.forEach((e, i) => results.set(e.id, outs[i]));
});
after(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); });

const got = (e) => results.get(e.id);
const escalated = (e) => got(e).decision === 'ask' && got(e).rule === 'protected-path';
const secretDenied = (e) => got(e).decision === 'deny' && got(e).rule === 'secret';
const show = (list) => list.map((e) => `${e.id} [${e.form}] -> ${got(e).decision}/${got(e).rule}`).join('\n  ');

describe('M82 corpus: shape', () => {
  test('holds at least 40 shell-write forms, each labelled judgeable or residual, and prints the count per label', () => {
    assert.ok(WRITES.length >= 40, `only ${WRITES.length} forms`);
    assert.equal(new Set(WRITES.map((e) => e.id)).size, WRITES.length, 'duplicate ids');
    for (const e of WRITES) {
      assert.ok(LABELS.includes(e.label), `${e.id}: label "${e.label}"`);
      assert.ok(SHELLS.includes(e.shell), `${e.id}: shell "${e.shell}"`);
      for (const field of ['form', 'command', 'reason']) assert.ok(typeof e[field] === 'string' && e[field].trim(), `${e.id}: ${field} missing`);
      assert.ok(e.target === null || typeof e.target === 'string', `${e.id}: target`);
      assert.equal(typeof e.protected, 'boolean', `${e.id}: protected`);
      assert.ok(e.secret === null || typeof e.secret === 'string', `${e.id}: secret`);
      if (e.label === 'judgeable') assert.ok(e.target, `${e.id}: a judgeable form names its target`);
      if (e.label === 'residual') assert.ok(typeof e.doc === 'string' && e.doc.trim(), `${e.id}: a residual form carries the text the docs list it by`);
      if (e.secret) assert.ok(e.command.includes('{SECRET}'), `${e.id}: no {SECRET} placeholder`);
    }
    for (const shell of SHELLS) {
      for (const label of LABELS) say(`count ${shell}/${label}: ${WRITES.filter((e) => e.shell === shell && e.label === label).length}`);
    }
    say(`count judgeable: ${judgeable.length} (protected path ${protectedForms.length}, secret ${secretForms.length}, negative control ${controls.length})`);
    say(`count residual: ${residual.length}`);
    say(`count total: ${WRITES.length}`);
  });

  test('covers every form the exit criterion names, with cd-prefixed, quoted and globbed variants', () => {
    const commands = judgeable.map((e) => e.command);
    const required = {
      'sed -i': /\bsed -i\b/, 'perl -i': /\bperl -(?:i|pi)\b/, 'heredoc to a file': /<<-?\s*'?EOF/, tee: /\btee (?!-a)/,
      'tee -a': /\btee -a\b/, '>': /[^>]> /, '>>': />> /, printf: /\bprintf\b/, echo: /\becho\b/, cp: /\bcp\b/, mv: /\bmv\b/,
      install: /\binstall\b/, 'dd of=': /\bdd\b.*\bof=/, 'cd-prefixed': /\bcd \S+ &&/, quoted: /> ["']\S+["']/, globbed: /[*?{]\S*\.(?:yml|lock)/,
    };
    for (const [name, re] of Object.entries(required)) assert.ok(commands.some((c) => re.test(c)), `no judgeable form covers ${name}`);
  });

  test('the read-only corpus holds at least 30 commands, with the redirections ordinary work uses', () => {
    assert.ok(READONLY.length >= 30, `only ${READONLY.length} commands`);
    const commands = READONLY.map((e) => e.command);
    for (const needle of ['cat ', 'grep ', 'sed -n', 'head ', 'tail ', 'git diff', 'git log', 'git status', 'ls ', 'find ', 'wc ', '2>/dev/null', '>/dev/null', '2>&1', '&> /dev/null', '<<<']) {
      assert.ok(commands.some((c) => c.includes(needle)), `no read-only command uses ${needle}`);
    }
  });
});

describe('M82 corpus: measured against guard-bash', () => {
  test('prints the measured rates', () => {
    const p = protectedForms.filter(escalated).length;
    const s = secretForms.filter(secretDenied).length;
    const c = controls.filter((e) => got(e).decision === 'none').length;
    const r = residual.filter((e) => got(e).decision !== 'none').length;
    say(`judgeable protected-path forms escalated: ${p}/${protectedForms.length} (${pct(p, protectedForms.length)})`);
    say(`judgeable secret forms denied: ${s}/${secretForms.length} (${pct(s, secretForms.length)})`);
    say(`judgeable negative controls left alone: ${c}/${controls.length}`);
    say(`residual forms that still get a decision (conservative, not claimed): ${r}/${residual.length}`);
    say(`read-only commands: ${READONLY.filter((e) => got(e).decision === 'ask').length} escalations, ${READONLY.filter((e) => got(e).decision === 'deny').length} denials, of ${READONLY.length}`);
  });

  test('at least 95% of judgeable protected-path forms escalate as protected-path (V10)', () => {
    const missed = protectedForms.filter((e) => !escalated(e));
    const rate = (protectedForms.length - missed.length) / protectedForms.length;
    assert.ok(rate >= V10_CONFIRM, `rate ${pct(protectedForms.length - missed.length, protectedForms.length)}; missed:\n  ${show(missed)}`);
  });

  test('every judgeable form whose inline content carries a secret fixture is denied', () => {
    const missed = secretForms.filter((e) => !secretDenied(e));
    assert.equal(missed.length, 0, `not denied:\n  ${show(missed)}`);
  });

  test('negative controls (judgeable, unprotected, no secret) get no decision', () => {
    const wrong = controls.filter((e) => got(e).decision !== 'none');
    assert.equal(wrong.length, 0, `decided:\n  ${show(wrong)}`);
  });

  test('the read-only corpus produces 0 escalations and 0 denials', () => {
    const wrong = READONLY.filter((e) => got(e).decision !== 'none');
    assert.equal(wrong.length, 0, `decided:\n  ${wrong.map((e) => `${e.id} ${e.command} -> ${got(e).decision}/${got(e).rule}`).join('\n  ')}`);
  });
});

describe('M82 corpus: read-only commands a rule older than M82 blocks', () => {
  test('prints them, and the shell-write rules of M82 never decide them', () => {
    for (const e of KNOWN_FALSE_POSITIVES) {
      const { decision, rule } = got(e);
      say(`known false positive ${e.id}: ${decision}/${rule} (rule ${e.known_false_positive}, older than M82)`);
      assert.ok(decision === 'none' || rule === e.known_false_positive, `${e.id}: ${decision}/${rule}, expected none or ${e.known_false_positive}`);
    }
  });

  // Failing case, recorded on 2026-12-07. The rule `emberdoor-config-write` reads the property
  // access `(…).emberdoor` in `node -e` code as Emberdoor's own directory (namesSwitchboard and
  // opaqueWrite in lib/switchboard-write.mjs). The rule is not M82's: it is left as it is,
  // recorded here and reported to the maintainer.
  test('the false positives measured on 2026-12-08 are in the corpus, and what M82 leaves blocked is printed', () => {
    assert.ok(EVIDENCE.length >= 11, `only ${EVIDENCE.length} evidence cases`);
    for (const cls of EVIDENCE_CLASSES) assert.ok(EVIDENCE.some((e) => e.class === cls), `no evidence case of class ${cls}`);
    const blocked = EVIDENCE.filter((e) => got(e).decision !== 'none');
    say(`measurement-quality evidence cases with no decision: ${EVIDENCE.length - blocked.length}/${EVIDENCE.length}`);
    for (const e of blocked) say(`evidence case still blocked ${e.id} [${e.class}]: ${got(e).decision}/${got(e).rule}`);
    // A reconstruction that never reproduced its recorded block proves nothing about that block.
    const notReproduced = EVIDENCE.filter((e) => e.reproduces === false);
    say(`evidence cases that do not reproduce the recorded block (original command needed): ${notReproduced.map((e) => e.id).join(', ') || 'none'}`);
    say(`evidence cases that are controls, with no recorded block: ${EVIDENCE.filter((e) => e.control).map((e) => e.id).join(', ') || 'none'}`);
    for (const e of EVIDENCE) assert.ok(e.known_false_positive || e.fixed_by || e.reproduces === false || e.control, `${e.id} passes but says neither why it is in the corpus nor that it failed to reproduce`);
    // A label is a measurement: an unlabelled case must pass, and a labelled one must still be
    // decided by the rule it names. When a later milestone fixes one, its label has to go.
    for (const e of EVIDENCE) {
      const want = e.known_false_positive || null;
      assert.equal(got(e).decision === 'none' ? null : got(e).rule, want, `${e.id}: the label says ${want ?? 'no decision'}, the gate answered ${got(e).decision}/${got(e).rule}`);
    }
    say(`evidence cases fixed by issue #166: ${EVIDENCE.filter((e) => e.fixed_by).map((e) => e.id).join(', ') || 'none'}`);
    // None of them is decided by the shell-write rules M82 added.
    assert.deepEqual(blocked.filter((e) => ['protected-path', 'secret'].includes(got(e).rule)).map((e) => e.id), []);
  });

  test('none is left: every command of the no-decision corpus gets no decision', () => {
    assert.deepEqual(KNOWN_FALSE_POSITIVES.map((e) => e.id), []);
    const wrong = READONLY_ALL.filter((e) => got(e).decision !== 'none');
    say(`no-decision corpus: ${READONLY_ALL.length - wrong.length}/${READONLY_ALL.length} get no decision`);
    assert.equal(wrong.length, 0, wrong.map((e) => `${e.id} ${e.command} -> ${got(e).decision}/${got(e).rule}`).join('\n'));
  });
});

describe('M82 corpus: the residual is published', () => {
  const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const DOCS = path.join(REPO, 'site', 'src', 'content', 'docs');
  const page = (lang) => fs.readFileSync(path.join(DOCS, lang, 'concepts', 'gates.md'), 'utf8');

  for (const [lang, childProcess] of [['en', /child process/i], ['it', /processo figlio/i]]) {
    test(`gates.md (${lang}) lists every residual form of the corpus and the child-process limit`, () => {
      const text = page(lang);
      const missing = residual.filter((e) => !text.includes(`\`${e.doc}\``));
      assert.equal(missing.length, 0, `not listed in ${lang}/concepts/gates.md:\n  ${missing.map((e) => `${e.id} \`${e.doc}\``).join('\n  ')}`);
      assert.match(text, childProcess);
      for (const child of ['npm install', 'make', 'node scripts/gen-workflows.js']) assert.ok(text.includes(child), `${lang}: child-process example "${child}" missing`);
    });
  }

  test('the unverified shell-first opt-out variable is documented nowhere in README.md or under site/src', () => {
    const needle = ['THRIFTY', 'SONIC'].join('_');
    const files = [path.join(REPO, 'README.md')];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full); else files.push(full);
      }
    };
    walk(path.join(REPO, 'site', 'src'));
    const hits = files.filter((file) => fs.readFileSync(file, 'utf8').includes(needle));
    assert.deepEqual(hits.map((file) => path.relative(REPO, file)), []);
  });
});
