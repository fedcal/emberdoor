/**
 * The gate between two waves, evaluated (ROADMAP M111, REQ-CONS-ORG-017): until now nobody but the orchestrator
 * said that a gate had passed. Node standard library only. It writes nothing. A key of the kind `script` runs a check
 * of one of our plugins, of the same release: only data/playbook-gates.json names one, never a project.
 *
 *   gateRules()                        data/playbook-gates.json
 *   projectGates(root)                 { gates, problems }: ours, and the keys of the project in .emberdoor/gates.json
 *   gateKeys(yaml), unsignedKeys(yaml) the keys that a playbook uses, and those nobody in the wave signs, for scripts/validate-assets.mjs
 *   playbookWaves(yaml)                [{ id, gate: [key], tasks: [{ agent, contract, signs }], perFinding }]
 *   evaluateGate(root, gate, wave)     [{ key, state: pass | fail | could-not-measure | question, why }]
 *   uncheckedNotes(root)               what a plugin that is off would have checked in every wave, as sentences
 *
 * A key with `everyWaveWith` holds for every wave of a project that keeps one of those registers: a country that is new, or that
 * nobody covers, does not wait for the playbook about countries. With its plugin off such a key holds nothing, unless the plan names it.
 *
 * A wave with no artifact passes nothing: no evidence is not a pass. A key that nobody registered is a question for the
 * person, not a failure: a plan may have conditions of its own.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { assess, isReview, isSerious, signer, witnesses } from './engagement-reviews.mjs';
import { reviewMatrix } from './engagement-rules.mjs';
import { invalidArtifacts, readWave } from './engagement-state.mjs';
import { enabledPluginNames, sameRelease } from './plugins.mjs';
import { entry, readText, why as reason } from './read-whole.mjs';
import { rowsFile } from './register-rows.mjs';
import { isFilled, isObject, show } from './register-values.mjs';
import { readReceipts, receiptProblems } from './receipt.mjs';
import { runGit } from './safe-git.mjs';

export const gateRules = () => JSON.parse(fs.readFileSync(new URL('../data/playbook-gates.json', import.meta.url), 'utf8')).gates;

/** A project adds keys that a named agent answers. It cannot compute one, and it cannot say what one of ours means. */
export function projectGates(root) {
  const ours = gateRules();
  const file = path.join(paths(root).base, 'gates.json');
  const say = (m) => `.emberdoor/gates.json: ${m}`;
  let own;
  try {
    if (!entry(file)) return { gates: ours, problems: [] };
    own = JSON.parse(readText(file).replace(/^\uFEFF/, ''))?.gates;
  } catch (e) { return { gates: ours, problems: [say(`cannot be read (${e instanceof SyntaxError ? 'not JSON' : reason(e)})`)] }; }
  if (!isObject(own)) return { gates: ours, problems: [say('must hold an object with "gates"')] };
  const wrong = ([key, g]) => {
    if (Object.hasOwn(ours, key)) return `${key} is one of ours`;
    return isObject(g) && g.kind === 'attested' && /^[a-z0-9-]+:[a-z0-9-]+$/.test(g.by ?? '') && isFilled(g.says) ? null : `${show(key)} needs "kind": "attested", "by": "plugin:agent" and "says"`;
  };
  const all = Object.entries(own);
  return { gates: { ...ours, ...Object.fromEntries(all.filter((x) => !wrong(x))) }, problems: all.map(wrong).filter(Boolean).map(say) };
}

/** The keys under each `gate:` line, by their indentation: playbooks are plain YAML of our own. */
export function gateKeys(yaml) {
  const keys = new Set();
  let depth = null;
  for (const text of yaml.split(/\r?\n/)) {
    if (!text.trim() || text.trim().startsWith('#')) continue;
    const at = text.length - text.trimStart().length;
    if (depth !== null && at <= depth) depth = null;
    if (depth !== null) keys.add(text.trim().split(':')[0]);
    else if (/^(- )?gate:\s*$/.test(text.trim())) depth = at;
  }
  return [...keys];
}

