/** Version-aware coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE in the jvm pack (ROADMAP M49). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { PLUGINS, cleanUp, cli, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
after(cleanUp);

const RULES = ['kotlin-until-range', 'kotlin-package-name', 'quarkus-private-observer', 'quarkus-javax', 'micronaut-private-injection', 'micronaut-nullability', 'jakarta-empty-beans'];

function script(name, files) {
  const r = spawnSync(process.execPath, [path.join(HERE, '..', 'scripts', 'jvm', 'conventions.mjs'), name], { cwd: project(files), encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const said = (r) => [...r.findings.map((f) => `${f.file}:${f.line ?? ''} ${f.text}`), ...r.unknown].join('\n');
const answers = (name, files, code, pattern) => {
  const r = script(name, files);
  assert.equal(r.code, code, `${name}: ${JSON.stringify(r)}`);
  if (pattern) assert.match(said(r), pattern);
  return r;
};

/** What a person gets: the status of each rule of `stacks check jvm`. */
function checked(files) {
  const r = cli(project(files), ['stacks', 'check', 'jvm', '--json', '--plugins-dir', PLUGINS], { EMBERDOOR_TODAY: '2027-01-01' });
  const { items } = JSON.parse(r.out).packs[0];
  return Object.fromEntries(items.filter((i) => RULES.includes(i.id)).map((i) => [i.id, i.status]));
}
const applied = (files) => Object.entries(checked(files)).filter(([, s]) => s !== 'not-applicable');

const pom = (body, parent = '') => `<?xml version="1.0"?>\n<project>${parent}<groupId>g</groupId><artifactId>a</artifactId>${body}</project>\n`;
const parentPom = (g, a, v) => `<parent><groupId>${g}</groupId><artifactId>${a}</artifactId><version>${v}</version></parent>`;
const dep = (g, a, v) => `<dependency><groupId>${g}</groupId><artifactId>${a}</artifactId>${v ? `<version>${v}</version>` : ''}</dependency>`;
const deps = (xml) => `<dependencies>${xml}</dependencies>`;
const managed = (xml) => `<dependencyManagement>${deps(xml)}</dependencyManagement>`;
const props = (xml) => `<properties>${xml}</properties>`;
const COMPANY = parentPom('org.example', 'company-parent', '1');

/* --------------------------------------------------------------- Kotlin */

const kts = (v) => `plugins {\n    kotlin("jvm") version "${v}"\n}\n`;
const LOOP = 'package org.example\n\nfun f(n: Int) {\n    for (i in 0..n - 1) { println(i) }\n}\n';

test('Kotlin: 0..n - 1 is a finding from 1.9 and not before', () => {
  answers('kotlin-until-range', { 'build.gradle.kts': kts('2.4.0'), 'src/A.kt': LOOP }, 1, /src\/A\.kt:4 .*\.\.<.*Kotlin 2\.4/);
  answers('kotlin-until-range', { 'build.gradle.kts': kts('1.8.22'), 'src/A.kt': LOOP }, 0);
  answers('kotlin-until-range', { 'pom.xml': pom(props('<kotlin.version>1.9.0</kotlin.version>') + deps(dep('org.jetbrains.kotlin', 'kotlin-stdlib', '${kotlin.version}'))), 'src/A.kt': LOOP }, 1);
  const catalogue = { 'gradle/libs.versions.toml': '[versions]\nkotlin = "2.1.0"\n[plugins]\nkjvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }\n', 'build.gradle.kts': 'plugins { alias(libs.plugins.kjvm) }\n', 'src/A.kt': LOOP };
  answers('kotlin-until-range', catalogue, 1, /Kotlin 2\.1/);
  const fine = 'package org.example\nfun f(n: Int) { for (i in 0..<n) {}; for (j in 1..n) {}; val s = "for (i in 0..n - 1)" }\n';
  assert.equal(answers('kotlin-until-range', { 'build.gradle.kts': kts('2.4.0'), 'src/A.kt': fine }, 0).heuristic, true);
});

