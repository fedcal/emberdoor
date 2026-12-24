/**
 * Readers for build files: Maven, MSBuild, Gradle scripts and catalogues, Xcode projects, Podfile.
 * They read what is written in one file. A value that another file or the build decides is a problem,
 * not a guess. Same return shape as lib/eol-readers.mjs. Node standard library only.
 */

import { child, everyElement, stripComments, tomlEntries, tomlString, valueOf, xmlTree } from './eol-text.mjs';

const javaVersion = (v) => v.trim().replace(/^VERSION_/, '').replace(/_/g, '.').replace(/^1\.(\d)$/, '$1');
const isJava = (v) => /^(\d{1,2}|1\.\d)(\.\d{1,3}){0,3}$/.test(v.trim().replace(/^VERSION_/, '').replace(/_/g, '.'));

/* ----------------------------------------------------------------- Maven */

/** Follow ${name} through the file's own <properties>; null when it leaves the file or turns in a circle. */
function interpolate(value, properties) {
  let v = value;
  for (let hop = 0; hop < 10; hop += 1) {
    const name = /^\$\{([\w.-]{1,120})\}$/.exec(v)?.[1];
    if (!name) return v.includes('${') ? null : v;
    if (!properties.has(name)) return null;
    v = properties.get(name);
  }
  return null;
}

const COMPILER = ['maven.compiler.release', 'maven.compiler.target', 'maven.compiler.source', 'java.version'];
const BOMS = { 'spring-boot-dependencies': 'springBoot', 'spring-cloud-dependencies': 'springCloud', 'quarkus-bom': 'quarkus' };
const KOTLIN = ['kotlin.version', 'kotlin-maven-plugin.version'];

export function readPom(text) {
  const project = child(xmlTree(text) ?? { children: [] }, 'project');
  if (!project) return [{ product: 'java', problem: 'the file is not markup it can read' }];
  const properties = new Map((child(project, 'properties')?.children ?? []).map((p) => [p.name, valueOf(p) ?? '']));
  const out = [];
  const add = (product, written, label) => {
    if (!written) return;
    const value = interpolate(written, properties);
    if (value === null) out.push({ product, declared: `${label} = ${written}`, problem: `${written} is not set in this file` });
    else out.push({ product, declared: `${label} = ${written}`, pin: product === 'java' ? javaVersion(value) : value, label });
  };
  const compiler = everyElement(child(project, 'build') ?? { children: [] }, 'plugin').find((p) => valueOf(child(p, 'artifactId')) === 'maven-compiler-plugin');
  const configured = ['release', 'target', 'source'].map((k) => [k, valueOf(child(compiler, 'configuration', k))]).find(([, v]) => v);
  const property = COMPILER.find((k) => properties.get(k));
  if (configured) add('java', configured[1], `maven-compiler-plugin ${configured[0]}`);
  else if (property) add('java', properties.get(property), property);
  const parent = child(project, 'parent');
  if (valueOf(child(parent, 'artifactId')) === 'spring-boot-starter-parent') add('springBoot', valueOf(child(parent, 'version')), 'the parent version');
  for (const d of child(project, 'dependencyManagement', 'dependencies')?.children ?? []) {
    const id = valueOf(child(d, 'artifactId')) ?? '';
    if (Object.prototype.hasOwnProperty.call(BOMS, id)) add(BOMS[id], valueOf(child(d, 'version')), id);
  }
  if (!out.some((d) => d.product === 'quarkus')) add('quarkus', properties.get('quarkus.platform.version'), 'quarkus.platform.version');
  const kotlin = KOTLIN.find((k) => properties.get(k));
  if (kotlin) add('kotlin', properties.get(kotlin), kotlin);
  return out;
}

/* --------------------------------------------------------------- MSBuild */

function framework(tfm) {
  if (/^netstandard/i.test(tfm)) return []; // an interface other runtimes implement, not a runtime
  const m = /^net(?:coreapp)?(\d{1,2}\.\d)(?:-[\w.]{1,60})?$/i.exec(tfm);
  if (m) return [{ product: 'dotnet', declared: tfm, pin: m[1], label: 'the target framework' }];
  const why = tfm.includes('$(') ? 'is a property that this file does not set' : 'is not a .NET version the table covers; .NET Framework has its own policy';
  return [{ product: 'dotnet', declared: tfm, problem: `${tfm} ${why}` }];
}

export function readMsbuild(text) {
  const tree = xmlTree(text);
  if (!tree) return [{ product: 'dotnet', problem: 'the file is not markup it can read' }];
  return ['TargetFramework', 'TargetFrameworks']
    .flatMap((name) => everyElement(tree, name))
    .flatMap((el) => (valueOf(el) ?? '').split(';').map((t) => t.trim()).filter(Boolean).slice(0, 50))
    .flatMap(framework);
}

/* ---------------------------------------------------------------- Gradle */

const PLUGINS = [
  [/^com\.android\.(application|library|dynamic-feature|test)$/, 'agp'],
  [/^org\.springframework\.boot$/, 'springBoot'],
  [/^org\.jetbrains\.kotlin[.\w-]*$/, 'kotlin'],
];
const MODULES = [
  [/^com\.android\.tools\.build:gradle$/, 'agp'],
  [/^org\.springframework\.boot:spring-boot-(dependencies|gradle-plugin)$/, 'springBoot'],
  [/^org\.springframework\.cloud:spring-cloud-dependencies$/, 'springCloud'],
  [/^org\.jetbrains\.kotlin:kotlin-gradle-plugin$/, 'kotlin'],
  [/^io\.quarkus(\.platform)?:quarkus-bom$/, 'quarkus'],
];
const productOf = (table, id) => table.find(([re]) => re.test(id))?.[1];
const version = (product, declared, value) => (/^\d/.test(value)
  ? { product, declared, pin: value }
  : { product, declared, problem: 'the version is an expression, not a value' });

