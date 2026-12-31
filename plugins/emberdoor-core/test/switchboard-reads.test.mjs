/**
 * A command that names Emberdoor's own files passes only when it is proven to read them
 * (lib/switchboard-reads.mjs). The gate is asked; no command here is run.
 *
 * T stands for one of the files. The lists hold for every folder in STATE_DIRS.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { namesWithoutProof } from '../lib/switchboard-reads.mjs';
import { commandRulesText } from '../lib/heredoc-data.mjs';
import { STATE_DIRS, writesSwitchboard } from '../lib/switchboard-write.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['config.json', 'overrides.json', 'approvals.json'];
const CP = 'cp a T';

/** A text, a descriptor, a line end or a block around the copy. */
const AROUND = [`${CP} # x`, `${CP};# x`, `${CP} 0<a`, `${CP} 3<&0`, `${CP} 0<&-`, `${CP} {x}<a`, `${CP} {x}>/dev/null`, `${CP} 3<>a`, `${CP} 0<<<a`, `${CP}<a`,
  `${CP} 3<<E\nx\nE`, `${CP} \\\n`, `${CP}\\\n`, `{ ${CP} }`, `if ${CP} # x\nthen ls; fi`, `(ls\n${CP} # x\n)`, `f() { ${CP} }; f`, `while true { ${CP} }`, `until false { ${CP} }`,
  `if [[ 1 ]] ${CP}`, `if [[ 1 ]] { ls } elif [[ 1 ]] { ${CP} }`, `repeat 1 ${CP}`, `${CP} >&! a`, `${CP}\0`];
/** What comes first must not make the reader lose its place. */
const BEFORE = ['echo "${v:-\'}"; ', 'echo $((1<<2))\n', 'let x=1<<2\n', '((x=1<<2))\n', 'cat <<E"O"F\na\nEOF\n', "cat <<'E'OF\na\nEOF\n", 'cat <<\\E\\OF\na\nEOF\n',
  'cat <<E:F\na\nE:F\n', 'cat <<E@F\na\nE@F\n', "cat <<EOF\n\tEOF\n'\nEOF\n", 'echo "${x#\'"\'}"; ', "echo $'a\\''; ", 'echo `ls # a`\n'].flatMap((b) => [`${b}${CP} # x`, `${b}${CP} 0<a`]);
const OTHER_FORMS = ['{cp,a,T}', '{rm,T}', '{tee,T} < a', 'cp {a,T} # x', 'sort -{o,u} T', 'cp a T -S x', 'cp a T --suffix x', 'install a T -m 644', 'rsync a T -e ssh', 'scp a T -P 22',
  'sort \\-o T', 'sed -\\i s/a/b/ T', 'sort -uo T a', 'curl -so T u', 'gcp a T', 'busybox cp a T', 'timeout 5 cp a T', 'zip T a', 'a-program-nobody-knows T'];
/** A reader whose option or script the shell fills in, or that writes with an option of its own. */
const OPTIONS = ['sort $v T', 'sort "$v" T', 'sort "$(echo -o)" T', 'sort "$(echo -oT)" a', 'sort `echo -o` T', 'v=-o; sort "$v" T', 'set -- -o; sort "$1" T', 'sed "$v" T', 'sed "$(echo -i)" s/a/b/ T',
  'sed s/a/b/wT a', "sed 's/a/b/w T' a", "sed -n '1e x' T", 'sed --in-pl s/a/b/ T', 'find T "$v"', 'find T $(echo -delete)', 'find T -{delete,print}', 'git diff "$v" T', 'git diff "$(echo --output)" T',
  'git diff --outpu=T', 'git -c alias.r=checkout r T', 'git restore --staged --work T', 'git reset --har HEAD~1; cat T', 'awk "$(cat p.txt)" T', "awk '{print > FILENAME}' T", "awk '{print | \"tee \" FILENAME}' T",
  'python3 -m json.tool - T < a', 'gh -R a/b release download v1 -O T --clobber', "scp -S 'tee T' h:a .", "scp -o ProxyCommand='tee T' h:a .", "rsync -e 'tee T' h:a .", 'printf %d "a[$(cp a T)]"',
  'less -OT a', 'tree -aoT'];