test('Kotlin: a version that cannot be told is unknown', () => {
  answers('kotlin-until-range', { 'build.gradle.kts': 'plugins { kotlin("jvm") version kotlinVersion }\n', 'src/A.kt': LOOP }, 2, /version/);
  answers('kotlin-until-range', { 'src/A.kt': LOOP }, 2, /no build file/);
  answers('kotlin-until-range', { 'build.gradle.kts': `${kts('2.4.0')}kotlin { compilerOptions { languageVersion.set(KotlinVersion.KOTLIN_1_8) } }\n`, 'src/A.kt': LOOP }, 2, /language version/);
  // A Java toolchain is not a Kotlin language version.
  answers('kotlin-until-range', { 'build.gradle.kts': `${kts('2.4.0')}java { toolchain { languageVersion.set(JavaLanguageVersion.of(21)) } }\n`, 'src/A.kt': LOOP }, 1);
});

test('Kotlin: an underscore in a package name, at any version', () => {
  answers('kotlin-package-name', { 'src/A.kt': 'package org.example.my_app\n' }, 1, /my_app/);
  answers('kotlin-package-name', { 'src/A.kt': 'package org.example.myApp\n// package a_b\n' }, 0);
});

/* -------------------------------------------------------------- Quarkus */

const quarkusPom = (v) => pom(props(`<quarkus.platform.version>${v}</quarkus.platform.version>`) + managed(dep('io.quarkus.platform', 'quarkus-bom', '${quarkus.platform.version}')));
const OBSERVER = 'class A {\n    private void on(@Observes StartupEvent e) {}\n}\n';
const JAVAX = 'import javax.inject.Inject;\nclass A {}\n';

test('Quarkus: a private observer or producer is a finding', () => {
  for (const v of ['2.16.12.Final', '3.40.0', '4.0.1']) answers('quarkus-private-observer', { 'pom.xml': quarkusPom(v), 'src/A.java': OBSERVER }, 1, /src\/A\.java:2 /);
  const q = (src) => ({ 'gradle.properties': 'quarkusPlatformVersion=3.33.1\n', 'build.gradle': "plugins { id 'io.quarkus' }\n", 'src/A.java': src });
  answers('quarkus-private-observer', q('class A {\n  @Produces\n  private Foo foo() { return null; }\n}\n'), 1);
  answers('quarkus-private-observer', q('class A {\n  void on(@Observes E e) {}\n  @Produces Foo foo() { return null; }\n  @Inject private Foo f;\n  @Produces("text/plain") public String s() { return ""; }\n}\n'), 0);
  answers('quarkus-private-observer', { 'pom.xml': quarkusPom('2.7.0.Final'), 'src/A.java': OBSERVER }, 2, /2\.16/);
  answers('quarkus-private-observer', { 'pom.xml': quarkusPom('5.0.0'), 'src/A.java': OBSERVER }, 2);
});

test('Quarkus: javax imports are a finding on 3 and right on 2', () => {
  answers('quarkus-javax', { 'pom.xml': quarkusPom('3.40.0'), 'src/A.java': JAVAX }, 1, /jakarta\.inject/);
  answers('quarkus-javax', { 'pom.xml': quarkusPom('2.16.12.Final'), 'src/A.java': JAVAX }, 0);
  answers('quarkus-javax', { 'build.gradle.kts': 'plugins { id("io.quarkus") version "3.33.0" }\n', 'src/A.kt': 'import javax.ws.rs.GET\n' }, 1);
  answers('quarkus-javax', { 'pom.xml': quarkusPom('3.40.0'), 'src/A.java': 'import javax.sql.DataSource;\nimport javax.annotation.processing.Processor;\n' }, 0);
});

test('a version a parent can override is declared, not effective: unknown', () => {
  const only = pom(props('<quarkus.platform.version>3.40.0</quarkus.platform.version>') + deps(dep('io.quarkus', 'quarkus-arc')), COMPANY);
  answers('quarkus-javax', { 'pom.xml': only, 'src/A.java': JAVAX }, 2, /company-parent/);
  answers('quarkus-javax', { 'pom.xml': pom(deps(dep('io.quarkus', 'quarkus-arc')), COMPANY), 'src/A.java': JAVAX }, 2);
  // A version the file itself gives the BOM holds whatever the parent says.
  answers('quarkus-javax', { 'pom.xml': pom(managed(dep('io.quarkus.platform', 'quarkus-bom', '3.40.0')), COMPANY), 'src/A.java': JAVAX }, 1);
  const profile = '<profiles><profile><properties><quarkus.platform.version>2.16.0</quarkus.platform.version></properties></profile></profiles>';
  answers('quarkus-javax', { 'pom.xml': pom(props('<quarkus.platform.version>3.40.0</quarkus.platform.version>') + managed(dep('io.quarkus.platform', 'quarkus-bom', '${quarkus.platform.version}')) + profile), 'src/A.java': JAVAX }, 2, /profile/);
});