/** The waves of a playbook. It reads the shape of references/playbook-format.md, not YAML at large. */
export function playbookWaves(yaml) {
  const waves = [];
  let inGate = false;
  for (const text of yaml.split(/\r?\n/)) {
    const said = text.trim();
    if (!said || said.startsWith('#')) continue;
    const depth = text.length - text.trimStart().length;
    if (depth === 0 && waves.length) break;
    const [, key, value] = /^(?:- )?([\w-]+):\s*(.*)$/.exec(said) ?? [];
    if (depth === 2 && said.startsWith('- id:')) { waves.push({ id: value, gate: [], tasks: [], perFinding: false }); inGate = false; continue; }
    const wave = waves.at(-1);
    if (!wave || !key) continue;
    if (depth === 4) { inGate = key === 'gate'; if (key === 'parallel_per_finding') wave.perFinding = true; continue; }
    if (inGate) wave.gate.push(key);
    else if (key === 'agent') wave.tasks.push({ agent: value, contract: null, signs: [] });
    else if (key === 'contract' && wave.tasks.length) wave.tasks.at(-1).contract = value;
    else if (key === 'signs' && wave.tasks.length) wave.tasks.at(-1).signs = value.replace(/[[\]]/g, '').split(',').map((k) => k.trim()).filter(Boolean);
  }
  return waves;
}

/** A key that an agent answers is answered only when that agent is in the wave and is told to sign it. */
export function unsignedKeys(yaml) {
  const rules = gateRules();
  return playbookWaves(yaml).flatMap((w) => w.gate.filter((k) => rules[k]?.kind === 'attested').flatMap((k) => {
    const name = rules[k].by.split(':')[1];
    return w.tasks.some((t) => t.agent === name && t.signs.includes(k)) ? [] : [`the wave ${w.id} has the gate key ${k}, and no task of ${name} in it says that it signs it`];
  }));
}

const pass = (why) => ({ state: 'pass', why });
const fail = (why) => ({ state: 'fail', why });
const unknown = (why) => ({ state: 'could-not-measure', why });
const all = (bad, good) => (bad.length ? fail(bad.join('; ')) : pass(good));
const docsOf = (files) => files.flatMap((f) => f.docs.map((d) => ({ f, d })));
/** The findings of a wave: files of their own, and those inside a review. */
const findingsOf = (files) => docsOf(files).flatMap(({ f, d }) => (d.schema === 'finding.v1' ? [{ f, d }] : isReview(d) && Array.isArray(d.findings) ? d.findings.filter(isObject).map((x) => ({ f, d: { ...x, producedBy: x.producedBy ?? d.producedBy, schema: 'finding.v1' } })) : []));
const nameOf = ({ f, d }) => `${f.file} ${d.id ?? ''}`.trim();

/** The serious findings that are still open, and those their author passed afterwards with nobody seeing who wrote it. */
function openSerious(files, seen) {
  const states = findingsOf(files).filter(({ d }) => isSerious(d)).map(({ f, d }) => {
    const mine = docsOf(files).filter((x) => isReview(x.d) && signer(x.d.producedBy).name === signer(d.producedBy).name).sort((a, b) => a.f.at - b.f.at).at(-1);
    const seenBy = mine && (seen.get(`${mine.f.file} ${mine.f.sha256}`) ?? []).some((e) => signer(e.observed).name === signer(d.producedBy).name);
    const passed = mine && mine.f.at > f.at && mine.d.verdict !== 'block';
    return { name: nameOf({ f, d }), state: !passed ? 'open' : seenBy ? 'closed' : 'unseen' };
  });
  const names = (state) => states.filter((s) => s.state === state).map((s) => s.name);
  return { open: names('open'), unseen: names('unseen') };
}

