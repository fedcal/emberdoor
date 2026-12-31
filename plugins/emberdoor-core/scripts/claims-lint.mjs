#!/usr/bin/env node
/**
 * Does a finished work product claim something only a professional can say?
 *
 *   node claims-lint.mjs <file>... [--json] [--acts-file <reserved-acts.json>]
 *
 * Text, Markdown, HTML, CSV or JSON; a workpaper.v1 is read together with its document. Exit 0: no phrase of
 * the register was found, which does not make a text safe. 1: one was, with the act it belongs to. 2: could
 * not measure (no register, a file nobody can read, a text that is not in English). 2 wins over 1, and what
 * was found is still printed. It runs with no plugin but the kernel, so any department can call it.
 */
import { lintFiles } from '../lib/claims-lint.mjs';
import { projectRoot } from '../lib/emberdoor.mjs';
import { projectActs } from '../lib/project-acts.mjs';
import { brief, printJson } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';
import { ACTS_FILE, actProblems, loadActs } from '../lib/reserved-acts.mjs';

const USAGE = 'usage: claims-lint.mjs <file>... [--json] [--acts-file <reserved-acts.json>]';
const LIMIT = 'This looks for phrases. Finding none does not make a text safe to rely on.';

function parse(argv) {
  const opt = { files: [], json: false, acts: ACTS_FILE };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') opt.json = true;
    else if (argv[i] === '--acts-file') { i += 1; opt.acts = argv[i]; } else if (argv[i].startsWith('--')) return null;
    else opt.files.push(argv[i]);
  }
  return opt.files.length && opt.acts ? opt : null;
}

/** Our register, or the one that was named; to ours the acts of the project are added. */
function register(file, root) {
  try {
    const doc = loadActs(file);
    const own = file === ACTS_FILE ? projectActs(root) : { acts: doc.acts, problems: [] };
    const wrong = [...actProblems(doc, today()), ...own.problems];
    return wrong.length ? { problem: wrong.join('; ') } : { doc: { ...doc, acts: own.acts } };
  } catch (e) { return { problem: e.code ?? 'it is not a register of acts' }; }
}

function main(argv) {
  const opt = parse(argv);
  if (!opt) { console.error(USAGE); return 2; }
  const { doc, problem } = register(opt.acts, projectRoot(process.cwd()));
  if (problem) { console.error(`could not measure: the register of reserved acts cannot be used: ${brief(problem)}`); return 2; }
  const { findings, unmeasured } = lintFiles(opt.files, { root: projectRoot(process.cwd()), doc });
  const code = unmeasured.length ? 2 : findings.length ? 1 : 0;
  if (opt.json) { console.log(printJson({ code, heuristic: true, findings, unmeasured, limit: LIMIT })); return code; }
  for (const f of findings) console.log(`${brief(f.file)}${f.at.startsWith('#') ? '' : ':'}${brief(f.at)}  ${f.act}  "${f.phrase}": only ${doc.acts.find((a) => a.id === f.act).profession} can say this`);
  for (const u of unmeasured) console.error(`could not measure: ${brief(u)}`);
  console.log(`${opt.files.length} file${opt.files.length === 1 ? '' : 's'}, ${findings.length} finding${findings.length === 1 ? '' : 's'}. ${LIMIT}`);
  return code;
}

process.exitCode = main(process.argv.slice(2));
