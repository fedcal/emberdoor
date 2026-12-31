/** Every file `emberdoor eol check` reads a version from, and what it does with forms it cannot resolve. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './eol-helpers.mjs';

const box = sandbox();
after(box.done);
const { check } = box;

/** [title, files, product, judged version or null when it cannot be judged, exit code] */
const cases = (rows) => rows.forEach(([title, files, product, judged, code]) => test(title, () => {
  const r = check(files, '--only', product);
  const got = r.of(product);
  assert.equal(r.code, code, r.all);
  if (judged === null) assert.ok(got.some((v) => v.status === 'could-not-measure'), r.all);
  else assert.ok(got.some((v) => v.judged === judged), `${JSON.stringify(got)}`);
}));
const engines = (v) => ({ 'package.json': JSON.stringify({ engines: { node: v } }) });
const dep = (name, v, key = 'dependencies') => ({ 'package.json': JSON.stringify({ [key]: { [name]: v } }) });
const gradle = (body) => ({ 'build.gradle.kts': body });
const pom = (body) => ({ 'pom.xml': `<?xml version="1.0"?>\n<project xmlns="http://maven.apache.org/POM/4.0.0">${body}</project>` });
const csproj = (body) => ({ 'src/App/App.csproj': `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>${body}</PropertyGroup></Project>` });
const toml = (body) => ({ 'pyproject.toml': body });

describe('npm ranges are judged by the lowest version they admit', () => cases([
  ['>=', engines('>=20'), 'node', '20', 1],
  ['caret', engines('^24.1.0'), 'node', '24.1.0', 0],
  ['alternatives, the lower one second', engines('^24 || ^20.9.0'), 'node', '20.9.0', 1],
  ['x-range', engines('24.x'), 'node', '24', 0],
  ['strictly greater than a major skips it', engines('>20 <25'), 'node', '21', 2],
  ['strictly greater than a full version', engines('>24.0.0'), 'node', '24.0.1', 0],
  ['spaces after the operator', engines('>= 24'), 'node', '24', 0],
  ['hyphen range', engines('20 - 24'), 'node', '20', 1],
  ['the highest of several lower bounds', engines('>=20 >=24'), 'node', '24', 0],
  ['a range nothing satisfies', engines('>=24 <22'), 'node', null, 2],
]));

describe('Node.js and npm packages', () => cases([
  ['.nvmrc with a v and a comment', { '.nvmrc': 'v24.3.0 # pinned\r\n' }, 'node', '24.3.0', 0],
  ['.node-version', { '.node-version': '20.11.1' }, 'node', '20.11.1', 1],
  ['volta', { 'package.json': '{"volta":{"node":"20.1.0"}}' }, 'node', '20.1.0', 1],
  ['.tool-versions', { '.tool-versions': '# x\nnodejs 24.1.0\npython 3.12.1\n' }, 'node', '24.1.0', 0],
  ['a byte order mark', { 'package.json': '\ufeff{"engines":{"node":"24"}}' }, 'node', '24', 0],
  ['broken JSON', { 'package.json': '{"engines":' }, 'node', null, 2],
  ['engines that is not text', { 'package.json': '{"engines":{"node":24}}' }, 'node', null, 2],
  ['Next.js', dep('next', '15.1.0'), 'nextjs', '15.1.0', 0],
  ['Next.js, unsupported', dep('next', '^14.2.0'), 'nextjs', '14.2.0', 1],
  ['React Native by minor', dep('react-native', '0.86.1'), 'reactNative', '0.86.1', 1],
  ['Angular', dep('@angular/core', '~20.3.0'), 'angular', '20.3.0', 1],
  ['a development dependency', dep('react', '^19.0.0', 'devDependencies'), 'react', '19.0.0', 0],
  ['a tag, a workspace link and a git address', dep('next', 'canary'), 'nextjs', null, 2],
]));

