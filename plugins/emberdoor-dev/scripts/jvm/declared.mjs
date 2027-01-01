/** What the build files of a JVM project declare, and what the checks of the jvm pack share. Node standard library only. */

import { sources } from '../shared/files.mjs';
import { chainOf, child, readPom, value } from './pom.mjs';

/** Comments blanked and the text of strings emptied, the lines kept. */
export const code = (text) => text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => (m.startsWith('/') ? m.replace(/[^\n]/g, ' ') : `""${m.replace(/[^\n]/g, '')}`));

export const folderOf = (rel) => rel.slice(0, rel.lastIndexOf('/') + 1);

/** `${name}` replaced from the properties of the chain, the first that sets it; null when one stays. */
export function resolve(raw, chain) {
  let text = raw;
  for (let depth = 0; depth < 10 && text.includes('${'); depth += 1) {
    const before = text;
    text = text.replace(/\$\{([^}]+)\}/g, (whole, name) => chain.find((p) => Object.hasOwn(p.properties, name))?.properties[name] ?? whole);
    if (text === before) break;
  }
  return text.includes('${') ? null : text;
}

/* ----------------------------------------------------------- Jakarta EE */

const EE_API = /^jakarta\.(jakartaee(-web|-core)?-api|jakartaee-bom)$/;

/** What one POM names itself: [{ major }] or [{ problem }]. */
function eeOf(pom) {
  const out = [];
  const lists = [child(pom.project, 'dependencies'), child(pom.project, 'dependencyManagement', 'dependencies')];
  for (const d of lists.flatMap((l) => l?.children ?? [])) {
    const [group, artifact] = [value(child(d, 'groupId')), value(child(d, 'artifactId')) ?? ''];
    const javaee = group === 'javax' && /^javaee(-web)?-api$/.test(artifact);
    if (!javaee && !(group === 'jakarta.platform' && EE_API.test(artifact))) continue;
    const version = resolve(value(child(d, 'version')) ?? '${version}', [pom]);
    out.push(version === null ? { problem: `${pom.rel}: the Jakarta EE version is not set in this file` } : { major: Number.parseInt(version, 10) });
  }
  return out;
}

/** The Jakarta EE (or Java EE) major each build file names: [{ dir, major | problem }]. */
export function declaredEE(dir) {
  const read = sources(dir, (name) => name === 'pom.xml').files.map(readPom);
  const out = read.filter((p) => p.problem).map((p) => ({ dir: folderOf(p.rel), problem: p.problem }));
  const own = new Map(read.filter((p) => !p.problem).map((p) => [p, eeOf(p)]));
  for (const pom of own.keys()) {
    // A parent can stand in a sibling folder: what it names holds for the module too.
    const from = chainOf(pom, [...own.keys()]).chain.find((p) => own.get(p).length);
    out.push(...(own.get(from) ?? []).map((said) => ({ ...said, dir: folderOf(pom.rel) })));
  }
  // A version catalogue belongs to the whole build above its `gradle` folder.
  for (const file of sources(dir, (name) => /\.gradle(\.kts)?$|\.versions\.toml$/.test(name)).files) {
    const at = folderOf(file.rel).replace(/(^|\/)gradle\/$/, '$1');
    for (const m of file.text.matchAll(/(?:jakarta\.platform:jakarta\.jakartaee(?:-web|-core)?-(?:api|bom)|javax:javaee(?:-web)?-api):(\d+)/g)) out.push({ dir: at, major: Number(m[1]) });
  }
  return out;
}

/** What the nearest build above a source says; null when none says anything. */
export function nearest(declared, rel) {
  const above = declared.filter((d) => rel.startsWith(d.dir));
  if (!above.length) return null;
  const depth = Math.max(...above.map((d) => d.dir.length));
  const own = above.filter((d) => d.dir.length === depth);
  return own.find((d) => d.problem) ?? { major: Math.max(...own.map((d) => d.major)) };
}
