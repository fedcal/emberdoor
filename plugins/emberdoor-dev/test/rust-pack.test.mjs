/** The Rust review pack (ROADMAP M104), on what cargo clippy really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readAll, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('a warning, a Clippy lint and a compiler error are findings', { skip: NO_STAND_IN }, () => {
  const faulty = replay('rust', 'faulty');
  assert.deepEqual([faulty.code, faulty.findings], [1, [
    ['medium', 'src/lib.rs:2', 'unused `std::result::Result` that must be used'], ['medium', 'src/lib.rs:6', 'length comparison to zero'],
  ]]);
  assert.deepEqual(replay('rust', 'broken').findings, [['high', 'src/lib.rs:2', 'E0308']]);
});

test('one crate that does not compile does not hide another of the workspace', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'workspace');
  assert.deepEqual([r.code, r.findings.map((f) => f[1]).sort()], [1, ['a/src/lib.rs:2', 'b/src/lib.rs:2']]);
});

test('the members of a workspace are checked with the crate at its root', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'root-and-member');
  assert.deepEqual([r.code, r.findings.map((f) => f[1])], [1, ['m/src/lib.rs:2']]);
});

test('what a build script prints is no finding, and that it runs is said first', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'build-script');
  assert.deepEqual([r.code, r.findings], [0, []]);
  assert.match(r.said, /^rust runs code of this project: .*build\.rs/);
});

test('an alias in the place of Clippy is refused before Cargo starts', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'alias');
  assert.deepEqual([r.code, r.findings], [2, []]);
  assert.match(r.item('clippy').why, /was not started: \.cargo\/config\.toml sets an alias named clippy/);
});

test('the settings that put another program in the place of the compiler', () => {
  const at = (file, text, dir) => answerOf('rust/check.mjs', ['settings'], { 'Cargo.toml': '', 'm/Cargo.toml': '', [file]: text }, dir);
  const config = '.cargo/config.toml';
  for (const text of ['[build]\nrustc-wrapper = "./w.sh"\n', 'build.rustc-workspace-wrapper="w"\n', 'build = { rustc = "x" }\n', '[build]\n"rustc" = "x"\n', 'alias.clippy = ["check"]\n', 'include = ["more.toml"]\n', '[build]\n"rustc\\u002dwrapper" = "x"\n']) {
    assert.match(String(at(config, text)), /\.cargo\/config\.toml sets/, text);
  }
  assert.match(String(at(config, '[env]\nA = """\n#"""\n[build]\nrustc-wrapper = "x"\n')), /a string over several lines/);
  assert.match(String(at(config, "[env]\nA = '''\n#'''\n")), /a string over several lines/);
  assert.match(String(at('.cargo/config', '[alias]\nclippy = "check"\n')), /\.cargo\/config sets an alias/);
  assert.match(String(at(config, '[alias]\nclippy = "check"\n', 'm')), /\.\.\/\.cargo\/config\.toml sets an alias/);
  assert.match(String(at('rust-toolchain.toml', '[toolchain]\npath = "../mine"\n')), /rust-toolchain\.toml sets a toolchain by its path/);
  for (const text of ['# rustc-wrapper = "x"\n[build]\njobs = 2 # clippy = "check"\n', '[alias]\nlint = "clippy --all"\n', '[target.x86_64-unknown-linux-gnu]\nlinker = "clang"\nrustflags = ["-Dwarnings"]\n']) assert.equal(at(config, text), true, text);
  assert.equal(at('rust-toolchain.toml', '[toolchain]\nchannel = "stable"\n'), true);
});

test('what hides every warning is refused, in the settings and in the environment', () => {
  const at = (text, env) => answerOf('rust/check.mjs', ['settings'], { 'Cargo.toml': '', '.cargo/config.toml': text }, '.', env);
  for (const text of ['[build]\nrustflags = ["--cap-lints=allow"]\n', '[target."cfg(all())"]\nrustflags = "--cap-lints warn"\n', '[build]\nrustflags = ["-A", "warnings"]\n', '[build]\nrustflags = ["-Aclippy::all"]\n', '[build]\nrustflags = [\n  "--allow",\n  "warnings",\n]\n', '[build]\nwarnings = "allow"\n']) {
    assert.match(String(at(text)), /hides? warnings/, text);
  }
  const groups = ['style', 'complexity', 'perf', 'correctness', 'suspicious'].map((g) => `"-Aclippy::${g}"`);
  for (const text of ['[build]\nrustflags = ["\\u002d-cap-lints=allow"]\n', '[build]\nrustflags = ["\\x2d-cap-lints=allow"]\n', '[build]\nrustflags = ["--cfg=a[1]", "--cap-lints=allow"]\n', 'build = { rustflags = ["--cfg", "a=\\"]\\"", "--cap-lints=allow"] }\n', `[build]\nrustflags = [${groups}]\n`]) assert.match(String(at(text)), /hide warnings/, text);
  for (const text of ['[build]\nrustflags = ["--cfg", "getrandom_backend=\\"wasm_js\\""]\n', '[alias]\nx = "run --config \'a=\\"b\\"\'"\n', '[target.\'cfg(all(target_os = "macos"))\']\nrustflags = ["-C", "link-arg=-ObjC"]\n', `[build]\nrustflags = [${groups.slice(1)}]\n`]) assert.equal(at(text), true, text);
  for (const env of [{ RUSTFLAGS: '--cap-lints=allow' }, { CARGO_BUILD_RUSTFLAGS: '-Awarnings' }, { CARGO_ENCODED_RUSTFLAGS: '-A\u001fwarnings' }, { CARGO_BUILD_WARNINGS: 'allow' }]) assert.match(String(at('', env)), /hides? warnings/, JSON.stringify(env));
  for (const text of ['[build]\nrustflags = ["@args"]\n', '[build]\nrustflags = 1\n']) assert.match(String(at(text)), /does not read, which could hide warnings/, text);
  for (const env of [{ CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_RUSTFLAGS: '--cap-lints=allow' }, { RUSTFLAGS: '@args' }]) assert.match(String(at('', env)), /hides warnings or could/);
  assert.match(String(at('', { CARGO_ALIAS_CLIPPY: 'check' })), /in place of Clippy/);
  const home = project({ 'config.toml': '[build]\nrustc-wrapper = "sccache"\n' });
  assert.equal(at('', { CARGO_HOME: home }), true, 'a wrapper of the person is their choice');
  assert.match(String(at('', { CARGO_HOME: project({ 'config.toml': '[build]\nrustflags = "--cap-lints=allow"\n' }) })), /config\.toml sets rustflags that hide warnings/);
  assert.equal(at('[build]\nwarnings = "deny"\nrustflags = ["-Dwarnings", "-A", "clippy::too_many_arguments", "-C", "target-cpu=native"]\n', { RUSTFLAGS: '-Dwarnings' }), true);
});

test('clean code is 0, and nothing of the project changed', { skip: NO_STAND_IN }, () => {
  const r = replay('rust', 'clean');
  assert.deepEqual([r.code, r.item('clippy').status, r.unchanged], [0, 'clean', true]);
});

test('no lockfile, or a crate that is not here, cannot be told', { skip: NO_STAND_IN }, () => {
  for (const [name, why] of [['no-lockfile', /cannot create the lock file/], ['missing-crate', /no matching package named `serde`/]]) {
    const r = replay('rust', name);
    assert.deepEqual([r.code, r.findings], [2, []], name);
    assert.match(r.item('clippy').why, why);
  }
});

test('without cargo the answer is could-not-measure, not clean', () => {
  const r = withoutTools('rust', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('clippy').why, /cargo is not on PATH/);
});

test('each recorded output is read the same on every platform', () => {
  assert.deepEqual(readAll('rust', 'clippy'), [
    ['clean', 0, true, false], ['faulty', 2, true, false], ['broken', 1, true, false], ['workspace', 2, true, false],
    ['no-lockfile', 0, false, true], ['missing-crate', 0, false, true], ['root-and-member', 1, true, false], ['build-script', 0, true, false],
  ]);
});