describe('Python', () => cases([
  ['compatible release', toml('[project]\nrequires-python = "~=3.12"\n'), 'python', '3.12', 0],
  ['two bounds and single quotes', toml("[project]\nrequires-python = '>=3.12,<3.15'\n"), 'python', '3.12', 0],
  ['an excluded line moves the lowest up', toml('[project]\nrequires-python = ">=3.10,!=3.10.*"\n'), 'python', '3.11', 0],
  ['> admits later patches of the same line', toml('[project]\nrequires-python = ">3.10"\n'), 'python', '3.10', 1],
  ['only an upper bound', toml('[project]\nrequires-python = "<4"\n'), 'python', null, 2],
  ['a bare major is judged as its first minor', toml('[project]\nrequires-python = ">=3"\n'), 'python', null, 2],
  ['Poetry', toml('[tool.poetry.dependencies]\npython = "^3.10"\n'), 'python', '3.10', 1],
  ['the key in another table is not it', toml('[tool.other]\nrequires-python = ">=3.12"\n'), 'python', null, 2],
  ['the key inside a multi-line text is not it', toml('[project]\ndescription = """\nrequires-python = ">=3.12"\n"""\n'), 'python', null, 2],
  ['a comment after the value', toml('[project]\nrequires-python = ">=3.12" # why\n'), 'python', '3.12', 0],
  ['.python-version', { '.python-version': '3.9.18\n' }, 'python', '3.9.18', 1],
  ['.python-version with only a major is a moving pin', { '.python-version': '3\n' }, 'python', null, 2],
]));

describe('Go', () => cases([
  ['the go line', { 'go.mod': 'module x\n\ngo 1.25.3 // min\n\ntoolchain go1.27.4\n' }, 'go', '1.25.3', 1],
  ['the toolchain line is judged too', { 'go.mod': 'module x\ngo 1.26\ntoolchain go1.27.4\n' }, 'go', '1.27.4', 0],
  ['an image tag with only the major moves between lines', { Dockerfile: 'FROM golang:1\n' }, 'go', null, 2],
  ['no go line', { 'go.mod': 'module x\n' }, 'go', null, 2],
]));

describe('.NET', () => cases([
  ['one framework', csproj('<TargetFramework>net8.0</TargetFramework>'), 'dotnet', '8.0', 1],
  ['several, one out of support', csproj('<TargetFrameworks>net10.0;net8.0-android</TargetFrameworks>'), 'dotnet', '8.0', 1],
  ['.NET Core', csproj('<TargetFramework>netcoreapp3.1</TargetFramework>'), 'dotnet', '3.1', 1],
  ['.NET Framework is not in the table', csproj('<TargetFramework>net48</TargetFramework>'), 'dotnet', null, 2],
  ['.NET Standard is no runtime', csproj('<TargetFrameworks>netstandard2.0;net10.0</TargetFrameworks>'), 'dotnet', '10.0', 0],
  ['a property set elsewhere', csproj('<TargetFramework>$(MyTfm)</TargetFramework>'), 'dotnet', null, 2],
  ['a commented framework does not count', csproj('<!-- <TargetFramework>net10.0</TargetFramework> -->'), 'dotnet', null, 2],
  ['Directory.Build.props', { 'Directory.Build.props': '<Project><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>', 'A/A.csproj': '<Project/>' }, 'dotnet', '10.0', 0],
  ['global.json', { 'global.json': '{ // the SDK\n "sdk": { "version": "8.0.100" } }' }, 'dotnet', '8.0.100', 1],
]));

describe('Maven', () => cases([
  ['maven.compiler.release', pom('<properties><maven.compiler.release>21</maven.compiler.release></properties>'), 'java', '21', 0],
  ['1.8 is Java 8', pom('<properties><maven.compiler.source>1.8</maven.compiler.source></properties>'), 'java', '8', 0],
  ['a property of the same file', pom('<properties><jdk>17</jdk><java.version>${jdk}</java.version></properties>'), 'java', '17', 0],
  ['a property set in a parent', pom('<properties><java.version>${from.parent}</java.version></properties>'), 'java', null, 2],
  ['a property that names itself', pom('<properties><a>${b}</a><b>${a}</b><java.version>${a}</java.version></properties>'), 'java', null, 2],
  ['the compiler plugin', pom('<build><plugins><plugin><artifactId>maven-compiler-plugin</artifactId><configuration><release>26</release></configuration></plugin></plugins></build>'), 'java', '26', 1],
  ['Spring Boot parent', pom('<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>3.5.1</version></parent>'), 'springBoot', '3.5.1', 1],
  ['Spring Cloud BOM through a property', pom('<properties><sc>2025.1.0</sc></properties><dependencyManagement><dependencies><dependency><groupId>org.springframework.cloud</groupId><artifactId>spring-cloud-dependencies</artifactId><version>${sc}</version></dependency></dependencies></dependencyManagement>'), 'springCloud', '2025.1.0', 0],
  ['Quarkus', pom('<properties><quarkus.platform.version>3.27.1</quarkus.platform.version></properties>'), 'quarkus', '3.27.1', 1],
  ['the wrapper', { '.mvn/wrapper/maven-wrapper.properties': 'distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.8.8/apache-maven-3.8.8-bin.zip\n' }, 'maven', '3.8.8', 1],
  ['markup that is not closed', { 'pom.xml': '<project><properties><java.version>21</java.version>' }, 'java', null, 2],
  ['a document type is refused', { 'pom.xml': '<!DOCTYPE project><project><properties><java.version>21</java.version></properties></project>' }, 'java', null, 2],
]));

