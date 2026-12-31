/** What the commands of emberdoor-robotics share. Node standard library only. */
import path from 'node:path';

export const EXIT = Object.freeze({ clean: 0, found: 1, notMeasured: 2 });
export const full = (v) => typeof v === 'string' && v.trim() !== '';
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** Folders that hold what a tool built or somebody else wrote. */
const SKIP = /(?:^|\/)(?:node_modules|build|install|log|\.git|\.pio|\.venv|venv|dist|third_party|vendor)\//;
export const own = (files) => files.filter((f) => !SKIP.test(`/${f}`));
export const read = ({ root, kernel }, f) => kernel.readInside(root, path.join(root, ...f.split('/')));

/** Text with the comments blanked, so that a line keeps its number. */
export function withoutComments(text, file) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  return /\.py$/.test(file) ? text.replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1|#[^\n]*/g, (m) => (m[0] === '#' ? blank(m) : m)) : text.replace(/"(?:\\.|[^"\\\n])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '"' ? m : blank(m)));
}
export const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** A path given by a person: a file or folder of the project, or null. */
export function inside(root, given) {
  const rel = path.relative(root, path.resolve(root, given ?? '.')).split(path.sep).join('/');
  return rel.startsWith('..') || path.isAbsolute(rel) ? null : rel;
}
export const under = (files, base) => (base ? files.filter((f) => f === base || f.startsWith(`${base}/`)) : files);

/** A schema of the kernel, applied; the first problem as text, or null. */
export function schemaProblem(kernel, id, doc) {
  const { schema, dir } = kernel.loadSchema(id);
  const [first] = kernel.validate(schema, doc, { schemaDir: dir });
  return first ? `${id}: ${typeof first === 'string' ? first : JSON.stringify(first)}` : null;
}
export function printFindings(out, findings) {
  for (const f of findings) out(`${[f.file, f.line].filter(Boolean).join(':')}${f.file ? '  ' : ''}${f.text}`);
}
