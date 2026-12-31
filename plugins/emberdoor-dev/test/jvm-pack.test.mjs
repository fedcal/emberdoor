/** The JVM and Angular packs (ROADMAP M49 and the Phase 4 gate). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, cli, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { readPom } from '../scripts/jvm/pom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
after(cleanUp);

function script(pack, name, files) {
  const r = spawnSync(process.execPath, [path.join(HERE, '..', 'scripts', pack, 'check.mjs'), name], { cwd: project(files), encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const texts = (r) => r.findings.map((f) => f.text).join('\n');

const pom = (body, parent = '') => `<?xml version="1.0"?>\n<project>${parent}<groupId>g</groupId><artifactId>a</artifactId>${body}</project>\n`;
const plugin = (config) => `<build><plugins><plugin><artifactId>maven-compiler-plugin</artifactId><configuration>${config}</configuration></plugin></plugins></build>`;
const props = (xml) => `<properties>${xml}</properties>`;
const PARENT = '<parent><groupId>org.example</groupId><artifactId>company-parent</artifactId><version>1</version></parent>';
const maven = (files) => script('jvm', 'maven-release', files);

test('a source of 1.8 recommends release 8', () => {
  for (const body of [plugin('<source>1.8</source><target>1.8</target>'), props('<maven.compiler.source>1.8</maven.compiler.source>'), plugin('<source>1.8</source>')]) {
    const r = maven({ 'pom.xml': pom(body) });
    assert.equal(r.code, 1, JSON.stringify(r));
    assert.match(texts(r), /<release>8<\/release>/);
  }
});

test('release written 1.8 is a finding, release 17 is not, a commented one is not read', () => {
  assert.match(texts(maven({ 'pom.xml': pom(props('<maven.compiler.release>1.8</maven.compiler.release>')) })), /write 8, not 1\.8/);
  assert.equal(maven({ 'pom.xml': pom(`<!-- <source>1.6</source> -->${props('<java.version>17</java.version><maven.compiler.release>${java.version}</maven.compiler.release>')}`) }).code, 0);
});

test('a value a parent POM can override exits 2: declared, not effective', () => {
  const unread = maven({ 'pom.xml': pom(props('<maven.compiler.release>17</maven.compiler.release>'), PARENT) });
  assert.equal(unread.code, 2);
  assert.match(unread.unknown.join(), /declared.*not shown to be effective.*company-parent/);
  const parent = `<project><groupId>org.example</groupId><artifactId>company-parent</artifactId><version>1</version>${plugin('<release>11</release>')}</project>`;
  const child = pom(props('<maven.compiler.release>17</maven.compiler.release>'), PARENT);
  const inRepo = maven({ 'pom.xml': parent, 'app/pom.xml': child });
  assert.equal(inRepo.code, 2, JSON.stringify(inRepo));
  assert.match(inRepo.unknown.join(), /app\/pom\.xml.*not effective.*11/);
  // The child's own plugin configuration wins over the parent's.
  assert.equal(maven({ 'pom.xml': parent, 'app/pom.xml': pom(plugin('<release>17</release>'), PARENT) }).code, 0);
});

test('what cannot be told is never clean', () => {
  assert.equal(maven({ 'pom.xml': pom('', PARENT) }).code, 2);
  assert.equal(maven({ 'pom.xml': pom(props('<maven.compiler.release>${x}</maven.compiler.release>')) }).code, 2);
  assert.equal(maven({ 'pom.xml': pom(`<profiles><profile>${plugin('<release>8</release>')}</profile></profiles>`) }).code, 2);
  assert.equal(maven({ 'pom.xml': 'not markup <' }).code, 2);
  assert.equal(maven({ 'README.md': 'x' }).code, 2);
  assert.equal(maven({ 'pom.xml': pom('') }).heuristic, true);
});

test('Gradle compatibility without a toolchain is a finding', () => {
  const gradle = (files) => script('jvm', 'gradle-target', files);
  assert.equal(gradle({ 'build.gradle': 'java {\n  sourceCompatibility = JavaVersion.VERSION_1_8\n}\n' }).code, 1);
  assert.equal(gradle({ 'build.gradle.kts': 'java { toolchain { languageVersion.set(JavaLanguageVersion.of(21)) } }\njava.targetCompatibility = JavaVersion.VERSION_21\n' }).code, 0);
  assert.equal(gradle({ 'build.gradle': 'tasks.withType(JavaCompile) { options.release = 17 }\nsourceCompatibility = 17\n' }).code, 0);
  assert.equal(gradle({ 'build.gradle': "// sourceCompatibility = 1.8\nplugins { id 'java' }\n" }).heuristic, true);
  assert.equal(gradle({ 'build.gradle': 'sourceCompatibility = 11\n', 'buildSrc/build.gradle.kts': 'kotlin { jvmToolchain(21) }\n' }).code, 2);
  assert.equal(gradle({ 'a.txt': '' }).code, 2);
});

test('a pool of virtual threads and a javax import under Jakarta EE 9 or later', () => {
  const pool = 'class A { Object p = Executors.newFixedThreadPool(10, Thread.ofVirtual().factory()); }\n';
  assert.equal(script('jvm', 'virtual-thread-pool', { 'src/A.java': pool }).code, 1);
  const fine = 'class A { String s = "newFixedThreadPool(2, Thread.ofVirtual().factory())"; Object p = Executors.newVirtualThreadPerTaskExecutor(); }\n';
  assert.equal(script('jvm', 'virtual-thread-pool', { 'src/A.java': fine }).code, 0);

  const jakarta = (v) => pom(`<dependencies><dependency><groupId>jakarta.platform</groupId><artifactId>jakarta.jakartaee-api</artifactId><version>${v}</version></dependency></dependencies>`);
  const old = 'import javax.persistence.Entity;\n';
  assert.equal(script('jvm', 'javax-namespace', { 'pom.xml': jakarta('10.0.0'), 'src/A.java': old }).code, 1);
  assert.equal(script('jvm', 'javax-namespace', { 'pom.xml': jakarta('8.0.0'), 'src/A.java': old }).code, 0);
  assert.equal(script('jvm', 'javax-namespace', { 'pom.xml': jakarta('10.0.0'), 'src/A.java': 'import javax.sql.DataSource;\n' }).code, 0);
  assert.equal(script('jvm', 'javax-namespace', { 'pom.xml': jakarta('${v}'), 'src/A.java': old }).code, 2);
});

test('Angular: strict templates turned off is a finding, unset is for review', () => {
  const tsconfig = (options) => ({ 'tsconfig.json': JSON.stringify({ angularCompilerOptions: options }) });
  const run = (files) => script('angular', 'strict-templates', files);
  assert.equal(run(tsconfig({ strictTemplates: false })).code, 1);
  assert.equal(run(tsconfig({ strictTemplates: true })).code, 0);
  assert.equal(run(tsconfig({})).heuristic, true);
  assert.equal(run({ 'tsconfig.app.json': '{"extends":"./tsconfig.json"}', 'tsconfig.json': '{"angularCompilerOptions":{"strictTemplates":false}}' }).code, 1);
  assert.equal(run({ 'a.txt': '' }).code, 2);
  assert.equal(run({ 'tsconfig.json': '{"extends":"@x/missing"}' }).code, 2);
});

test('both packs load and run through the command', () => {
  const at = project({ 'pom.xml': pom(plugin('<source>1.8</source>')), 'package.json': '{"dependencies":{"@angular/core":"22.0.0"}}', 'tsconfig.json': '{"angularCompilerOptions":{"strictTemplates":false}}' });
  for (const id of ['jvm', 'angular']) {
    const r = cli(at, ['stacks', 'check', id]);
    assert.equal(r.code, 1, `${id}\n${r.out}${r.err}`);
  }
});

test('build output under target is not read', () => {
  const r = maven({ 'pom.xml': pom(props('<maven.compiler.release>17</maven.compiler.release>')), 'target/classes/pom.xml': pom(props('<maven.compiler.release>1.8</maven.compiler.release>')) });
  assert.equal(r.code, 0, JSON.stringify(r));
});

test('each module is judged by the Jakarta version its own build names', () => {
  const ee = (group, id, v) => pom(`<dependencies><dependency><groupId>${group}</groupId><artifactId>${id}</artifactId><version>${v}</version></dependency></dependencies>`);
  const files = { 'new/pom.xml': ee('jakarta.platform', 'jakarta.jakartaee-api', '10.0.0'), 'new/src/A.java': 'import jakarta.persistence.Entity;\n', 'old/pom.xml': ee('javax', 'javaee-api', '8.0'), 'old/src/B.java': 'import javax.persistence.Entity;\n' };
  assert.equal(script('jvm', 'javax-namespace', files).code, 0);
  assert.equal(script('jvm', 'javax-namespace', { ...files, 'new/src/C.java': 'import javax.persistence.Entity;\n' }).code, 1);
});

test('the Groovy forms without = are seen', () => {
  for (const line of ['sourceCompatibility 1.8', 'targetCompatibility JavaVersion.VERSION_1_8', "sourceCompatibility '1.8'"]) {
    assert.equal(script('jvm', 'gradle-target', { 'build.gradle': `${line}\n` }).code, 1, line);
  }
});

test('Angular: the configuration that builds decides, and project configurations are read', () => {
  const run = (files) => script('angular', 'strict-templates', files);
  const off = '{"angularCompilerOptions":{"strictTemplates":false}}';
  assert.equal(run({ 'tsconfig.json': off, 'tsconfig.app.json': '{"extends":"./tsconfig.json","angularCompilerOptions":{"strictTemplates":true}}' }).code, 0);
  assert.equal(run({ 'tsconfig.json': '{}', 'projects/a/tsconfig.app.json': off }).code, 1);
});

test('a module inherits the Jakarta version of a parent POM in a sibling folder', () => {
  const parent = `<project><groupId>g</groupId><artifactId>bom</artifactId><dependencyManagement><dependencies><dependency><groupId>jakarta.platform</groupId><artifactId>jakarta.jakartaee-bom</artifactId><version>10.0.0</version></dependency></dependencies></dependencyManagement></project>`;
  const childPom = pom('', '<parent><groupId>g</groupId><artifactId>bom</artifactId><version>1</version></parent>');
  assert.equal(script('jvm', 'javax-namespace', { 'bom/pom.xml': parent, 'app/pom.xml': childPom, 'app/src/A.java': 'import javax.persistence.Entity;\n' }).code, 1);
});

test('a POM with a comment or a section that never ends is not read, and a split comment mark is no comment', () => {
  const read = (text) => readPom({ rel: 'pom.xml', text });
  for (const open of ['<!-- never', '<![CDATA[never', '<?never']) assert.match(read(pom(open)).problem, /not a POM/, open);
  assert.equal(read(pom('<<!---->!-- x -->')).problem, undefined);
  assert.equal(read(pom('<properties><maven.compiler.release><![CDATA[2]]><!-- x -->1</maven.compiler.release></properties>')).properties['maven.compiler.release'], '21');
});
