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

const KEY = (names) => new RegExp(`(?:^|[\\s.{,])["']?(${names})["']?\\s*=`, 'm');
/** The strings of a value: one, or a list over any number of lines. */
const VALUE = /^\s*(?:\[[^\]]*\]|"(?:[^"\\\n]|\\.)*"|'[^'\n]*')/;
const STRINGS = /"((?:[^"\\\n]|\\.)*)"|'([^'\n]*)'/g;

/** Why these flags leave no warning to report, or null. An argument file (@name) is not opened. */
function hiding(flags) {
  const line = flags.join(' ');
  if (/--cap-lints|(?:-A|--allow)[\s=]*(?:warnings|clippy::all)\b/.test(line)) return 'rustflags that hide warnings';
  return /(?:^|\s)@|\\/.test(line) ? 'rustflags in a form this check does not read, which could hide warnings' : null;
}

/** Every value of a key, as lists of strings; null for one that is not a string or a list of strings. */
function valuesOf(text, key) {
  return [...text.matchAll(new RegExp(KEY(key), 'gm'))].map((m) => {
    const value = VALUE.exec(text.slice(m.index + m[0].length))?.[0];
    return value === undefined ? null : [...value.matchAll(STRINGS)].map(([, a, b]) => a ?? b);
  });
}

const named = (key, why) => (text) => { const m = KEY(key).exec(text); return m ? [why(m[1])] : []; };
/** What makes the silence of Clippy worth nothing. */
const SILENT = [
  named('clippy', () => 'an alias named clippy, which is run in place of Clippy'),
  named('include', () => 'include, which brings in settings this check does not read'),
  (text) => (/"[^"\n]*\\[^"\n]*"\s*[=.\]]/.test(text) ? ['a key written with an escape, which this check does not read'] : []),
  (text) => valuesOf(text, 'rustflags').map((flags) => (flags ? hiding(flags) : 'rustflags in a form this check does not read, which could hide warnings')).filter(Boolean),
  (text) => (valuesOf(text, 'warnings').some((v) => !/^(?:warn|deny)$/.test(v?.join(' ') ?? '')) ? ['build.warnings, which hides warnings'] : []),
];
const PROGRAM = [named('rustc|rustc-wrapper|rustc-workspace-wrapper', (key) => `${key}, a program that is run in place of the compiler`)];
const TOOLCHAIN = [named('path', () => 'a toolchain by its path, which is run in place of the installed one')];
const CONFIGS = ['.cargo/config.toml', '.cargo/config'];
const TOOLCHAINS = ['rust-toolchain.toml', 'rust-toolchain'];

/** Without comments: a # outside quotes. It works on one line at a time, so a string over several lines is not read. */
const uncommented = (text) => text.split(/\r?\n/).map((l) => /^(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^"'#]|["'])*/.exec(l)[0]).join('\n');

function reasonsOf(file, shown, rules) {
  const { text, missing, problem } = readText(file);
  if (missing) return [];
  if (text === undefined) return [`${shown}: ${problem}`];
  const plain = uncommented(text);
  if (/"""|'''/.test(plain)) return [`${shown} holds a string over several lines, which this check does not read`];
  return rules.flatMap((rule) => rule(plain)).map((why) => `${shown} sets ${why}`);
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