test('each module is judged by its own build, and by the one above it', () => {
  const files = { 'old/pom.xml': quarkusPom('2.16.0'), 'old/src/A.java': JAVAX, 'new/pom.xml': quarkusPom('3.40.0'), 'new/src/B.java': 'class B {}\n', 'plain/pom.xml': pom(''), 'plain/src/C.java': JAVAX };
  answers('quarkus-javax', files, 0);
  answers('quarkus-javax', { ...files, 'new/src/D.java': JAVAX }, 1, /new\/src\/D\.java/);
  const root = { 'build.gradle.kts': 'plugins { id("io.quarkus") version "3.40.0" apply false }\n', 'app/build.gradle.kts': 'plugins { id("io.quarkus") }\n', 'app/src/A.java': JAVAX };
  answers('quarkus-javax', root, 1);
});

/* ------------------------------------------------------------ Micronaut */

const micronautPom = (v) => pom('', parentPom('io.micronaut.platform', 'micronaut-parent', v));
const micronautGradle = (v) => ({ 'gradle.properties': `micronautVersion=${v}\n`, 'build.gradle': "plugins { id 'io.micronaut.application' version '4.6.1' }\n" });
const FIELD = 'class A {\n    @Inject\n    private Engine engine;\n}\n';
const NULLABLE = 'import io.micronaut.core.annotation.Nullable;\nclass A {}\n';

test('Micronaut: a private injected field is a finding on 4 and 5', () => {
  answers('micronaut-private-injection', { 'pom.xml': micronautPom('5.2.11'), 'src/A.java': FIELD }, 1, /reflection/);
  answers('micronaut-private-injection', { ...micronautGradle('4.10.28'), 'src/A.java': 'class A { @Value("${a.b}") private String s; }\n' }, 1);
  answers('micronaut-private-injection', { 'build.gradle.kts': 'micronaut {\n  version("5.2.0")\n}\n', 'src/A.kt': 'class A {\n  @Inject\n  private lateinit var engine: Engine\n}\n' }, 1);
  const fine = 'class A {\n  @Inject Engine e;\n  private final Engine f;\n  A(Engine f) { this.f = f; }\n  @Inject private void set(Engine e) {}\n}\n';
  const kotlin = 'class B(@Value("x") private val s: String)\n';
  answers('micronaut-private-injection', { 'pom.xml': micronautPom('5.2.11'), 'src/A.java': fine, 'src/B.kt': kotlin }, 0);
  answers('micronaut-private-injection', { 'pom.xml': micronautPom('3.10.4'), 'src/A.java': FIELD }, 2, /4 and 5/);
});

test('Micronaut: its own nullability annotations are a finding from 5, not on 4', () => {
  answers('micronaut-nullability', { 'pom.xml': micronautPom('5.2.11'), 'src/A.java': NULLABLE }, 1, /org\.jspecify\.annotations\.Nullable/);
  answers('micronaut-nullability', { 'pom.xml': micronautPom('4.10.28'), 'src/A.java': NULLABLE }, 0);
  answers('micronaut-nullability', { 'pom.xml': micronautPom('5.2.11'), 'src/A.java': 'import org.jspecify.annotations.Nullable;\n' }, 0);
  // micronaut.version wins over the version of the Micronaut parent.
  const over = pom(props('<micronaut.version>4.10.28</micronaut.version>'), parentPom('io.micronaut.platform', 'micronaut-parent', '5.2.11'));
  answers('micronaut-nullability', { 'pom.xml': over, 'src/A.java': NULLABLE }, 0);
  answers('micronaut-nullability', { 'build.gradle': "plugins { id 'io.micronaut.application' version '4.6.1' }\n", 'src/A.java': NULLABLE }, 2, /version/);
});

/* ----------------------------------------------------------- Jakarta EE */

