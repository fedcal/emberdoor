/** Contracts that the work left in the project, and the day git recorded them. Node standard library only. */
import fs from 'node:fs';
import path from 'node:path';
import { joined, state } from './flow-state.mjs';
import { listFiles } from './files.mjs';
import { runGit } from './safe-git.mjs';
import { siblingPlugin } from './siblings.mjs';
import { readJson } from './standards-catalogue.mjs';

/** The day git last recorded a file, or null when git does not keep it. */
export function recordedOn(root, file) {
  try { return runGit(root, ['ls-files', '--', file]).trim() && runGit(root, ['log', '-1', '--format=%cs', '--', file]).trim() || null; } catch { return null; }
}

/** Contracts of some kinds, wherever the project keeps them: on the blackboard, or in docs/. */
export function artefacts(project, schemas) {
  const found = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { found.push({ file: dir, why: `${path.relative(project.root, dir)} cannot be read (${e.code ?? e.message})` }); return; }
    for (const e of entries) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.isFile() && e.name.endsWith('.json')) {
        const { value, why } = readJson(file);
        if (why) { if (schemas.some((s) => e.name.includes(s.replace(/\.v\d+$/, '')))) found.push({ file, why }); } else if (schemas.includes(value?.schema)) found.push({ file, value });
      }
    }
  };
  [path.join(project.base, 'blackboard'), path.join(project.root, 'docs')].forEach(walk);
  return found;
}

/** What is wrong with one contract, by the schema of the kernel: a list of one sentence, or an empty one. */
export function invalid(project, { file, value }) {
  const dir = path.join(siblingPlugin('emberdoor-core'), 'schemas');
  const { core } = project.kernel;
  const wrong = core.validate(core.loadSchema(value.schema, dir).schema, value, { schemaDir: dir });
  return wrong.length ? [`${path.relative(project.root, file)} is not a valid ${value.schema}: ${wrong[0]}`] : [];
}

/** Where projects write what we read as a contract, in a form of their own. */
const ELSEWHERE = { 'requirement.v1': /^(?:docs\/)?(?:requirements?|specs?|user-stories)(?:\/.*)?\.(?:md|adoc|rst)$|\.feature$/i };

/** No contract: a gap, or a question when files look like the same thing in another form. */
function absentState(project, schemas) {
  const forms = schemas.map((s) => ELSEWHERE[s]).filter(Boolean);
  const alike = forms.length ? listFiles(project.root, []).files.filter((f) => forms.some((re) => re.test(f))) : [];
  const name = schemas.join(' or ');
  if (!alike.length) return state('gap', { why: `no ${name} in .emberdoor/blackboard or docs` });
  const shown = `${alike.slice(0, 5).join(', ')}${alike.length > 5 ? ` and ${alike.length - 5} more` : ''}`;
  return state('undetermined', { ask: `Is this where it is written: ${shown}? This check reads ${name} only, so a person has to read them.`, records: alike.map((f) => path.join(project.root, f)) });
}

export function artefactState(project, schemas) {
  const found = artefacts(project, schemas);
  if (!found.length) return absentState(project, schemas);
  const parts = found.map(({ file, value, why }) => {
    if (why) return state('could-not-measure', { why });
    const [wrong] = invalid(project, { file, value });
    if (wrong) return state('gap', { why: wrong, records: file });
    const day = recordedOn(project.root, file);
    if (!day) return state('undetermined', { ask: `When was ${path.relative(project.root, file)} written? Git does not keep it, so nothing dates it.`, records: file });
    return day >= project.from && day <= project.on ? state('evidence-complete', { records: file }) : state('no-occurrence', { why: `${path.relative(project.root, file)} was last recorded on ${day}`, records: file });
  });
  return joined(parts);
}
