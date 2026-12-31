/**
 * The check of the dotnet pack that starts a tool: the C# compiler and the analyzers of the project, through
 * dotnet build with its output in a temporary folder. Node standard library only.
 *
 *   build.mjs      in the directory of the solution or of the project
 *
 * Observed with the .NET SDK 10.0.405. A build with warnings ends with 0, and so does one that compiled no file or that
 * WarningLevel 0 keeps silent. So its own count of warnings and errors is compared with those that could be read, and
 * the command line of the compiler, which the log shows, says which files it got and at what level. The source of
 * packages is an empty folder: what is not on this machine is not fetched. An SDK that a project names with its version
 * is asked of a server all the same, and some settings write into the project: with those it is not started.
 */

import fs from 'node:fs';
import path from 'node:path';

import { run, unknown } from '../shared/answer.mjs';
import { filesNamed } from '../shared/settings.mjs';
import { inTemp, notOnPath, onPath, reasonOf, relative, start } from '../shared/tool.mjs';
import { readJsonc, readText, upwards } from '../node-typescript/project.mjs';

const OUTPUT = 'emberdoor-build-output';
const NOT_OURS = new Set(['node_modules', 'bin', 'obj']);
const AROUND = ['Directory.Build.props', 'Directory.Build.targets', 'Directory.Packages.props'];
const WRITES = ['OutputPath', 'OutDir', 'BaseOutputPath', 'IntermediateOutputPath', 'BaseIntermediateOutputPath', 'MSBuildProjectExtensionsPath'];
const ENV = {
  DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false', DOTNET_CLI_UI_LANGUAGE: 'en',
  DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: '1', MSBUILDDISABLENODEREUSE: '1',
};
/** Nothing asked of a server, no compiler left running, and a warning stays a warning so that the build goes on. */
const PROPERTIES = ['RestoreAdditionalProjectSources=', 'NuGetAudit=false', 'UseSharedCompilation=false', 'TreatWarningsAsErrors=false', 'WarningsAsErrors=',
  'EmitCompilerGeneratedFiles=false', 'GeneratePackageOnBuild=false', 'ErrorLog='];

/* -------------------------------------------------- before the start */

const withoutComments = (text) => text.replace(/<!--[\s\S]*?(?:-->|$)/g, '');

/** The project files here and what MSBuild imports around them: { files: [{ name, text }], problems }. */
function projectFiles(dir) {
  const { files, problems } = filesNamed(dir, (name) => /\.(?:(?:cs|vb|fs)proj|props|targets)$/i.test(name), (name) => NOT_OURS.has(name));
  const above = upwards(dir).slice(1).flatMap((d) => AROUND.map((n) => path.join(d, n))).filter((f) => fs.existsSync(f));
  const read = [...files, ...above].map((file) => ({ name: relative(file), ...readText(file) }));
  return { files: read.filter((f) => f.text !== undefined).map((f) => ({ ...f, text: withoutComments(f.text) })), problems: [...problems, ...read.flatMap((f) => (f.problem ? [f.problem] : []))] };
}