/** The newest receipt of any session. One of another commit says nothing about this one. */
function tests(root) {
  const base = path.join(paths(root).scratch, 'receipts');
  let sessions = [];
  try { sessions = fs.readdirSync(base); } catch { /* none was ever kept */ }
  const newest = sessions.flatMap((s) => readReceipts(root, s)).map((r) => r.receipt).filter((r) => isObject(r) && !receiptProblems(r).length).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).at(-1);
  if (!newest) return unknown('no receipt of a verification is kept');
  let head;
  try { head = String(runGit(root, ['rev-parse', 'HEAD'])).trim(); } catch { return unknown('git cannot name this commit'); }
  if (!newest.git?.commit || !head.startsWith(newest.git.commit)) return unknown('the newest receipt is of another commit');
  const last = newest.commands.filter((c) => c.kind === 'test').at(-1);
  if (!last || last.exitCode === null || last.startedAfterLastEdit !== true) return unknown('the newest receipt holds no test run after the last edit');
  return last.exitCode === 0 ? pass(`${last.command}: 0`) : fail(`${last.command}: ${last.exitCode}`);
}

const COMPUTED = {
  all_artifacts_valid: ({ wave, files }) => all(invalidArtifacts([wave]), `${docsOf(files).length} artifacts`),
  every_signal_has_a_disposition: ({ files }) => { const s = docsOf(files).filter((x) => x.d.schema === 'signal.v1'); return all(s.filter((x) => !isObject(x.d.disposition)).map(nameOf), `${s.length} signals`); },
  requirements_have_acceptance_criteria: ({ files }) => {
    const r = docsOf(files).filter((x) => x.d.schema === 'requirement.v1');
    return r.length ? all(r.filter((x) => !x.d.acceptanceCriteria?.length).map(nameOf), `${r.length} requirements`) : unknown('no requirement.v1 is in the wave');
  },
  every_finding_has_a_failure_scenario: ({ files }) => all(findingsOf(files).filter((x) => !isFilled(x.d.failureScenario)).map(nameOf), `${findingsOf(files).length} findings`),
  no_critical_or_high_findings_open: ({ files, seen }) => {
    const { open, unseen } = openSerious(files, seen);
    const later = unseen.length ? `${unseen.join('; ')}: passed afterwards, and no hook saw who wrote it` : '';
    return open.length || !later ? all([...open, ...(open.length && later ? [later] : [])], `${findingsOf(files).length} findings`) : unknown(later);
  },
  only_unrefuted_findings_advance: ({ files }) => {
    const found = findingsOf(files);
    const refuted = found.filter((x) => x.d.verdict === 'refuted').map(nameOf);
    return all(found.filter((x) => !x.d.verdict).map((x) => `${nameOf(x)} has no verdict`), `${found.length} findings${refuted.length ? `; refuted, they go no further: ${refuted.join(', ')}` : ''}`);
  },
  project_test_command_passes: ({ root }) => tests(root),
};
export const computedKeys = () => Object.keys(COMPUTED);

function attested(by, { files, seen }) {
  const r = assess(by, 'review', {}, { files, at: 0, seen, matrix: { ...reviewMatrix(), neverEligible: [] } });
  // In its own wave the agent also hands over its work: what counts here is that it signed.
  if (r.state === 'satisfied' || (r.state === 'missing' && r.took && r.seen)) return pass(`${by} signed it`);
  // Nothing says that it was not that agent: nobody looked. It is not a pass, and not a failure either.
  if (r.state === 'unverified producer' || (r.took && !r.seen)) return unknown(`${by}: signed, and no hook saw who wrote it`);
  // One review answers every key its agent signs: with several, only its text says which one does not hold.
  return fail(r.state === 'missing' && !r.why ? `no review by ${by} in the wave` : `${by}: ${r.state}${r.state === 'blocked' ? ', for every key it signs here; its review says which one does not hold' : ''}`);
}

