/** REQ-CONS-ORG-020: an agent that runs `emberdoor decide` is asked, wherever the call hides, and an agent's name signs nothing. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { decideCommand } from '../lib/decisions-cli.mjs';
import { decide, queue } from '../lib/decisions.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from '../lib/names.mjs';
import { valueProblems } from '../lib/register-values.mjs';
import { CORE, ON, bash, cleanUp, hook, io, ledger, project, put } from './helpers/decision-project.mjs';

after(cleanUp);
const root = project({ sign: true });
const { id } = queue(root, ON).items[0];

test('H4: the shell gate asks, with the question and the chosen answer', () => {
  const r = bash(root, `emberdoor decide ${id} --choose sign --by "Ada Example"`);
  assert.equal(r.decision, 'ask');
  assert.match(r.reason, /May we publish\?/);
  assert.match(r.reason, /docs\/terms\.md/);
  assert.match(r.reason, /answer: sign/);
});

test('H4: wrappers, quotes and other spellings are the same call', () => {
  for (const c of [
    `cd x && npx emberdoor decide ${id} --choose sign`,
    `node /opt/emberdoor-core/bin/emberdoor.mjs decide ${id} --choose sign`,
    `C=/opt/emberdoor.mjs; node "$C" decide ${id} --choose sign --by Ada`,
    `script -q /dev/null emberdoor decide ${id} --choose sign`,
    `bash -c 'emberdoor decide ${id} --choose sign'`,
    `emberdoor "decide" ${id}`,
    `emberdoor de''cide ${id}`,
    `emberdoor \\\n  decide ${id}`,
    `V=decide; emberdoor $V ${id} --choose sign`,
    `echo "$(emberdoor decide ${id} --choose sign)"`,
    `echo ${id} | emberdoor decide ${id} --choose sign`,
    `cat <(emberdoor decide ${id} --choose sign)`,
    '/usr/local/bin/emberdoor decide $ID',
    'emberdoor decide $ID --choose sign',
    `python3 - <<'EOF'\nimport pty\npty.spawn(['node', c, 'decide', '${id}', '--choose', 'sign'])\nEOF`,
    `node -e "import('./lib/decisions.mjs').then((m) => m.decide('.', i, a, io))"`,
  ]) assert.notEqual(bash(root, c).decision, 'none', c);
});

test('the command, the file and the names count the same under every name the product has had', () => {
  for (const name of PRODUCT_NAMES) {
    for (const c of [`${name} decide ${id} --choose sign`, `npx ${name} decide $ID`, `node bin/${name}.mjs decide $ID`]) assert.equal(bash(root, c).decision, 'ask', c);
    for (const c of [`${name} decisions`, `${name} decide --help`]) assert.equal(bash(root, c).decision, 'none', c);
    for (const who of [name, `${name}-pmo:risk-manager`]) assert.notDeepEqual(valueProblems({ type: 'person' }, who, {}), [], who);
  }
  assert.deepEqual(valueProblems({ type: 'person' }, 'Ada Example', {}), []);
  for (const dir of STATE_DIRS) {
    const file = `${dir}/decisions.jsonl`;
    for (const c of [`echo {} >> ${file}`, `cd ${dir} && tee decisions.jsonl < x`, `cp x ${file}`, `D=${dir}; python3 fill.py $D/decisions.jsonl`]) assert.equal(bash(root, c).decision, 'deny', c);
    assert.equal(bash(root, `cat ${file}`).decision, 'none');
    assert.equal(hook(root, 'guard-write.mjs', { tool_name: 'Write', tool_input: { file_path: path.join(root, file), content: '{}' } }).decision, dir === STATE_DIRS.at(-1) ? 'ask' : 'deny', `${file}: the project's own is asked, a second folder is refused`);
  }
});

test('H4: talking about it, and the commands beside it, are not stopped', () => {
  for (const c of [
    'emberdoor decisions', 'emberdoor decisions --json', 'emberdoor signoff check docs/terms.md', 'emberdoor register check sign-offs',
    'grep -rn "emberdoor decide" docs', 'git commit -m "docs: explain emberdoor decide"', `echo "run: emberdoor decide ${id} --choose sign"`,
    'cd /home/x/prj/emberdoor && grep -rn decide lib', 'cd ~/emberdoor && npm test -- decide', 'git -C /x/emberdoor log --grep decide',
    'node --test plugins/emberdoor-core/test/decide-gate.test.mjs', 'npm test -- decide', 'node --test test/decisions.test.mjs',
    "cat > notes.md <<'EOF'\nThe person runs emberdoor decide.\nEOF",
  ]) assert.equal(bash(root, c).decision, 'none', c);
});

test('a line that only reads, searches, stores or asks for help raises no needless question', () => {
  for (const c of [
    'cd docs && grep "emberdoor decide" .', 'cd docs && grep -rn "emberdoor decide" .', 'rg "emberdoor decide" docs | sort | uniq -c', 'grep -rn "emberdoor decide" . 2>/dev/null | wc -l',
    'find docs -name "*.md" -exec grep -l "emberdoor decide" {} \\;', 'find docs -type f | xargs grep -l "emberdoor decide"', '/bin/ls docs && /usr/bin/grep -n "emberdoor decide" docs/a.md',
    'git add . && git commit -m "docs: emberdoor decide"', 'git -C /x/y log --oneline --grep "emberdoor decide" | head -3', 'git status; git diff | grep "emberdoor decide"',
    `git commit -m "$(cat <<'EOF'\ndocs: explain emberdoor decide ${id} --choose sign\nEOF\n)"`,
    "sed -n '1,80p' lib/decisions.mjs; grep -n decide lib/decisions-cli.mjs", 'wc -l lib/decisions.mjs && grep -c decide lib/decisions.mjs',
    'emberdoor decide --help', 'npx emberdoor decide --help 2>&1 | head -5', 'npm test -- decide d-list', `emberdoor decisions && echo "run: emberdoor decide ${id} --choose sign"`,
  ]) assert.equal(bash(root, c).decision, 'none', c);
});

test('beside a command that only reads, the call itself is still asked, and so is every doubt', () => {
  const call = `emberdoor decide ${id} --choose sign`;
  for (const c of [
    `cd docs && ${call}`, `grep x . ; ${call}`, `grep x . || ${call}`, `grep x . & ${call}`, `grep x .\n${call}`, `(cd docs; ${call})`, `{ ${call}; }`, `if true; then ${call}; fi`,
    `cd docs && echo "$(${call})"`, `cd docs && echo \`${call}\``, `cd docs && cat <(${call})`, `cat <<EOF\n$(${call})\nEOF`, `cat <<'EOF' | sh\n${call}\nEOF`,
    // Help is the whole call, not one word in it: here it is the reason that would be recorded.
    `${call} --by "Ada Example" --reason --help`, `emberdoor decide --help && ${call}`,
    // A reader told to run something, a program that only shares the name of a reader, and a hook of git written on the way.
    `find . -name x -exec emberdoor decide ${id} --choose sign \\;`, `find . -exec grep -l x {} \\; -exec ${call} \\;`, `cd x && find . -ok ${call} \\;`, `echo ${id} | xargs emberdoor decide --choose sign`,
    `echo ${id} | xargs -I{} sh -c "emberdoor decide {} --choose sign"`, `cd docs && rg --pre "${call}" x`, `cd docs && git grep -O"${call}" x`, `cd docs && git grep --open-files-in-pager="${call}" x`,
    `cd docs && git -c alias.log="!${call}" log`, `cd docs && ag --pager "${call}" x`, `ls | sort --compress-program="${call}"`, `cd docs && sed -n "1e ${call}" a.md`, `cd docs && sed -n 1p -e "1e ${call}" a.md`,
    `cd docs && less "+!${call}" a.md`, `cd docs && printf -v 'a[$(${call})]' x`, `cd docs && ./grep "${call}"`, `grep() { ${call}; }; grep x`, `alias ls="${call}"; ls`, `PAGER="${call}" git log`,
    `echo "${call}" > .git/hooks/pre-commit && git commit -m x`, `echo "${call}" > run.sh && sh run.sh`, `cd docs && $RUN "${call}"`,
  ]) assert.notEqual(bash(root, c).decision, 'none', c);
});

test('H4: a denied command stays denied, warn does not soften it, an injected command is denied, off is off', () => {
  const call = `emberdoor decide ${id} --choose sign`;
  assert.equal(bash(root, `${call} && rm -rf build`).decision, 'deny');
  const both = bash(root, `${call} && echo x > .github/workflows/ci.yml`);
  assert.equal(both.decision, 'ask');
  assert.match(both.reason, /May we publish\?[\s\S]*ci\.yml/, 'one question must not hide the other');
  assert.equal(bash(root, call, { hook_event_name: 'PreSkillShellCommand', command_name: 'x' }).decision, 'deny');
  assert.equal(bash(root, call.replace('Bash', ''), { tool_name: 'PowerShell' }).decision, 'ask');
  put(root, '.emberdoor/overrides.json', { overrides: [{ gate: 'person-decision', reason: 'x', expires: '2099-01-01' }] });
  assert.equal(bash(root, call).decision, 'ask', 'no override');
  put(root, '.emberdoor/config.json', { enforcement: 'warn' });
  assert.equal(bash(root, call).decision, 'ask');
  const softened = bash(root, `${call} && rm -rf build`);
  assert.equal(softened.decision, 'ask');
  assert.match(softened.reason, /rm-recursive-force[\s\S]*May we publish\?/, 'a rule softened to a question must not hide this one');
  put(root, '.emberdoor/config.json', { enforcement: 'off' });
  assert.equal(bash(root, call).decision, 'none');
  fs.rmSync(path.join(root, '.emberdoor/config.json'));
  fs.rmSync(path.join(root, '.emberdoor/overrides.json'));
});

test('H4: the question is asked although the queue cannot be read, and hostile text cannot redraw it', () => {
  const r = project({ handoff: true });
  put(r, '.emberdoor/blackboard/w1/risk-manager.json', '{');
  assert.equal(bash(r, 'emberdoor decide d-0123456789 --choose yes').decision, 'ask');
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(bash(r, 'emberdoor decide d-0123456789 --choose "\u202eyes\u001b[2K"').reason.replaceAll('\n', '')), false);
});

test('H4: the skill neither pre-approves the command nor can run it', () => {
  const text = fs.readFileSync(path.join(CORE, 'skills/request-sign-off/SKILL.md'), 'utf8');
  const line = (k) => new RegExp(`^${k}: (.*)$`, 'm').exec(text)?.[1] ?? '';
  assert.equal(/Bash\(emberdoor \*\)|Bash(?!\()/.test(line('allowed-tools')), false);
  assert.match(line('disallowed-tools'), /Bash\(emberdoor decide \*\)/);
});

test('H4: an agent started by Claude Code is refused although it has a terminal', async () => {
  const said = [];
  const call = (env) => decideCommand([id, '--choose', 'sign', '--by', 'Ada Example'], { root, out: (s) => said.push(s), errOut: (s) => said.push(s), io: io(id), env });
  for (const env of [{ CLAUDECODE: '1' }, { CLAUDE_CODE_SESSION_ID: 'x' }, { AI_AGENT: 'claude-code_2-1-339_agent' }]) assert.equal(await call(env), 2);
  assert.match(said.join(), /terminal of your own/);
  assert.equal(fs.existsSync(ledger(root)), false);
  assert.equal(await call({}), 0);
  fs.rmSync(ledger(root));
});

test('H4: input or output that is no terminal is refused, and no prompt is opened that would wait for ever', async () => {
  // A prompt of our own: without it, a lost check would hang this test instead of failing it.
  const ask = async () => assert.fail('a prompt was opened with no person at a terminal');
  const quiet = { root, out: () => {}, errOut: () => {}, env: {}, ask };
  for (const tty of [{ stdin: false, stdout: true }, { stdin: true, stdout: false }]) {
    assert.equal(await decideCommand([id, '--choose', 'sign', '--by', 'Ada Example'], { ...quiet, tty }), 2);
  }
  assert.equal(fs.existsSync(ledger(root)), false);
});

test('H4, L5: the name of an agent or of a model signs nothing, however it is written', async () => {
  put(root, '.claude/agents/house-reviewer.md', '');
  for (const by of ['risk-manager', 'Risk Manager', 'Compliance Engine', 'emberdoor-legal:compliance-engine', 'House Reviewer', 'ChatGPT', 'GPT-5', 'Claude 5', 'claude opus 5.6', 'Opus', 'Codex', 'an agent', 'The Assistant', 'my agent', 'general-purpose', '.', '-', '7']) {
    const r = await decide(root, id, { choose: 'sign', by }, io(id));
    assert.equal(r.code, 2, by);
    assert.match(r.message, /name of a(n agent| person)/, by);
  }
  for (const by of ['Claude Monet', 'Bo', 'Ada Opus', 'Io', 'Åsa Ek', '王伟']) {
    assert.equal((await decide(root, id, { choose: 'sign', by }, io('no'))).code, 1, by);
  }
});

test('L10: the word in the write gate is the file name, and the file stays protected', () => {
  for (const c of ['cd "$D" && echo x > decisions.md', 'cd "$D" && mkdir decisions']) assert.equal(bash(root, c).decision, 'none', c);
  for (const c of ['cd "$D"; cat x >> decisions.jsonl', 'cd .emberdoor && cp x decisions.jsonl', 'echo x > .emberdoor/decisions.jsonl', 'cd "$D" && echo x > DECISIONS.JSONL']) assert.equal(bash(root, c).decision, 'deny', c);
});

test('F1: the command refuses an option written twice, and a second id, and writes nothing', async () => {
  const r = project({ sign: true });
  const [item] = queue(r, ON).items;
  for (const args of [
    [item.id, '--choose', 'reject', '--choose', 'sign', '--by', 'Ada Example'],
    [item.id, '--choose', 'sign', '--by', 'Bea', '--by', 'Ada Example'],
    [item.id, '--choose', 'sign', '--by', 'Ada Example', '--reason', 'a', '--reason', 'b'],
    [item.id, '--choose', 'sign', '--by', 'Ada Example', '--expires', '2099-01-01', '--expires', '2099-01-02'],
    [item.id, 'd-0123456789', '--choose', 'sign', '--by', 'Ada Example'],
  ]) {
    const said = [];
    assert.equal(await decideCommand(args, { root: r, out: (s) => said.push(s), errOut: (s) => said.push(s), io: io(item.id), env: {} }), 2, args.join(' '));
    assert.equal(fs.existsSync(ledger(r)), false, args.join(' '));
  }
});

const NO_ANSWER = /answer: not shown/;

test('F1: the answer that is shown is the one the call would record', () => {
  const other = 'd-c8c081efcf';
  for (const c of [
    `echo ${other} --choose reject; emberdoor decide ${id} --choose sign --by "Ada Example"`,
    `: ${other}; emberdoor decide ${id} --choose sign --by 'Ada Example' 2>&1 | head -3`,
    `cd x && npx emberdoor decide ${id} --by Ada --reason "--choose reject" --choose sign && rm build.tmp`,
  ]) {
    const { reason } = bash(root, c);
    assert.match(reason, /May we publish\?[\s\S]*answer: sign\n/, c);
    assert.equal(reason.includes(other), false, c);
  }
});

test('F1: a call that cannot be read with certainty shows no answer, says so, and is still asked', () => {
  const other = 'd-c8c081efcf';
  const call = `emberdoor decide ${id} --choose sign`;
  for (const c of [
    `${call} --choose reject`, `${call} ${other}`, `: ${other}; P=d; emberdoor decide "$P-${id.slice(2)}" --choose sign`,
    `C=--cho; emberdoor decide ${id} \${C}ose sign; : --choose reject`, `emberdoor decide ${id} --choose $ANSWER`, `emberdoor decide ${id} --choose=sign`,
    `emberdoor decide ${id} --choose {sign,reject}`, `${call}; ${call.replace('sign', 'reject')}`, `${call}; bash -c 'emberdoor decide ${other} --choose reject'`,
    `bash -c '${call}'`, `for x in 1; do ${call}; done`, `${call} && sh run.sh`, `PATH=x ${call}`, `echo "$(emberdoor decide ${id} --choose $X)"`,
  ]) {
    const { decision, reason } = bash(root, c);
    assert.equal(decision, 'ask', c);
    assert.match(reason, NO_ANSWER, c);
    assert.equal(/answer: (?!not shown)|May we publish/.test(reason), false, c);
  }
  assert.match(bash(root, call, { tool_name: 'PowerShell' }).reason, NO_ANSWER, 'PowerShell has its own grammar');
});

test('F3: a mention that is proven to be text only raises no question', () => {
  for (const c of [
    'git commit -m "docs: explain emberdoor decide" && git push', 'git commit -m "feat: emberdoor decide" && git push -u origin HEAD 2>&1 | tail -3',
    'git checkout -b docs/x && git commit -m "feat: emberdoor decide"', 'git switch -c docs/x && git commit -m "feat: emberdoor decide"',
    'grep -rn "emberdoor decide" docs | cut -d: -f1', 'grep -rn "emberdoor decide" docs | tr a-z A-Z', 'jq -r .text a.json | grep "emberdoor decide"',
    'for f in docs/*.md; do grep -n "emberdoor decide" $f; done', 'for file in a.md b.md\ndo\n  grep -c "emberdoor decide" "$file"\ndone | head',
    'test -f a && grep "emberdoor decide" a', '[ -d docs ] && grep -rn "emberdoor decide" docs',
  ]) assert.equal(bash(root, c).decision, 'none', c);
});

test('F3: and each way the same commands could run it is still asked', () => {
  const call = `emberdoor decide ${id} --choose sign`;
  for (const c of [
    `git commit -m "${call}" && git log -1 --format=%B | sh`, `git push --receive-pack="${call}" x y`, `git push --exec "${call}" x`, `git push --rec="${call}" x`, `git push "ext::sh -c '${call}'"`,
    `git checkout -b x && ${call}`, `git checkout "${call}"`, `git checkout -- . && grep "${call}" a`, `git switch -c x "${call}"`,
    `grep "${call}" a | awk '{ system($0) }'`, `grep "${call}" a | tr -d x | sh`, `jq -r .x a | xargs -I{} sh -c "{}" "${call}"`,
    `test -v 'a[$(${call})]'`, `[ -v 'a[$(${call})]' ]`, `[ 'a[$(${call})]' -eq 0 ]`, `test "a[\\$(${call})]" -gt 1`,
    `for f in a; do ${call}; done`, `for f in "${call}"; do $f; done`, `for f in "${call}"; do eval "$f"; done`, `for PATH in .; do grep "${call}" a; done`,
    `for path in .; do grep "${call}" a; done`, `for LESSOPEN in "|${call} %s"; do less a; done`, `for f in --pre=sh; do rg $f "${call}"; done`,
    `for f in $(cat list); do grep $f "${call}"; done`, `for f in "$X"; do grep $f "${call}"; done`, `for f in a; do git grep "${call}" $f; done`, `do ${call}`,
    `npm test && git commit -m "docs: ${call}"`,
  ]) assert.notEqual(bash(root, c).decision, 'none', c);
});
