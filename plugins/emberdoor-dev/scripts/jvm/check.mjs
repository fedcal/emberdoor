#!/usr/bin/env node
/**
 * The checks of the jvm pack. Node standard library only, no network, and no program is started.
 *
 *   node check.mjs maven-release | gradle-target | virtual-thread-pool | javax-namespace
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told.
 */

import { found, lineAt, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';
import { sources } from '../shared/files.mjs';
import { chainOf, child, readPom, value } from './pom.mjs';

const RELEASE = 'maven.compiler.release';
const OLD_FORM = /^1\.(\d+)$/;

/* ------------------------------------------------------- maven-release */

function resolve(raw, chain) {
  let text = raw;
  for (let depth = 0; depth < 10 && text.includes('${'); depth += 1) {
    const before = text;
    text = text.replace(/\$\{([^}]+)\}/g, (whole, name) => chain.find((p) => Object.hasOwn(p.properties, name))?.properties[name] ?? whole);
    if (text === before) break;
  }
  return text.includes('${') ? null : text;
}

/** The first of the chain that sets it: the configuration of the plugin, or the user property. */
const inConfig = (chain, key) => chain.find((p) => p.config[key]);
const inProperty = (chain, key) => chain.find((p) => p.properties[`maven.compiler.${key}`]);
const written = (pom, key) => pom.config[key] ?? pom.properties[`maven.compiler.${key}`];

/** What this file itself declares, judged. */
function declared(pom, chain) {
  const release = written(pom, 'release');
  const any = release ?? written(pom, 'source') ?? written(pom, 'target');
  if (any === undefined) return nothing;
  const resolved = resolve(any, chain);
  if (resolved === null) return unknown(`${pom.rel}: ${any} is not set in the files read`);
  const number = OLD_FORM.exec(resolved)?.[1] ?? resolved;
  if (release !== undefined) {
    return OLD_FORM.test(resolved) ? found({ file: pom.rel, text: `the release is written ${resolved}: write ${number}, not ${resolved}` }) : nothing;
  }
  if (inConfig(chain, 'release') || inProperty(chain, 'release')) return nothing;
  return found({ file: pom.rel, text: `source or target ${resolved} with no release: the code can use an API that Java ${number} does not have. Set <release>${number}</release> (needs JDK 9 or later to build)` });
}

/** Why what this file declares may not be what Maven uses. */
function overridden(pom, chain, unread) {
  const own = ['release', 'source', 'target'].some((k) => written(pom, k) !== undefined);
  if (pom.config.release) return [];
  const above = inConfig(chain.slice(1), 'release');
  if (above && own) return [`${pom.rel}: declared here, not effective: ${above.rel} configures release ${above.config.release} on the compiler plugin, which a property or a source setting here does not change`];
  if (unread && own) return [`${pom.rel}: declared in this file, not shown to be effective: the parent ${unread} was not read and can override it`];
  if (unread && !chain.some((p) => ['release', 'source', 'target'].some((k) => written(p, k) !== undefined))) {
    return [`${pom.rel}: the Java release is not declared here, and the parent ${unread} that may set it was not read`];
  }
  return [];
}

function mavenRelease(dir) {
  const { files, problems } = sources(dir, (name) => name === 'pom.xml');
  if (!files.length) return unknown(...problems, 'there is no pom.xml here');
  const read = files.map(readPom);
  const poms = read.filter((p) => !p.problem);
  const answers = poms.map((pom) => {
    const { chain, unread } = chainOf(pom, poms);
    const why = [...overridden(pom, chain, unread), ...(pom.profiles ? [`${pom.rel}: a profile sets the compiler version, and which profile is active is not known`] : [])];
    return merge([declared(pom, chain), { findings: [], unknown: why }]);
  });
  const silent = poms.length && poms.every((p) => ['release', 'source', 'target'].every((k) => written(p, k) === undefined));
  return merge([unknown(...problems, ...read.filter((p) => p.problem).map((p) => p.problem)), ...answers, silent ? nothingSeen : nothing]);
}

/* ------------------------------------------------------- gradle-target */

