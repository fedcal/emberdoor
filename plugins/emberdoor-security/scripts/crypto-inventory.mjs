#!/usr/bin/env node
/**
 * crypto-inventory: every place in source and configuration that names an algorithm, a key length or a protocol version.
 *
 *   node crypto-inventory.mjs [--root <dir>] [--json]
 *
 * Which names are allowed is written in the register crypto-policy: this script has no opinion and states no date.
 * EXIT CODES: 0 every name is allowed · 1 a name is not allowed, or nobody decided, also when a file was not read · 2 nothing found, and
 * something not measured: no list, or a file too large. What was not measured is always printed.
 * The inventory is printed in every case. With --json it can be saved, for example as docs/security/crypto-inventory.json.
 */
import fs from 'node:fs';
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { compile, namesIn, sourceFiles, verdictOf } from '../lib/crypto-names.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const rules = JSON.parse(fs.readFileSync(new URL('../data/crypto-names.json', import.meta.url), 'utf8'));

export const run = checkScript({
  usage: 'usage: crypto-inventory.mjs [--root <dir>] [--json]',
  boundary: 'It finds names, also in comments. It does not see what a library or a server chooses by itself, and does not say that a use is right.',
}, ({ root, read }) => {
  const { files, skipped, others } = sourceFiles(root, rules);
  if (!files.length) return { unmeasured: ['no source or configuration file was found'] };
  const compiled = compile(rules);
  const inventory = files.flatMap((file) => namesIn(fs.readFileSync(path.join(root, file), 'utf8'), compiled).map((n) => ({ file, ...n })));
  const policy = read('crypto-policy');
  const { findings, unmeasured } = wrongIn({ 'crypto-policy': policy });
  const decided = inventory.map((i) => ({ ...i, verdict: policy.unmeasured.length ? null : verdictOf(i.name, policy.rows) }));
  if (policy.unmeasured.length) unmeasured.push('Which algorithms does this project allow? (write them in the register crypto-policy)');
  else findings.push(...decided.filter((i) => i.verdict !== 'allowed').map((i) => ({ id: `${i.file}:${i.line}`, rule: i.verdict === 'disallowed' ? 'disallowed' : 'nobody-decided', message: i.name })));
  const names = [...new Set(inventory.map((i) => i.name))].sort();
  return { findings, unmeasured: [...unmeasured, ...skipped], extra: { files: files.length, notRead: Object.fromEntries(others), inventory: decided },
    lines: [`${files.length} files read, ${inventory.length} places, ${names.length} names`, ...(others.length ? [`${others.reduce((n, [, c]) => n + c, 0)} files of another kind were not read: ${others.slice(0, 20).map(([k, c]) => `${k} ${c}`).join(', ')}${others.length > 20 ? `, and ${others.length - 20} more kinds` : ''}`] : []), ...names.map((n) => { const at = inventory.filter((i) => i.name === n); return `${n}: ${at.length}, first in ${at[0].file}:${at[0].line}`; })] };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
