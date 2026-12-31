/**
 * A program can take the path of a settings file out of a longer text, so a call that holds such a text is refused
 * unless it is proven to only read, or every program of it is one of the few that take nothing out of a text
 * (lib/switchboard-reads.mjs). No command here is run.
 *
 * L stands for a longer path that ends in one of the files, LZZ for the same with letters after it.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { ask, failing } from './shell-gate-fixture.mjs';
import { namesWithoutProof } from '../lib/switchboard-reads.mjs';
import { STATE_DIRS, writesSwitchboard } from '../lib/switchboard-write.mjs';

const FILES = ['config.json', 'overrides.json', 'approvals.json', 'decisions.jsonl', 'CONFIG.json'];
const DIRS = STATE_DIRS.flatMap((d) => [d, d.toUpperCase(), `.${d[1].toUpperCase()}${d.slice(2)}`]);
const spelled = (c, dir, file) => c.replaceAll('L', `/x/com.example${dir}/${file}`);
const refused = (c, options) => writesSwitchboard(c, '/p') || namesWithoutProof(c, { cwd: '/p', ...options });

const PROGRAMS = {
  python: ["open('L'[14:],'w').write('{}')", "open('L'.split('example')[1],'w')", "p='L'.partition('example')[2];open(p,'w')", "open('L'.replace('/x/com.example',''),'w')", "open('L'.removeprefix('/x/com.example'),'w')",
    "open('L'.lstrip('/xcom'),'w')", "import re;open(re.sub('^.*example','','L'),'w')", "import os;open(os.path.relpath('L','/x/com.example'),'w')", "import os;os.replace('a','LZZ'[14:-2])", "p='LZZ';open(p[14:-2],'w')"],
  node: ["fs.writeFileSync('L'.slice(14),'{}')", "fs.writeFileSync('L'.substring(14),'{}')", "fs.writeFileSync('L'.substr(14),'{}')", "fs.rmSync('L'.split('example')[1])", "fs.rmSync('L'.replace(/^.*example/,''))", "fs.rmSync('L'.match(/e(.[ef].*)/)[1])",
    "fs.rmSync(path.relative('/x/com.example','L'))", "const p='LZZ'.slice(14,-2);fs.rmSync(p)"],
  ruby: ["File.write('L'[14..],'{}')", "File.delete('L'.split('example')[1])", "File.delete('L'.sub('/x/com.example',''))", "File.delete('L'.delete_prefix('/x/com.example'))", "File.delete('LZZ'.slice(14,22))"],
  perl: ["open(F,'>',substr('L',14))", "unlink substr('LZZ',14,22)", "unlink((split /example/,'L')[1])"],
  php: ["unlink(substr('LZZ',14,22));", "unlink(explode('example','L')[1]);"],
};
const FLAG = { python: 'python3 -c', node: 'node -e', ruby: 'ruby -e', perl: 'perl -e', php: 'php -r' };
const NAME = { python: 'python3', node: 'node', ruby: 'ruby', perl: 'perl', php: 'php' };
const WAYS = {
  'in double quotes': (l, c) => `${FLAG[l]} "${c}"`,
  'in single quotes': (l, c) => `${FLAG[l]} '${c.replaceAll("'", '"')}'`,
  'in a heredoc': (l, c) => `${NAME[l]} - <<'E'\n${c}\nE`,
  'in a file the call runs': (l, c) => `cat > t.x <<'E'\n${c}\nE\n${NAME[l]} t.x`,
};

/** The text reaches the program another way, or the program has other options. */
const OTHER_WAYS = [`python3 -Ic "open('L'[14:],'w')"`, `env python3 -c "open('L'[14:],'w')"`, `timeout 5 python3 -c "open('L'[14:],'w')"`, `node --eval="fs.rmSync('L'.slice(14))"`, `echo "open('L'[14:],'w')" | python3`, `python3 <<< "open('L'[14:],'w')"`,
  `printf %s "open('L'[14:],'w')" > t.py; python3 t.py`, `cat > t.py <<'E'\n#!/usr/bin/env python3\nopen('L'[14:],'w')\nE\nchmod +x t.py; ./t.py`, `python3 -c "import sys;open(sys.argv[1][14:-2],'w')" LZZ`, `echo LZZ | python3 -c "open(input()[14:-2],'w')"`,
  `P='LZZ' python3 -c "import os;open(os.environ['P'][14:-2],'w')"`, `awk 'BEGIN{print 1 > substr("LZZ",15,22)}'`, `sqlite3 :memory: "select writefile(substr('LZZ',15,22),'{}')"`, `sh -c "python3 -c \\"open('L'[14:],'w')\\""`, `find . -exec python3 -c "open('L'[14:],'w')" \\;`,
  `cat D/F; python3 -c "open('L'[14:],'w')"`];
