/**
 * A text inside a command that a shell runs (M34): it is read as the command itself is, with its comments, its heredocs and its
 * joined lines. And what the gate does when it cannot finish. Nothing is ever started.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startBudget, stopBudget, stepsUsed } from '../lib/judge-budget.mjs';
import { wholeNames } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms, programProblems, readFile } from '../lib/test-authorization/programs.mjs';
import { authorizedProject, gate, ledger, runsIn } from './authorization-fixture.mjs';

const programs = loadPrograms();
const runs = (command, opts = {}) => runsIn(command, opts, programs, kernel);
const RUN = 'nmap 192.0.2.5';
const quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`;
/** Each way to give a text to a shell. */
const WAYS = {
  'bash -c': (t) => `bash -c ${quoted(t)}`, 'ssh, a text': (t) => `ssh lab ${quoted(t)}`, 'su -c': (t) => `su - kali -c ${quoted(t)}`, eval: (t) => `eval ${quoted(t)}`, 'docker run': (t) => `docker run --rm kali bash -c ${quoted(t)}`, 'wsl': (t) => `wsl -d kali bash -c ${quoted(t)}`,
  'bash, a heredoc': (t) => `bash <<'END'\n${t}\nEND`, 'bash, an open heredoc': (t) => `bash <<END\n${t}\nEND`, 'ssh, a heredoc': (t) => `ssh lab <<'END'\n${t}\nEND`, 'docker run -i': (t) => `docker run -i kali bash <<'END'\n${t}\nEND`, 'a pipe': (t) => `cat <<'END' | bash\n${t}\nEND`, 'two shells': (t) => `bash -c ${quoted(`sh -c ${quoted(t)}`)}`,
};
const inEachWay = (texts) => Object.entries(WAYS).flatMap(([name, way]) => texts.map((t) => [`${name}: ${t}`, runs(way(t)).map((r) => [r.program, r.targets, r.problem])]));