/** Comments blanked and the text of strings emptied, the lines kept. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => (m.startsWith('/') ? m.replace(/[^\n]/g, ' ') : `""${m.replace(/[^\n]/g, '')}`));

const TOOLCHAIN = /JavaLanguageVersion\s*\.\s*of\s*\(|\bjvmToolchain\s*[({]/;
const STRICT = /options\s*\.\s*release\b|\brelease\s*\.\s*set\s*\(|\brelease\s*=\s*\d|--release\b/;
// Groovy also writes it without `=`; a string is already emptied to "".
const COMPAT = /\b(source|target)Compatibility\b(?:\s*(?:=(?!=)|\.set\b|\()|[ \t]+(?=\d|JavaVersion|""))/;

function gradleTarget(dir) {
  const { files, problems } = sources(dir, (name) => /\.gradle(\.kts)?$/.test(name));
  if (!files.length) return unknown(...problems, 'there is no Gradle build script here');
  // `--release` is written inside a string, so it is asked of the text with its strings.
  const read = files.map((f) => ({ ...f, plain: code(f.text), raw: f.text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/[^\n]*/gm, '') }));
  const strict = (f) => TOOLCHAIN.test(f.plain) || STRICT.test(f.raw);
  const answers = read.map((f) => {
    const at = COMPAT.exec(f.plain);
    if (!at || strict(f)) return nothing;
    const other = read.find(strict);
    if (other) return unknown(`${f.rel} sets ${at[1]}Compatibility, and whether the toolchain or release of ${other.rel} applies to it is not read from the files`);
    return found({ file: f.rel, line: lineAt(f.plain, at.index), text: `${at[1]}Compatibility with no toolchain and no release option: it does not choose the JDK, and it does not stop newer APIs being used` });
  });
  // A toolchain or a release may come from a convention plugin: a build that shows neither is not passed.
  return merge([unknown(...problems), ...answers, read.some(strict) ? nothing : nothingSeen]);
}

/* -------------------------------------------------- virtual-thread-pool */

const POOL = /\b(?:newFixedThreadPool|newCachedThreadPool|newScheduledThreadPool|newWorkStealingPool|ThreadPoolExecutor)\s*(?:<[^>]*>)?\s*\([^;{}]{0,300}?(?:ofVirtual\s*\(|virtualThreadFactory)/g;

function inJava(dir, ask) {
  const { files, problems } = sources(dir, (name) => /\.(java|kt)$/.test(name));
  if (!files.length) return unknown(...problems, 'there is no Java or Kotlin source here');
  return merge([unknown(...problems), ...files.map((f) => found(...ask(f, code(f.text))))]);
}

const virtualThreadPool = (dir) => inJava(dir, (f, plain) => [...plain.matchAll(POOL)].map((m) => ({
  file: f.rel, line: lineAt(plain, m.index), text: 'virtual threads are pooled: create one per task, and limit concurrency with a Semaphore',
})));

/* ------------------------------------------------------ javax-namespace */

const EE_API = /^jakarta\.(jakartaee(-web|-core)?-api|jakartaee-bom)$/;
const EE_PACKAGES = /^import\s+(?:static\s+)?javax\.(persistence|servlet|ws\.rs|validation|enterprise|jms|faces|ejb|websocket)\./gm;

const folderOf = (rel) => rel.slice(0, rel.lastIndexOf('/') + 1);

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
function declaredEE(dir) {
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
function nearest(declared, rel) {
  const above = declared.filter((d) => rel.startsWith(d.dir));
  if (!above.length) return null;
  const depth = Math.max(...above.map((d) => d.dir.length));
  const own = above.filter((d) => d.dir.length === depth);
  return own.find((d) => d.problem) ?? { major: Math.max(...own.map((d) => d.major)) };
}

function javaxNamespace(dir) {
  const declared = declaredEE(dir);
  const { files, problems } = sources(dir, (name) => /\.(java|kt)$/.test(name));
  if (!files.length) return unknown(...problems, 'there is no Java or Kotlin source here');
  const answers = files.map((f) => {
    const said = nearest(declared, f.rel);
    // With no Jakarta EE version written above it, the server or a framework decides: not judged.
    if (!said) return nothingSeen;
    if (said.problem) return unknown(said.problem);
    if (said.major < 9) return nothing;
    const plain = code(f.text);
    return found(...[...plain.matchAll(EE_PACKAGES)].map((m) => ({
      file: f.rel, line: lineAt(plain, m.index), text: `javax.${m[1]} is imported and its build names Jakarta EE ${said.major}, where the package is jakarta.${m[1]}`,
    })));
  });
  return merge([unknown(...problems), ...answers]);
}

run({ 'maven-release': mavenRelease, 'gradle-target': gradleTarget, 'virtual-thread-pool': virtualThreadPool, 'javax-namespace': javaxNamespace });
