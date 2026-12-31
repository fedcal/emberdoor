/** The check of the .NET pack that starts dotnet build (ROADMAP M104), on what the SDK really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);
const RECORDED = readRecording('dotnet');
const built = (name, doc) => { const r = replay('dotnet', name, doc); return { ...r, ...r.item('build'), findings: r.findings.filter((f) => /\.cs:/.test(f[1])) }; };

test('what the compiler reports is found where it says, also in a project that turns warnings into errors', { skip: NO_STAND_IN }, () => {
  assert.match(RECORDED.cases.faulty.files['Shop.csproj'], /TreatWarningsAsErrors>true.*RestorePackagesWithLockFile>true.*DocumentationFile>doc\.xml/s);
  for (const [name, file] of [['faulty', 'src/Order.cs'], ['solution', 'two/Order.cs']]) {
    const r = built(name);
    assert.deepEqual([r.status, r.findings, r.unchanged], ['findings', [['medium', `${file}:7`, 'CS0219'], ['medium', `${file}:8`, 'CS8602']], true], name);
  }
});

test('clean code is clean, with and without a lock file, and the person is told what runs', { skip: NO_STAND_IN }, () => {
  for (const name of ['clean', 'locked']) assert.deepEqual([built(name).status, built(name).unchanged], ['clean', true], name);
  assert.match(replay('dotnet', 'clean').said, /dotnet runs code of this project: dotnet build runs what the project files tell it to/);
});

test('a build that read nothing, was silent or stopped is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = {
    'no-file': /the compiler got no C# or Visual Basic file/, silent: /turns every warning of the compiler off/, broken: /stopped at an error, so not all the code was looked at/,
    'missing-package': /NU1101 Unable to find package Example\.Missing\. \(nothing is fetched: restore the project/, 'two-projects': /MSB1011/, 'sdk-version': /not started: Shop\.csproj names an SDK with its version/,
  };
  for (const [name, reason] of Object.entries(why)) {
    const r = built(name);
    assert.deepEqual([r.code, r.status, r.unchanged], [2, 'could-not-measure', true], name);
    assert.match(r.why, reason, name);
  }
  assert.deepEqual(built('broken').findings, [['high', 'src/Open.cs:3', 'CS1513']]);
});

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const cases = [
    [(r) => ({ stdout: r.stdout.replace('0 Warning(s)', '2 Warning(s)') }), /counted 2 and 0 could be read/], [(r) => ({ stdout: r.stdout.replace('0 Error(s)', '') }), /could not do its work/],
    [() => ({ code: 1 }), /named no error/], [() => ({ code: 134 }), /exit 134/], [() => ({ stdout: '' }), /could not do its work/],
    [(r) => ({ stdout: r.stdout.replace(/^.*\/noconfig.*$/gm, '') }), /got no C# or Visual Basic file/],
  ];
  for (const [change, why] of cases) {
    const doc = structuredClone(RECORDED);
    Object.assign(doc.cases.clean.runs[0], change(doc.cases.clean.runs[0]));
    const r = built('clean', doc);
    assert.equal(r.status, 'could-not-measure', String(why));
    assert.match(r.why, why);
  }
});

test('the projects dotnet must not be started in', () => {
  const at = (files, folder) => String(answerOf('dotnet/build.mjs', ['build'], { 'a.csproj': '<Project Sdk="Microsoft.NET.Sdk"></Project>', ...files }, folder, { PATH: '' }));
  const project = (inside) => ({ 'a.csproj': `<Project Sdk="Microsoft.NET.Sdk">${inside}</Project>` });
  for (const inside of ['<Sdk Name="Example.Sdk" Version="1.0.0" />', '<Import Project="Sdk.props" Sdk="Example.Sdk" Version="1.0" />', "<Import Project='Sdk.props' Sdk='Example.Sdk/1.0' />"]) assert.match(at(project(inside)), /names an SDK with its version/, inside);
  assert.match(at({ 'global.json': '{ // sdk\n "msbuild-sdks": { "Example.Sdk": "1.0.0" } }' }), /global\.json names versions of SDKs in msbuild-sdks/);
  for (const name of ['OutputPath', 'OutDir', 'BaseIntermediateOutputPath']) assert.match(at(project(`<PropertyGroup><${name}>x/</${name}></PropertyGroup>`)), new RegExp(`sets ${name}, with which`), name);
  assert.match(at({ 'build/common.targets': '<Project><PropertyGroup><OutDir Condition="true">x</OutDir></PropertyGroup></Project>' }), /build\/common\.targets sets OutDir/);
  assert.match(at({ 'Directory.Build.props': '<Project><PropertyGroup><OutputPath>x</OutputPath></PropertyGroup></Project>', 'app/b.csproj': '<Project/>' }, 'app'), /\.\.\/Directory\.Build\.props sets OutputPath/);
  const lock = '<PropertyGroup><RestorePackagesWithLockFile>true</RestorePackagesWithLockFile></PropertyGroup>';
  assert.match(at({ ...project(lock), 'b/b.csproj': '<Project/>', 'b/packages.lock.json': '{}' }), /a\.csproj has no packages\.lock\.json and others have one/);
  assert.match(at(project('<PropertyGroup><NuGetLockFilePath>x.json</NuGetLockFilePath></PropertyGroup>')), /sets NuGetLockFilePath/);
  for (const files of [project('<!-- <OutputPath>x</OutputPath> -->'), project(lock), { ...project(lock), 'packages.lock.json': '{}' }, { 'global.json': '{ "sdk": { "version": "10.0.100" } }' }]) assert.match(at(files), /dotnet is not on PATH/, JSON.stringify(files));
});

test('without the SDK the answer is could-not-measure, not clean', () => {
  const r = withoutTools('dotnet', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('build').why, /dotnet is not on PATH/);
});
