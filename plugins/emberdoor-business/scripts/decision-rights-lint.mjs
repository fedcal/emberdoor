#!/usr/bin/env node
/**
 * decision-rights-lint — did the right person take each recorded decision?
 *
 *   node decision-rights-lint.mjs [--root <dir>] [--json]
 *
 * It checks the register `decision-rights`, then each file of docs/adr that has a `decisionType:` line in its first
 * 60 lines, with its `status:`, `deciders:` and `producedBy:` lines.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no register, or a decision that cannot be
 * read. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const LIMIT = 'It reads what the records say. A decision that nobody recorded, or one with no decisionType, is not judged.';

function head(text) {
  const fields = {};
  for (const line of text.split(/\r?\n/).slice(0, 60)) {
    const m = /^\s*(?:[-*]\s+)?\**([A-Za-z][\w-]*)\**\s*:\**\s*(.+?)\s*$/.exec(line);
    if (m && !(m[1].toLowerCase() in fields)) fields[m[1].toLowerCase()] = m[2];
  }
  const empty = ['-', '\u2014', 'null', '~', ''];
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => !empty.includes(v)));
}

function checkRecord(check, file, f, rights, isAgent) {
  const right = rights.find((r) => sameName(r.type) === sameName(f.decisiontype));
  if (!right) { (rights.length ? check.find : check.doubt)('type-not-listed', `${file} is of type ${f.decisiontype}, and nobody is listed for it`); return; }
  if (!/^accepted/i.test(f.status ?? '') || right.agentMayDecide) return;
  const deciders = (f.deciders ?? '').split(/[,;]/).map((d) => d.trim()).filter(Boolean);
  const people = deciders.filter((d) => !isAgent(d));
  if (!people.length) check.find('agent-decided', `${file} is accepted and names no person${f.producedby ? '; it was written by an agent or a tool' : ''}: this type is ${right.accountable}'s`);
  else if (!people.some((d) => [right.accountable, right.deputy].some((p) => p && sameName(p) === sameName(d)))) check.find('somebody-else-decided', `${file} was decided by somebody who is neither the accountable person nor the deputy for ${right.type}`);
}

async function main(argv) {
  const o = args(argv, { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const register = readRegister(kernel, 'decision-rights', { root });
  check.register('decision-rights', register);
  for (const r of register.rows) if (!r.deputy) check.fact(`to look at  ${r.type}: nobody decides when ${r.accountable} is away. Write it as a risk of the category people`);
  const { agents } = kernel.loadDescriptions({ root });
  const isAgent = (name) => kernel.valueProblems({ type: 'person' }, name, { agents }).length > 0;
  const dir = path.join(root, 'docs', 'adr');
  let typed = 0;
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
  for (const name of files) {
    const read = projectText(root, `docs/adr/${name}`);
    if (read.error) { check.unmeasured(read.error); continue; }
    const f = head(read.text);
    if (!f.decisiontype) continue;
    typed += 1;
    checkRecord(check, `docs/adr/${name}`, f, register.rows, isAgent);
  }
  check.fact(`${register.rows.length} type(s) of decision; ${typed} of ${files.length} decision record(s) say their type`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
