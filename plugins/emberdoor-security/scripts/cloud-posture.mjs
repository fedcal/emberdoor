#!/usr/bin/env node
/**
 * cloud-posture: does a saved plan or a saved export declare something the owner forbids?
 *
 *   node cloud-posture.mjs --file <plan or export .json> [--root <dir>] [--json]
 *
 * The rules are the rows of the register cloud-policy: this script has none of its own. It contacts no provider, and prints no value.
 * EXIT CODES: 0 nothing forbidden is declared · 1 the resource and the rule, one line each, also when something else was not
 * measured · 2 nothing found, and something not measured: no rules, a file it does not know, one page of a longer list, or a value the
 * plan knows only after it is applied. What was not measured is always printed.
 */
import fs from 'node:fs';
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { judgeResource, readCondition, resourcesOf } from '../lib/cloud-posture.mjs';
import { startedDirectly } from '../lib/entry.mjs';

export const run = checkScript({
  usage: 'usage: cloud-posture.mjs --file <plan or export .json> [--root <dir>] [--json]', values: ['file'],
  boundary: 'It says what is declared in this file, never what is effective in the account. A clean answer is about your own rules only.',
}, ({ args, root, read }) => {
  if (!args.file) return { unmeasured: ['say which saved file with --file. For a plan: terraform show -json <plan>'] };
  let doc;
  try { doc = JSON.parse(fs.readFileSync(path.resolve(root, args.file), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return { unmeasured: [`${args.file} cannot be read as JSON (${e.code ?? 'syntax'})`] }; }
  const { resources, kind, error } = resourcesOf(doc);
  if (error) return { unmeasured: [`${args.file}: ${error}`] };
  if (!resources.length) return { unmeasured: [`${args.file} holds no resource`] };
  const policy = read('cloud-policy');
  const { findings, unmeasured } = wrongIn({ 'cloud-policy': policy });
  const lines = [];
  const idle = [];
  for (const row of policy.rows) {
    const read = (row.conditions ?? []).map(readCondition);
    if (!read.length || read.some((c) => c.error)) { unmeasured.push(...read.filter((c) => c.error).map((c) => `cloud-policy ${row.id}: ${c.error}`)); continue; }
    const mine = resources.filter((r) => r.type === row.resourceType);
    const judged = mine.map((r) => [r, judgeResource(r, { within: row.within ?? null, conditions: read })]);
    const spared = new Set(row.except ?? []);
    for (const [r, answer] of judged) {
      if (answer === 'unknown') unmeasured.push(`${r.address}: ${row.id} asks for a value known only after the plan is applied`);
      if (answer === 'match' && !spared.has(r.address)) findings.push({ id: r.address, rule: row.id, message: row.conditions.join(' and '), why: row.why });
    }
    const used = judged.filter(([r, a]) => a === 'match' && spared.has(r.address)).length;
    if (!mine.length && !row.noneExpected) idle.push(`${row.id} met no ${row.resourceType}`);
    lines.push(`${row.id}: ${mine.length} of type ${row.resourceType}${used ? `, ${used} by exception until ${row.exceptUntil}` : ''}${mine.length ? '' : ' - compared with nothing'}`);
  }
  // A type spelled another way, or a service made of another resource, would read as a clean account.
  if (idle.length) unmeasured.push(`${idle.join('; ')}. If none is expected, write why in noneExpected. The file holds: ${[...new Set(resources.map((r) => r.type))].sort().slice(0, 20).join(', ')}`);
  return { lines: [`${resources.length} resources in this ${kind}`, ...lines], findings, unmeasured, extra: { resources: resources.length, kind } };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