const eePom = (v) => pom(deps(dep('jakarta.platform', 'jakarta.jakartaee-api', v)));
const BEANS = 'src/main/resources/META-INF/beans.xml';

test('Jakarta EE: an empty beans.xml changed meaning at 10', () => {
  answers('jakarta-empty-beans', { 'pom.xml': eePom('10.0.0'), [BEANS]: '' }, 1, /annotated/);
  answers('jakarta-empty-beans', { 'pom.xml': eePom('11.0.0'), 'src/main/webapp/WEB-INF/beans.xml': '\n' }, 1);
  answers('jakarta-empty-beans', { 'pom.xml': eePom('9.1.0'), [BEANS]: '' }, 0);
  answers('jakarta-empty-beans', { 'pom.xml': eePom('10.0.0'), [BEANS]: '<beans bean-discovery-mode="all"/>\n' }, 0);
  answers('jakarta-empty-beans', { 'pom.xml': eePom('${ee}'), [BEANS]: '' }, 2);
  // With no Jakarta EE version written, the rule says nothing.
  answers('jakarta-empty-beans', { 'pom.xml': pom(''), [BEANS]: '' }, 0);
});

/* ------------------------------------------------------- as it is typed */

test('each framework gets its own rules through the command', () => {
  const kotlin = checked({ 'build.gradle.kts': kts('2.4.0'), 'src/A.kt': LOOP });
  assert.equal(kotlin['kotlin-until-range'], 'findings');
  const quarkus = checked({ 'pom.xml': quarkusPom('3.40.0'), 'src/A.java': OBSERVER });
  assert.equal(quarkus['quarkus-private-observer'], 'findings');
  const micronaut = checked({ 'pom.xml': micronautPom('5.2.11'), 'src/A.java': FIELD });
  assert.equal(micronaut['micronaut-private-injection'], 'findings');
  const jakarta = checked({ 'pom.xml': eePom('10.0.0'), [BEANS]: '', 'src/A.java': 'class A {}\n' });
  assert.equal(jakarta['jakarta-empty-beans'], 'findings');
  for (const [mine, result] of [['kotlin', kotlin], ['quarkus', quarkus], ['micronaut', micronaut], ['jakarta', jakarta]]) {
    for (const [id, status] of Object.entries(result)) if (!id.startsWith(mine)) assert.equal(status, 'not-applicable', `${mine} got ${id}`);
  }
});

test('a project with none of the four gets none of the guidance', () => {
  const java = { 'pom.xml': pom(props('<maven.compiler.release>21</maven.compiler.release>')), 'src/A.java': `package org.example.my_app;\n${JAVAX}${OBSERVER}${FIELD}${NULLABLE}`, [BEANS]: '' };
  assert.deepEqual(applied(java), []);
});

test('Kotlin has no semicolons: a private member above an observer is not a private observer', () => {
  const src = 'class A {\n    private val a: Foo\n    private fun n(x: Int) = x\n    fun on(@Observes e: E) {}\n}\n';
  answers('quarkus-private-observer', { 'pom.xml': quarkusPom('3.40.0'), 'src/A.kt': src }, 0);
  answers('quarkus-private-observer', { 'pom.xml': quarkusPom('3.40.0'), 'src/A.kt': 'class A {\n    private fun on(@Named("x") @Observes e: E) {}\n}\n' }, 1);
});

test('a Gradle version written as a reference is read from gradle.properties', () => {
  const generated = {
    'gradle.properties': 'quarkusPlatformVersion=3.40.0\nquarkusPluginVersion=3.40.0\n',
    'settings.gradle': 'pluginManagement { plugins { id "io.quarkus" version "${quarkusPluginVersion}" } }\n',
    'build.gradle': "plugins { id 'io.quarkus' }\ndependencies { implementation enforcedPlatform(\"io.quarkus.platform:quarkus-bom:${quarkusPlatformVersion}\") }\n",
    'src/A.java': JAVAX,
  };
  answers('quarkus-javax', generated, 1, /Quarkus 3\.40/);
  answers('quarkus-javax', { 'build.gradle': 'dependencies { implementation "io.quarkus:quarkus-bom:$v" }\n', 'src/A.java': JAVAX }, 2);
});

