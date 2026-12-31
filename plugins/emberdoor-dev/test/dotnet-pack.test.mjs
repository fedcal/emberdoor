/**
 * The .NET pack (ROADMAP M48, checks C12 to C15). The assets files are written here in the shape restore
 * writes, with its warnings under "logs": no test needs the .NET SDK or a network.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, cli, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

// The dated tables expire: the pack is judged on a day they are known to hold, not on the day the test runs.
const ON_THE_DAY = { EMBERDOOR_TODAY: '2026-12-31' };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const SCRIPT = path.join(HERE, '..', 'scripts', 'dotnet', 'check.mjs');
after(cleanUp);

const csproj = (tfm, body = '') => `<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <TargetFramework>${tfm}</TargetFramework>\n    ${body}\n  </PropertyGroup>\n</Project>\n`;
// The solution file at the top is what shows the pack that the project starts here.
const app = (tfm, body, more = {}) => ({ 'App.sln': '', 'App/App.csproj': csproj(tfm, body), ...more });
const assets = (...codes) => ({ 'App/obj/project.assets.json': { version: 3, targets: {}, logs: codes.map((code) => ({ code, level: 'Warning', message: `said ${code}` })) } });

function script(name, files) {
  const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: project(files), encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
function pack(files, id) {
  const r = cli(project(files), ['stacks', 'check', 'dotnet', '--json', '--plugins-dir', PLUGINS], ON_THE_DAY);
  const report = JSON.parse(r.out).packs[0];
  return { code: r.code, item: report.items.find((i) => i.id === id), findings: report.findings.filter((f) => f.id.startsWith(`dotnet-${id}-`)) };
}

describe('NU1905: no data is never clean', () => {
  const nu1905 = app('net10.0', '<Nullable>enable</Nullable>', assets('NU1905'));
  test('the check exits 2 and says it is no data', () => {
    const r = script('audit-report', nu1905);
    assert.equal(r.code, 2);
    assert.match(r.unknown.join(' '), /NU1905.*no data, not no vulnerabilities/);
  });
  test('the pack exits 2, never 0', () => {
    const r = pack(nu1905, 'audit-report');
    assert.deepEqual([r.code, r.item.status], [2, 'could-not-measure']);
  });
  test('NU1900, a hidden NU1905, no restore, audit off and an unreadable file are 2 too', () => {
    const cases = [
      app('net10.0', '', assets('NU1900')), app('net10.0', '<NoWarn>$(NoWarn);NU1905</NoWarn>', assets()),
      app('net10.0', '<NoWarn>NU1905</NoWarn>', assets()), app('net10.0', ''),
      app('net10.0', '<NuGetAudit>false</NuGetAudit>', assets()), app('net10.0', '', { 'App/obj/project.assets.json': '{' }),
    ];
    assert.deepEqual(cases.map((f) => script('audit-report', f).code), cases.map(() => 2));
  });
  test('NoWarn or a suppression in Directory.Build.targets is seen too', () => {
    const targets = (body) => app('net10.0', '', { ...assets(), 'Directory.Build.targets': `<Project>\n  ${body}\n</Project>\n` });
    const hidden = script('audit-report', targets('<PropertyGroup><NoWarn>$(NoWarn);NU1905</NoWarn></PropertyGroup>'));
    assert.deepEqual([hidden.code, /NU1905/.test(hidden.unknown.join(' '))], [2, true]);
    const suppressed = script('audit-settings', targets('<ItemGroup><NuGetAuditSuppress Include="https://github.com/advisories/GHSA-x" /></ItemGroup>'));
    assert.deepEqual([suppressed.code, suppressed.findings[0]?.file], [1, 'Directory.Build.targets']);
  });
  test('a reported package is 1 with its severity, and silence is review', () => {
    const r = script('audit-report', app('net10.0', '', assets('NU1903')));
    assert.deepEqual([r.code, r.findings[0].severity, r.findings[0].file], [1, 'high', 'App/obj/project.assets.json']);
    const quiet = app('net10.0', '', assets());
    assert.equal(script('audit-report', quiet).code, 0);
    assert.equal(pack(quiet, 'audit-report').item.status, 'review');
  });
});

describe('transitive-blind below net10.0', () => {
  test('direct written out, and direct by default, are both reported as transitive-blind', () => {
    for (const body of ['<NuGetAuditMode>direct</NuGetAuditMode>', '']) {
      const r = script('audit-settings', app('net8.0', body));
      assert.deepEqual([r.code, r.findings.length], [1, 1], body);
      assert.match(r.findings[0].text, /transitive-blind/);
    }
    assert.match(pack(app('net9.0', '<NuGetAuditMode>direct</NuGetAuditMode>'), 'audit-settings').findings[0].title, /transitive-blind/);
  });
  test('all below net10.0, the default on net10.0 and a multi-target that reaches it are 0', () => {
    const multi = { 'App/App.csproj': '<Project><PropertyGroup><TargetFrameworks>net8.0;net10.0</TargetFrameworks></PropertyGroup></Project>' };
    for (const files of [app('net8.0', '<NuGetAuditMode>all</NuGetAuditMode>'), app('net10.0'), multi]) assert.equal(script('audit-settings', files).code, 0);
  });
  test('direct on net10.0, audit off and a suppression without a reason are 1', () => {
    const [direct] = script('audit-settings', app('net10.0', '<NuGetAuditMode>direct</NuGetAuditMode>')).findings;
    assert.match(direct.text, /turns off the transitive audit/);
    assert.equal(script('audit-settings', app('net10.0', '<NuGetAudit>false</NuGetAudit>')).code, 1);
    const suppress = (lead) => ({ 'App/App.csproj': `<Project><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup><ItemGroup>${lead}<NuGetAuditSuppress Include="https://github.com/advisories/x" /></ItemGroup></Project>` });
    assert.deepEqual([script('audit-settings', suppress('')).code, script('audit-settings', suppress('<!-- not reachable, until 2027-06 -->')).code], [1, 0]);
  });
  test('the setting of Directory.Build.props counts, and what only MSBuild knows is 2', () => {
    assert.equal(script('audit-settings', app('net8.0', '', { 'Directory.Build.props': '<Project><PropertyGroup><NuGetAuditMode>all</NuGetAuditMode></PropertyGroup></Project>' })).code, 0);
    const cases = [
      app('$(Tfm)'), app('net8.0', '<NuGetAuditMode>$(Mode)</NuGetAuditMode>'),
      app('net8.0', `<NuGetAuditMode Condition="'$(CI)'=='true'">all</NuGetAuditMode>`),
      { 'App/App.csproj': `<Project><PropertyGroup Condition="'a'=='b'"><NuGetAuditMode>all</NuGetAuditMode></PropertyGroup><PropertyGroup><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>` },
      app('net8.0', '', { 'Directory.Build.targets': '<Project><PropertyGroup><NuGetAuditMode>all</NuGetAuditMode></PropertyGroup></Project>' }),
      {},
    ];
    assert.deepEqual(cases.map((f) => script('audit-settings', f).code), cases.map(() => 2));
  });
});

describe('C12 and C13: framework and Nullable', () => {
  test('an ended target framework is a finding of the support table', () => {
    const r = pack(app('net8.0'), 'support');
    assert.deepEqual([r.item.status, r.findings[0].location.file], ['findings', 'App/App.csproj']);
    assert.equal(pack(app('net10.0'), 'support').item.status, 'clean');
  });
  test('Nullable: enable is 0, absent or disable is 1, a condition is 2, netstandard is left alone', () => {
    const codes = [app('net10.0', '<Nullable>enable</Nullable>'), app('net10.0'), app('net10.0', '<Nullable>disable</Nullable>'),
      app('net10.0', `<Nullable Condition="'a'=='b'">enable</Nullable>`), app('netstandard2.0')].map((f) => script('nullable', f).code);
    assert.deepEqual(codes, [0, 1, 1, 2, 0]);
  });
});

// Restore only warns, and exits 0 with a vulnerable package or with no data: the codes are made errors.
test('the audit command of the pack fails on a high or critical package and on no data', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'packs', 'dotnet.json'), 'utf8'));
  const { command } = pack.stack.verify.find((v) => v.kind === 'audit');
  assert.match(command, /-p:NuGetAuditMode=all .*--force/);
  for (const code of ['NU1900', 'NU1903', 'NU1904', 'NU1905']) assert.match(command, new RegExp(`-warnaserror:[\\w,]*${code}`), code);
});
