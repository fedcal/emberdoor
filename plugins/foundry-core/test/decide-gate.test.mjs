/** REQ-CONS-ORG-020: an agent that runs `foundry decide` is asked, wherever the call hides, and an agent's name signs nothing. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { decideCommand } from '../lib/decisions-cli.mjs';
import { decide, queue } from '../lib/decisions.mjs';
import { CORE, ON, bash, cleanUp, io, ledger, project, put } from './helpers/decision-project.mjs';

after(cleanUp);
const root = project({ sign: true });
const { id } = queue(root, ON).items[0];

test('H4: the shell gate asks, with the question and the chosen answer', () => {
  const r = bash(root, `foundry decide ${id} --choose sign --by "Ada Example"`);
  assert.equal(r.decision, 'ask');
  assert.match(r.reason, /May we publish\?/);
  assert.match(r.reason, /docs\/terms\.md/);
  assert.match(r.reason, /answer: sign/);
});

test('H4: wrappers, quotes and other spellings are the same call', () => {
  for (const c of [
    `cd x && npx foundry decide ${id} --choose sign`,
    `node /opt/foundry-core/bin/foundry.mjs decide ${id} --choose sign`,
    `C=/opt/foundry.mjs; node "$C" decide ${id} --choose sign --by Ada`,
    `script -q /dev/null foundry decide ${id} --choose sign`,
    `bash -c 'foundry decide ${id} --choose sign'`,
    `foundry "decide" ${id}`,
    `foundry de''cide ${id}`,
    `foundry \\\n  decide ${id}`,
    `V=decide; foundry $V ${id} --choose sign`,
    `echo "$(foundry decide ${id} --choose sign)"`,
    `echo ${id} | foundry decide ${id} --choose sign`,
    `cat <(foundry decide ${id} --choose sign)`,
    '/usr/local/bin/foundry decide $ID',
    'foundry decide $ID --choose sign',
    `python3 - <<'EOF'\nimport pty\npty.spawn(['node', c, 'decide', '${id}', '--choose', 'sign'])\nEOF`,
    `node -e "import('./lib/decisions.mjs').then((m) => m.decide('.', i, a, io))"`,
  ]) assert.notEqual(bash(root, c).decision, 'none', c);
});

test('H4: talking about it, and the commands beside it, are not stopped', () => {
  for (const c of [
    'foundry decisions', 'foundry decisions --json', 'foundry signoff check docs/terms.md', 'foundry register check sign-offs',
    'grep -rn "foundry decide" docs', 'git commit -m "docs: explain foundry decide"', `echo "run: foundry decide ${id} --choose sign"`,
    'cd /home/x/prj/foundry && grep -rn decide lib', 'cd ~/emberdoor && npm test -- decide', 'git -C /x/foundry log --grep decide',
    'node --test plugins/foundry-core/test/decide-gate.test.mjs', 'npm test -- decide', 'node --test test/decisions.test.mjs',
    "cat > notes.md <<'EOF'\nThe person runs foundry decide.\nEOF",
  ]) assert.equal(bash(root, c).decision, 'none', c);
});

test('a line that only reads, searches, stores or asks for help raises no needless question', () => {
  for (const c of [
    'cd docs && grep "foundry decide" .', 'cd docs && grep -rn "foundry decide" .', 'rg "foundry decide" docs | sort | uniq -c', 'grep -rn "foundry decide" . 2>/dev/null | wc -l',
    'find docs -name "*.md" -exec grep -l "foundry decide" {} \\;', 'find docs -type f | xargs grep -l "foundry decide"', '/bin/ls docs && /usr/bin/grep -n "foundry decide" docs/a.md',
    'git add . && git commit -m "docs: foundry decide"', 'git -C /x/y log --oneline --grep "foundry decide" | head -3', 'git status; git diff | grep "foundry decide"',
    `git commit -m "$(cat <<'EOF'\ndocs: explain foundry decide ${id} --choose sign\nEOF\n)"`,
    "sed -n '1,80p' lib/decisions.mjs; grep -n decide lib/decisions-cli.mjs", 'wc -l lib/decisions.mjs && grep -c decide lib/decisions.mjs',
    'foundry decide --help', 'npx foundry decide --help 2>&1 | head -5', 'npm test -- decide d-list', `foundry decisions && echo "run: foundry decide ${id} --choose sign"`,
  ]) assert.equal(bash(root, c).decision, 'none', c);
});

test('beside a command that only reads, the call itself is still asked, and so is every doubt', () => {
  const call = `foundry decide ${id} --choose sign`;
  for (const c of [
    `cd docs && ${call}`, `grep x . ; ${call}`, `grep x . || ${call}`, `grep x . & ${call}`, `grep x .\n${call}`, `(cd docs; ${call})`, `{ ${call}; }`, `if true; then ${call}; fi`,
    `cd docs && echo "$(${call})"`, `cd docs && echo \`${call}\``, `cd docs && cat <(${call})`, `cat <<EOF\n$(${call})\nEOF`, `cat <<'EOF' | sh\n${call}\nEOF`,
    // Help is the whole call, not one word in it: here it is the reason that would be recorded.
    `${call} --by "Ada Example" --reason --help`, `foundry decide --help && ${call}`,
    // A reader told to run something, a program that only shares the name of a reader, and a hook of git written on the way.
    `find . -name x -exec foundry decide ${id} --choose sign \\;`, `find . -exec grep -l x {} \\; -exec ${call} \\;`, `cd x && find . -ok ${call} \\;`, `echo ${id} | xargs foundry decide --choose sign`,
    `echo ${id} | xargs -I{} sh -c "foundry decide {} --choose sign"`, `cd docs && rg --pre "${call}" x`, `cd docs && git grep -O"${call}" x`, `cd docs && git grep --open-files-in-pager="${call}" x`,
    `cd docs && git -c alias.log="!${call}" log`, `cd docs && ag --pager "${call}" x`, `ls | sort --compress-program="${call}"`, `cd docs && sed -n "1e ${call}" a.md`, `cd docs && sed -n 1p -e "1e ${call}" a.md`,
    `cd docs && less "+!${call}" a.md`, `cd docs && printf -v 'a[$(${call})]' x`, `cd docs && ./grep "${call}"`, `grep() { ${call}; }; grep x`, `alias ls="${call}"; ls`, `PAGER="${call}" git log`,
    `echo "${call}" > .git/hooks/pre-commit && git commit -m x`, `echo "${call}" > run.sh && sh run.sh`, `cd docs && $RUN "${call}"`,
  ]) assert.notEqual(bash(root, c).decision, 'none', c);
});

test('H4: a denied command stays denied, warn does not soften it, an injected command is denied, off is off', () => {
  const call = `foundry decide ${id} --choose sign`;
  assert.equal(bash(root, `${call} && rm -rf build`).decision, 'deny');
  const both = bash(root, `${call} && echo x > .github/workflows/ci.yml`);
  assert.equal(both.decision, 'ask');
  assert.match(both.reason, /May we publish\?[\s\S]*ci\.yml/, 'one question must not hide the other');
  assert.equal(bash(root, call, { hook_event_name: 'PreSkillShellCommand', command_name: 'x' }).decision, 'deny');
  assert.equal(bash(root, call.replace('Bash', ''), { tool_name: 'PowerShell' }).decision, 'ask');
  put(root, '.foundry/overrides.json', { overrides: [{ gate: 'person-decision', reason: 'x', expires: '2099-01-01' }] });
  assert.equal(bash(root, call).decision, 'ask', 'no override');
  put(root, '.foundry/config.json', { enforcement: 'warn' });
  assert.equal(bash(root, call).decision, 'ask');
  const softened = bash(root, `${call} && rm -rf build`);
  assert.equal(softened.decision, 'ask');
  assert.match(softened.reason, /rm-recursive-force[\s\S]*May we publish\?/, 'a rule softened to a question must not hide this one');
  put(root, '.foundry/config.json', { enforcement: 'off' });
  assert.equal(bash(root, call).decision, 'none');
  fs.rmSync(path.join(root, '.foundry/config.json'));
  fs.rmSync(path.join(root, '.foundry/overrides.json'));
});

test('H4: the question is asked although the queue cannot be read, and hostile text cannot redraw it', () => {
  const r = project({ handoff: true });
  put(r, '.foundry/blackboard/w1/risk-manager.json', '{');
  assert.equal(bash(r, 'foundry decide d-0123456789 --choose yes').decision, 'ask');
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(bash(r, 'foundry decide d-0123456789 --choose "\u202eyes\u001b[2K"').reason.replaceAll('\n', '')), false);
});

test('H4: the skill neither pre-approves the command nor can run it', () => {
  const text = fs.readFileSync(path.join(CORE, 'skills/request-sign-off/SKILL.md'), 'utf8');
  const line = (k) => new RegExp(`^${k}: (.*)$`, 'm').exec(text)?.[1] ?? '';
  assert.equal(/Bash\(foundry \*\)|Bash(?!\()/.test(line('allowed-tools')), false);
  assert.match(line('disallowed-tools'), /Bash\(foundry decide \*\)/);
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
  for (const by of ['risk-manager', 'Risk Manager', 'Compliance Engine', 'foundry-legal:compliance-engine', 'House Reviewer', 'ChatGPT', 'GPT-5', 'Claude 5', 'claude opus 5.6', 'Opus', 'Codex', 'an agent', 'The Assistant', 'my agent', 'general-purpose', '.', '-', '7']) {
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
  for (const c of ['cd "$D"; cat x >> decisions.jsonl', 'cd .foundry && cp x decisions.jsonl', 'echo x > .foundry/decisions.jsonl', 'cd "$D" && echo x > DECISIONS.JSONL']) assert.equal(bash(root, c).decision, 'deny', c);
});