/** Why the check of a plugin cannot run here, or null. */
function missing({ plugin, script }, root) {
  if (!fs.existsSync(path.join(sameRelease(plugin).root, 'scripts', script))) return 'installed';
  const enabled = enabledPluginNames({ root });
  return enabled !== null && !enabled.has(plugin) ? 'enabled' : null;
}

/** The check of a plugin, on this project and this wave: 0 passes, 1 fails, and anything else measured nothing. */
function scripted(rule, root, wave) {
  const { plugin, script } = rule;
  const not = missing(rule, root);
  if (not) return unknown(`the plugin ${plugin} is not ${not} here, and its ${script} answers this key`);
  const r = spawnSync(process.execPath, [path.join(sameRelease(plugin).root, 'scripts', script), '--root', root, '--wave', wave], { cwd: root, encoding: 'utf8', timeout: 60_000, windowsHide: true, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
  const said = `${script}: ${`${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split(/\r?\n/).join('; ').slice(0, 600) || 'no answer'}`;
  return r.status === 0 ? pass(said) : r.status === 1 ? fail(said) : unknown(said);
}

/** The keys with `everyWaveWith` whose register the project keeps. A register that cannot be read is there too. */
const keptFor = (root, rules) => Object.entries(rules).map(([key, rule]) => ({ key, rule, registers: (rule.everyWaveWith ?? []).filter((id) => !rowsFile(root, id).missing) })).filter((k) => k.registers.length);
/** Those that hold here whatever the gate of the wave says. A plugin that is off holds no wave: uncheckedNotes() says so. */
const everyWave = (root, rules) => keptFor(root, rules).filter((k) => !missing(k.rule, root)).map((k) => k.key);

/** One sentence for each plugin that is off while the project still keeps a register it checks in every wave. */
export function uncheckedNotes(root) {
  const off = keptFor(root, gateRules()).map((k) => ({ ...k, not: missing(k.rule, root) })).filter((k) => k.not);
  return [...Map.groupBy(off, (k) => k.rule.plugin)].map(([plugin, keys]) => {
    const names = [...new Set(keys.flatMap((k) => k.registers))].sort();
    return `the project keeps the register${names.length > 1 ? 's' : ''} ${names.join(', ')}, and ${plugin} is not ${keys[0].not} here: ${names.length > 1 ? 'they were' : 'it was'} not checked, and no wave waits for ${names.length > 1 ? 'them' : 'it'}`;
  });
}

export function evaluateGate(root, gate, name) {
  if (!Object.values(gate).some((on) => on !== false)) return []; // an empty gate decides nothing, and two keys of ours would hide it
  const { gates: rules, problems } = projectGates(root);
  const unmeasured = [...problems];
  const wave = readWave(root, name, unmeasured);
  const ctx = { root, wave, files: wave?.files ?? [], seen: witnesses(root) };
  const always = everyWave(root, rules);
  const asked = Object.entries(gate).filter(([key, on]) => on !== false || always.includes(key));
  return [...asked, ...always.filter((key) => !Object.hasOwn(gate, key)).map((key) => [key, true])].map(([key, value]) => {
    const rule = Object.hasOwn(rules, key) ? rules[key] : null;
    if (!rule) return { key, state: 'question', why: `${value === true ? '' : `${show(value)}: `}nobody registered what this key means: ask the person whether it holds` };
    if (key === 'project_test_command_passes') return { key, ...tests(root) };
    if (unmeasured.length) return { key, ...unknown(unmeasured.join('; ')) };
    if (!docsOf(ctx.files).length) return { key, ...unknown(`the wave ${name} has no artifact`) };
    if (rule.kind === 'script') return { key, ...scripted(rule, root, name) };
    return { key, ...(rule.kind === 'computed' ? COMPUTED[key](ctx) : attested(rule.by, ctx)) };
  });
}