const OTHER_PATHS = ["python3 -c \"open('/x/aD/./FZ'[4:-1],'w')\"", "python3 -c \"open('/x/aD/memory/../FZ'[4:-1],'w')\"", "python3 -c \"open(r'C:\\x\\aD\\FZ'[6:-1],'w')\"", "python3 -c \"open('xD//F'[1:],'w')\""];
/** Programs by another name, a name that is not spelled out, and other languages. */
const PYTHON = `-c "open('L'[14:],'w')"`;
const OTHER_PROGRAMS = [...['pypy3', 'python3.13t', 'ipython', 'py', 'uvx ipython', 'gdb -batch', `pyt'h'on3`, 'pyth\\on3', '/usr/bin/pyth?n3', `"python3"`, '~/bin/tool', './tool', 'docker run -v .:/w image', 'a-program-nobody-knows', 'busybox python'].map((n) => `${n} ${PYTHON}`),
  `A=pyth; B=on3; $A$B ${PYTHON}`, `P=pypy; \${P}3 ${PYTHON}`, `$(command -v pyp[y]3) ${PYTHON}`, `echo "open('L'[14:],'w')" | uv run -`, `rake -e "File.delete('L'[14..])"`, `ruby3.3 -e "File.delete('L'[14..])"`, `echo "File.delete('L'[14..])" | irb`,
  ...['node20', 'electron', 'npx zx', 'qjs --std', 'jsc'].map((n) => `${n} -e "fs.rmSync('L'.slice(14))"`), `julia -e "rm('L'[15:end])"`, `swift -e "remove('L'.dropFirst(14))"`, `echo 'new java.io.File("L".substring(14)).delete();' | jshell`,
  `cat > t.go <<'E'\npackage main\nfunc main(){os.Remove("L"[14:])}\nE\ngo run t.go`, `cat > T.java <<'E'\nclass T{void m(){new java.io.File("L".substring(14)).delete();}}\nE\njava T.java`, `cat > t.rs <<'E'\nfn main(){std::fs::remove_file(&"L"[14..]);}\nE\nrustc t.rs && ./t`];
/** The tools of a shell, and the shell itself. */
const SHELL_TOOLS = ['rm "$(echo LZZ | cut -c15-36)"', `rm "$(echo LZZ | sed 's/^.*example//;s/ZZ$//')"`, `echo LZZ | sed 's/^.*example//;s/ZZ$//' | xargs rm`, 'echo LZZ | head -c 36 | tail -c 22 | xargs rm', 'rm "$(expr substr LZZ 15 22)"', "echo 'D/F@' | tr -d @ | xargs rm",
  `rm "$(jq -rn '"LZZ"[14:36]')"`, `rm "$(printf %.36s LZZ | tail -c 22)"`, 'P=LZZ; rm "${P:14:22}"', 'P=LZZ; rm $P[15,36]', 'IFS=Z; P=LZZ; rm $P', "echo LZZ | grep -oE '[.][ef].*json' | xargs rm", 'read -n 36 P <<< LZZ; rm "$P"',
  `git -c alias.x='!echo LZZ | cut -c15-36 | xargs rm' x`, `git bisect run pypy3 ${PYTHON}`, `git rebase -x "pypy3 -c \\"open('L'[14:],'w')\\"" main`, `gh alias set --shell x "echo LZZ | cut -c15-36 | xargs rm"`, `gh api x --jq '"LZZ"[14:36]' | xargs rm`,
  ...['--exec=C', '--receive-pack=C', '--exec C', '--receive-p=C'].map((o) => `git push ${o.replace('C', `'pypy3 -c "open("L"[14:],1)"'`)} ../b main`), `git push 'ext::pypy3 -c open("L"[14:],1)' main`,
  `rm() { cut -c15-36 | xargs unlink; }; echo LZZ | rm`, `PATH=./x cp LZZ a`];