const SDK_VERSION = [/\bSdk\s*=\s*["'][^"']*\/[^"']*["']/, /<Sdk\b[^>]*\bVersion\s*=/, /<Import\b(?=[^>]*\bSdk\s*=)[^>]*\bVersion\s*=/];

/** Why dotnet must not be started here, or null. */
function refusal(dir, files) {
  for (const { name, text } of files) {
    if (SDK_VERSION.some((re) => re.test(text))) return `${name} names an SDK with its version, which dotnet asks of a server`;
    const set = WRITES.find((p) => new RegExp(`<${p}[\\s>]`).test(text));
    if (set) return `${name} sets ${set}, with which the build could write into the project`;
  }
  for (const file of upwards(dir).map((d) => path.join(d, 'global.json'))) {
    const { doc, missing, problem } = readJsonc(file);
    if (missing) continue;
    if (problem) return problem;
    return doc['msbuild-sdks'] ? `${relative(file)} names versions of SDKs in msbuild-sdks, which dotnet asks of a server` : null;
  }
  return null;
}

/** A restore writes packages.lock.json where a project wants one and has none, also in locked mode: { properties } or { why }. */
function lockFiles(dir, files) {
  const locks = filesNamed(dir, (name) => /^packages(?:\..+)?\.lock\.json$/.test(name), (name) => NOT_OURS.has(name)).files.map((f) => path.posix.dirname(relative(f)));
  const custom = files.find((f) => /<NuGetLockFilePath[\s>]/.test(f.text));
  if (custom) return { why: `${custom.name} sets NuGetLockFilePath, with which the build could write into the project` };
  if (!locks.length) return { properties: ['RestorePackagesWithLockFile=false'] };
  const wanted = files.some((f) => /<RestorePackagesWithLockFile[\s>]/.test(f.text));
  const without = files.find((f) => /proj$/i.test(f.name) && !locks.includes(path.posix.dirname(f.name)));
  return wanted && without ? { why: `${without.name} has no packages.lock.json and others have one: the build could write it` } : { properties: ['RestoreLockedMode=true'] };
}

/* --------------------------------------------------- after the build */

const ISSUE = /^\s*(?:(.+?)\((\d+)(?:,\d+)*\)|(\S.*?))\s*:\s+(error|warning)(?:\s+([A-Za-z]+\d+))?\s*:\s*(.*?)(?:\s+\[([^[\]]+)\])?$/;
/** These speak of the packages, the SDK or the build, not of the code. */
const SET_UP = /^(?:NU|MSB|NETSDK)\d+$/;

/** What the build says at its end: every problem once for each project and framework, and the two totals; or null. */
function ending(stdout) {
  const lines = stdout.split(/\r?\n/);
  const from = lines.findLastIndex((l) => /^Build (?:succeeded|FAILED)\.$/.test(l));
  if (from < 0) return null;
  const rest = lines.slice(from + 1);
  const count = (word) => rest.map((l) => new RegExp(`^\\s*(\\d+) ${word}\\(s\\)$`).exec(l)?.[1]).find(Boolean);
  const [warnings, errors] = [count('Warning'), count('Error')];
  return warnings === undefined || errors === undefined ? null : { total: Number(warnings) + Number(errors), issues: rest.map((l) => ISSUE.exec(l)).filter(Boolean) };
}

/** The command lines of the compiler: how many files of the project each got, and whether its warnings were off. */
const compilers = (stdout) => stdout.split(/\r?\n/).filter((l) => /(?:^|[\\/])(?:csc|vbc)(?:\.dll|\.exe)?"?\s.*\/noconfig\b/.test(l)).map((l) => ({
  read: [...l.matchAll(/(?:^|\s)(?:"([^"]+\.(?:cs|vb))"|([^\s"/]?[^\s"]*\.(?:cs|vb)))(?=\s|$)/g)].filter((m) => !(m[1] ?? m[2]).includes(OUTPUT)).length,
  silent: /\s\/(?:warn:0|nowarn)(?=\s|$)/.test(l),
}));

function findingOf([, file, line, whole, level, code, said, project]) {
  const own = file ? relative(file) : null;
  const inside = own && !own.startsWith('..') && !path.isAbsolute(own) && !own.includes(OUTPUT);
  const project0 = relative((project ?? whole ?? '').split('::')[0]);
  return { file: inside ? own : project0, ...(inside ? { line: Number(line) } : {}), text: said, ...(code ? { code } : {}), severity: level === 'error' ? 'high' : 'medium' };
}

function build(dir) {
  const { files, problems } = projectFiles(dir);
  if (problems.length) return unknown(`dotnet was not started: ${problems[0]}`);
  const why = refusal(dir, files);
  if (why) return unknown(`dotnet was not started: ${why}`);
  const locks = lockFiles(dir, files);
  if (locks.why) return unknown(`dotnet was not started: ${locks.why}`);
  const program = onPath('dotnet');
  if (!program) return unknown(notOnPath('dotnet'));
  const properties = [...PROPERTIES, ...locks.properties, ...(files.some((f) => /<DocumentationFile[\s>]/.test(f.text)) ? ['DocumentationFile='] : [])].map((p) => `-p:${p}`);
  const result = inTemp((temp) => {
    const empty = path.join(temp, 'no-packages');
    fs.mkdirSync(empty);
    return start(program, ['build', '--artifacts-path', path.join(temp, OUTPUT), '--source', empty, '--no-incremental', '-v:normal', '-tl:off', '-nodeReuse:false', '-noAutoResponse', ...properties], { env: ENV });
  });
  if (result.problem) return unknown(`dotnet build: ${result.problem}`);
  const end = ending(result.stdout);
  if (!end || ![0, 1].includes(result.code)) return unknown(`dotnet build could not do its work (${reasonOf(result)})`);
  const stopped = end.issues.filter((m) => m[4] === 'error');
  const setUp = stopped.filter((m) => !m[5] || SET_UP.test(m[5]));
  const runs = compilers(result.stdout);
  const reasons = [
    ...setUp.slice(0, 3).map((m) => `dotnet build stopped: ${`${m[5] ?? ''} ${m[6].replace(/ No packages exist with this id in source\(s\): .*/, '')}`.trim().slice(0, 300)}${/^NU110\d$/.test(m[5] ?? '') ? ' (nothing is fetched: restore the project, then run this again)' : ''}`),
    ...(stopped.length > setUp.length ? ['the build stopped at an error, so not all the code was looked at'] : []),
    ...(end.total === end.issues.length ? [] : [`dotnet build counted ${end.total} and ${end.issues.length} could be read`]),
    ...(result.code === 1 && !stopped.length ? ['dotnet build failed and named no error'] : []),
    ...(!stopped.length && !runs.some((r) => r.read) ? ['the compiler got no C# or Visual Basic file of the project'] : []),
    ...(runs.some((r) => r.silent) ? ['a project turns every warning of the compiler off, with WarningLevel 0 or its like'] : []),
  ];
  const findings = end.issues.filter((m) => !setUp.includes(m)).map(findingOf);
  return { findings: [...new Map(findings.map((f) => [JSON.stringify(f), f])).values()], unknown: [...new Set(reasons)] };
}

run({ build });
