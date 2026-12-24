/**
 * `foundry notice`: the professional boundary on finished files (ROADMAP M112).
 *
 *   foundry notice list                              the acts Foundry never performs
 *   foundry notice check <file>... [--acts a,b]      phrases that claim one, and notices that are missing
 *   foundry notice stamp <file>... --acts a,b        put the missing notices at the top
 *
 * Exit 0 nothing found, 1 something found, 2 could not measure. A phrase search finds phrases: 0 is
 * never evidence that a text is safe to rely on, and the output says so.
 */

import fs from 'node:fs';
import path from 'node:path';

import { today } from './registers.mjs';
import { ACTS_FILE, actProblems, findClaims, loadActs, noticesFor, stampNotices } from './reserved-acts.mjs';

const USAGE = `usage: foundry notice list
       foundry notice check <file>... [--acts <id>,<id>] [--json]
       foundry notice stamp <file>... --acts <id>,<id>
exit 0 nothing found | 1 something found | 2 could not measure`;
const LIMIT = 'This looks for phrases. Finding none does not make a text safe to rely on.';
const TEXT = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm', '.rst', '.adoc', '.tex', '.csv', '.json']);
const STAMP = new Set(['.md', '.mdx', '.markdown', '.txt']);

export function noticeCommand(args, { root, out = console.log, errOut = console.error, actsFile = ACTS_FILE, on = today() } = {}) {
  const files = [];
  let acts = [];
  let json = false;
  let wrong = null;
  const [sub, ...rest] = args;
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--json') json = true;
    else if (rest[i] === '--acts') { i += 1; acts = (rest[i] ?? '').split(',').map((s) => s.trim()).filter(Boolean); if (!acts.length) wrong = '--acts needs at least one id'; }
    else if (rest[i].startsWith('--')) wrong = `unknown option ${rest[i]}`;
    else files.push(rest[i]);
  }
  let doc;
  try { doc = loadActs(actsFile); } catch (e) { errOut(`could not measure: the register of reserved acts cannot be read (${e.message})`); return 2; }
  const problems = actProblems(doc, on);
  if (problems.length) { errOut(`could not measure: the register of reserved acts cannot be used: ${problems.join('; ')}`); return 2; }
  const strange = acts.filter((a) => !doc.acts.some((x) => x.id === a));
  if (strange.length) wrong = `not a reserved act: ${strange.join(', ')} (see foundry notice list)`;
  if (sub === 'list' && !wrong) {
    for (const a of doc.acts) out(`${a.id.padEnd(30)} ${a.act}. Belongs to: ${a.profession}.\n${' '.repeat(31)}${a.notice}`);
    return 0;
  }
  if (wrong || !['check', 'stamp'].includes(sub) || !files.length || (sub === 'stamp' && !acts.length)) { errOut(wrong ? `${wrong}\n${USAGE}` : USAGE); return 2; }

  const findings = [];
  const unmeasured = [];
  for (const f of files) {
    const file = path.resolve(root, f);
    const ext = path.extname(file).toLowerCase();
    if (!(sub === 'stamp' ? STAMP : TEXT).has(ext)) { unmeasured.push(`${f}: ${sub === 'stamp' ? 'a notice can only be added to a Markdown or text file' : 'not a text format this command reads'}`); continue; }
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(file)); } catch (e) { unmeasured.push(`${f}: cannot be read as text (${e.code ?? 'not UTF-8'})`); continue; }
    if (sub === 'stamp') {
      const next = stampNotices(text, acts);
      if (next !== text) fs.writeFileSync(file, next);
      out(next === text ? `${f}: the notice was already there` : `${f}: notice added`);
      continue;
    }
    for (const c of findClaims(text, doc.acts)) findings.push({ file: f, ...c });
    if (stampNotices(text, acts) !== text) findings.push({ file: f, line: 1, act: acts.join(','), phrase: null, excerpt: `the notice is missing: ${noticesFor(acts).join(' ')}` });
  }
  const code = unmeasured.length ? 2 : findings.length ? 1 : 0;
  if (json) { out(JSON.stringify({ code, heuristic: true, findings, unmeasured, limit: LIMIT }, null, 2)); return code; }
  for (const c of findings) out(`${c.file}:${c.line}  ${c.act}  ${c.phrase ? `"${c.phrase}": only ${doc.acts.find((a) => a.id === c.act).profession} can say this` : c.excerpt}`);
  for (const u of unmeasured) errOut(`could not measure: ${u}`);
  if (sub === 'check') out(`${files.length} file${files.length === 1 ? '' : 's'}, ${findings.length} finding${findings.length === 1 ? '' : 's'}. ${LIMIT}`);
  return code;
}