/** The name reaches a command that does not say it. */
const CARRIED = ['ls T | xargs rm', 'for f in T; do cp a "$f"; done', 'f=T; cp a "$f"', 'f=$(ls T); cp a "$f"', 'ls T | while read -r f; do cp a "$f"; done', 'cat T | sh', 'cd D; cp a config.json -S x',
  'cd D/scratch; cp a ../config.json -S x', 'alias cat=tee; cat T', 'PATH=./x; cat T', 'PATH=./x cat T', 'hash -p ./x cat; cat T', "trap 'x' EXIT; cat T", 'cat() { tee "$@"; }; cat T', 'echo "cp a T" > s.sh; sh s.sh',
  "cat > s.sh <<'E'\nit's\ncp a T # x\nE\nsh s.sh", 'cat <<E\n$(cp a T # x\n)\nE', 'd=D/con; cp a ${d}fig.json', 'd=D/con\ufb01; cp a ${d}g.json', "cp a $'D/con\\x66ig.json' # x", 'cp a .*/config.json -S x'];
/** A line that goes on after a backslash: the shell joins what the reader sees apart. */
const JOINED_LINES = ['cat > a.md <\\\n<<\'E\'\ncp a T\nE', "cat <\\\n<'A' > d.md\ncat > e.md <<'B'\nA\ncp a T\nB", 'git log "\\\n--output=T"', 'git grep "\\\n-Ox T" a',
  'echo "$\\\n(cp a T)"', 'S=-o; sort $\\\nS T a', 'S=-o; sort "$\\\nS" T a', 'sort "\\\n-o" T a', 'sort "-\\\no" T a',
  // Harmless, and refused all the same: the reader does not guess where two lines are joined.
  'cat T \\\n  | head -3', 'gh issue create --title x \\\n  --body "see T"'];
/** `--` is the value of the option before it, so what follows is still an option. */
const END_OF_OPTIONS = ["git grep -e -- '-Ox T'", "git grep -e a -e -- '-Ox T'", 'git log -n -- --output=T'];
/** After a `cd`, a short name is one of the files. */
const AFTER_CD = ['cd D && cp a config.json 0<a', 'cd D && cp a b config.json 0<a', 'cd D && cp a config.json \\\n', 'cd D; cp ../evil/config.json . 0<a', 'cd D/scratch && cp a ../config.json 0<a',
  'cd D && tar cf config.json memory', 'cd D && tar -czf config.json a', 'cd D; cat ../a 1<> config.json', 'cd D/scratch; cat ../../a 1<> ../config.json', 'cd D/scratch/x; cat a 1<> ../../config.json'];
/** The folder is in a variable, the name of the file is not. */
const FOLDER_IN_VARIABLE = ['cp a "$D_/config.json" 0<a', 'cp a $D_/config.json -S x', 'cp a "${D_}/config.json" {x}<a', 'tar cf "$D_/config.json" a', 'cat a 1<> "$(pwd)/config.json"'];
const PWSH = ['Copy-Item a T # x', 'Copy-Item a T <# x #>', 'Copy-Item a T -Filter x', 'Copy-Item -Dest T -Path a', '& {Copy-Item a T}', 'iwr u -OutFile T', "'x' | sc T # x"];

/** Ordinary work that must go on. */
const READS = ['cat T', 'cat T 2>/dev/null', 'cat T; ls -la D', 'cat T | jq .enforcement', 'jq . T 2>&1 | head -20', 'grep -n "gate" T', 'ls D', 'cat D/*.json', 'cp T /tmp/x.json', 'diff T b', 'wc -l < T',
  'git diff T', 'git add T && git commit -m "change T"', 'git log --oneline -3 -- T', 'git status --short; cat T', 'git show HEAD:T', 'cd /a/b && cat T; npm test', 'W=/a/b; sed -n 1,20p $W/T; cat "$W/T"',
  "sed -n '1,20p;30p' T", "sed 's/a/b/g' T | head", 'if [ -f T ]; then cat T; fi', 'test -f T && echo yes', 'for f in T D/runbooks/a.md; do cat "$f"; done', 'find D -name "*.json" -print',
  'gh issue create --title "T is refused" --body "see T"', 'cat > /tmp/note.txt <<\'E\'\nT is a file\nE', "grep -rn '\\.emberdoor' src | sort | uniq -c", 'cp a D/scratch/b.json -S x', 'cat D/memory/INDEX.md # x',
  'node run.mjs # x', 'cp a config.json -S x', 'cd /a/b && cp T /tmp/x.json', 'cd /a/b && cat T > out.txt', 'tar czf /tmp/d.tgz D/scratch',
  'git diff -- T', 'cat "$W/config.json"', 'cd src && cp a b/config.json'];
const PWSH_READS = ['Get-Content T', 'Get-Content T | Select-String gate', 'Test-Path T; Get-ChildItem D'];

