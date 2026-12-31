/**
 * What the schemas of pack.v3 and pack.v6 cannot say about a stack pack (ROADMAP M104). Node standard library only.
 *
 *   stackProblems(doc, { id, pluginRoot, today })   every rule the file breaks, as text; [] when none.
 *
 * Both the loader and validate-assets reach it through packProblems() in lib/pack-rules.mjs, so a pack
 * that is refused at run time is refused before a release too.
 */

import fs from 'node:fs';
import path from 'node:path';

import { specProblem } from '../check-kinds.mjs';
import { loadLifecycle } from '../eol/lifecycle.mjs';
import { evidenceProblem } from './evidence.mjs';
import { detectProblem } from './recognise.mjs';

/** Blocks of pack.v3 that belong to the industry kind. */
const INDUSTRY_ONLY = Object.freeze(['questions', 'references', 'records', 'scale', 'pendingStandards']);
const RESULT_ID_MAX = 80;
const VARIABLE = /\{([^{}]*)\}/g;

const twice = (ids) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

function regexProblem(source, flags = '') {
  try { new RegExp(source, flags); return null; } catch (e) { return `does not compile: ${e.message}`; }
}

function evidenceLists(stack) {
  const needs = (items, what) => items.filter((x) => x.needs).map((x) => [`${what} ${x.id ?? x.command}`, x.needs]);
  return [
    ...needs(stack.verify, 'verify'), ...needs(stack.checks, 'check'), ...needs(stack.tools, 'tool'),
    ...(stack.variables ?? []).flatMap((v) => v.when.map((w) => [`variable ${v.name}`, w.needs])),
  ];
}

const inPlugin = (root, rel) => { try { return fs.statSync(path.join(root, ...rel.split('/'))).isFile(); } catch { return false; } };

function checkProblems(check, packId, pluginRoot) {
  const out = [];
  if (`${packId}-${check.id}`.length > RESULT_ID_MAX) out.push(`"${packId}-${check.id}" is longer than ${RESULT_ID_MAX} characters, the check-result.v1 limit`);
  if (check.kind !== 'script') {
    if (check.args) out.push('args belong to a script');
    if (check.starts) out.push('starts belongs to a script');
    const problem = specProblem(check);
    if (problem) out.push(problem);
    return out;
  }
  const wrong = ['pattern', 'flags', 'path', 'expect', 'equals'].filter((k) => k in check);
  if (wrong.length) out.push(`${wrong.join(', ')} do not belong to a script`);
  if (!/^scripts\/[A-Za-z0-9/_-]+\.(mjs|js|cjs)$/.test(check.target)) out.push('a script is a file under scripts/ of the plugin');
  else if (pluginRoot && !inPlugin(pluginRoot, check.target)) out.push(`${check.target} is not in the plugin`);
  return out;
}

function toolProblems(tool, checks) {
  const out = [];
  const { output, exit } = tool;
  if (tool.bin && tool.from !== 'npm-package') out.push('bin belongs to an npm-package');
  if (tool.from === 'path' && tool.name.includes('/')) out.push('a program on PATH is a name, not a path');
  const both = exit.clean.filter((c) => exit.findings.includes(c));
  if (both.length) out.push(`exit code ${both.join(', ')} means both clean and findings`);
  const names = tool.args.some((a) => a.includes('{file}'));
  if (names !== (tool.forEach !== undefined)) out.push('{file} in args and forEach go together');
  const glob = tool.forEach === undefined ? null : evidenceProblem({ kind: 'glob', target: tool.forEach });
  if (glob) out.push(`forEach: ${glob}`);
  const lines = ['pattern', 'looked', 'stopped'];
  const json = ['each', 'fields'];
  const [needed, foreign] = output.format === 'lines' ? [['pattern', 'looked'], json] : [json, lines];
  for (const k of needed) if (!(k in output)) out.push(`output in ${output.format} needs "${k}"`);
  for (const k of foreign) if (k in output) out.push(`"${k}" does not belong to output in ${output.format}`);
  for (const k of lines.filter((x) => x in output)) {
    const problem = regexProblem(output[k]);
    if (problem) out.push(`output.${k} ${problem}`);
  }
  for (const [n, total] of (output.totals ?? []).entries()) {
    const problem = regexProblem(total.pattern);
    if (problem) out.push(`output.totals[${n}] ${problem}`);
    else if (!total.pattern.includes('(?<count>')) out.push(`output.totals[${n}] has no group named count`);
  }
  if (output.totals && output.format !== 'lines') out.push(`"totals" does not belong to output in ${output.format}`);
  for (const id of tool.after ?? []) if (!checks.some((c) => c.id === id)) out.push(`it waits for "${id}", which is not a check of this pack`);
  if (output.pattern && !output.pattern.includes('(?<message>')) out.push('output.pattern has no group named message');
  return out;
}

export function stackProblems(doc, { id = null, pluginRoot = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const { pack, stack } = doc;
  const out = [];
  if (id && pack.id !== id) out.push(`pack id "${pack.id}" does not equal the filename "${id}"`);
  if (pack.appliesWhen) out.push('a stack is recognised by stack.detect: pack.appliesWhen belongs to an industry');
  for (const key of INDUSTRY_ONLY) if (doc[key] !== undefined) out.push(`"${key}" belongs to an industry pack`);
  if (!stack) return [...out, 'a stack pack needs a "stack" block'];

  const unusable = detectProblem(stack.detect);
  if (unusable) out.push(`detect: ${unusable}`);
  for (const [where, list] of evidenceLists(stack)) {
    for (const spec of list) {
      const problem = evidenceProblem(spec);
      if (problem) out.push(`${where}: ${problem}`);
    }
  }
  const items = [...stack.checks, ...stack.tools, ...stack.reading];
  for (const dup of twice(items.map((x) => x.id))) out.push(`id "${dup}" is used twice`);
  if (items.some((x) => x.id === 'support')) out.push('id "support" is the kernel\'s, for the support dates');
  for (const c of stack.checks) out.push(...checkProblems(c, pack.id, pluginRoot).map((p) => `check ${c.id}: ${p}`));
  for (const t of stack.tools) out.push(...toolProblems(t, stack.checks).map((p) => `tool ${t.id}: ${p}`));
  for (const x of items) if (x.source.checkedOn > today) out.push(`${x.id}: checkedOn ${x.source.checkedOn} is in the future`);

  const names = (stack.variables ?? []).map((v) => v.name);
  for (const dup of twice(names)) out.push(`variable "${dup}" is defined twice`);
  for (const v of stack.verify) {
    for (const [, name] of v.command.matchAll(VARIABLE)) if (!names.includes(name)) out.push(`verify "${v.command}": no variable "${name}"`);
  }
  if (stack.lifecycle.length) {
    const table = loadLifecycle();
    if (!table.ok) out.push(`the support table cannot be read: ${table.reason}`);
    else for (const p of stack.lifecycle) if (!Object.hasOwn(table.data.products, p)) out.push(`lifecycle "${p}" is not a product of the support table`);
  }
  if (stack.idioms && pluginRoot && !inPlugin(pluginRoot, stack.idioms)) out.push(`${stack.idioms} is not in the plugin`);
  return out;
}

