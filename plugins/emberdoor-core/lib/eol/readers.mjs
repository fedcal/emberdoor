/**
 * Which files declare a version, and what each one says. Node standard library only.
 *
 *   readerFor(name, rel)    the reader of a file, or null.
 *   notedFile(name, rel)    what a file says about versions that this check does not judge, or null.
 *   expectations            what a project that has a given kind of file should declare somewhere.
 *
 * A reader returns declarations: { product, declared, pin | range, grammar?, label } to judge, or
 * { product, declared?, problem } when the declaration is there and cannot be resolved from this file, or
 * { note } for something seen and not judged. `constraint: true` marks a range that says what a package
 * accepts, not what is in use: it is called ended only when nothing it admits is supported.
 * `heuristic: true` marks a value found by pattern in a script, such as build.gradle (ROADMAP 2.3).
 */

import { stripComments, tomlEntries, tomlString } from './text.mjs';
import { readPom, readMsbuild, readGradle, readCatalogue, readXcodeProject, readPodfile } from './readers-build.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (isObject(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const pin = (product, declared, label) => ({ product, declared, pin: declared, label });
const range = (product, declared, label, grammar = 'npm') => ({ product, declared, range: declared, grammar, label });

function jsonOf(text, product) {
  try { return { value: JSON.parse(text) }; } catch { return { failed: [{ product, problem: 'the file is not valid JSON' }] }; }
}

/* ------------------------------------------------------------ JavaScript */

const NPM = { next: 'nextjs', react: 'react', 'react-native': 'reactNative', '@angular/core': 'angular' };

function readPackageJson(text) {
  const { value, failed } = jsonOf(text, 'node');
  if (failed) return failed;
  const out = [];
  const add = (product, v, label, make) => {
    if (v === undefined) return;
    out.push(typeof v === 'string' ? make(product, v, label) : { product, problem: `${label} is not text` });
  };
  add('node', own(own(value, 'engines'), 'node'), 'engines.node', range);
  add('node', own(own(value, 'volta'), 'node'), 'volta.node', pin);
  for (const key of ['dependencies', 'devDependencies']) {
    for (const [name, product] of Object.entries(NPM)) add(product, own(own(value, key), name), `${key}.${name}`, range);
  }
  return out;
}

const usefulLines = (text) => text.split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
const firstLine = (text) => usefulLines(text)[0] ?? '';
const versionFile = (product) => (text) => (firstLine(text) ? [pin(product, firstLine(text), 'the pinned version')] : [{ product, problem: 'the file is empty' }]);

/** pyenv makes every listed version available, so each one is judged. */
function readPythonVersion(text) {
  const lines = usefulLines(text).slice(0, 50);
  return lines.length ? lines.map((l) => pin('python', l, 'a pinned version')) : versionFile('python')(text);
}

function readComposer(text) {
  const { value, failed } = jsonOf(text, 'php');
  if (failed) return failed;
  const found = [[own(own(value, 'require'), 'php'), 'require.php', range], [own(own(own(value, 'config'), 'platform'), 'php'), 'config.platform.php', pin]];
  return found.filter(([v]) => v !== undefined).map(([v, label, make]) => {
    if (typeof v !== 'string') return { product: 'php', problem: `${label} is not text` };
    const d = make('php', v, label);
    return d.range ? { ...d, range: v.replace(/\s*\|{1,2}\s*/g, ' || ') } : d; // Composer also writes one bar
  });
}

function readNvmrc(text) {
  const value = firstLine(text);
  const codename = /^lts\/([a-z]{3,20})$/i.exec(value)?.[1];
  return codename ? [{ product: 'node', declared: value, codename, label: 'the pinned version' }] : versionFile('node')(text);
}

/* ---------------------------------------------------------- tool managers */