test('a Jakarta EE version written through a catalogue or a property is read, and one that is not readable is unknown', () => {
  const beans = { [BEANS]: '' };
  const catalogue = (v) => ({ ...beans, 'build.gradle.kts': 'dependencies { compileOnly(libs.ee) }\n', 'gradle/libs.versions.toml': `[versions]\njakarta = "${v}"\n[libraries]\nee = { module = "jakarta.platform:jakarta.jakartaee-api", version.ref = "jakarta" }\n` });
  answers('jakarta-empty-beans', catalogue('10.0.0'), 1, /Jakarta EE 10/);
  answers('jakarta-empty-beans', catalogue('9.1.0'), 0);
  const property = { ...beans, 'gradle.properties': 'jakartaVersion=10.0.0\n', 'build.gradle': 'dependencies { compileOnly "jakarta.platform:jakarta.jakartaee-api:${jakartaVersion}" }\n' };
  answers('jakarta-empty-beans', property, 1, /Jakarta EE 10/);
  assert.equal(checked(property)['jakarta-empty-beans'], 'findings');
  const map = { ...beans, 'build.gradle': "dependencies { compileOnly group: 'jakarta.platform', name: 'jakarta.jakartaee-api', version: '10.0.0' }\n" };
  answers('jakarta-empty-beans', map, 1);
  for (const line of ['compileOnly "jakarta.platform:jakarta.jakartaee-api:$v"', "compileOnly 'jakarta.platform:jakarta.jakartaee-api'", 'compileOnly group: "jakarta.platform", name: "jakarta.jakartaee-api", version: v']) {
    answers('jakarta-empty-beans', { ...beans, 'build.gradle': `dependencies { ${line} }\n` }, 2, /Jakarta EE version/);
  }
  answers('jakarta-empty-beans', { ...beans, 'pom.xml': eePom('ten') }, 2);
  const profile = pom(`<profiles><profile>${deps(dep('jakarta.platform', 'jakarta.jakartaee-api', '10.0.0'))}</profile></profiles>`);
  answers('jakarta-empty-beans', { ...beans, 'pom.xml': profile }, 2, /profile/);
  assert.equal(answers('jakarta-empty-beans', { 'pom.xml': eePom('10.0.0'), [BEANS]: '<beans/>' }, 0).heuristic, true);
});

test('a framework named only in a catalogue or a profile is unknown, not silent', () => {
  const catalogue = { 'gradle/libs.versions.toml': '[plugins]\nmn = { id = "io.micronaut.application", version = "4.6.1" }\n', 'build.gradle.kts': 'plugins { alias(libs.plugins.mn) }\n', 'src/A.java': NULLABLE };
  answers('micronaut-nullability', catalogue, 2, /version/);
  // A library the platform manages has no version in the catalogue: the plugin's version is still read.
  const managedLib = { 'gradle/libs.versions.toml': '[versions]\nk = "2.4.0"\n[libraries]\nt = { module = "org.jetbrains.kotlin:kotlin-test" }\n[plugins]\nkjvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "k" }\n', 'build.gradle.kts': 'plugins { alias(libs.plugins.kjvm) }\n', 'src/A.kt': LOOP };
  answers('kotlin-until-range', managedLib, 1);
  const profile = pom(`<profiles><profile>${props('<quarkus.platform.version>3.40.0</quarkus.platform.version>')}</profile></profiles>`);
  answers('quarkus-javax', { 'pom.xml': profile, 'src/A.java': JAVAX }, 2, /profile/);
});

test('Quarkus above 4.0 was not read: the observer rule says so', () => {
  answers('quarkus-private-observer', { 'pom.xml': quarkusPom('4.1.0'), 'src/A.java': OBSERVER }, 2, /2\.16 to 4\.0/);
});

test('the support item of a Micronaut project says its date is not judged', () => {
  const at = project({ 'pom.xml': pom(props('<maven.compiler.release>21</maven.compiler.release>'), parentPom('io.micronaut.platform', 'micronaut-parent', '5.2.11')) });
  const support = JSON.parse(cli(at, ['stacks', 'check', 'jvm', '--json', '--plugins-dir', PLUGINS], { EMBERDOOR_TODAY: '2027-01-01' }).out).packs[0].items.find((i) => i.id === 'support');
  assert.match(support.why ?? '', /no dated support policy page of Micronaut was found on 2027-01-01/);
  assert.notEqual(support.status, 'clean');
});
