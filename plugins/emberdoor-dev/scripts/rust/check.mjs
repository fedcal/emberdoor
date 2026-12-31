/**
 * The check of the Rust pack that must answer before Cargo is started. Node standard library only.
 *
 *   check.mjs settings   would these settings put another program in the place of Cargo's own, or hide its warnings?
 *
 * Cargo reads .cargo/config.toml, or .cargo/config, in the folder it is started in and in every folder above it, and
 * config.toml in its home. An alias named clippy replaces Clippy: with clippy = "check" its lints are not run and
 * nothing says so. A wrapper, a compiler or a toolchain named by path is a program of the project that would run in place
 * of rustc; outside the repository it is the choice of the person. Rust flags such as --cap-lints=allow and
 * build.warnings = "allow" make Clippy silent on any code, wherever they stand. All tried with cargo 1.101.
 */

import os from 'node:os';
import path from 'node:path';

import { nothing, run, unknown } from '../shared/answer.mjs';
import { upwards } from '../shared/settings.mjs';
import { readText } from '../node-typescript/project.mjs';
import { settingsIn } from './toml.mjs';

const GROUPS = ['style', 'complexity', 'perf', 'correctness', 'suspicious'].map((name) => `clippy::${name}`);

/** Why these flags leave no warning to report, or null. An argument file (@name) is not opened. */
function hiding(flags) {
  const line = flags.join(' ');
  const allowed = [...line.matchAll(/(?:^|\s)(?:-A|--allow)[\s=]*([\w:-]+)/g)].map((m) => m[1]);
  if (/(?:^|\s)--cap-lints/.test(line) || allowed.some((lint) => ['warnings', 'clippy::all'].includes(lint)) || GROUPS.every((group) => allowed.includes(group))) return 'rustflags that hide warnings';
  return /(?:^|\s)@/.test(line) ? NOT_READ : null;
}

const NOT_READ = 'rustflags in a form this check does not read, which could hide warnings';
const named = (names, why) => ({ name }) => (names.includes(name) ? why(name) : null);
/** What makes the silence of Clippy worth nothing. */
const SILENT = [
  named(['clippy'], () => 'an alias named clippy, which is run in place of Clippy'),
  named(['include'], () => 'include, which brings in settings this check does not read'),
  ({ name, value }) => (name === 'rustflags' ? (value ? hiding(value) : NOT_READ) : null),
  ({ name, value }) => (name === 'warnings' && !/^(?:warn|deny)$/.test(value?.join(' ') ?? '') ? 'build.warnings, which hides warnings' : null),
];
const PROGRAM = [named(['rustc', 'rustc-wrapper', 'rustc-workspace-wrapper'], (name) => `${name}, a program that is run in place of the compiler`)];
const TOOLCHAIN = [named(['path'], () => 'a toolchain by its path, which is run in place of the installed one')];
const CONFIGS = ['.cargo/config.toml', '.cargo/config'];
/** The older rust-toolchain may hold a bare name, such as nightly-2026-12-01, and then no key. */
const TOOLCHAINS = ['rust-toolchain.toml', 'rust-toolchain'];

function reasonsOf(file, shown, rules) {
  const { text, missing, problem } = readText(file);
  if (missing) return [];
  if (text === undefined) return [`${shown}: ${problem}`];
  const settings = settingsIn(text);
  if (typeof settings === 'string') return [`${shown} ${settings}`];
  return [...new Set(settings.flatMap((setting) => rules.map((rule) => rule(setting))).filter(Boolean))].map((why) => `${shown} sets ${why}`);
}

/** The folders above the repository, which Cargo reads too. */
function beyond(top) {
  const up = path.dirname(top);
  return up === top ? [] : [up, ...beyond(up)];
}

/** What the environment sets: the same names, in the form Cargo gives them. */
function fromEnvironment(env) {
  const flags = Object.keys(env).filter((name) => /^(?:CARGO_ENCODED_|CARGO_BUILD_|CARGO_TARGET_\w+_)?RUSTFLAGS$/.test(name) && hiding(env[name].split(/[\s\x1f]+/)));
  const hidden = env.CARGO_BUILD_WARNINGS && !/^(?:warn|deny)$/.test(env.CARGO_BUILD_WARNINGS) ? ['CARGO_BUILD_WARNINGS'] : [];
  return [...[...flags, ...hidden].map((name) => `the environment sets ${name}, which hides warnings or could`),
    ...(env.CARGO_ALIAS_CLIPPY ? ['the environment sets CARGO_ALIAS_CLIPPY, which is run in place of Clippy'] : [])];
}

function settings(dir) {
  const own = upwards(dir);
  const shown = (file) => path.relative(dir, file).split(path.sep).join('/');
  const inFolders = (folders, names, rules) => folders.flatMap((folder) => names.map((name) => path.join(folder, ...name.split('/'))).flatMap((file) => reasonsOf(file, shown(file), rules)));
  const above = beyond(own.at(-1));
  const home = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
  const apart = [...own, ...above].some((folder) => path.join(folder, '.cargo') === home) ? [] : ['config.toml', 'config'].map((name) => path.join(home, name));
  const reasons = [...inFolders(own, CONFIGS, [...SILENT, ...PROGRAM]), ...inFolders(own, TOOLCHAINS, TOOLCHAIN), ...inFolders(above, CONFIGS, SILENT),
    ...apart.flatMap((file) => reasonsOf(file, file, SILENT)), ...fromEnvironment(process.env)];
  return reasons.length ? unknown(...reasons) : nothing;
}

run({ settings });
