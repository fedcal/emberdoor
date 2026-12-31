/**
 * Has the legal side been told of each country in the register cross-border-facts? Node standard library only.
 *
 *   countrySignals(root, countries, file)       { signals, unmeasured }: signal.v1 for the countries nobody was told about
 *   countryGaps(root, wave, countries, file)    { findings, unmeasured }: what keeps the wave open
 *
 * A country is new until a valid signal to the legal side, in any wave, has named it in its id. Nothing else is kept:
 * the blackboard is the memory, so a project that empties it tells the countries again.
 */
import fs from 'node:fs';
import path from 'node:path';

import { kernel } from './kernel.mjs';

const OWNER = 'emberdoor-legal';
const SENDER = 'tax-position-analyst.signals';
const ID = /^new-country((?:-[a-z]{2})+)$/;
/** The id of a signal has 80 signs at most, and an agent sends three signals in a wave. */
const IN_ONE = 20;

const isWave = (name) => /^[\w-][\w.-]*$/.test(name);
const valid = (s) => kernel.isObject(s) && s.schema === 'signal.v1' && s.suggestedOwner === OWNER && !kernel.artifactProblems('signal.v1', kernel.loadSchema('signal.v1'), s).length;

/** The countries named in valid signals on the blackboard, and the files of signals that nobody could read. */
function told(root) {
  const { blackboard } = kernel.paths(root);
  let waves = [];
  try { waves = fs.readdirSync(blackboard, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const read = waves.flatMap((d) => fs.readdirSync(path.join(blackboard, d.name)).filter((f) => f.endsWith('.signals.json')).map((name) => {
    try { return { list: [JSON.parse(fs.readFileSync(path.join(blackboard, d.name, name), 'utf8'))].flat() }; } catch { return { unread: `${d.name}/${name}` }; }
  }));
  const ids = read.flatMap((r) => r.list ?? []).filter(valid).map((s) => ID.exec(s.id)?.[1]).filter(Boolean);
  return { countries: new Set(ids.flatMap((x) => x.slice(1).toUpperCase().split('-'))), unread: read.flatMap((r) => r.unread ?? []) };
}

export function countrySignals(root, countries, file) {
  const known = told(root);
  const fresh = [...new Set(countries)].filter((c) => !known.countries.has(c)).sort();
  const groups = Array.from({ length: Math.ceil(fresh.length / IN_ONE) }, (_, i) => fresh.slice(i * IN_ONE, (i + 1) * IN_ONE));
  return {
    unmeasured: known.unread.map((name) => `${kernel.brief(name)} cannot be read, so nobody knows which countries it names`),
    signals: groups.map((group) => ({
      schema: 'signal.v1', producedBy: SENDER, id: `new-country-${group.join('-').toLowerCase()}`, domain: 'legal', suggestedOwner: OWNER,
      claim: `The register of facts about other countries now names ${group.join(', ')}.`,
      basis: 'observed', evidence: [{ kind: 'file', ref: file }],
      asksFor: 'Which contracts, registrations or notices there need a look by a professional?', urgency: 'before-release', trigger: 'the check of the facts about other countries',
    })),
  };
}

export function countryGaps(root, wave, countries, file) {
  const stop = (why) => ({ findings: [], unmeasured: [why] });
  if (!isWave(wave)) return stop(`${kernel.brief(wave)} is not the name of a wave`);
  if (!fs.existsSync(path.join(kernel.paths(root).blackboard, wave))) return stop(`the wave ${wave} is not on the blackboard`);
  const { signals, unmeasured } = countrySignals(root, countries, file);
  return {
    unmeasured,
    findings: signals.map((s) => ({
      at: s.id, rule: 'nobody-told', why: 'Contracts and registrations there are a question for the legal side',
      message: `the wave ${wave} cannot close: no signal tells ${OWNER} about ${s.id.slice('new-country-'.length).toUpperCase().replaceAll('-', ', ')}`,
    })),
  };
}
