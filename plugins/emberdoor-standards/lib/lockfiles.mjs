/** Which package manifests name dependencies and have no lockfile beside them or above. Node standard library only. */
import path from 'node:path';

const some = (o) => Object.keys(o ?? {}).length > 0;
const section = (text, re) => re.test(text);

/** Each manifest: how to see that it names dependencies, and the lockfiles that fix their versions. */
const KINDS = [
  { file: 'package.json', needs: (c, f) => { const v = c.json(f); return v ? some(v.dependencies) || some(v.devDependencies) || some(v.optionalDependencies) : null; }, locks: ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'] },
  { file: 'composer.json', needs: (c, f) => { const v = c.json(f); return v ? some(v.require) || some(v['require-dev']) : null; }, locks: ['composer.lock'] },
  { file: 'Cargo.toml', text: /^\s*\[(?:[\w.'"()= -]+\.)?(?:dev-|build-)?dependencies/m, locks: ['Cargo.lock'] },
  { file: 'go.mod', text: /^\s*require\b/m, locks: ['go.sum'] },
  { file: 'Gemfile', text: /^\s*gem\s/m, locks: ['Gemfile.lock'] },
  { file: 'pyproject.toml', text: /^\s*dependencies\s*=\s*\[\s*["'\n]|^\s*\[tool\.poetry\.(?:[\w.-]+\.)?dependencies\]/m, locks: ['uv.lock', 'poetry.lock', 'pdm.lock', 'pylock.toml'] },
];

const above = (dir) => (dir === '.' || dir === '' ? ['.'] : [dir, ...above(path.posix.dirname(dir))]);

export function lockfileFindings(c) {
  const all = new Set(c.files);
  const has = (dir, names) => names.some((n) => all.has(dir === '.' ? n : `${dir}/${n}`));
  let seen = 0;
  const findings = KINDS.flatMap((kind) => c.files.filter((f) => path.posix.basename(f) === kind.file).flatMap((file) => {
    const needs = kind.needs ? kind.needs(c, file) : section(c.read(file) ?? '', kind.text);
    if (!needs) return [];
    seen += 1;
    return above(path.posix.dirname(file)).some((dir) => has(dir, kind.locks)) ? [] : [{ file, message: `it names dependencies and there is no ${kind.locks.slice(0, 3).join(', ')} beside it or above, so two installs can differ` }];
  }));
  return seen ? { findings } : { findings, nothing: `no manifest names dependencies (${KINDS.map((k) => k.file).join(', ')})` };
}