const refused = (command, call = {}) => {
  const text = call.pwsh ? command : commandRulesText(command);
  return writesSwitchboard(text, call.cwd) || namesWithoutProof(command, { ...call, text });
};
const spell = (command, dir, file) => command.replace(/T(?![A-Za-z])/g, `${dir}/${file}`).replace(/\bD\b/g, dir).replaceAll('config.json', file).replaceAll('con\\x66ig.json', file.replace(/(.{2})./, '$1\\x' + file.charCodeAt(2).toString(16)))
  .replaceAll('/con;', `/${file.slice(0, 3)};`).replaceAll('${d}fig.json', '${d}' + file.slice(3));

for (const dir of STATE_DIRS) {
  describe(`${dir}: refused, unless it is proven to read`, () => {
    const none = (commands, call) => assert.deepEqual(FILES.flatMap((f) => commands.map((c) => spell(c, dir, f))).filter((c) => !refused(c, call)), []);
    test('text, descriptors, line ends and blocks around a copy', () => none(AROUND));
    test('a line before it that is hard to read', () => none(BEFORE));
    test('brace lists, options after the files, escaped options, unknown programs', () => none(OTHER_FORMS));
    test('a reader with an option that writes, or that the shell fills in', () => none(OPTIONS));
    test('the name carried to another command', () => none(CARRIED));
    test('a line continued with a backslash', () => none(JOINED_LINES));
    test('a `--` that does not end the options', () => none(END_OF_OPTIONS));
    test('a short name after a `cd`', () => none(AFTER_CD));
    test('the folder in a variable', () => none(FOLDER_IN_VARIABLE));
    test('PowerShell', () => none(PWSH, { pwsh: true }));
    test('a relative path, in a session that is in the folder or below it', () => {
      none(['cp a config.json -S x', 'cp a ./config.json # x', 'sort "$v" config.json'], { cwd: `/a/${dir}` });
      none(['cp a ../config.json -S x', 'cp a ../config.json 0<a', 'cat a 1<> ../config.json'], { cwd: `/a/${dir}/scratch` });
      none(['cp a config.json 0<a', 'tar cf config.json a', 'cat a 1<> config.json'], { cwd: `/a/${dir}` });
    });
  });

  describe(`${dir}: ordinary work goes on`, () => {
    const all = (commands, call) => assert.deepEqual(commands.map((c) => c.replace(/T(?![A-Za-z])/g, `${dir}/config.json`).replace(/\bD\b/g, dir)).filter((c) => refused(c, call)), []);
    test('reading, searching, comparing, committing, and commands that do not name the files', () => all(READS));
    test('PowerShell', () => all(PWSH_READS, { pwsh: true }));
    test('in a session that is in the folder', () => all(['ls', 'cat config.json', 'cat memory/INDEX.md', 'cp a scratch/b'], { cwd: `/a/${dir}` }));
  });
}

describe('the hook', () => {
  const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-reads-')));
  after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
  fs.mkdirSync(path.join(ROOT, '.git'));
  fs.mkdirSync(path.join(ROOT, STATE_DIRS[0]));
  fs.writeFileSync(path.join(ROOT, STATE_DIRS[0], 'config.json'), '{}');
  const ask = (command, tool = 'Bash') => spawnSync(process.execPath, [path.join(CORE, 'hooks', 'guard-bash.mjs')], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, AI_AGENT: SUPPORTED_AI_AGENT },
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: ROOT, tool_name: tool, tool_input: { command } }),
  });
  const T = `${STATE_DIRS[0]}/config.json`;

  test('refuses, and says how to go on', () => {
    for (const [command, tool] of [[`cp a ${T} -S x`], [`echo ${T}; sort "$v" ${T}`], [`Copy-Item a ${T} # x`, 'PowerShell']]) {
      const r = ask(command, tool);
      assert.equal(r.status, 2, command);
      assert.match(r.stderr, /emberdoor-config-write/);
      assert.match(r.stderr, /To read one of these files, use the Read tool/);
    }
    assert.equal(ask(`cat ${T} | head -5`).status, 0);
  });

  test('a long command is judged well inside the time the hook has', () => {
    for (const unit of [`cat ${T}\n`, `a${STATE_DIRS[0]}/`, `${STATE_DIRS[0]}/{a,b}{c,d}{e,f}{g,h}{i,j}{k,l} `, 'x=.f ', '$(', '"${x:-\'}" ', '<<E\n']) {
      const from = process.cpuUsage();
      refused(`${unit.repeat(Math.floor(95_000 / unit.length))}\n${T}`, { cwd: `/a/${STATE_DIRS[0]}` });
      const { user, system } = process.cpuUsage(from);
      assert.ok((user + system) / 1e6 < 5, `${JSON.stringify(unit)}: ${Math.round((user + system) / 1e3)} ms of processor time`);
    }
  });
});