const TOOLS = {
  nodejs: 'node', node: 'node', python: 'python', golang: 'go', go: 'go', java: 'java', gradle: 'gradle', maven: 'maven', kotlin: 'kotlin',
  flutter: 'flutter', dart: 'dart', dotnet: 'dotnet', 'dotnet-core': 'dotnet', postgres: 'postgresql', php: 'php',
};
/** "temurin-21.0.1+12" and "21.0.1-tem" are both Java 21.0.1. */
const javaTool = (v) => v.replace(/^[a-z][a-z-]{0,40}-(?=\d)/i, '');

function readToolList(text, separator) {
  return text.split('\n').flatMap((line) => {
    const [name, ...versions] = line.replace(/#.*$/, '').trim().split(separator).map((s) => s.trim());
    const product = own(TOOLS, name);
    if (!product) return [];
    return versions.filter(Boolean).slice(0, 50).map((v) => ({ product, declared: `${name} ${v}`, pin: product === 'java' ? javaTool(v) : v, label: 'the pinned version' }));
  });
}

/* ------------------------------------------------------------ languages */

function readPyproject(text) {
  return tomlEntries(text).flatMap(({ table, key, value }) => {
    const found = table === 'project' && key === 'requires-python' ? ['project.requires-python', 'pep440']
      : table === 'tool.poetry.dependencies' && key === 'python' ? ['tool.poetry.dependencies.python', 'npm'] : null;
    if (!found) return [];
    const declared = tomlString(value);
    return [declared === null ? { product: 'python', declared: value, problem: `${found[0]} is not a one-line text` } : range('python', declared, found[0], found[1])];
  });
}

function readGoMod(text) {
  return text.split('\n').flatMap((line) => {
    const m = /^(go|toolchain)\s{1,20}(?:go)?(\S{1,60})\s*(?:\/\/.*)?$/.exec(line.trim());
    if (!m) return [];
    return [pin('go', m[2], m[1] === 'go' ? 'the go line, the oldest release the module accepts' : 'the toolchain line')];
  });
}

function readGlobalJson(text) {
  const { value, failed } = jsonOf(stripComments(text), 'dotnet');
  if (failed) return failed;
  const version = own(own(value, 'sdk'), 'version');
  if (version === undefined) return [];
  return [typeof version === 'string' ? pin('dotnet', version, 'sdk.version') : { product: 'dotnet', problem: 'sdk.version is not text' }];
}

const unquote = (s) => /^(["'])(.*)\1$/.exec(s)?.[2] ?? s;
const yamlScalar = (s) => unquote((/^("[^"]*"|'[^']*')/.exec(s)?.[1] ?? s.replace(/(^|\s)#.*$/, '')).trim());

function readPubspec(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => /^environment\s*:/.test(l));
  if (at === -1) return [];
  if (yamlScalar(lines[at].slice(lines[at].indexOf(':') + 1).trim())) return [{ product: 'dart', declared: lines[at], problem: 'environment is not written as a block' }];
  const out = [];
  for (const line of lines.slice(at + 1)) {
    if (/^\S/.test(line) && !line.startsWith('#')) break;
    const m = /^(sdk|flutter)\s*:(.*)$/.exec(line.trim());
    if (m) out.push({ ...range(m[1] === 'sdk' ? 'dart' : 'flutter', yamlScalar(m[2].trim()), `environment.${m[1]}`), constraint: true });
  }
  return out;
}

function readFvmrc(text) {
  const { value, failed } = jsonOf(text, 'flutter');
  if (failed) return failed;
  const v = own(value, 'flutter');
  return [typeof v === 'string' ? pin('flutter', v, 'flutter') : { product: 'flutter', problem: 'names no version' }];
}

const readWrapper = (product, re) => (text) => {
  const line = text.split('\n').find((l) => l.trim().startsWith('distributionUrl'));
  const version = re.exec((line ?? '').slice(0, 500))?.[1];
  return [version ? pin(product, version, 'distributionUrl') : { product, problem: 'distributionUrl names no version' }];
};

const readGradleProperties = (text) => text.split('\n').flatMap((l) => {
  const v = /^quarkusPlatformVersion\s{0,20}[=:]\s{0,20}(\S{1,60})/.exec(l.trim())?.[1];
  return v ? [pin('quarkus', v, 'quarkusPlatformVersion')] : [];
});

/* ------------------------------------------------------------ containers */

const IMAGES = { node: 'node', python: 'python', golang: 'go', 'eclipse-temurin': 'java', postgres: 'postgresql', gradle: 'gradle', maven: 'maven', php: 'php' };
const DOTNET_IMAGE = /^mcr\.microsoft\.com\/dotnet\/(sdk|aspnet|runtime|runtime-deps)$/;

/** Replace $NAME, ${NAME} and ${NAME:-default}; an unknown name stays as written. */
const expand = (text, vars) => text.replace(/\$(?:\{([A-Za-z_]\w{0,60})(?::?-([^{}]{0,100}))?\}|([A-Za-z_]\w{0,60}))/g, (m, a, fallback, b) => vars.get(a ?? b) ?? fallback ?? m);

function imageDeclaration(written, vars = new Map()) {
  const image = expand(written.slice(0, 300), vars).split('@')[0];
  const colon = image.lastIndexOf(':');
  const hasTag = colon > image.lastIndexOf('/');
  const name = (hasTag ? image.slice(0, colon) : image).replace(/^(index\.)?docker\.io\//, '').replace(/^(\S*\/)?library\//, '');
  const product = own(IMAGES, name) ?? (DOTNET_IMAGE.test(name) ? 'dotnet' : null);
  if (!product) return [{ note: `container image ${written.slice(0, 100)}` }];
  const tag = hasTag ? image.slice(colon + 1) : 'latest';
  if (tag.includes('$')) return [{ product, declared: written, problem: 'the image tag is a variable with no value in this file' }];
  return [/^\d/.test(tag) ? { ...pin(product, written, 'the image tag'), pin: tag } : { product, declared: written, problem: `the image tag "${tag}" moves from one version to the next` }];
}

function readDockerfile(text) {
  const vars = new Map();
  const out = [];
  const stages = new Set(['scratch']);
  let from = false;
  for (const line of text.replace(/\\\n/g, ' ').split('\n')) {
    const words = line.trim().split(/\s+/);
    const what = words[0].toUpperCase();
    if (what === 'ARG' && !from) {
      const m = /^([A-Za-z_]\w{0,60})=(.{1,200})$/.exec(words[1] ?? '');
      if (m) vars.set(m[1], unquote(m[2]));
    }
    if (what !== 'FROM') continue;
    from = true;
    const image = words.slice(1).find((w) => !w.startsWith('--'));
    if (image && !stages.has(image.toLowerCase())) out.push(...imageDeclaration(image, vars));
    if (words.at(-2)?.toUpperCase() === 'AS') stages.add(words.at(-1).toLowerCase());
  }
  return out;
}

const readCompose = (text) => text.split('\n').flatMap((line) => {
  const m = /^image\s{0,20}:\s{1,20}(\S.*)$/.exec(line.trim());
  return m ? imageDeclaration(yamlScalar(m[1])) : [];
});

/* ----------------------------------------------------------------- table */

const EXACT = {
  'package.json': ['node', readPackageJson], '.nvmrc': ['node', readNvmrc], '.node-version': ['node', versionFile('node')],
  '.python-version': ['python', readPythonVersion], 'pyproject.toml': ['python', readPyproject],
  '.java-version': ['java', (t) => versionFile('java')(t).map((d) => (d.pin ? { ...d, pin: javaTool(d.pin) } : d))],
  '.tool-versions': ['node', (t) => readToolList(t, /\s+/)], '.sdkmanrc': ['java', (t) => readToolList(t, '=')],
  'composer.json': ['php', readComposer], '.php-version': ['php', versionFile('php')],
  'go.mod': ['go', readGoMod], 'global.json': ['dotnet', readGlobalJson],
  'Directory.Build.props': ['dotnet', readMsbuild], 'pom.xml': ['java', readPom],
  'maven-wrapper.properties': ['maven', readWrapper('maven', /apache-maven-(\d+(?:\.\d+){1,3})/)],
  'gradle-wrapper.properties': ['gradle', readWrapper('gradle', /\/gradle-(\d+(?:\.\d+){1,3})/)],
  'gradle.properties': ['quarkus', readGradleProperties], 'libs.versions.toml': ['agp', readCatalogue],
  'build.gradle': ['java', readGradle], 'build.gradle.kts': ['java', readGradle],
  'pubspec.yaml': ['dart', readPubspec], '.fvmrc': ['flutter', readFvmrc],
  '.xcode-version': ['xcode', versionFile('xcode')], 'project.pbxproj': ['iosDeploymentTarget', readXcodeProject], Podfile: ['iosDeploymentTarget', readPodfile],
};
const PATTERNS = [
  [/\.(cs|fs|vb)proj$/, ['dotnet', readMsbuild]],
  [/^(Dockerfile|Containerfile)(\.[\w.-]+)?$|\.Dockerfile$/, ['node', readDockerfile]],
  [/^(docker-)?compose(\.[\w-]+)*\.ya?ml$/, ['postgresql', readCompose]],
];

/** { product, read }: `product` is what an unreadable file of this kind leaves unknown. */
export function readerFor(name) {
  const found = own(EXACT, name) ?? PATTERNS.find(([re]) => re.test(name))?.[1];
  return found ? { product: found[0], read: found[1] } : null;
}

const NOTED = [
  [/^(Gemfile|\.ruby-version|.+\.gemspec)$/, 'Ruby, which is not in the table'],
  [/^(Cargo\.toml|rust-toolchain(\.toml)?)$/, 'Rust, which is not in the table'],
  [/^(setup\.py|setup\.cfg|Pipfile)$/, 'a Python version this check does not read from this file'],
  [/^requirements[\w.-]*\.txt$/, 'Python packages'],
  [/^(\.gitlab-ci\.yml|azure-pipelines\.yml|bitbucket-pipelines\.yml|Jenkinsfile)$/, 'versions a CI pipeline installs'],
];
export function notedFile(name, rel) {
  if (/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/.test(rel)) return 'versions a CI pipeline installs';
  return NOTED.find(([re]) => re.test(name))?.[1] ?? null;
}

/** Why Micronaut has no entry in the table: said by name, so that no answer reads as if its date had been judged. */
export const MICRONAUT_UNDATED = 'Micronaut: no dated support policy page of Micronaut was found on 2027-01-01';

/** Frameworks the table does not cover, by a word in a file it reads anyway. */
const MENTIONS = [
  [/^package\.json$/, /"typescript"\s{0,20}:/, 'TypeScript, which is not in the table'],
  [/^(pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml)$/, /hibernate-core|org\.hibernate/, 'Hibernate, which is not in the table'],
  [/^(pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml|gradle\.properties)$/, /\bio\.micronaut\b|\bmicronautVersion\s{0,20}[=:]/, MICRONAUT_UNDATED],
];
export const mentions = (name, text) => MENTIONS.filter(([file, word]) => file.test(name) && word.test(text)).map(([, , note]) => ({ note }));

/** [file name test, product, products that make the declaration unnecessary] */
export const expectations = [
  [/^package\.json$/, 'node', []],
  [/^pyproject\.toml$/, 'python', []],
  [/^composer\.json$/, 'php', []],
  [/^go\.mod$/, 'go', []],
  [/\.(cs|fs|vb)proj$/, 'dotnet', []],
  [/^pom\.xml$/, 'java', []],
  [/^build\.gradle(\.kts)?$/, 'java', ['agp', 'androidTargetSdk']],
  [/^pubspec\.yaml$/, 'dart', []],
  [/^project\.pbxproj$/, 'iosDeploymentTarget', []],
];
