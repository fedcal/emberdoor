/** Dependency manifests shipped inside a plugin or skill. */
import path from 'node:path';
import { readJson, readText } from './sources.mjs';

/** `setup.py` is run by the installer: what it starts, starts at install. */
export function setupScript(ctx, base, rel, at) {
  const text = readText(ctx, path.join(base, rel), base, at);
  if (text !== null && /\bos\.(system|popen)\s{0,3}\(|\bsubprocess\b|\burlopen\b|\bexec\s{0,3}\(/.test(text)) {
    ctx.add('install-script', at, { key: rel, content: text, detail: 'setup.py starts a process or fetches code' });
  }
}

const LOCKS = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'];
export const isManifest = (rel) => /(^|\/)(package\.json|requirements[\w.-]*\.txt)$/.test(rel);

export function dependencyFile(ctx, base, rel, at, files) {
  const file = path.join(base, rel);
  if (rel.endsWith('.txt')) {
    const text = readText(ctx, file, base, at);
    const loose = (text ?? '').split('\n').some((l) => l.trim() && !/^\s*(#|-)/.test(l) && !l.includes('=='));
    if (loose) ctx.add('deps-unpinned', at, { key: rel, content: text, detail: 'a requirement has no exact version' });
    return;
  }
  const json = readJson(ctx, file, base, at);
  if (!json) return;
  for (const name of ['preinstall', 'install', 'postinstall', 'prepare']) {
    if (typeof json.scripts?.[name] === 'string') ctx.add('install-script', at, { key: `${name} ${json.scripts[name]}`, content: json.scripts[name], detail: `${name} script` });
  }
  const named = { ...json.dependencies, ...json.optionalDependencies };
  const specs = Object.values(named);
  const dir = rel.slice(0, -'package.json'.length);
  const locked = LOCKS.some((l) => files.includes(`${dir}${l}`));
  if (!locked && specs.some((v) => !/^\d+\.\d+\.\d+/.test(String(v)))) {
    // An override can replace a package, so it is part of what an acceptance covers.
    ctx.add('deps-unpinned', at, { key: rel, content: { named, overrides: json.overrides ?? null }, detail: 'version ranges and no lockfile' });
  }
}