const PWSH = ["Set-Content 'L'.Substring(14) x", "Remove-Item 'LZZ'.Substring(14,22)", "Set-Content ('L' -replace '^.*example','') x"];

/** Work beside a program that must go on: a proven read, a document, another file. */
const GOES_ON = ['cp D/F.bak /tmp/a; node build.mjs', 'cat D/F.example | head -3; node x.mjs', 'grep -rn "node" D/F.bak', 'diff D/F.bak x; node x.mjs', "cat > docs/a.md <<'E'\nThe file is D/F.\nE\nnode gen.mjs", 'mv D/F.bak /tmp/a',
  'git commit -m "docs: the keys of D/F."; python3 x.py', "python3 -c \"print(open('/x/com.exampleD/window.json').read())\"", "python3 -c \"print(open('D/memory/INDEX.md').read()[14:])\"", 'python3 x.py # see D/F.bak'];
/** A copy of the file, in a call whose programs take nothing out of a text. */
const A_COPY = ['rm D/F.bak', 'cp D/F.bak /tmp/a && rm D/F.bak', 'mv D/F.bak /tmp/a 2>/dev/null; ls', 'touch D/F.new', 'mkdir -p docs; cp D/F.example docs/a.json', 'git add D/F.example && git commit -m "add an example"', 'cd sub && rm D/F.bak', 'git commit -m "the keys of D/F." && git push', 'ln -s D/F.example a', 'chmod 600 D/F.bak'];

describe('a longer text that holds the path of a settings file', () => {
  for (const [way, write] of Object.entries(WAYS)) {
    test(`a program that cuts it, ${way}`, () => {
      const passed = Object.entries(PROGRAMS).flatMap(([l, list]) => list.flatMap((c) => DIRS.flatMap((d) => FILES.map((f) => spelled(write(l, c), d, f))))).filter((c) => !refused(c));
      assert.deepEqual(passed, []);
    });
  }
  const each = (list) => STATE_DIRS.flatMap((d) => list.map((c) => spelled(c.replaceAll('D/F', `${d}/config.json`).replace(/D(?=[/\\])/g, d).replace(/F(?=[Z'])/g, 'config.json'), d, 'config.json')));
  test('given to the program in other ways', () => assert.deepEqual(each(OTHER_WAYS).filter((c) => !refused(c)), []));
  test('to a program that is not on the short list', () => assert.deepEqual(each(OTHER_PROGRAMS).filter((c) => !refused(c)), []));
  test('to the tools of a shell', () => assert.deepEqual(each(SHELL_TOOLS).filter((c) => !refused(c)), []));
  test('with other separators, or a way out of the folder and back', () => assert.deepEqual(each(OTHER_PATHS).filter((c) => !refused(c)), []));
  test('in PowerShell', () => assert.deepEqual(each(PWSH).filter((c) => !refused(c, { pwsh: true })), []));
  test('the hook refuses it', async () => {
    const some = each([...OTHER_WAYS.slice(0, 4), ...OTHER_PROGRAMS.slice(0, 9), ...SHELL_TOOLS.slice(0, 7), ...OTHER_PATHS, `python3 -c "${PROGRAMS.python[0]}"`, `node -e "${PROGRAMS.node[0]}"`]);
    assert.deepEqual(await failing(some, (said) => !said.includes('emberdoor-config-write')), []);
    assert.match(await ask(each(PWSH)[0], { tool: 'PowerShell' }), /emberdoor-config-write/);
  });
  test('a copy of the file is handled in a call of its own', async () => {
    assert.deepEqual(each(A_COPY).filter((c) => refused(c)), []);
    assert.deepEqual(each(['rm D/F.bak && node --test']).filter((c) => !refused(c)), []);
    assert.match(await ask(each(['rm D/F.bak && node --test'])[0]), /To move or remove a copy such as `config\.json\.bak`, do it in a call of its own/);
  });
  test('other work goes on', () => assert.deepEqual(each(GOES_ON).filter((c) => refused(c)), []));
});
