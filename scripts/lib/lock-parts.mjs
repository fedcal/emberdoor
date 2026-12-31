/**
 * The packages of a package-lock.json as a CycloneDX 1.5 list. It reads the lock file and nothing else: no network, no installed
 * folder, and no clock, so the same lock file always gives the same list. `npm sbom` lists the same packages, and writes the time and
 * its own version beside them, so its list differs at each run. Node standard library only.
 */
import crypto from 'node:crypto';

const HASHES = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };
const byText = (a, b) => (a < b ? -1 : Number(a > b));
const nameOf = (where, p) => p.name ?? where.slice(where.lastIndexOf('node_modules/') + 'node_modules/'.length);

/** Where npm finds `name` for the package at `from`: inside it, or in the nearest folder above. */
function find(packages, from, name) {
  for (let at = from; ;) {
    const where = `${at ? `${at}/` : ''}node_modules/${name}`;
    if (packages[where]) return where;
    if (!at) return null;
    const up = at.lastIndexOf('node_modules/');
    at = up > 0 ? at.slice(0, up - 1) : '';
  }
}

const licences = (stated) => {
  if (typeof stated !== 'string' || !stated) return {};
  if (/^SEE LICEN[CS]E/i.test(stated)) return { licenses: [{ license: { name: stated } }] };
  return { licenses: [/[\s()]/.test(stated) ? { expression: stated } : { license: { id: stated } }] };
};
const hashes = (integrity) => {
  const all = String(integrity ?? '').split(/\s+/).map((h) => /^(\w+)-(.+)$/.exec(h)).filter((m) => m && HASHES[m[1]]);
  return all.length ? { hashes: all.map(([, alg, value]) => ({ alg: HASHES[alg], content: Buffer.from(value, 'base64').toString('hex') })) } : {};
};

/** One package, wherever and however many times it is installed. */
function component(ref, copies) {
  const p = copies[0];
  return {
    'bom-ref': ref, type: 'library', name: p.name, version: p.version,
    scope: copies.every((c) => c.optional) ? 'optional' : 'required',
    ...hashes(p.integrity), ...licences(p.license),
    purl: `pkg:npm/${p.name.replace(/^@/, '%40')}@${encodeURIComponent(p.version)}`,
    ...(p.resolved ? { externalReferences: [{ type: 'distribution', url: p.resolved }] } : {}),
    ...(copies.every((c) => c.dev) ? { properties: [{ name: 'cdx:npm:package:development', value: 'true' }] } : {}),
  };
}

export function listOfLock(text) {
  const plain = text.replace(/\r\n/g, '\n');
  const { lockfileVersion, packages } = JSON.parse(plain);
  if (![2, 3].includes(lockfileVersion)) throw new Error(`lockfileVersion ${lockfileVersion} is not read: 2 or 3 is`);
  const places = Object.keys(packages ?? {}).filter((w) => w !== '' && !packages[w].link);
  if (!packages?.[''] || !places.length) throw new Error('the lock file has no package');
  const refs = Object.fromEntries(['', ...places].map((w) => [w, `${w ? nameOf(w, packages[w]) : packages[''].name}@${packages[w].version}`]));
  const needs = (w) => {
    const p = packages[w];
    const wanted = Object.keys({ ...p.dependencies, ...p.optionalDependencies, ...p.peerDependencies, ...(w ? {} : p.devDependencies) });
    return wanted.map((n) => refs[find(packages, w, n)]).filter(Boolean);
  };
  const byRef = Map.groupBy(places, (w) => refs[w]);
  const all = [...byRef.keys()].sort(byText);
  const root = packages[''];
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: {
      component: { 'bom-ref': refs[''], type: 'application', name: root.name, version: root.version, ...licences(root.license) },
      properties: [{ name: 'emberdoor:lock-file-sha256', value: crypto.createHash('sha256').update(plain).digest('hex') }],
    },
    components: all.map((ref) => component(ref, byRef.get(ref).map((w) => ({ ...packages[w], name: nameOf(w, packages[w]) })))),
    dependencies: [{ ref: refs[''], dependsOn: [...new Set(needs(''))].sort(byText) }, ...all.map((ref) => ({ ref, dependsOn: [...new Set(byRef.get(ref).flatMap(needs))].sort(byText) }))],
  };
}
