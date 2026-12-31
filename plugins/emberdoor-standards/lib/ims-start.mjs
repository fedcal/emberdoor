/**
 * The first files of a management system: an empty record for each element, for people to fill in. A file that is there is
 * left alone, and nothing is invented: an empty record is reported as unread until somebody writes in it. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { imsFile } from './kernel.mjs';
import { PLUGIN_ROOT } from './standards-catalogue.mjs';

const REGISTERS = { ims: 'ims-scope', objectives: 'objectives-ims', competence: 'competence', 'audit-programme': 'audit-programme', nonconformities: 'nonconformities' };
const template = (name) => fs.readFileSync(path.join(PLUGIN_ROOT, 'templates', name), 'utf8');

/** [{ file, text }] of what is missing. */
export function missingFiles(project) {
  const companyObjectives = ['json', 'csv'].some((e) => fs.existsSync(path.join(project.base, 'registers', `objectives.${e}`)));
  const registers = Object.entries(REGISTERS)
    .filter(([name]) => !imsFile(project, name) && !(name === 'objectives' && companyObjectives))
    .map(([name, register]) => ({ file: path.join(project.ims, `${name}.json`), text: `${JSON.stringify({ register, rows: [] }, null, 2)}\n` }));
  const documents = [
    [path.join(project.ims, 'policies'), 'policy.md', 'policy.md'],
    [path.join(project.ims, 'management-reviews'), 'first-review.md', 'management-review.md'],
    [path.join(project.base, 'runbooks'), 'ims.md', 'ims-runbook.md'],
  ].filter(([dir, name]) => (name === 'ims.md' ? !fs.existsSync(path.join(dir, name)) : !(fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith('.md')))))
    .map(([dir, name, from]) => ({ file: path.join(dir, name), text: template(from) }));
  return [...registers, ...documents];
}
