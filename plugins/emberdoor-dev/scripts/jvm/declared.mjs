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

/** Comments blanked; strings are kept, since that is where versions are written. */
export const bare = (text) => text.replace(/\/\*[\s\S]*?\*\/|^\s*(?:\/\/|#)[^\n]*/gm, '');

/** `name = value` of the gradle.properties files. */
export const propertiesOf = (files) => new Map(files.filter((file) => file.rel.endsWith('gradle.properties'))
  .flatMap((file) => [...file.text.matchAll(/^\s*([\w.]+)\s*[=:]\s*(\S+)/gm)].map((m) => [m[1], m[2]])));

/** `$name` or `${name}` read from those properties; any other text is left as it is. */
export const referred = (raw, properties) => properties.get(/^\$\{?(\w+)\}?$/.exec(raw ?? '')?.[1]) ?? raw;

const eeListed = (node) => [child(node, 'dependencies'), child(node, 'dependencyManagement', 'dependencies')]
  .flatMap((l) => l?.children ?? [])
  .filter((d) => {
    const [group, artifact] = [value(child(d, 'groupId')), value(child(d, 'artifactId')) ?? ''];
    return (group === 'javax' && /^javaee(-web)?-api$/.test(artifact)) || (group === 'jakarta.platform' && EE_API.test(artifact));
  });

const major = (text) => (/^\d+(\.|$|-)/.test(text ?? '') ? Number.parseInt(text, 10) : null);

/** What one POM names itself: [{ major }] or [{ problem }]. */
function eeOf(pom) {
  const out = eeListed(pom.project).map((d) => {
    const read = major(resolve(value(child(d, 'version')) ?? '${version}', [pom]));
    return read === null ? { problem: `${pom.rel}: the Jakarta EE version is not set in this file` } : { major: read };
  });
  const profiled = (child(pom.project, 'profiles')?.children ?? []).some((p) => eeListed(p).length);
  return !out.length && profiled ? [{ problem: `${pom.rel}: the Jakarta EE version is set by a profile, and which profile is active is not known` }] : out;
}

const EE_ARTIFACT = /jakarta\.jakartaee(?:-web|-core)?-(?:api|bom)\b|javaee(?:-web)?-api\b/;

/** What a Gradle script or a version catalogue names: [{ major } | { named } | { problem }]. */
function eeOfGradle(file, properties) {
  const text = bare(file.text);
  const versions = new Map([...text.matchAll(/^\s*([\w.-]+)\s*=\s*["']([^"']+)["']/gm)].map((m) => [m[1], m[2]]));
  return text.split('\n').filter((line) => EE_ARTIFACT.test(line)).map((line) => {
    const ref = /\bversion\.ref\s*=\s*["']([^"']+)["']/.exec(line)?.[1];
    const raw = /(?:-api|-bom):([^"':@]+)/.exec(line)?.[1]
      ?? (ref ? versions.get(ref) : /\bversion\s*[:=]\s*["']([^"']+)["']/.exec(line)?.[1]);
    if (raw === undefined && !ref && !/\bversion\s*[:=]/.test(line)) return { named: true };
    const read = major(referred(raw, properties));
    return read === null ? { problem: `${file.rel}: the Jakarta EE version is not written as a number` } : { major: read };
  });
}

/** The Jakarta EE (or Java EE) major each build file names: [{ dir, major | named | problem }]. */
export function declaredEE(dir) {
  const read = sources(dir, (name) => name === 'pom.xml').files.map(readPom);
  const out = read.filter((p) => p.problem).map((p) => ({ dir: folderOf(p.rel), problem: p.problem }));
  const own = new Map(read.filter((p) => !p.problem).map((p) => [p, eeOf(p)]));
  for (const pom of own.keys()) {
    // A parent can stand in a sibling folder: what it names holds for the module too.
    const from = chainOf(pom, [...own.keys()]).chain.find((p) => own.get(p).length);
    out.push(...(own.get(from) ?? []).map((said) => ({ ...said, dir: folderOf(pom.rel) })));
  }
  const gradle = sources(dir, (name) => /\.gradle(\.kts)?$|^gradle\.properties$|\.versions\.toml$/.test(name)).files;
  const properties = propertiesOf(gradle);
  for (const file of gradle) {
    // A version catalogue belongs to the whole build above its `gradle` folder.
    const at = file.rel.endsWith('.toml') ? folderOf(file.rel).replace(/(^|\/)gradle\/$/, '$1') : folderOf(file.rel);
    out.push(...eeOfGradle(file, properties).map((said) => ({ ...said, dir: at })));
  }
  return out;
}

/** What the nearest build above a source says; null when none names the platform. */
export function nearest(declared, rel) {
  const above = declared.filter((d) => rel.startsWith(d.dir));
  if (!above.length) return null;
  // A module that names an artifact without a version takes the version written above it.
  const read = above.filter((d) => !d.named);
  if (!read.length) return { problem: `the build above ${rel} names Jakarta EE and no Jakarta EE version is written in the files read` };
  const depth = Math.max(...read.map((d) => d.dir.length));
  const own = read.filter((d) => d.dir.length === depth);
  return own.find((d) => d.problem) ?? { major: Math.max(...own.map((d) => d.major)) };
}
