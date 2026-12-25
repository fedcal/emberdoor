/** plainReading(): a command with only the words the shell hands to its programs (ROADMAP M95). */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainReading, readShell } from '../lib/shell-plain-reading.mjs';
import { onlyPrints } from '../lib/read-only-commands.mjs';

const same = (...list) => { for (const c of list) assert.equal(plainReading(c), c); };

test('a comment ends at the line, and a mark inside a word or a quote is not one', () => {
  assert.equal(plainReading("ls a # it's\nls b #x"), 'ls a \nls b ');
  assert.equal(plainReading('ls a;# x'), 'ls a;');
  assert.equal(plainReading('echo "$(ls # a "\n)" b'), 'echo "$(ls \n)" b');
  assert.equal(plainReading('echo `ls # a` b'), 'echo `ls ` b');
  same('echo a#b', "echo '# a'", 'echo "# a"', 'echo \\# a', 'echo ${#v} ${v#a} ${v# a}', "echo $'a\\' # b'", 'ls a');
});

test('what the shell takes away from a command is not one of its words', () => {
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

test('the end word of a heredoc is read as the shell reads a word', () => {
  assert.equal(plainReading("cat <<E\"O\"F\nit's\nEOF\nls # y"), "cat  <<'EOF'\nit's\nEOF\nls ");
  assert.equal(plainReading("cat <<\\E\\OF\nit's\nEOF\nls # y"), "cat  <<'EOF'\nit's\nEOF\nls ");
  assert.equal(plainReading("cat <<E:F\nit's\nE:F\nls # y"), "cat  <<END_1\nit's\nEND_1\nls ");
  assert.equal(plainReading("cat <<E:F\nEND_1\nE:F\nls # y"), 'cat  <<END_2\nEND_1\nEND_2\nls ', 'a name the text does not hold');
  assert.equal(plainReading("cat <<EOF\n\tEOF\n'\nEOF\nls # y"), "cat  <<EOF\n\tEOF\n'\nEOF\nls ", 'only <<- takes the tabs away');
});

test('arithmetic holds no heredoc and no comment, and two subshells are not arithmetic', () => {
  assert.equal(plainReading('echo $((1<<2))\nls # y'), 'echo $((1<<2))\nls ');
  assert.equal(plainReading('((x=1<<2))\nls # y'), '((x=1<<2))\nls ');
  assert.equal(plainReading('((ls a); ls b # y\n)'), '((ls a); ls b \n)');
  same('echo $((16#ff))', 'echo $(( (1+2)<<3 ))');
});

test('inside "${…}" a single quote is a character, and what never ends is said', () => {
  assert.equal(plainReading("echo \"${v:-'}\"; ls # y"), "echo \"${v:-'}\"; ls ");
  for (const c of ["ls # y\necho 'a", 'cat <<EOF\na', 'cat <<EOF', "cat <<$'E'\na\nE", 'echo $((1 # y', 'echo ${v']) assert.equal(readShell(c).lost, true, c);
  for (const c of ['ls # y', 'cat <<EOF\na\nEOF', 'echo $((1)) ${v}', "case x in a) ls;; esac # y"]) assert.equal(readShell(c).lost, false, c);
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

test('onlyPrints: a text it does not fully understand does more than print', () => {
  for (const c of ['cat a', 'cd "$(git rev-parse --show-toplevel)" && cat a | head -5', 'echo "$(jq . a 2>/dev/null)"; ls']) assert.equal(onlyPrints(c), true, c);
  for (const c of ['cat a # b', 'cat "$v"', 'v=1', 'cat a > b', 'cat a 2>b', 'cat `ls`', 'cat a\\ b', 'cat() { ls; }', 'cat *(b)', 'echo $((1))', 'cat <(ls)', 'cat a\u00a0b', 'git diff', 'git rev-parse HEAD', 'git -c a.b=c rev-parse --show-toplevel',
    'sed -n 1p a', 'echo "$(npm test)"', '$(echo ls) a', '"$(echo ls)" a', 'cat a > /dev/null"/../b"']) assert.equal(onlyPrints(c), false, c);
});