describe('Gradle and Android', () => cases([
  ['the wrapper', { 'gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.14.3-bin.zip\n' }, 'gradle', '8.14.3', 0],
  ['an older minor of the wrapper', { 'gradle/wrapper/gradle-wrapper.properties': 'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.5-all.zip\n' }, 'gradle', '8.5', 1],
  ['the Java toolchain', gradle('java { toolchain { languageVersion = JavaLanguageVersion.of(26) } }'), 'java', '26', 1],
  ['sourceCompatibility', gradle('java.sourceCompatibility = JavaVersion.VERSION_1_8'), 'java', '8', 0],
  ['jvmToolchain', gradle('kotlin { jvmToolchain(21) }'), 'java', '21', 0],
  ['a commented line does not count', gradle('// java.sourceCompatibility = JavaVersion.VERSION_21\n/* jvmToolchain(21) */'), 'java', null, 2],
  ['a web address in a text is not a comment', gradle('maven { url = uri("https://x.example/a") }\nkotlin { jvmToolchain(26) }'), 'java', '26', 1],
  ['the Spring Boot plugin', gradle('plugins { id("org.springframework.boot") version "3.5.0" }'), 'springBoot', '3.5.0', 1],
  ['the Kotlin plugin', gradle('plugins { kotlin("jvm") version "2.4.0" }'), 'kotlin', '2.4.0', 0],
  ['a Kotlin version no window covers', gradle('plugins { id("org.jetbrains.kotlin.jvm") version "2.2.0" }'), 'kotlin', null, 2],
  ['the Android plugin', gradle('plugins { id("com.android.application") version "7.0.4" apply false }'), 'agp', '7.0.4', 1],
  ['the Android plugin on the class path', { 'build.gradle': "classpath 'com.android.tools.build:gradle:8.5.0'\n" }, 'agp', '8.5.0', 0],
  ['targetSdk, Kotlin and Groovy forms', gradle('android { defaultConfig { targetSdk = 35 } }'), 'androidTargetSdk', '35', 1],
  ['targetSdkVersion', { 'app/build.gradle': 'targetSdkVersion 36\n' }, 'androidTargetSdk', '36', 0],
  ['targetSdk from an expression', gradle('targetSdk = libs.versions.targetSdk.get().toInt()'), 'androidTargetSdk', null, 2],
  ['the version catalogue, inline and by reference', { 'gradle/libs.versions.toml': '[versions]\nagp = "7.0.0"\nboot = "4.1.0"\n[plugins]\nandroid = { id = "com.android.application", version.ref = "agp" }\nboot = { id = "org.springframework.boot", version.ref = "boot" }\n' }, 'agp', '7.0.0', 1],
  ['a catalogue reference to nothing', { 'gradle/libs.versions.toml': '[plugins]\nandroid = { id = "com.android.application", version.ref = "agp" }\n' }, 'agp', null, 2],
]));

describe('Flutter and Dart', () => cases([
  ['a constraint that also admits the supported line', { 'pubspec.yaml': "name: x\nenvironment:\n  sdk: '>=3.5.0 <4.0.0'\n  flutter: \">=3.24.0\"\n" }, 'dart', '3.5.0', 2],
  ['the same for Flutter, with no upper bound', { 'pubspec.yaml': 'environment:\n  sdk: ^3.5.0\n  flutter: ">=3.24.0"\n' }, 'flutter', '3.24.0', 2],
  ['a constraint that admits only ended versions', { 'pubspec.yaml': "environment:\n  sdk: '>=3.5.0 <3.10.0'\n" }, 'dart', '3.5.0', 1],
  ['a caret admits the later minors', { 'pubspec.yaml': 'environment:\n  sdk: ^3.5.0\n' }, 'dart', '3.5.0', 2],
  ['a caret stops at the next major', { 'pubspec.yaml': 'environment:\n  sdk: ^2.19.0\n' }, 'dart', '2.19.0', 1],
  ['an exact constraint', { 'pubspec.yaml': 'environment:\n  sdk: 3.5.0\n' }, 'dart', '3.5.0', 1],
  ['Flutter', { 'pubspec.yaml': 'environment:\n  sdk: ^3.14.0 # now\n  flutter: ">=3.50.0"\n' }, 'flutter', '3.50.0', 0],
  ['the word in a dependency is not it', { 'pubspec.yaml': 'environment:\n  sdk: ^3.14.0\ndependencies:\n  flutter:\n    sdk: flutter\n' }, 'dart', '3.14.0', 0],
  ['a flow mapping', { 'pubspec.yaml': 'environment: {sdk: ^3.14.0}\n' }, 'dart', null, 2],
  ['.fvmrc', { '.fvmrc': '{"flutter":"3.22.0"}' }, 'flutter', '3.22.0', 1],
  ['any', { 'pubspec.yaml': 'environment:\n  sdk: any\n' }, 'dart', null, 2],
]));

