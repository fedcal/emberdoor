#!/usr/bin/env node
/**
 * The check of the angular pack. Node standard library only, no network, and no program is started.
 *
 *   node check.mjs strict-templates      in the directory of the Angular project
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told.
 */

import fs from 'node:fs';
import path from 'node:path';

import { openConfig } from '../node-typescript/tsconfig.mjs';
import { lineOf } from '../node-typescript/project.mjs';
import { found, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';

const MAX_DEPTH = 20;

/** `angularCompilerOptions.strictTemplates` with relative `extends` followed. */
function setting(file, depth = 0) {
  const { config, problem } = openConfig(file);
  if (problem) return { problem };
  const own = config.doc.angularCompilerOptions?.strictTemplates;
  if (own !== undefined) return { value: own, file, line: lineOf(config.text, 'strictTemplates') };
  if (depth === MAX_DEPTH) return { problem: '"extends" goes in a circle or is too deep' };
  for (const name of [config.doc.extends ?? []].flat().reverse()) {
    if (!/^\.{1,2}\//.test(name)) return { problem: `"extends" names ${name}, which is not followed` };
    const target = path.resolve(path.dirname(file), name);
    const next = setting(/\.json$/.test(name) ? target : `${target}.json`, depth + 1);
    if (next.problem || next.value !== undefined) return next;
  }
  return {};
}

function strictTemplates(dir) {
  const present = (n) => fs.existsSync(path.join(dir, n));
  const projects = present('projects') ? fs.readdirSync(path.join(dir, 'projects')).map((p) => `projects/${p}/tsconfig.app.json`).filter(present) : [];
  // The application configuration is what builds: the base counts through its `extends`.
  const own = present('tsconfig.app.json') ? ['tsconfig.app.json'] : projects.length ? [] : ['tsconfig.json'].filter(present);
  const names = [...own, ...projects];
  if (!names.length) return unknown('there is no tsconfig.json or tsconfig.app.json here');
  const answers = names.map((name) => {
    const { value, file, line, problem } = setting(path.join(dir, name));
    if (problem) return unknown(`${name}: ${problem}`);
    if (value === false) return found({ file: path.relative(dir, file).split(path.sep).join('/'), ...(line ? { line } : {}), text: 'strictTemplates is false: templates are checked in the less thorough basic mode' });
    // Unset: current Angular checks strictly, and an older one did not. The version is not judged here.
    return value === true ? nothing : nothingSeen;
  });
  const all = merge(answers);
  // The same file is reached from both configurations.
  return { ...all, findings: [...new Map(all.findings.map((f) => [`${f.file}:${f.line}`, f])).values()] };
}

run({ 'strict-templates': strictTemplates });
