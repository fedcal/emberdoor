/** plainReading(): a command with only the words the shell hands to its programs (ROADMAP M95). */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainReading } from '../lib/shell-plain-reading.mjs';

const same = (...list) => { for (const c of list) assert.equal(plainReading(c), c); };

test('a comment ends at the line, and a mark inside a word or a quote is not one', () => {
  assert.equal(plainReading("ls a # it's\nls b #x"), 'ls a \nls b ');
  assert.equal(plainReading('ls a;# x'), 'ls a;');
  assert.equal(plainReading('echo "$(ls # a "\n)" b'), 'echo "$(ls \n)" b');
  assert.equal(plainReading('echo `ls # a` b'), 'echo `ls ` b');
  same('echo a#b', "echo '# a'", 'echo "# a"', 'echo \\# a', 'echo ${#v} ${v#a} ${v# a}', "echo $'a\\' # b'", 'ls a');
});

test('descriptors, inputs, joined lines and a closing brace', () => {
  assert.equal(plainReading('ls a 0<b'), 'ls a  <b');
  assert.equal(plainReading('ls a<b'), 'ls a <b');
  assert.equal(plainReading('ls a {fd}>b'), 'ls a  >b');
  assert.equal(plainReading('ls a 3<<<b'), 'ls a  <<<b');
  assert.equal(plainReading('ls \\\n  a'), 'ls   a');
  assert.equal(plainReading('{ ls }'), '{ ls ; }');
  same('ls {a,b}', 'ls 2>b', 'diff <(ls) a', "jq '.a<3' b", 'echo "a<b"');
});

test('a heredoc body is not read as shell', () => {
  assert.equal(plainReading("cat <<'EOF'\nit's # x\nEOF\nls # y"), "cat  <<'EOF'\nit's # x\nEOF\nls ");
  assert.equal(plainReading("cat <<-E\n\tit's\n\tE\nls a # x"), "cat  <<-E\n\tit's\n\tE\nls a ");
});

test('PowerShell: a backslash escapes nothing and a backtick opens nothing', () => {
  assert.equal(plainReading("ls 'a\\' # x", { pwsh: true }), "ls 'a\\' ");
});

test('reading twice changes nothing more, and a long text is read in one pass', () => {
  const unit = 'cp a b 0<c # it\'s "x"\n{ ls } `a` "$(b # c\n)" ';
  const once = plainReading(unit);
  assert.equal(plainReading(once).replace(/[ ;]+/g, ' '), once.replace(/[ ;]+/g, ' '));
  const from = process.cpuUsage();
  plainReading(unit.repeat(20_000));
  const { user, system } = process.cpuUsage(from);
  assert.ok((user + system) / 1e6 < 3, `${(user + system) / 1e3} ms of processor time`);
});