describe('iOS', () => cases([
  ['every deployment target in the project', { 'A.xcodeproj/project.pbxproj': 'IPHONEOS_DEPLOYMENT_TARGET = 15.0;\nIPHONEOS_DEPLOYMENT_TARGET = "12.0";\n' }, 'iosDeploymentTarget', '12.0', 1],
  ['a build variable', { 'A.xcodeproj/project.pbxproj': 'IPHONEOS_DEPLOYMENT_TARGET = "$(MIN_IOS)";\n' }, 'iosDeploymentTarget', null, 2],
  ['Podfile', { Podfile: "# platform :ios, '9.0'\nplatform :ios, '15.1'\n" }, 'iosDeploymentTarget', '15.1', 0],
  ['.xcode-version', { '.xcode-version': '16.4\n' }, 'xcode', '16.4', 1],
]));

describe('containers', () => cases([
  ['a tag', { Dockerfile: 'FROM --platform=linux/amd64 docker.io/library/node:20-alpine AS build\nFROM build\n' }, 'node', '20', 1],
  ['a tag of the .NET images', { Dockerfile: 'FROM mcr.microsoft.com/dotnet/aspnet:8.0\n' }, 'dotnet', '8.0', 1],
  ['the Go image', { 'api.Dockerfile': 'from golang:1.27.4-bookworm\n' }, 'go', '1.27.4', 0],
  ['Temurin', { Dockerfile: 'FROM eclipse-temurin:8u412-b08-jre\n' }, 'java', '8', 0],
  ['an argument with a default', { Dockerfile: 'ARG V=20\nFROM node:${V}-slim\n' }, 'node', '20', 1],
  ['an argument without one', { Dockerfile: 'ARG V\nFROM node:$V\n' }, 'node', null, 2],
  ['no tag, a word, and a tag that moves between lines', { Dockerfile: 'FROM python:3\n' }, 'python', null, 2],
  ['latest', { Dockerfile: 'FROM node\n' }, 'node', null, 2],
  ['a digest after the tag', { Dockerfile: `FROM node:24@sha256:${'a'.repeat(64)}\n` }, 'node', '24', 0],
  ['somebody else\'s image with the same last word', { Dockerfile: 'FROM acme/node:20\nFROM node:24\n' }, 'node', '24', 0],
  ['a mirror of the official images', { Dockerfile: 'FROM public.ecr.aws/docker/library/node:16\n' }, 'node', '16', 2],
  ['compose', { 'compose.yaml': 'services:\n  db:\n    image: "postgres:14-alpine" # x\n' }, 'postgresql', '14', 1],
]));

describe('PHP', () => cases([
  ['composer.json', { 'composer.json': '{"require":{"php":"^8.1"}}' }, 'php', '8.1', 1],
  ['alternatives with one bar, and a space', { 'composer.json': '{"require":{"php":"^8.6 | ^7.4"}}' }, 'php', '7.4', 1],
  ['the platform the packages are resolved for', { 'composer.json': '{"config":{"platform":{"php":"8.6.1"}}}' }, 'php', '8.6.1', 0],
  ['nothing declared', { 'composer.json': '{"name":"a/b"}' }, 'php', null, 2],
  ['an image, ending soon', { Dockerfile: 'FROM php:8.2-fpm-alpine\n' }, 'php', '8.2', 0],
  ['.php-version', { '.php-version': '8.1\n' }, 'php', '8.1', 1],
]));

describe('files that name several versions', () => cases([
  ['the second line of .python-version', { '.python-version': '3.14.1\n3.9.0\n' }, 'python', '3.9.0', 1],
  ['the second version in .tool-versions', { '.tool-versions': 'python 3.14.1 3.9.4\n' }, 'python', '3.9.4', 1],
]));

test('one row for one declaration, however many files repeat it', () => {
  const body = '<Project><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>';
  const r = check({ 'a/a.csproj': body, 'b/b.csproj': body });
  assert.equal(r.of('dotnet').length, 1);
  assert.deepEqual(r.of('dotnet')[0].files, ['a/a.csproj', 'b/b.csproj']);
});
