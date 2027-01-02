/**
 * What the shell runs in the body of a heredoc, and where a body ends. With no quote in the end word the shell
 * fills in the body: a command in it runs, whatever program reads the body. Text only: nothing here is run.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { innerCommands, partsOf } from '../lib/lifted-heredocs.mjs';
import { nestedCommands } from '../lib/nested-commands.mjs';
import { gatePolicy } from '../lib/emberdoor.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';

const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bodies-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
for (const dir of ['.git', '.emberdoor', 'src']) fs.mkdirSync(path.join(ROOT, dir));
fs.writeFileSync(path.join(ROOT, '.emberdoor', 'config.json'), '{}');

const judge = (command, dialect = 'bash') => judgeShellWrites(command, { policy: gatePolicy(ROOT), stateRoot: ROOT, cwd: ROOT, dialect });
const asked = (command) => { const v = judge(command); return Boolean(v.protected || v.held || v.unchecked); };
const RUN = 'rm package-lock.json';
const KEY = `key=AKIA${'IOSFODNN7ABCDEFG'}`;

const all = (forms, want) => assert.deepEqual(forms.filter((c) => asked(c) !== want), []);

describe('a body that the shell fills in', () => {
  test('is read for the commands in it, whatever reads the body', () => {
    all([`$(${RUN})`, `\`${RUN}\``, `it's $(${RUN})`, `" $(${RUN})`, `$(ls) " ' ( $(${RUN})`, `$(( $(${RUN}) + 1 ))`, `\${X:-$(${RUN})}`, `$(echo "$(${RUN})")`, `$(sh -c '${RUN}')`, `\\\\$(${RUN})`, `$((1 << 2)) $(${RUN})`, `it's $(echo $'a\\'b'"$(${RUN})")`,
      '$(echo a > package-lock.json)', `\\$(ls) $(${RUN})`]
      .flatMap((body) => ['cat', 'cat > a.md', 'psql', 'python3 -', 'git commit -F -', 'bash'].map((reader) => `${reader} <<E\n${body}\nE`)), true);
  });
  test('wherever the heredoc stands', () => {
    all([`cat <<-E\n\t$(${RUN})\n\tE`, `cat <<A <<B\na\nA\n$(${RUN})\nB`, `cat <<'A' <<B\n$(ls)\nA\n$(${RUN})\nB`, `cat <<A <<'B'\n$(${RUN})\nA\nb\nB`, `bash -c 'cat <<E\n$(${RUN})\nE'`, `x=$(cat <<E\n$(${RUN})\nE\n)`, `echo "$(cat <<E\n$(${RUN})\nE\n)"`,
      `cat <<E\n$(${RUN})`, `{ cat; } <<E\n$(${RUN})\nE`, `cat <<E # it's\n$(${RUN})\nE`, `cd src && cat <<E\n$(rm ${ROOT}/package-lock.json)\nE`, `F=package-lock.json; cat <<E\n$(rm $F)\nE`], true);
  });
  test('also for the heredocs of a command in it', () => {
    all([`cat <<E\n$(cat <<F\n$(${RUN})\nF\n)\nE`, `cat <<E\n$(bash <<F\n${RUN}\nF\n)\nE`, `cat <<E\n$(bash <<'F'\n${RUN}\nF\n)\nE`, `cat <<E\n\`cat <<F\n$(${RUN})\nF\n\`\nE`, `echo "$(bash <<F\n${RUN}\nF\n)"`], true);
    for (const c of [`cat <<E\n$(echo ${KEY} > c.txt)\nE`, `cat <<E\n$(cat > c.txt <<'F'\n${KEY}\nF\n)\nE`, `echo "$(cat > c.txt <<'F'\n${KEY}\nF\n)"`]) assert.ok(judge(c).secret, c);
  });
  test('and reaches a shell without the backslashes that kept a sign from it', () => {
    all([`bash <<E\necho "\\$(${RUN})"\nE`, `sh <<E\necho "\\\`${RUN}\\\`"\nE`], true);
    all([`cat <<E\necho "\\$(${RUN})"\nE`], false);
  });
});

test('a body asks nothing for what it only says', () => {
  const PROSE = `Never run ${RUN}; it's "(${RUN})" > package-lock.json\n- \\$(${RUN}), \\\`${RUN}\\\`, $5 > package-lock.json\n- $(git rev-parse HEAD) and \`date\`, $((1 + 2)), \${USER}`;
  const USES = ['cat > notes.md', 'git commit -F -', 'gh pr create --body-file -', 'tee a.md'];
  all(USES.map((c) => `${c} <<E\n${PROSE}\nE`), false);
  all([`git commit -m "$(cat <<E\n${PROSE}\nE\n)"`, `gh issue create --body "$(cat <<'E'\n${PROSE}\n$(${RUN})\nE\n)"`, `cat <<E\n$(cat package-lock.json | head -3) $(git diff --stat -- package-lock.json > /dev/null)\nE`], false);
  // A quote anywhere in the end word: the body stays as it is typed.
  all(["'E'", '"E"', '\\E', 'E""', '"E"\'\''].flatMap((end) => [`cat <<${end}\n$(${RUN}) \`${RUN}\`\nE`, `cat > a.md <<-${end}\n\t$(${RUN})\n\tE`, `cat <<Z\nit's $(cat <<${end}\n$(${RUN})\nE\n)\nZ`, `cat <<Z\n\`cat <<${end}\n$(${RUN})\nE\n\`\nZ`]), false);
});

test('what stands below a heredoc, or below a sign that opens none, is read', () => {
  all([`cat <<"E"F\na\nEF\n${RUN}`, `cat <<E"F"\na\nEF\n${RUN}`, `cat <<E\\F\na\nEF\n${RUN}`, `cat <<E\n$(ls)\nE\n${RUN}`, `echo $((1 << 2))\n${RUN}`, `echo "$((1 << 2))"\n${RUN}`, `(( x = 1 << 2 ))\n${RUN}`, `echo $(( (1 + 2) << 2 ))\n${RUN}`, `echo $(( 1 <<\n2 ))\n${RUN}`, `echo $(( $(echo 1) << 2 ))\n${RUN}`, `((cat <<E\n$(${RUN})\nE\n) )`, `echo $((1 << 2)); cat <<E\n$(${RUN})\nE`, `bash -c 'echo $((1 << 2))\n${RUN}'`], true);
  all([`echo $(( 1 << 2\n+ 1 ))\n${RUN}`], true);
  assert.ok(judge(`x = 1 << 2\n${RUN}`, 'powershell').protected);
  // Also where a line looks like the end word of a shift.
  all(['$((1 << 2))', '"$((1 << 2))"', '; (( x = 1 << 2 ))'].map((shift) => `echo ${shift}\n${RUN}\n2`), true);
  all(['echo $((1 << 2))\ncat package-lock.json', `cat > a.md <<"E"F\n${RUN}\nEF\nls`, 'cat > a.md <<E\na text with no end'], false);
});

test('the reader of inner commands knows a body: a quote in it opens nothing', () => {
  const texts = (body) => nestedCommands(body, { body: true }).map((n) => n.text);
  assert.deepEqual(texts('\' " $(a "b $(c)") `d` \\$(e) (f)'), ['c', 'a "b ${X}"', 'd', '\' " ${X} ${X} \\$(e) (f)']);
});

test('the reader of inner commands follows $quotes in a command of a body too', () => {
  assert.ok(nestedCommands("it's $(a $'b\\'c'\"$(d)\")", { body: true }).some((n) => n.text === 'd'));
});

test('a long body costs no more than its length asks for', () => {
  const nest = (n) => Array.from({ length: n }, (_, i) => `$(cat <<E${i}\n`).join('') + Array.from({ length: n }, (_, i) => `\nE${n - 1 - i}\n)`).join('');
  const shapes = { commands: '$(ls a) '.repeat(4_000), ticks: '`ls` '.repeat(6_000), quotes: '" '.repeat(20_000), opened: '$('.repeat(10_000), prose: "it's a line of (text) > b\n".repeat(1_500), nested: nest(20), shifts: '$((1 << 2)) '.repeat(3_000), lines: `a\nE\n${'echo $((1 << 2))\n'.repeat(2_000)}` };
  for (const [name, body] of Object.entries(shapes)) {
    const from = process.cpuUsage();
    startBudget(() => { throw new Error('too large'); }, { maxMs: Infinity });
    try { judge(`cat > a.md <<E\n${body}\nE`); } catch (e) { assert.match(`${name}: ${e.message}`, /^(?:opened|nested): too large$/); } finally { stopBudget(); }
    const { user } = process.cpuUsage(from);
    assert.ok(user < 4e6, `${name}: ${Math.round(user / 1000)} ms`);
  }
});

test('the sign that marks where a body ended, typed in a command, stands for no body', () => {
  const sign = '\uE001';
  for (const command of [`cd src; echo "$(ls ${sign}9${sign})"`, `cat <<E\n$(ls ${sign}9${sign})\nE`, `cat <<A\nx\nA\necho "$(ls ${sign}0${sign})"`, `echo "$(cat <<E\ny\nE\nls ${sign}9${sign})"`]) {
    const parts = partsOf(command);
    const read = [...parts.segments.flatMap((_, i) => parts.hidden(i).commands), ...innerCommands(command)];
    assert.deepEqual(read.filter((text) => text.includes(sign) || text.includes('x\nA')), [], command);
  }
});

describe('a literal text for a shell', () => {
  /** `command` as the text of `bash -c`, that many times over. */
  const nested = (command, times) => (times ? nested(`bash -c '${command.replaceAll("'", "'\\''")}'`, times - 1) : command);

  test('asks nothing for a name that it does not tell', () => {
    all(["eval 'rm \"$D/package-lock.json\"'", "eval 'cd \"$D\" && rm package-lock.json'", "echo 'rm \"$(date)/package-lock.json\"' | sh", "echo 'echo a > \"$D/package-lock.json\"' | sh"], false);
  });

  test('that holds more shells than are read asks nothing, and the command beside it is judged as ever', () => {
    const deep = `echo ${JSON.stringify(nested('ls', 4))} | sh`;
    all([deep], false);
    all([`${deep}; ${RUN}`], true);
  });
});
