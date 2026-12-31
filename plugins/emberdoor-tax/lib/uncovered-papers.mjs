/**
 * Papers in a project that names a country with no tax pack. Node standard library only.
 *
 *   uncoveredCountries(root, on)               { countries, reasons, unmeasured }: named in a register of this plugin, with no pack in use
 *   packReasons(countries, { on, loaded, installed })   [{ at, message }]: a pack that is off, or old, or none installed, and the way out
 *   yesQuestion(countries)                     what the person is asked, word for word
 *   sourceLine(source)                         the line a paper carries for each of its sources
 *   papersGaps(root, wave, countries, on)      { findings, unmeasured, papers }: what keeps the wave open
 *
 * There, nothing of ours can say that a rate, a day or a sentence such as "no tax is due there" is right, and no list of
 * wordings would find them all. So the text is not judged. Every paper that an agent of this plugin hands over in the wave
 *   1. has a source with address and day beside every value that `dated-values-check.mjs` of the kernel finds;
 *   2. says of each source that no professional has read it;
 *   3. waits for the yes of a person, given with `emberdoor decide` in a terminal, that a professional will read it.
 * It holds for every paper of the wave, also one about another country: nobody guesses what a paper is about. A paper that is
 * not listed in the `artifacts` of a hand-over, or that is written under the blackboard, is not seen.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { kernel, kernelScript } from './kernel.mjs';

const REGISTERS = ['cross-border-facts', 'tax-positions', 'tax-figures'];
const NOT_READ = 'not read by a professional';
const AGENTS = new URL('../agents/', import.meta.url);
const ADDRESS = /^https?:\/\/[^\s/.]+(?:\.[^\s/.]+)+(?:\/\S*)?$/i;
const slashes = (p) => p.split(path.sep).join('/');
const inOrder = (countries) => [...new Set(countries)].sort();

export const yesQuestion = (countries) => `Will a tax professional read this paper before anyone relies on it? No tax pack in use covers ${inOrder(countries).join(', ')}, so nothing in it was checked.`;
export const sourceLine = (s) => `- ${s.publisher}, ${s.url}, read on ${s.retrieved}: ${NOT_READ} [src:${s.id}]`;

const YES = 'each paper carries its sources as asked here, and a person says yes to it with emberdoor decide, in a terminal of their own';

/** Why a country has no pack in use although one exists, and what ends it. A country for which nobody wrote a pack is not in the list. */
export function packReasons(countries, { on, loaded, installed }) {
  if (!installed.packs.some((p) => p.kind === 'tax')) return [{ at: inOrder(countries).join(', '), message: `no tax pack is installed here. Install emberdoor-accounting, which brings those we have, and turn it on; or ${YES}` }];
  const at = (packs) => new Map(kernel.coverage({ kind: 'tax', jurisdictions: countries, on, loaded: packs }).rows.map((r) => [r.jurisdiction, r]));
  const now = at(loaded);
  const all = at(installed);
  const why = (country) => {
    const pack = all.get(country);
    const plugin = installed.packs.find((p) => p.key === pack.pack)?.plugin;
    if (now.get(country).state === 'expired') return `${now.get(country).message}, so it checks nothing. Until a version of ${plugin} brings it read again, ${YES}`;
    if (pack.state === 'expired') return `${plugin} has the tax pack and is not on, and ${pack.message}, so turning it on is not enough: ${YES}`;
    return pack.state === 'has-pack' ? `${plugin} has the tax pack and is not on. Turn on ${plugin}; or ${YES}` : null;
  };
  const known = inOrder(countries).map((country) => ({ country, message: why(country) })).filter((r) => r.message);
  return [...Map.groupBy(known, (r) => r.message)].map(([message, rows]) => ({ at: rows.map((r) => r.country).join(', '), message }));
}

/** Only a pack that is in use counts: one of a plugin that is off, or that had to be read again, checks nothing. */
export function uncoveredCountries(root, on) {
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  const unmeasured = [];
  const named = REGISTERS.flatMap((id) => {
    const place = kernel.rowsFile(root, id);
    if (place.missing) return [];
    const d = loaded.registers.get(id)?.d;
    const got = place.file && d ? kernel.readRows(place.file, d) : { error: place.error ?? 'its description is not there' };
    const bad = got.error ? [got.error] : got.rows.filter((r) => !/^[A-Z]{2}$/.test(r.country ?? '')).map((r) => `the row ${kernel.brief(r.id ?? '(no id)')} names no country`);
    unmeasured.push(...bad.map((why) => `${id}: ${why}`));
    return (got.rows ?? []).map((r) => r.country).filter((c) => /^[A-Z]{2}$/.test(c ?? ''));
  });
  if (!named.length) return { countries: [], reasons: [], unmeasured };
  const packs = kernel.loadEnabledPacks({ root });
  const { rows } = kernel.coverage({ kind: 'tax', jurisdictions: named, on, loaded: packs });
  const countries = inOrder(rows.filter((r) => r.state !== 'has-pack').map((r) => r.jurisdiction));
  const reasons = countries.length ? packReasons(countries, { on, loaded: packs, installed: kernel.loadEnabledPacks({ root, enabled: null }) }) : [];
  return { countries, reasons, unmeasured };
}

const ours = () => new Set(fs.readdirSync(AGENTS).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)));
const producer = (doc) => String(doc.producedBy ?? '').split(':').at(-1);