export function readGradle(text) {
  const code = stripComments(text);
  const out = [];
  const each = (re, make) => { for (const m of code.matchAll(re)) { const d = make(m); if (d) out.push({ label: 'the build script', ...d, heuristic: true }); } };
  const java = (m) => (isJava(m[1]) ? { product: 'java', declared: m[0], pin: javaVersion(m[1]) } : { product: 'java', declared: m[0], problem: 'the Java version is an expression, not a value' });
  each(/\bJavaLanguageVersion\s{0,20}\.\s{0,20}of\s{0,20}\(\s{0,20}["']?([^)"'\n]{1,80})/g, java);
  each(/\bjvmToolchain\s{0,20}\(\s{0,20}([^)\n]{1,80})/g, java);
  each(/\b(?:source|target)Compatibility\s{0,20}=?\s{0,20}(?:JavaVersion\s{0,5}\.\s{0,5})?["']?([\w.]{1,80})/g, java);
  each(/\bid\s{0,20}\(?\s{0,20}["']([\w.-]{1,120})["']\s{0,20}\)?\s{0,20}version\s{0,20}\(?\s{0,20}["']([^"'\n]{1,80})["']/g, (m) => {
    const product = productOf(PLUGINS, m[1]);
    return product && version(product, m[0], m[2]);
  });
  each(/\bkotlin\s{0,20}\(\s{0,20}["'][\w.-]{1,60}["']\s{0,20}\)\s{0,20}version\s{0,20}\(?\s{0,20}["']([^"'\n]{1,80})["']/g, (m) => version('kotlin', m[0], m[1]));
  each(/["']([\w.-]{1,100}:[\w.-]{1,100}):([^"'\n:@]{1,80})["']/g, (m) => {
    const product = productOf(MODULES, m[1]);
    return product && version(product, m[0], m[2]);
  });
  each(/\btargetSdk(?:Version)?\s{0,20}[=(]?\s{0,20}([^\s=(){}][^\n;}]{0,80})/g, (m) => {
    const value = /^(\d{1,3})\s*\)?\s*$/.exec(m[1])?.[1];
    return value ? { product: 'androidTargetSdk', declared: m[0], pin: value } : { product: 'androidTargetSdk', declared: m[0], problem: 'targetSdk is an expression, not a value' };
  });
  return out;
}

export function readCatalogue(text) {
  const entries = tomlEntries(text);
  const versions = new Map(entries.filter((e) => e.table === 'versions').map((e) => [e.key, tomlString(e.value)]));
  const inTable = (table, products, ids) => entries.filter((e) => e.table === table).flatMap(({ key, value }) => {
    const short = tomlString(value);
    const id = short ? short.split(':').slice(0, -1).join(':') : ids(value);
    const product = id && productOf(products, id);
    if (!product) return [];
    const ref = /\bversion(?:\.ref|\s{0,5}=\s{0,5}\{\s{0,5}ref)\s{0,5}=\s{0,5}["']([^"']{1,100})["']/.exec(value)?.[1];
    const literal = short ? short.split(':').at(-1) : /\bversion\s{0,5}=\s{0,5}["']([^"']{1,80})["']/.exec(value)?.[1];
    const found = ref ? versions.get(ref) : literal;
    const declared = `${table}.${key} = ${id} ${found ?? ''}`.trim();
    return [found ? { ...version(product, declared, found), label: 'the version catalogue' } : { product, declared, problem: 'the version catalogue gives it no plain version' }];
  });
  const pluginId = (v) => /\bid\s{0,5}=\s{0,5}["']([^"']{1,120})["']/.exec(v)?.[1];
  const moduleId = (v) => /\bmodule\s{0,5}=\s{0,5}["']([^"']{1,200})["']/.exec(v)?.[1]
    ?? [/\bgroup\s{0,5}=\s{0,5}["']([^"']{1,100})["']/, /\bname\s{0,5}=\s{0,5}["']([^"']{1,100})["']/].map((re) => re.exec(v)?.[1]).join(':');
  return [...inTable('plugins', PLUGINS, pluginId), ...inTable('libraries', MODULES, moduleId)];
}

/* ----------------------------------------------------------------- Apple */

export function readXcodeProject(text) {
  return [...text.matchAll(/\bIPHONEOS_DEPLOYMENT_TARGET\s{0,5}=\s{0,5}("[^"\n]{0,80}"|[^;"\n]{0,80})/g)].map((m) => {
    const value = m[1].replace(/"/g, '').trim();
    const base = { product: 'iosDeploymentTarget', declared: `IPHONEOS_DEPLOYMENT_TARGET = ${value}`, label: 'a build setting' };
    return /^\d/.test(value) ? { ...base, pin: value } : { ...base, problem: 'the deployment target is a variable, not a value' };
  });
}

export function readPodfile(text) {
  return text.split('\n').flatMap((line) => {
    const m = /^platform\s{1,20}:ios\s{0,20},\s{0,20}["'](\d{1,3}(?:\.\d{1,3}){0,2})["']/.exec(line.trim());
    return m ? [{ product: 'iosDeploymentTarget', declared: m[0], pin: m[1], label: 'the Podfile platform', heuristic: true }] : [];
  });
}
