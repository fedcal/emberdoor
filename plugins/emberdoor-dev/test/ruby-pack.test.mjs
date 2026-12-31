/** The Ruby and Rails review pack (ROADMAP M104), on what Ruby, RuboCop and Brakeman really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);
const RECORDED = readRecording('ruby');

test('what RuboCop and Brakeman report is found where they say', { skip: NO_STAND_IN }, () => {
  const r = replay('ruby', 'faulty');
  assert.deepEqual([r.code, r.unchanged], [1, true]);
  assert.deepEqual(r.findings, [
    ['medium', 'app/controllers/users_controller.rb:3', 'SQL'], ['high', 'app/controllers/users_controller.rb:4', 'Execute'],
    ['medium', 'lib/price.rb:3', 'Lint/UselessAssignment'], ['medium', 'lib/price.rb:5', 'Lint/RescueException'],
  ]);
});

test('clean code is 0, and the person is told what runs', { skip: NO_STAND_IN }, () => {
  const r = replay('ruby', 'clean');
  assert.deepEqual([r.code, ...['syntax', 'rubocop', 'brakeman'].map((id) => r.item(id).status), r.unchanged], [0, 'clean', 'clean', 'clean', true]);
  assert.match(r.said, /ruby runs code of this project: Bundler runs the Gemfile/);
});

test('a file Ruby cannot read is named with its line and the reason', { skip: NO_STAND_IN }, () => {
  const [found] = replay('ruby', 'broken').findings.filter((f) => /cannot read it/.test(f[2]));
  assert.deepEqual(found.slice(0, 2), ['high', 'lib/open.rb:3']);
});

test('no file read, a crash, a wrong setting or a missing bundle is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = {
    'no-file': ['rubocop', /inspected no file/], 'cop-crash': ['rubocop', /a cop of RuboCop crashed/], 'wrong-config': ['rubocop', /unrecognized cop or department Style\/Nope/],
    options: ['rubocop', /not started: \.rubocop gives RuboCop the option --autocorrect-all/], 'no-lock': ['rubocop', /there is no Gemfile\.lock/],
    'skipped-all': ['brakeman', /read no controller, model or template/], 'output-files': ['brakeman', /not started: config\/brakeman\.yml sets output_files/],
    'unread-part': ['brakeman', /could not read a part: app\/models\/cart\.rb:3/], 'no-source': ['brakeman', /not in this folder/],
  };
  for (const [name, [item, reason]] of Object.entries(why)) {
    const r = replay('ruby', name);
    assert.deepEqual([r.code, r.item(item).status, r.unchanged], [2, 'could-not-measure', true], name);
    assert.match(r.item(item).why, reason, name);
  }
});

/** The recording with another answer to one run of `clean`. */
function told(command, change) {
  const doc = structuredClone(RECORDED);
  const run = doc.cases.clean.runs.find((r) => (command === 'ruby' ? r.tool === 'ruby' : r.args.includes(command)));
  Object.assign(run, change(run));
  return doc;
}

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const cases = [
    ['ruby', () => ({ stdout: '' }), 'syntax', /answered for 0 files/],
    ['ruby', (r) => ({ code: 1, stdout: r.stdout.split('\n').slice(1).join('\n') }), 'syntax', /ruby answered for/],
    ['rubocop', (r) => ({ stdout: r.stdout.replace('"offense_count":0', '"offense_count":2') }), 'rubocop', /counted 2 and 0 could be read/],
    ['rubocop', (r) => ({ stdout: r.stdout.replace(/"inspected_file_count":\d+/, '"inspected_file_count":1') }), 'rubocop', /inspected 1 files of/],
    ['rubocop', () => ({ code: 1 }), 'rubocop', /named none/],
    ['rubocop', () => ({ stdout: '', code: 0 }), 'rubocop', /could not do its work/],
    ['brakeman', (r) => ({ stdout: r.stdout.replace('"security_warnings": 0', '"security_warnings": 1') }), 'brakeman', /counted 1 and 0 could be read/],
    ['brakeman', () => ({ code: 7 }), 'brakeman', /could not do its work/],
  ];
  for (const [command, change, item, why] of cases) {
    const r = replay('ruby', 'clean', told(command, change));
    assert.equal(r.code, 2, String(why));
    assert.match(r.item(item).why, why);
  }
});