test('a run is found behind a comment or a heredoc with an apostrophe in it, and its target is read', () => {
  for (const [name, found] of inEachWay([
    `# it's the weekly look\n${RUN}`, `# the "weekly look\n${RUN}`, `ls # isn't this done?\n${RUN}`, `${RUN} # it's ours`, `cat > notes.md <<'NOTE'\nit's the first look\nNOTE\n${RUN}`,
    `# a path ends with \\\n${RUN}`, `echo a\\\\\n${RUN}`, `ls \\\n# it's here\n${RUN}`, `# it's the weekly look\n${RUN} <<NOTE`, `(cd out && ${RUN})`, `f() { ${RUN}; }; f`,
  ])) assert.deepEqual(found, [['nmap', ['192.0.2.5'], null]], name);
  assert.equal(runs(`cat <<END\n$(ls # it's here\n${RUN})\nEND`).length, 1);
  assert.equal(runs(`pwsh -c ${quoted(`# it's the weekly look\n${RUN}`)}`).length, 1);
  // For cmd the sign opens no comment.
  assert.equal(runs(`cmd /c "echo # & ${RUN}"`).length, 1);
});

test('a comment and the text of a heredoc start nothing, wherever they stand', () => {
  for (const [name, found] of inEachWay([`ls # ${RUN}`, `# first; ${RUN}\nls`, `cat > notes.md <<'NOTE'\n${RUN}\nNOTE`, 'case x in nmap) echo scan;; esac', '(cd src && pytest -k nmap -x)'])) assert.deepEqual(found, [], name);
});

test('with a permission, a script with comments runs and leaves its line', () => {
  const root = authorizedProject();
  assert.equal(gate(root, `ssh lab <<'END'\n# it's the weekly look\n${RUN} # only this one\nEND`).denied, false);
  assert.deepEqual(ledger(root).map((r) => [r.program, r.target]), [['nmap', '192.0.2.5']]);
  assert.equal(gate(root, `ssh lab <<'END'\n# it's the weekly look\nnmap 198.51.100.7\nEND`).denied, true);
});

test('a word is the one the shell receives: an escaped letter or blank, and a list in braces', () => {
  for (const command of [String.raw`su\do ${RUN}`, String.raw`do\cker run kali ${RUN}`, String.raw`eval nmap\ 192.0.2.5`, String.raw`bash -c nmap\ 192.0.2.5`, String.raw`ssh lab nmap\ 192.0.2.5`, String.raw`watch nmap\ 192.0.2.5`, String.raw`echo nmap\ 192.0.2.5 | sh`, '{sudo,nmap,192.0.2.5}', '{nmap,192.0.2.5}']) {
    assert.ok(runs(command.replace('${RUN}', RUN)).length, command);
  }
  for (const command of [String.raw`p\ython3 sqlmap.py -u http://192.0.2.5/`, '{python3,sqlmap.py,-u,http://192.0.2.5/}']) assert.deepEqual(runs(command).map((r) => r.program), ['sqlmap'], command);
  for (const command of [String.raw`ls my\ nmap`, 'cp src/{nmap,hydra}.md docs/', 'echo {nmap,a}', '{ ls src/nmap; }', String.raw`grep a\ nmap notes.md`]) assert.deepEqual(runs(command), [], command);
});

test('a shell that only checks a script runs nothing, and only the forms that are known to do so count', () => {
  for (const command of ['bash -n nmap.sh', `bash -n -c '${RUN}'`, `bash -nc '${RUN}'`, `bash -n -x nmap.sh`, `sh -n <<'E'\n${RUN}\nE`, `zsh -fn -c '${RUN}'`, 'for f in nmap*.sh; do bash -n "$f"; done', `bash "$DIR/run.sh" 'nmap notes'`, 'bash $SCRIPT nmap']) assert.deepEqual(runs(command), [], command);
  for (const options of ['-in -c', '-n +n -c', '-x -c', '-norc -c', '-noprofile -c', '-n -norc -c', '-n -O extglob +n -c', '-n -o posix -i -c', '-n --posix -c', '-n -- -c', '-n $MORE -c', '-n "$MORE" -c', '-n {+n,-c}', '-n {{+n,-x},-c}', '-n -c +n', '-n -c {+n,-x}', '-n -c $MORE', '-n \\+n -c', "-n '+n' -c", "-n $'+n' -c", '-c +x', '-c \\+x', '-c -o pipefail', '-c -eo pipefail', '-o pipefail -c']) {
    assert.ok(runs(`bash ${options} '${RUN}'`).length, options);
  }
  for (const command of [`bash -c '${RUN}' -n`, `nu -n -c '${RUN}'`, `zsh -n -o exec -c '${RUN}'`, `zsh -no exec -c '${RUN}'`, `zsh -n --exec -c '${RUN}'`, `ksh '${RUN}'`, `ksh -x '${RUN}'`, `bash $FLAGS '${RUN}'`, `bash \${FLAGS} -x '${RUN}'`]) assert.ok(runs(command).length, command);
});

/** A sign that looks like the beginning of a comment, and is a part of a word. */
const NO_COMMENT = {
  'a pattern': 'y=${x%% #*}; RUN', 'a default': ': ${x:- #a}; RUN', 'a default in a default': ': ${x:-${y} #a}; RUN', 'quotes in a default': 'echo "${x:-"b #c"}"; RUN', 'a bracket in a default': 'echo ${x:-(a) #b}; RUN',
  'a joined line': 'echo a\\\n#b; RUN', 'two joined lines': 'echo a\\\n\\\n#b; RUN', 'an escaped blank': 'echo a\\ #b; RUN', 'another blank': 'echo a\u00a0#b; RUN', 'a return': 'echo a\r#b; RUN',
  'behind a command': 'echo $(ls)#b; RUN', 'behind a number': 'echo $((1))#b; RUN', 'behind a file': 'echo <(ls)#b; RUN', 'behind a list': 'a=(1 2)#b; RUN', 'a pattern in brackets': 'for f in *(#qN); do RUN; done', 'behind such a pattern': 'echo *(a)#b; RUN',
  'in backticks': 'echo `ls #a`; RUN', 'in two backticks': 'echo `ls \\`ls #a\\`; RUN`', 'quotes in backticks': 'echo "`echo "a #b"`"; RUN', 'backticks in a default': ': ${x:-`ls #a`}; RUN',
};
test('a sign inside a word begins no comment, in the command and in a text', () => {
  for (const [name, text] of Object.entries(NO_COMMENT)) {
    const command = text.replace('RUN', RUN);
    for (const way of [command, `bash -c ${quoted(command)}`, `ssh lab ${quoted(command)}`, `zsh <<'END'\n${command}\nEND`]) assert.ok(runs(way).length, `${name}: ${way}`);
  }
});

test('a comment is still one behind such a word, and its end is where the shell ends it', () => {
  const texts = ['echo ${x:-(a)} # NOTE', 'echo "${x:-"}"}" # NOTE', 'echo a\\\\ # NOTE', 'echo `ls #a` # NOTE', '(ls)# NOTE', 'ls; \\\n# NOTE', 'case $x in a)# NOTE\nls;; esac', 'ls `# NOTE` -l'].map((t) => t.replace('NOTE', `it's "${RUN}`));
  for (const text of texts) for (const way of [text, `bash -c ${quoted(text)}`, `ssh lab <<'END'\n${text}\nEND`]) assert.deepEqual(runs(way), [], way);
  // In a default between quotes the shells do not agree on an apostrophe: both readings are asked.
  for (const text of [`echo "\${x#' #'}" #'\n${RUN}`, `echo "\${x:-'}" # '}"; ${RUN}`, `echo \`echo "\${x:-'}" # '}"; ${RUN}\``]) for (const way of [text, `bash -c ${quoted(text)}`]) assert.ok(runs(way).length, way);
});

test('a shell with another grammar is read with it, and as the text stands', () => {
  for (const command of [`fish -c 'echo (${RUN})'`, `fish -c 'set x (${RUN})'`, `echo 'echo (${RUN})' | fish`, `fish <<'E'\necho (${RUN})\nE`, `fish -c 'and ${RUN}'`, `fish -c 'or ${RUN}'`, `fish -c 'not ${RUN}'`, `fish -c 'begin; ${RUN}; end'`, `fish -c "echo 'a\\\\' #b'; ${RUN}"`,
    `echo 'ls # a; ${RUN}' | zsh -i`, `bash +O interactive_comments -ic 'ls # a; ${RUN}'`, `echo 'echo # & ${RUN}' | cmd`]) assert.ok(runs(command).length, command);
  for (const command of [`fish -c 'ls src/nmap'`, `fish -c 'echo (date) nmap'`, `zsh -ic 'ls # ${RUN}'`, `zsh -lc 'ls # ${RUN}'`, `echo 'ls # ${RUN}' | zsh`]) assert.deepEqual(runs(command), [], command);
});

test('an empty word of a list in braces is none, and a list in a list is not guessed', () => {
  for (const command of ['{,nmap} 192.0.2.5', 'sudo {,nmap} 192.0.2.5', '{{sudo,nmap},192.0.2.5}', '{sudo,{nmap,192.0.2.5}}', 'sudo {-n,nmap} 192.0.2.5', `bash {-c,'${RUN}'}`, `bash {-x,-c} '${RUN}'`]) assert.ok(runs(command).length, command);
  for (const command of ['cp {,old-}nmap.md', 'mv nmap{,.old}.md docs/', 'git add {{a,nmap},b}.md', 'ls {src,docs}/nmap']) assert.deepEqual(runs(command), [], command);
});

test('an option is the one the shell receives, and a text may begin with a value', () => {
  for (const command of [`bash -\\c '${RUN}'`, `docker r\\un kali ${RUN}`, `find . -ex\\ec ${RUN} \\;`, `kubectl ex\\ec pod -- ${RUN}`, `watch 'A=1; ${RUN}'`, `watch -n 5 'A=1 ${RUN}'`, `heroku run 'A=1; ${RUN}'`]) assert.ok(runs(command).length, command);
  for (const command of [`env GREETING='see nmap; hydra' node a.js`, `env A='x nmap y' ls`, `watch 'A=1; ls | grep nmap'`, `git commit -\\m 'use nmap'`, String.raw`find . -name \*nmap\* -print`]) assert.deepEqual(runs(command), [], command);
});

test('many heredocs: past a number of them the rest is read as commands', () => {
  const many = 'cat <<E\nE\n'.repeat(7_700);
  for (const command of [`${many}${RUN}`, `${many}bash <<E\n${RUN}\nE`, `bash <<'END'\n${many}bash <<E\n${RUN}\nE\nEND`, `bash <<'END'\n${many}echo a\u00a0#b; ${RUN}\nEND`]) assert.ok(runs(command).length);
});

test('a program that only renews its own files needs no permission, unless it is given a system', () => {
  for (const command of ['nuclei -update-templates', 'nuclei -ut', 'nuclei --update']) assert.deepEqual(runs(command), [], command);
  for (const command of ['nuclei -ut -u http://192.0.2.5/', 'cat hosts.txt | nuclei -ut', 'nuclei -ut < hosts.txt', 'nuclei']) assert.ok(runs(command).length, command);
  const doc = readFile();
  doc.categories.exploitation.programs.find((p) => p.names.includes('nuclei')).itself = ['update'];
  assert.match(programProblems(doc)[0], /"update" is not an option/);
});

test('a name written with codes is seen where another part of the command cannot be read', () => {
  assert.ok(runs(String.raw`bash -c "$(cat next.sh)" _ $'\x6e\x6d\x61\x70'`).length);
  // An ordinary word counts only in the text that could not be read itself.
  assert.ok(runs(String.raw`bash -c "$NEXT $'\x6a\x6f\x68\x6e' hashes.txt"`).length);
  assert.deepEqual(runs(String.raw`bash -c "$NEXT a.txt"; echo $'\x6a\x6f\x68\x6e'`), []);
});

test('a text that is wrapped too many times to be read is refused for a name in it, also one written with codes', () => {
  const wrapped = (text) => Array.from({ length: 8 }).reduce((t) => `bash -c ${quoted(t)}`, text);
  assert.match(runs(wrapped(String.raw`$'\x6a\x6f\x68\x6e' hashes.txt`))[0]?.problem ?? '', /wrapped too many times/);
  assert.deepEqual(runs(wrapped(String.raw`$'\x6c\x73' hashes.txt`)), []);
});

test('an apostrophe in a text with codes ends nothing', () => {
  for (const text of [`echo $'a\\'b'"$(${RUN})"`, `echo $'a\\'b' "$(ls; ${RUN})"`, `echo $'\\'' \`${RUN}\``, `bash -c $'echo "it\\'s"; ${RUN}'`, `eval $'echo \\'a\\'; ${RUN}'`]) for (const way of [text, `bash -c ${quoted(text)}`]) assert.ok(runs(way).length, way);
  for (const command of [`echo $'it\\'s "$(${RUN})'`, `echo $'a\\'b' "${RUN}"`]) assert.deepEqual(runs(command), [], command);
});

test('a number ends at its own brackets', () => {
  for (const command of [`echo "$((())\n${RUN}\n)"`, `echo $(( (1 * (2 + 3)) + 1 )); ${RUN}`, `((1 << (2 - 1))); ${RUN}`]) assert.ok(runs(command).length, command);
  for (const command of ['echo $(( (1 * (2 + 3)) + 1 )) nmap', 'x=$((1 << 2)); ls src/nmap', 'echo $(( ((1)) )) nmap']) assert.deepEqual(runs(command), [], command);
});

test('a command with a quote or a bracket that has no end is refused for a name in it', () => {
  for (const text of [`echo "\`'\`"; ${RUN}`, `echo "\n${RUN}`]) assert.match(runs(text)[0]?.problem ?? '', /has no end/, text);
  // Not for a comment, for an ordinary word, or where the text is only handed on.
  for (const command of ['echo "a\nls" # nmap\necho "', 'echo "ask john', `bash -c "yq -i \\".tool=\\\\\\"nmap\\\\\\"\\" a.yml"`, `bash -c "osascript -e 'display notification \\"nmap done\\"'"`, `git commit -m 'a "quote, nmap'`, `echo 'a "quote, nmap' > notes.md`]) assert.deepEqual(runs(command), [], command);
});

test('a heredoc inside a text is found by the text it belongs to', () => {
  for (const command of [`bash -c 'bash <<E\n${RUN}\nE'`, `cat <<'A' && bash -c 'bash <<E\n${RUN}\nE'\nls\nA`, `bash <<'A'\ncat <<B\nls\nB\nbash <<'C'\n${RUN}\nC\nA`]) {
    assert.deepEqual(runs(command).map((r) => [r.program, r.targets, r.problem]), [['nmap', ['192.0.2.5'], null]], command);
  }
});

test('in PowerShell a backslash before a quote is a part of the path', () => {
  assert.equal(runs(`cd C:\\'my files'; ${RUN}`, { pwsh: true }).length, 1);
});

test('the length of a command is asked first, and the look for names has a budget', () => {
  const root = authorizedProject({ permissions: null, tests: null });
  const open = '('.repeat(3_000_000);
  startBudget(() => { throw new Error('past'); }, { maxMs: Infinity });
  try { assert.throws(() => wholeNames(`${open}\nls nmap`, programs), /past/); } finally { stopBudget(); }
  // Then the text as it stands is searched: a name in it is refused, and no name is no reason.
  const named = gate(root, `${open}\n${RUN}`);
  assert.match(named.reason, /it names nmap, of the programs of an active test, and is longer than the 64000 characters/);
  assert.equal(gate(root, `${'('.repeat(100_000)}\nls a`).denied, false);
  // Past the budget the words are not spelled out: a name in codes is not told, and still refused.
  assert.match(gate(root, String.raw`${open}${'\n'}$'\x6e\x6d\x61\x70' a`).reason, /it holds letters written as codes/);
  startBudget(() => {}, { maxMs: Infinity });
  try { assert.deepEqual(wholeNames(`${open}\nn"m"ap a`, programs, { asTyped: true }).names, ['nmap']); } finally { stopBudget(); }
  assert.ok(stepsUsed() < 12_000_000 * 2);
});

test('a `case` is known behind every word that a command can follow', () => {
  const CASE = 'case a in a) ls;; esac';
  for (const text of [`{ ${CASE}; }; ${RUN}`, `! ${CASE}; ${RUN}`, `time ${CASE}; ${RUN}`, `if ${CASE}; then ${RUN}; fi`, `if a; then ls; elif ${CASE}; then ${RUN}; fi`, `while ${CASE}; do ${RUN}; done`, `until ${CASE}; do ${RUN}; done`]) assert.ok(runs(`echo "$(${text})"`).length, text);
  for (const command of ['echo "$(showcase nmap) a"', "echo \"$(ls; printf 'just in case nmap')\""]) assert.deepEqual(runs(command), [], command);
});

test('signs that stand apart only in one reading are read by their place', () => {
  // A line that goes on with no word begun: the sign behind it begins a comment.
  assert.deepEqual(runs(`ls \\\n# before: ${RUN}; ${RUN}`), []);
  // A pattern of zsh: the sign in it begins none, and the `)` of a later `case` is not its end.
  assert.equal(runs(`ls @(#a|b); ${RUN}\ncase a in a) ls;; esac`).length, 1);
  // Backticks between quotes take the backslash from a quote inside them.
  for (const text of [`bash -c \\"${RUN}\\"`, `echo \\"a # b\\"; ${RUN}`, `echo \\"it's\\"; ${RUN}`]) assert.deepEqual(runs(`echo "\`${text}\`"`).map((r) => [r.targets, r.problem]), [[['192.0.2.5'], null]], text);
  assert.deepEqual(runs(`echo "\`echo \\"a; ${RUN}\\"\`"`), []);
  // Where the text cannot be followed to its end, a wait in any reading of it counts.
  assert.match(runs(`( # sleep 5; \n${RUN}`)[0].problem, /the command waits/);
  // A list that is not closed is one word, however often it is read.
  assert.ok(runs(`{echo,$(ls) a; ${RUN}`).length);
});
