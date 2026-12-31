/** An invented organisation that adopted two management system standards, with every shared record complete. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REVIEW_INPUTS } from '../lib/ims-elements.mjs';
import { PLUGIN, folder, git, read } from './search.mjs';

export const ON = '2026-12-31';
export const PLUGINS = path.dirname(PLUGIN);
const CHECK = path.join(PLUGIN, 'scripts', 'ims-check.mjs');
const example = (name) => read(path.join(PLUGIN, 'ims', `${name}.json`)).example;
export const register = (id, rows, more = {}) => `${JSON.stringify({ register: id, rows, ...more }, null, 2)}\n`;
export const document = (head, body = 'Text.') => `---\n${Object.entries({ owner: 'Ada Example', approvedBy: 'Carla Example', approvedOn: '2026-11-20', reviewBy: '2027-11-20', ...head }).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n`;
export const reviewBody = (over = {}) => Object.entries({
  ...Object.fromEntries(REVIEW_INPUTS.map((h) => [h, 'Looked at, nothing new.'])),
  Decisions: '- fact-0001 the audits stay yearly', Actions: '- example/service#7 | Owner: Ada Example | By: 2027-02-01 | add the restore test', ...over,
}).filter(([, text]) => text !== null).map(([h, text]) => `## ${h}\n\n${text}\n`).join('\n');

export const REVIEW = '.emberdoor/ims/management-reviews/2026-11-20.md';
export const profile = (facts) => JSON.stringify({ schema: 'emberdoor-legal.profile', confirmedBy: 'Ada Example', confirmedOn: '2026-11-01', facts, evidence: {} });

export function records() {
  const inProject = { ...example('competence')[0], evidenceIn: 'project', evidence: 'docs/restore-test.md' };
  delete inProject.keptAt;
  return {
    '.emberdoor/compliance/profile.json': profile({ 'adopts.iso9001': true, 'adopts.iso27001': true }),
    '.emberdoor/ims/ims.json': register('ims-scope', example('ims-scope')),
    '.emberdoor/ims/policies/quality.md': document({ title: 'Quality' }),
    '.emberdoor/ims/objectives.json': register('objectives-ims', example('objectives-ims')),
    '.emberdoor/ims/competence.json': register('competence', [inProject]),
    '.emberdoor/ims/audit-programme.json': register('audit-programme', example('audit-programme')),
    '.emberdoor/ims/nonconformities.json': register('nonconformities', example('nonconformities')),
    [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody()),
    '.emberdoor/registers/enterprise-risks.json': register('enterprise-risks', read(path.join(PLUGINS, 'emberdoor-risk', 'registers', 'enterprise-risks.json')).example),
    '.emberdoor/memory/facts/fact-0001.md': '---\nschema: fact.v1\nid: fact-0001\ntype: decision\n---\n\nAudits stay yearly.\n',
    'docs/restore-test.md': 'Restored in 3 hours.\n',
    'docs/audits/2026-10-10-release.md': 'The report.\n',
  };
}

/** The organisation in a git project. A value of null leaves the file out. */
export function organisation(over = {}, { tracked = true } = {}) {
  const files = Object.fromEntries(Object.entries({ ...records(), ...over }).filter(([, text]) => text !== null));
  const root = folder(files);
  if (tracked) git(root, 'add', '-A');
  return root;
}
export const checkIms = (root, ...more) => spawnSync(process.execPath, [CHECK, '--root', root, '--on', ON, '--plugins-dir', PLUGINS, ...more], { encoding: 'utf8', timeout: 60_000 });
export const exists = (root, rel) => fs.existsSync(path.join(root, rel));