test('another Ruby than the project asks for is not a judge of it', { skip: NO_STAND_IN }, () => {
  for (const [file, text, why] of [['.ruby-version', '4.0.1\n', /asks for Ruby 4\.0 and Ruby 3\.4\.13 is on PATH/], ['.tool-versions', 'nodejs 24.1\nruby 3.3.1\n', /asks for Ruby 3\.3/], ['.ruby-version', 'ruby-3.4.9\n', null]]) {
    const doc = structuredClone(RECORDED);
    doc.cases.clean.files[file] = text;
    const { status, why: said } = replay('ruby', 'clean', doc).item('syntax');
    if (why) assert.match(said, why); else assert.equal(status, 'clean', file);
  }
});

test('the settings RuboCop must not start with', () => {
  const at = (files, env) => answerOf('ruby/check.mjs', ['rubocop'], files, '.', env);
  const yml = (text) => String(at({ '.rubocop.yml': text }));
  for (const text of ['inherit_from: https://example.test/a.yml\n', 'inherit_from:\n  - .rubocop_todo.yml\n  - "http://example.test/a.yml"\n']) assert.match(yml(text), /from an address, which uses the network/, text);
  assert.match(yml('inherit_from: .rubocop_todo.yml\n'), /\.rubocop_todo\.yml, which is not there/);
  assert.match(yml('<% x = 1 %>\ninherit_from: a.yml\n'), /holds ERB/);
  for (const text of ['inherit_from: *a\n', 'inherit_from: "\\x68ttps://example.test/a.yml"\n', 'inherit_from: conf/*.yml\n', '{ inherit_from: a.yml }\n', '<<: *a\n', 'a: 1\rinherit_from: a.yml\n']) assert.match(yml(text), /cannot be read here|a form this check does not read/, text);
  assert.match(String(at({ '.rubocop.yml': 'inherit_from: conf/a.yml\n', 'conf/a.yml': 'inherit_from: https://example.test/b.yml\n' })), /conf\/a\.yml takes its settings from an address/);
  assert.match(String(at({ 'app/.rubocop.yml': 'inherit_from: https://example.test/b.yml\n' })), /app\/\.rubocop\.yml takes/);
  for (const text of ['-a\n', '--only Lint\n', '--parallel\n-A\n', '--out report.txt\n']) assert.match(String(at({ '.rubocop': text })), /which could change files or what is reported/, text);
  assert.match(String(at({}, { RUBOCOP_OPTS: '-A' })), /RUBOCOP_OPTS gives RuboCop the option -A/);
  const fine = { '.rubocop': '--parallel\n--display-cop-names\n', '.rubocop.yml': 'plugins:\n  - rubocop-rails\ninherit_from:\n  - conf/a.yml\nLayout/LineLength:\n  Max: 120\n', 'conf/a.yml': 'Style/StringLiterals:\n  Enabled: false\n' };
  assert.match(String(at(fine)), /^there is no Gemfile/, 'nothing is refused');
});

test('the bundle is looked at before Bundler is started', () => {
  const lock = 'GEM\n  specs:\n    rubocop (1.93.0)\n';
  const at = (files) => String(answerOf('ruby/check.mjs', ['rubocop'], { Gemfile: '', ...files }, '.', { PATH: '' }));
  assert.match(at({}), /there is no Gemfile\.lock/);
  assert.match(at({ 'Gemfile.lock': 'GEM\n  specs:\n    rubocop-ast (1.0)\n      rubocop (>= 1)\n' }), /rubocop is not in Gemfile\.lock/);
  for (const text of ['---\nBUNDLE_AUTO_INSTALL: "true"\n', 'BUNDLE_FROZEN: "false"\n']) assert.match(at({ 'Gemfile.lock': lock, '.bundle/config': text }), /with which Bundler could install a gem or write Gemfile\.lock/, text);
  assert.match(at({ 'Gemfile.lock': lock, '.bundle/config': 'BUNDLE_PATH: "vendor/bundle"\nBUNDLE_AUTO_INSTALL: "false"\nBUNDLE_FROZEN: "true"\n' }), /bundle is not on PATH/);
});

test('without Ruby the answer is could-not-measure, not clean', () => {
  const r = withoutTools('ruby', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('syntax').why, /ruby is not on PATH/);
  for (const id of ['rubocop', 'brakeman']) assert.match(r.item(id).why, /bundle is not on PATH/);
});
