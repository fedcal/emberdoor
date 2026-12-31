/**
 * The result files that the delivery file names, read from the project. Node standard library only.
 *
 *   filesOf(root, glob)                       -> { files: [relative path] } | { problem }
 *   declared(tenant, kind, { environment })   -> [{ format, glob }] | null when the file names none for it
 *   readDeclared(root, list, kernel)          -> [{ name, format, text, modifiedAt }]
 *
 * A glob knows `*`, `?` and `**`. No link is followed: a folder of the project could lead anywhere. The number of files
 * and of folders is limited, and past the limit nothing is returned: a part of the results is not the results.
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_FILES = 5000;
const MAX_FOLDERS = 20_000;
const segmentsOf = (glob) => glob.split(/[\\/]/).filter((s) => s && s !== '.');
const escaped = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');
const matcher = (segment) => new RegExp(`^${escaped(segment).replace(/\*+/g, '[^/]*').replace(/\?/g, '[^/]')}$`);

/** The next places in the pattern after a folder or a file with this name was met at `i`. */
function after(pattern, i, name) {
  if (pattern[i] === '**') return [i, ...after(pattern, i + 1, name)];
  return i < pattern.length && matcher(pattern[i]).test(name) ? [i + 1] : [];
}

export function filesOf(root, glob) {
  const pattern = segmentsOf(glob);
  if (pattern.at(-1) === '**') pattern.push('*');
  const files = [];
  const waiting = [{ at: '', states: [0] }];
  for (let seen = 0; waiting.length; seen += 1) {
    if (seen > MAX_FOLDERS || files.length > MAX_FILES) return { problem: `more than ${MAX_FILES} files or ${MAX_FOLDERS} folders for ${glob}` };
    const { at, states } = waiting.pop();
    let entries;
    try { entries = fs.readdirSync(path.join(root, ...segmentsOf(at)), { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const next = [...new Set(states.flatMap((i) => after(pattern, i, e.name)))];
      const here = at ? `${at}/${e.name}` : e.name;
      if (e.isFile() && next.includes(pattern.length)) files.push(here);
      if (e.isDirectory() && next.some((i) => i < pattern.length)) waiting.push({ at: here, states: next });
    }
  }
  return { files: files.sort() };
}

/** Which files hold the results of one kind of test: in an environment, or of the build. */
export function declared(tenant, kind, { environment = null } = {}) {
  if (environment) return kind === 'functional' ? tenant.environments.find((e) => e.id === environment)?.functional?.results ?? null : null;
  if (kind === 'end-to-end') return tenant.endToEnd?.results ?? null;
  const own = tenant.components.flatMap((c) => (c.results ?? []).filter((r) => r.kind === kind));
  return own.length ? own : null;
}

/** One entry for a pattern that finds nothing: a component whose tests left no file must not hide behind another one. */
export function readDeclared(root, list, kernel) {
  return list.flatMap(({ format, glob }) => {
    const found = filesOf(root, glob);
    if (found.problem || !found.files.length) return [{ name: glob, format, missing: found.problem ?? 'no file is there' }];
    return found.files.map((name) => {
      const file = path.join(root, ...name.split('/'));
      const text = kernel.readInside(root, file);
      return text === null ? { name, format, missing: 'it is not an ordinary file inside the project' } : { name, format, text, modifiedAt: fs.statSync(file).mtimeMs };
    });
  });
}
