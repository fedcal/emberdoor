/**
 * The version of Kotlin, Quarkus or Micronaut that the build files declare. Node standard library only, and
 * no build tool is started, so this reads what is written: where a parent POM, a profile or a setting can
 * make another version effective, the answer is a problem and not a number.
 *
 *   declaredVersions(dir, framework)   [{ dir, major, minor } | { dir, named: true } | { dir, problem }]
 *   versionFor(declared, rel)          what holds for a source: { major, minor }, { problem }, or null when
 *                                      no build above it names the framework.
 */

import { sources } from '../shared/files.mjs';
import { folderOf, resolve } from './declared.mjs';
import { chainOf, child, readPom, value } from './pom.mjs';

export const FRAMEWORKS = Object.freeze({
  kotlin: {
    name: 'Kotlin',
    group: /^org\.jetbrains\.kotlin$/,
    properties: ['kotlin.version'],
    artifacts: /^(kotlin-maven-plugin|kotlin-stdlib(-jdk[78])?|kotlin-bom)$/,
    parent: null,
    gradleNamed: /org\.jetbrains\.kotlin\b|\bkotlin\s*\(\s*["']/,
    gradle: [
      /\bkotlin\s*\(\s*["'][\w.-]+["']\s*\)\s*version\s*\(?\s*["']([^"']+)["']/g,
      /["']org\.jetbrains\.kotlin\.[\w.-]+["']\s*\)?\s*version\s*\(?\s*["']([^"']+)["']/g,
      /["']org\.jetbrains\.kotlin:kotlin-(?:gradle-plugin|stdlib[\w-]*|bom):([^"']+)["']/g,
    ],
    catalogue: /org\.jetbrains\.kotlin\b/,
  },
  quarkus: {
    name: 'Quarkus',
    group: /^io\.quarkus(\.platform)?$/,
    properties: ['quarkus.platform.version', 'quarkus.version'],
    artifacts: /^(quarkus-bom|quarkus-universe-bom|quarkus-maven-plugin)$/,
    parent: null,
    gradleNamed: /\bio\.quarkus\b|^\s*quarkusPlatformVersion\s*[=:]/m,
    gradle: [
      /^\s*quarkus(?:Platform|Plugin)Version\s*[=:]\s*(\S+)/gm,
      /["']io\.quarkus["']\s*\)?\s*version\s*\(?\s*["']([^"']+)["']/g,
      /["']io\.quarkus(?:\.platform)?:quarkus-bom:([^"']+)["']/g,
    ],
    catalogue: /\bio\.quarkus\b/,
  },
  micronaut: {
    name: 'Micronaut',
    group: /^io\.micronaut(\.[\w.]+)?$/,
    properties: ['micronaut.version'],
    artifacts: /^micronaut-(bom|platform)$/,
    parent: /^io\.micronaut(\.platform)?:micronaut-parent$/,
    gradleNamed: /\bio\.micronaut\b|\bmicronaut\s*\{|^\s*micronautVersion\s*[=:]/m,
    // The version of the io.micronaut.application plugin is the plugin's own, not the framework's.
    gradle: [
      /^\s*micronautVersion\s*[=:]\s*(\S+)/gm,
      /\bmicronaut\s*\{[^{}]*?\bversion\b(?:\.set)?\s*(?:=\s*|\(\s*)?["']([^"']+)["']/g,
      /["']io\.micronaut(?:\.platform)?:micronaut-(?:bom|platform):([^"']+)["']/g,
    ],
    catalogue: /io\.micronaut(\.platform)?:micronaut-(bom|platform)/,
  },
});

const numbers = (text) => {
  const m = /^(\d+)\.(\d+)/.exec(text ?? '');
  return m ? { major: Number(m[1]), minor: Number(m[2]) } : null;
};

/* ----------------------------------------------------------------- Maven */

const LISTS = [['dependencyManagement', 'dependencies'], ['dependencies'], ['build', 'pluginManagement', 'plugins'], ['build', 'plugins']];

/** The dependencies and plugins of a POM that belong to the framework. */
const entries = (pom, f) => LISTS.flatMap((l) => child(pom.project, ...l)?.children ?? [])
  .filter((d) => f.group.test(value(child(d, 'groupId')) ?? ''))
  .map((d) => ({ artifact: value(child(d, 'artifactId')) ?? '', version: value(child(d, 'version')) }));

const parentOf = (pom, f) => (f.parent?.test(pom.parent ?? '') ? value(child(pom.project, 'parent', 'version')) : undefined);

const inProfiles = (pom, f) => (child(pom.project, 'profiles')?.children ?? [])
  .some((p) => (child(p, 'properties')?.children ?? []).some((x) => f.properties.includes(x.name)));

function ofPom(pom, all, f) {
  const { chain, unread } = chainOf(pom, all);
  const named = chain.some((p) => parentOf(p, f) || entries(p, f).length || f.properties.some((n) => Object.hasOwn(p.properties, n)));
  if (!named) return null;
  if (chain.some((p) => inProfiles(p, f))) return { problem: `${pom.rel}: a profile sets the ${f.name} version, and which profile is active is not known` };

  const pinned = chain.flatMap((p) => entries(p, f)).find((e) => f.artifacts.test(e.artifact) && e.version);
  const property = f.properties.map((n) => chain.find((p) => Object.hasOwn(p.properties, n))?.properties[n]).find(Boolean);
  const framework = chain.map((p) => parentOf(p, f)).find(Boolean);
  // A version written on the BOM or the plugin holds; under the framework's own parent its property wins.
  const raw = framework ? property ?? framework : pinned?.version ?? property;
  const outside = unread && !(f.parent?.test(unread));
  if (outside && !pinned) {
    return { problem: `${pom.rel}: ${raw ? 'declared, not shown to be effective' : `the ${f.name} version is not declared here`}: the parent ${unread} was not read` };
  }
  const resolved = raw === undefined ? null : resolve(raw, chain);
  const read = numbers(resolved);
  return read ?? { problem: `${pom.rel}: the ${f.name} version is not set in the files read` };
}

/* ---------------------------------------------------------------- Gradle */

/** Comments blanked; strings are kept, since that is where versions are written. */
const bare = (text) => text.replace(/\/\*[\s\S]*?\*\/|^\s*(?:\/\/|#)[^\n]*/gm, '');

function catalogueVersions(text, f) {
  const named = new Map([...text.matchAll(/^\s*([\w.-]+)\s*=\s*["']([^"']+)["']/gm)].map((m) => [m[1], m[2]]));
  return text.split('\n').filter((line) => f.catalogue.test(line)).map((line) => {
    const ref = /version\.ref\s*=\s*["']([^"']+)["']/.exec(line)?.[1];
    return ref ? named.get(ref) : /\bversion\s*=\s*["']([^"']+)["']/.exec(line)?.[1] ?? /["'][\w.-]+:[\w.-]+:([^"']+)["']/.exec(line)?.[1];
  });
}

/** `$name` or `${name}` read from the gradle.properties files; any other text is left as it is. */
const referred = (raw, properties) => properties.get(/^\$\{?(\w+)\}?$/.exec(raw ?? '')?.[1]) ?? raw;

function ofGradle(file, f, properties) {
  const text = bare(file.text);
  const toml = file.rel.endsWith('.toml');
  if (!(toml ? f.catalogue : f.gradleNamed).test(text)) return [];
  const dir = toml ? folderOf(file.rel).replace(/(^|\/)gradle\/$/, '$1') : folderOf(file.rel);
  const raw = toml ? catalogueVersions(text, f) : f.gradle.flatMap((p) => [...text.matchAll(p)].map((m) => m[1]));
  if (!raw.length) return [{ dir, named: true }];
  return raw.map((v) => ({ dir, ...(numbers(referred(v, properties)) ?? { problem: `${file.rel}: the ${f.name} version is not written as a number` }) }));
}

/* ------------------------------------------------------------------ both */

export function declaredVersions(dir, framework) {
  const f = FRAMEWORKS[framework];
  const maven = sources(dir, (name) => name === 'pom.xml');
  const read = maven.files.map(readPom);
  const poms = read.filter((p) => !p.problem);
  const fromMaven = poms.flatMap((pom) => {
    const said = ofPom(pom, poms, f);
    return said ? [{ dir: folderOf(pom.rel), ...said }] : [];
  });
  const broken = read.filter((p) => p.problem).map((p) => ({ dir: folderOf(p.rel), problem: p.problem }));
  const gradle = sources(dir, (name) => /\.gradle(\.kts)?$|^gradle\.properties$|\.versions\.toml$/.test(name));
  const properties = new Map(gradle.files.filter((file) => file.rel.endsWith('gradle.properties'))
    .flatMap((file) => [...file.text.matchAll(/^\s*([\w.]+)\s*[=:]\s*(\S+)/gm)].map((m) => [m[1], m[2]])));
  return [...fromMaven, ...broken, ...gradle.files.flatMap((file) => ofGradle(file, f, properties))];
}

export function versionFor(declared, rel) {
  const above = declared.filter((d) => rel.startsWith(d.dir));
  if (!above.length) return null;
  const deepest = (list) => list.filter((d) => d.dir.length === Math.max(...list.map((x) => x.dir.length)));
  // A module that names a plugin without a version takes the version written above it.
  const read = above.filter((d) => !d.named);
  if (!read.length) return { problem: `the build above ${rel} names it and no version is written in the files read` };
  const own = deepest(read);
  const broken = own.find((d) => d.problem);
  if (broken) return { problem: broken.problem };
  if (new Set(own.map((d) => `${d.major}.${d.minor}`)).size > 1) return { problem: `the build above ${rel} writes two versions of it` };
  return { major: own[0].major, minor: own[0].minor };
}
