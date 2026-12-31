/**
 * The check of the Rust pack that must answer before Cargo is started. Node standard library only.
 *
 *   check.mjs settings   would the settings of this project put another program in the place of Cargo's own?
 *
 * Cargo reads .cargo/config.toml, or .cargo/config, in the folder it is started in and in every folder above it. An alias named
 * clippy replaces Clippy: with clippy = "check" its lints are not run and nothing says so, tried with cargo 1.101. A
 * wrapper, a compiler or a toolchain named by path is a program of the project that would run in place of rustc.
 */

import path from 'node:path';

import { nothing, run, unknown } from '../shared/answer.mjs';
import { upwards } from '../shared/settings.mjs';
import { readText } from '../node-typescript/project.mjs';

const KEY = (names) => new RegExp(`(?:^|[\\s.{,])["']?(${names})["']?\\s*=`, 'm');
const CONFIG = [
  [KEY('clippy'), () => 'an alias named clippy, which is run in place of Clippy'],
  [KEY('rustc|rustc-wrapper|rustc-workspace-wrapper'), (key) => `${key}, a program that is run in place of the compiler`],
  [KEY('include'), () => 'include, which brings in settings this check does not read'],
  [/"[^"\n]*\\[^"\n]*"\s*[=.\]]/, () => 'a key written with an escape, which this check does not read'],
];
const TOOLCHAIN = [[KEY('path'), () => 'a toolchain by its path, which is run in place of the installed one']];
const FILES = { '.cargo/config.toml': CONFIG, '.cargo/config': CONFIG, 'rust-toolchain.toml': TOOLCHAIN, 'rust-toolchain': TOOLCHAIN };

/** Without comments: a # outside quotes. */
const uncommented = (text) => text.split(/\r?\n/).map((l) => /^(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^"'#]|["'])*/.exec(l)[0]).join('\n');

function settings(dir) {
  const reasons = [];
  for (const folder of upwards(dir)) {
    for (const [name, rules] of Object.entries(FILES)) {
      const shown = path.relative(dir, path.join(folder, ...name.split('/'))).split(path.sep).join('/');
      const { text, missing, problem } = readText(path.join(folder, ...name.split('/')));
      if (missing) continue;
      if (text === undefined) { reasons.push(`${shown}: ${problem}`); continue; }
      const plain = uncommented(text);
      for (const [pattern, why] of rules) { const m = pattern.exec(plain); if (m) reasons.push(`${shown} sets ${why(m[1])}`); }
    }
  }
  return reasons.length ? unknown(...reasons) : nothing;
}

run({ settings });
