/**
 * What a .NET project file says about a property, read from the files and nothing else. Node standard
 * library only. MSBuild is not started, so whatever only MSBuild could work out is a problem, not a guess.
 *
 *   projectOf(dir, rel, text)        the project with the files MSBuild imports around it.
 *   property(project, name)          { value, file, line }, {} when nobody sets it, or { problem }.
 *   frameworks(project)              { list } or { problem }.
 *
 * Order: the nearest Directory.Build.props, then Directory.Packages.props, then the project file; the
 * last setting wins. A conditional one, a value with $(...), an <Import> and a Directory.Build.targets
 * that names the property are problems.
 */

import fs from 'node:fs';
import path from 'node:path';

import { readText, upwards } from '../node-typescript/project.mjs';

const blank = (text) => text.replace(/<!--[\s\S]*?(?:-->|$)/g, (t) => t.replace(/[^\n]/g, ' '));
const lineAt = (text, index) => text.slice(0, index).split('\n').length;
const posix = (dir, file) => path.relative(dir, file).split(path.sep).join('/');

function nearest(from, name) {
  for (const folder of upwards(from)) {
    const file = path.join(folder, name);
    if (fs.existsSync(file)) return { file, ...readText(file) };
  }
  return null;
}

export function projectOf(dir, rel, text) {
  const file = path.join(dir, ...rel.split('/'));
  const folder = path.dirname(file);
  const before = ['Directory.Build.props', 'Directory.Packages.props'].map((n) => nearest(folder, n)).filter(Boolean);
  const chain = [...before, { file, text }].map((f) => ({ name: posix(dir, f.file), text: f.text === undefined ? undefined : blank(f.text), problem: f.problem }));
  const after = nearest(folder, 'Directory.Build.targets');
  const targets = after ? { name: posix(dir, after.file), text: after.text === undefined ? undefined : blank(after.text), problem: after.problem } : null;
  // `files` is every file that can silence a warning: what is imported before the project, and after it.
  return { dir, rel, folder, chain, files: targets ? [...chain, targets] : chain, after: targets?.text ?? '' };
}

/** Every <name>value</name>, with whether a Condition, a Choose or a Target stands around it. */
function settings(text, name) {
  const guards = [...text.matchAll(/<(PropertyGroup|Choose|Target)\b[^>]*?(?<!\/)>[\s\S]*?<\/\1>/g)]
    .filter((m) => m[1] !== 'PropertyGroup' || /\bCondition\s*=/.test(m[0].slice(0, m[0].indexOf('>') + 1)))
    .map((m) => [m.index, m.index + m[0].length]);
  return [...text.matchAll(new RegExp(`<${name}(\\s[^>]*)?>([^<]*)</${name}>`, 'g'))].map((m) => ({
    value: m[2].trim(), line: lineAt(text, m.index),
    conditional: /\bCondition\s*=/.test(m[1] ?? '') || guards.some(([from, to]) => m.index > from && m.index < to),
  }));
}

export function property(project, name) {
  const unread = project.chain.find((f) => f.text === undefined);
  if (unread) return { problem: unread.problem ?? `${unread.name} cannot be read` };
  if (new RegExp(`<${name}[\\s>]`).test(project.after)) return { problem: `Directory.Build.targets sets ${name} after the project` };
  const all = project.chain.flatMap((f) => settings(f.text, name).map((s) => ({ ...s, file: f.name })));
  if (all.some((s) => s.conditional)) return { problem: `${name} is set under a condition in ${project.rel} or a file around it` };
  const last = all.at(-1);
  if (!last) return project.chain.some((f) => /<Import\s/.test(f.text)) ? { problem: `${name} is not set here, and an imported file may set it` } : {};
  return last.value.includes('$(') ? { problem: `${name} is ${last.value}: only MSBuild knows what that is` } : last;
}

export function frameworks(project) {
  for (const name of ['TargetFrameworks', 'TargetFramework']) {
    const set = property(project, name);
    if (set.problem) return { problem: set.problem };
    const list = (set.value ?? '').split(';').map((t) => t.trim()).filter(Boolean);
    if (list.length) return { list };
  }
  return { problem: `${project.rel} declares no target framework` };
}

/** The major of net5.0 and later, netcoreappN as N; null for .NET Framework and netstandard. */
export const majorOf = (framework) => {
  const m = /^(?:net(\d+)\.\d+|netcoreapp(\d+)\.\d+)(?:-[\w.]+)?$/i.exec(framework);
  return m ? Number(m[1] ?? m[2]) : null;
};
