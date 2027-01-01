// Which npm packages have code in the files that the site sends to a browser. The integration writes them down while Astro builds, from
// what the bundler put in each file; check-notices.mjs compares them with the page of the notices. Node standard library only.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { packageOf } from '../../../scripts/lib/notices.mjs';

/** Written by each build, below site/, and not committed. */
export const RECORD = '.astro/shipped.json';
/** Modules that a tool makes while it builds, and the package that makes them. */
const MADE_BY = [[/^virtual:starlight\//, '@astrojs/starlight'], [/^(?:virtual:)?astro:/, 'astro'], [/^vite\//, 'vite'], [/^rolldown\//, 'rolldown']];
const STYLE = /\.css(?:$|\?)|[?&]type=style\b/;

/** Where a module comes from: { name }, { own: true } or { unknown }. */
export function originOf(id) {
  const plain = id.replaceAll('\0', '').trim();
  const name = packageOf(plain) ?? MADE_BY.find(([made]) => made.test(plain))?.[1];
  if (name) return { name };
  return path.isAbsolute(plain.split('?')[0]) || /^[A-Za-z]:[\\/]/.test(plain) ? { own: true } : { unknown: plain };
}

const sorted = (all) => [...new Set(all)].sort();

/** An Astro integration. It changes nothing in what is built. */
export function shippedPackages({ root }) {
  const files = {};
  const styles = [];
  const plugin = {
    name: 'emberdoor-shipped-packages',
    generateBundle(_, bundle) {
      styles.push(...[...this.getModuleIds()].filter((id) => STYLE.test(id)));
      for (const [file, made] of Object.entries(bundle)) {
        if (made.type === 'asset') files[file] = made.originalFileNames ?? [];
        else if (this.environment?.name === 'client') files[file] = Object.entries(made.modules).filter(([, m]) => m.renderedLength > 0).map(([id]) => id);
      }
    },
  };
  const write = () => {
    const origins = (ids) => { const all = ids.map(originOf); return { packages: sorted(all.map((o) => o.name).filter(Boolean)), unknown: sorted(all.map((o) => o.unknown).filter(Boolean)) }; };
    const out = path.join(root, RECORD);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify({ files: Object.fromEntries(Object.entries(files).map(([f, ids]) => [f, origins(ids)])), styles: origins(styles) }, null, 1)}\n`);
  };
  return { name: plugin.name, hooks: { 'astro:config:setup': ({ updateConfig }) => updateConfig({ vite: { plugins: [plugin] } }), 'astro:build:done': write } };
}

/** Files that a package writes by itself, outside the bundler: which files, and which packages of the lock file. */
const WRITTEN = [
  { file: /^_astro\/ec\.[^/]+\.(?:js|css)$/, packages: /(?:^|\/)(?:[\w-]+-)?expressive-code$|^@expressive-code\// },
  { file: /^pagefind\//, packages: /^pagefind$|^@pagefind\/default-ui$/ },
];
const CODE = /\.(?:m?js|css|wasm|pagefind|woff2?|ttf|otf)$/;

const walk = (dir, below = '') => readdirSync(path.join(dir, below), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(dir, `${below}${e.name}/`) : [`${below}${e.name}`]));

/** { packages, unknown }: the packages with code in the built site, and the files or modules that nobody can account for. */
export function packagesIn(dist, record, installed) {
  const packages = [...record.styles.packages];
  const unknown = record.styles.unknown.map((id) => `a style: ${id}`);
  for (const file of walk(dist)) {
    const known = record.files[file];
    const by = WRITTEN.filter((w) => w.file.test(file)).flatMap((w) => installed.filter((name) => w.packages.test(name)));
    packages.push(...by, ...(known?.packages ?? []));
    unknown.push(...(known?.unknown ?? []).map((id) => `${file}: ${id}`));
    if (CODE.test(file) && !known && !by.length) unknown.push(`${file}: the build did not record it`);
  }
  return { packages: sorted(packages), unknown };
}