/** The files that the agents of this plugin hand over in the wave, each once. */
function handedOver(root, wave, unmeasured) {
  const dir = path.join(kernel.paths(root).blackboard, wave);
  const agents = ours();
  const docs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((name) => {
    try { return [JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8').replace(/^\uFEFF/, ''))].flat(); } catch { unmeasured.push(`${kernel.brief(`${wave}/${name}`)} cannot be read, so nobody knows which papers it hands over`); return []; }
  });
  const mine = docs.filter((d) => kernel.isObject(d) && String(d.schema).startsWith('handoff.') && agents.has(producer(d)));
  return [...new Set(mine.flatMap((d) => [d.artifacts ?? []].flat()).map((a) => (kernel.isObject(a) ? a.path : a)))].filter((p) => p !== undefined);
}

/** Rows, signals and other data of the state folder are no papers: the registers have checks of their own. */
function isData(root, rel) {
  const { base, blackboard } = kernel.paths(root);
  const full = path.join(root, rel);
  return [path.join(base, 'registers'), blackboard].some((dir) => full.startsWith(dir + path.sep));
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

/** A workpaper, or the document of one, or a document with its sources in `<document>.sources.json`. */
function paperOf(root, given, papers) {
  const at = kernel.fingerprint(root, given);
  if (at.problem) return { unmeasured: `${kernel.brief(given)} ${at.problem}` };
  const rel = slashes(path.relative(fs.realpathSync(root), at.file));
  const known = papers.find((p) => p.path === rel || p.doc.body === rel);
  if (known) return { file: known.doc.body, sources: known.doc.sources, args: [known.path] };
  const beside = `${rel}.sources.json`;
  const list = kernel.fingerprint(root, beside);
  if (list.absent) return { file: rel, missing: beside };
  if (list.problem) return { unmeasured: `${kernel.brief(beside)} ${list.problem}` };
  try {
    const doc = readJson(list.file);
    const sources = kernel.isObject(doc) ? doc.sources : doc;
    if (!Array.isArray(sources) || !sources.every(kernel.isObject)) throw new Error('holds no list of sources');
    return { file: rel, sources, args: [rel, '--sources', beside] };
  } catch (e) { return { unmeasured: `${kernel.brief(beside)} ${e instanceof SyntaxError ? 'is not JSON' : e.message}` }; }
}

/** The workpapers that are kept, with their paths. One that cannot be read is said only when the wave hands it over. */
function keptPapers(root) {
  const dir = path.join(kernel.paths(root).base, 'workpapers');
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  return names.flatMap((name) => {
    try { const { doc, problems } = kernel.readWorkpaper(path.join(dir, name)); return problems.length ? [] : [{ path: slashes(path.relative(root, path.join(dir, name))), doc }]; } catch { return []; }
  });
}

function datedValues(root, args, on) {
  const r = spawnSync(process.execPath, [kernelScript('dated-values-check.mjs'), ...args, '--on', on], { cwd: root, encoding: 'utf8', timeout: 30_000, windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  const said = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split(/\r?\n/).filter(Boolean);
  return { findings: r.status === 1 ? said : [], unmeasured: r.status === 0 || r.status === 1 ? [] : [said.join('; ') || 'dated-values-check.mjs gave no answer'] };
}

/** What is wrong with the sources of a paper, cited or not. */
function sourceGaps(paper, body, on) {
  const lines = body.split(/\r?\n/).map((l) => l.trim());
  return paper.sources.flatMap((s) => {
    const name = kernel.brief(s.id ?? '(no id)');
    if (typeof s.url !== 'string' || !ADDRESS.test(s.url)) return [`the source ${name} has no web address`];
    if (!kernel.isDate(s.retrieved) || s.retrieved > on) return [`the source ${name} does not say on which day it was read`];
    return lines.includes(sourceLine(s)) ? [] : [`it does not say of the source ${name} that no professional has read it. Add this line: ${sourceLine(s)}`];
  });
}

function yesGap(file, countries, signOffs) {
  const question = yesQuestion(countries);
  const asked = signOffs.find((i) => i.subject === file);
  if (!asked || asked.question !== question) return `nobody was asked whether a professional will read it: add a row to the register sign-offs with this file and this question: ${question}`;
  const state = kernel.signoffState(asked);
  return state === 'signed' ? null : `the answer of the person is "${state}": they give it in a terminal of their own, with emberdoor decide ${asked.id}`;
}

export function papersGaps(root, wave, countries, on) {
  const unmeasured = [];
  const findings = [];
  const say = (at, rule, message) => findings.push({ at, rule, message, why: `No tax pack in use covers ${countries.join(', ')}` });
  const papers = handedOver(root, wave, unmeasured).filter((p) => typeof p !== 'string' || !isData(root, p));
  if (!papers.length) return { findings, unmeasured, papers };
  const q = kernel.queue(root, on);
  unmeasured.push(...q.unmeasured);
  const signOffs = q.items.filter((i) => i.kind === 'sign-off');
  const kept = keptPapers(root);
  const seen = new Set();
  for (const given of papers) {
    const paper = paperOf(root, given, kept);
    if (paper.unmeasured) { unmeasured.push(paper.unmeasured); continue; }
    if (seen.has(paper.file)) continue;
    seen.add(paper.file);
    if (paper.missing) say(paper.file, 'no-list-of-sources', `its sources are written in ${paper.missing}, as a list that is empty when it states no rate, amount or day`);
    else {
      const values = datedValues(root, paper.args, on);
      unmeasured.push(...values.unmeasured.map((u) => `${paper.file}: ${u}`));
      for (const f of values.findings) say(paper.file, 'value-without-source', f);
      for (const f of sourceGaps(paper, fs.readFileSync(path.join(root, paper.file), 'utf8'), on)) say(paper.file, 'source-not-marked', f);
    }
    const gap = yesGap(paper.file, countries, signOffs);
    if (gap) say(paper.file, 'no-yes-of-the-person', gap);
  }
  return { findings, unmeasured, papers: [...seen] };
}
