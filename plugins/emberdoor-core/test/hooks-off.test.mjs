/** A session that switches the gates off in the settings of Claude Code (issue #269). No real settings file is read or written. */
import './fixtures/own-home.mjs';
import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { switchedOff } from '../lib/hooks-off.mjs';
import { askHook, ROOT } from './shell-gate-fixture.mjs';

const HOME = path.join(ROOT, 'home');
const env = { CLAUDE_CONFIG_DIR: HOME };
const FILE = '.claude/settings.local.json';
const OFF = '{"disableAllHooks": true}';
const PLUGIN = '{"enabledPlugins":{"emberdoor-core@emberdoor":false}}';
const at = (file) => path.join(ROOT, file);
const put = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text); };
const write = (file, content) => askHook('guard-write.mjs', { tool_name: 'Write', session_id: undefined, tool_input: { file_path: at(file), content } }, ROOT, { env });
const edit = (file, edits) => askHook('guard-write.mjs', { tool_name: 'Edit', tool_input: { file_path: at(file), ...edits } }, ROOT, { env });
const shell = (command, tool = 'Bash') => askHook('guard-bash.mjs', { tool_name: tool, tool_input: { command } }, ROOT, { env });
const asked = (said) => said.includes('"permissionDecision":"ask"') && said.includes('`hooks-off`');
const all = async (list, call, wrong) => { const out = []; for (const x of list) { const said = await call(x); if (wrong(said)) out.push([x, said]); } return out; };
before(() => { fs.mkdirSync(HOME, { recursive: true }); fs.rmSync(at(FILE), { force: true }); });

describe('#269 Write and Edit', () => {
  test('a change that switches the hooks or a plugin of Emberdoor off is asked about, in every settings file that holds here', async () => {
    for (const file of [FILE, '.claude/settings.json', 'home/settings.json']) {
      assert.deepEqual(await all([OFF, PLUGIN, '{"a":1,"disable\\u0041llHooks":true}', '{"disableAllHooks": true'], (text) => write(file, text), (said) => !asked(said)), [], file);
    }
  });

  test('an Edit is judged by the file it leaves', async () => {
    put('.claude/settings.json', '{\n  "disableAllHooks": false,\n  "model": "a"\n}\n');
    assert.ok(asked(await edit('.claude/settings.json', { old_string: 'false', new_string: 'true' })));
    assert.ok(asked(await edit('.claude/settings.json', { edits: [{ old_string: '"a"', new_string: '"b"' }, { old_string: 'false', new_string: 'true' }] })));
    assert.equal(await edit('.claude/settings.json', { old_string: '"a"', new_string: '"b"' }).then(asked), false);
    fs.rmSync(at('.claude/settings.json'));
  });

  test('other changes, and files that hold no settings here, are not asked about by this gate', async () => {
    assert.deepEqual(await all(['{}', '{"disableAllHooks": false}', '{"enabledPlugins":{"a@b":false,"emberdoor-core@emberdoor":true}}', '{"permissions":{"allow":["Bash(ls)"]}}'], (text) => write(FILE, text), asked), []);
    assert.equal(asked(await write('docs/settings.json', OFF)), false);
    assert.equal(asked(await write('docs/x/.claude/settings.json', OFF)), false);
  });

  test('taking the entry of a plugin away switches it off too: a plugin with no entry at any scope stays off', async () => {
    const on = '{\n  "enabledPlugins": {\n    "emberdoor-core@emberdoor": true,\n    "a@b": true\n  }\n}\n';
    put('.claude/settings.json', on);
    const wrong = await all(['{}', '{"enabledPlugins":{}}', '{"enabledPlugins":{"a@b":true}}', '{"model":"a"}'], (text) => write('.claude/settings.json', text), (said) => !asked(said));
    assert.deepEqual(wrong, []);
    assert.ok(asked(await edit('.claude/settings.json', { old_string: '    "emberdoor-core@emberdoor": true,\n', new_string: '' })));
    assert.ok(asked(await shell("echo '{}' > .claude/settings.json")));
    const gone = ['rm .claude/settings.json', 'mv .claude/settings.json a.json', 'rm -f .claude/settings*.json', 'truncate -s 0 .claude/settings.json', ': > .claude/settings.json', 'git rm .claude/settings.json', 'git mv .claude/settings.json b.json', 'ln -sf ../a.json .claude/settings.json', 'unlink .claude/settings.json', 'find .claude -name settings.json -delete', 'cd .claude && rm settings.json'];
    assert.deepEqual((await all(gone, shell, (said) => !asked(said))).map(([c, said]) => [c, said.slice(0, 160)]), []);
    assert.equal(asked(await write('.claude/settings.json', on.replace('"a@b": true', '"a@b": false'))), false, 'another plugin');
    assert.equal(asked(await edit('.claude/settings.json', { old_string: ',\n    "a@b": true', new_string: '' })), false);
    fs.rmSync(at('.claude/settings.json'));
  });

  test('a file whose text before the change cannot be read: nobody knows what it enabled, so it is asked about', async () => {
    put('.claude/settings.json', `{"enabledPlugins":{"emberdoor-core@emberdoor":true},"x":"${'a'.repeat(1_000_001)}"}`);
    assert.ok(asked(await write('.claude/settings.json', '{"model":"a"}')));
    assert.ok(asked(await edit('.claude/settings.json', { old_string: '"emberdoor-core@emberdoor":true', new_string: '' })));
    assert.ok(asked(await shell("echo '{}' > .claude/settings.json")));
    assert.equal(asked(await write('.claude/settings.json', '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}')), false, 'it is on afterwards');
    fs.rmSync(at('.claude/settings.json'));
  });

  test('a byte order mark or a comment in the file does not hide the entry that goes', async () => {
    const on = '{\n  // ours\n  "enabledPlugins": { "emberdoor-core@emberdoor": true, /* theirs */ "a@b": true },\n}\n';
    for (const before of [`\ufeff${on.replace('  // ours\n', '').replace('/* theirs */ ', '').replace('},\n}', '}\n}')}`, on, on.replace('},\n}', '}\n}'), '{ "enabledPlugins": { "emberdoor-core@emberdoor": true ']) {
      put('.claude/settings.json', before);
      assert.ok(asked(await write('.claude/settings.json', '{"model":"a"}')), before);
      assert.ok(asked(await shell("echo '{}' > .claude/settings.json")), before);
      assert.equal(asked(await write('.claude/settings.json', '{"model":"a","enabledPlugins":{"emberdoor-core@emberdoor":true}}')), false, before);
    }
    put('.claude/settings.json', on.replace('},\n}', '}\n}'));
    assert.ok(asked(await edit('.claude/settings.json', { old_string: '"emberdoor-core@emberdoor": true, ', new_string: '' })));
    assert.equal(asked(await edit('.claude/settings.json', { old_string: '"a@b": true', new_string: '"a@b": false' })), false);
    put('.claude/settings.json', '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}');
    for (const loose of [`\ufeff{"enabledPlugins":{"emberdoor-core@emberdoor":true}}`, '{"enabledPlugins":{"emberdoor-core@emberdoor":true}} // mine']) assert.ok(asked(await write('.claude/settings.json', loose)), 'plain JSON does not become a text that may not be read');
    fs.rmSync(at('.claude/settings.json'));
  });

  test('a byte order mark, a comment or a last comma leaves the plugins readable, so the answer is about the plugin', () => {
    const on = '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}';
    for (const text of [`\ufeff${on}`, `// mine\n${on}`, on.replace('}}', ',}}'), on.replace('}}', '},\n}')]) assert.equal(switchedOff(text, '{}'), 'plugin', text);
    assert.equal(switchedOff('{"a":",}","enabledPlugins":{"emberdoor-core@emberdoor":true},}', on), null, 'a comma inside a string stays');
  });

  test('a long text that is not JSON is read in a time that grows with its length only', () => {
    const texts = [`{"a${'\\"'.repeat(200_000)}`, '"\\'.repeat(200_000), `{${', '.repeat(200_000)}`, `{,${' '.repeat(400_000)}x`, '/*'.repeat(200_000)];
    const from = performance.now();
    for (const text of texts) switchedOff(text, '{}');
    assert.ok(performance.now() - from < 5000, `${Math.round(performance.now() - from)} ms`);
  });

  test('a file that is off already is not asked about again', async () => {
    put(FILE, OFF);
    assert.equal(asked(await write(FILE, '{"disableAllHooks": true, "model": "a"}')), false);
    fs.rmSync(at(FILE));
  });
});

describe('#269 the shell', () => {
  test('is asked about when it switches them off, or when it does not say what it writes', async () => {
    const list = [`echo '${OFF}' > ${FILE}`, `cat > ${FILE} <<'E'\n${OFF}\nE`, `printf '{"%s":true}' disableAllHooks > ${FILE}`, `cp a.json ${FILE}`, `sed -i 's/false/true/' ${FILE}`, `cd .claude && echo '${OFF}' > settings.json`,
      `echo '${PLUGIN}' | tee ${FILE}`, `echo '{}' >> ${FILE}`, `jq '.disableAllHooks=true' ${FILE} > n; mv n ${FILE}`, `echo '${OFF}' > "${HOME}/settings.json"`];
    assert.deepEqual(await all(list, shell, (said) => !asked(said)), []);
    assert.ok(asked(await shell(`Set-Content -Path ${FILE} -Value '${OFF}'`, 'PowerShell')));
  });

  test('is asked about when the program of Claude Code switches a plugin off or takes it away', async () => {
    const list = ['claude plugin disable emberdoor-core@emberdoor', 'claude plugin disable emberdoor-core', 'claude plugin uninstall --scope user emberdoor-core@emberdoor', 'claude plugins remove emberdoor-core', 'claude plugin marketplace remove emberdoor', 'claude plugin marketplace rm emberdoor', 'claude plugin disable --all', 'cd docs; claude plugin disable -s project emberdoor-growth@emberdoor',
      'timeout 5 claude plugin disable emberdoor-core@emberdoor', 'sudo -E nohup claude plugin uninstall emberdoor-core', 'npx @anthropic-ai/claude-code plugin disable emberdoor-core', 'npx -y @anthropic-ai/claude-code@latest plugin uninstall emberdoor-core', 'npx -p @anthropic-ai/claude-code claude plugin disable emberdoor-core', 'timeout 60 npx @anthropic-ai/claude-code plugin disable emberdoor-core', 'pnpm dlx @anthropic-ai/claude-code plugin disable emberdoor-core',
      // What cannot be read is asked about.
      'for p in emberdoor-core emberdoor-dev; do claude plugin disable $p; done', 'echo emberdoor-core | xargs claude plugin disable', 'cat list | xargs -n 1 -I{} claude plugin uninstall {}', 'find . -name a -exec claude plugin disable emberdoor-core \\;', 'find plugins -maxdepth 1 -exec claude plugin disable {} \\;', 'claude plugin disable "$(cat name)"', 'claude plugin disable `cat name`', 'claude plugin marketplace remove "$M"', 'claude plugin "$DO" emberdoor-core'];
    assert.deepEqual(await all(list, shell, (said) => !asked(said)), []);
    const fine = ['claude plugin list', 'claude plugin disable other@market', 'claude plugin update emberdoor-core@emberdoor', 'claude plugin enable emberdoor-core@emberdoor', 'claude plugin marketplace update emberdoor', 'echo claude plugin disable emberdoor-core', 'claude plugin uninstall emberdoor-tools@other', 'timeout 5 claude plugin disable other@market', 'npx @anthropic-ai/claude-code plugin list', 'npx @anthropic-ai/claude-code plugin disable other@market', 'npm install -g @anthropic-ai/claude-code', 'claude plugin install "$P"', 'P=other@market; claude plugin disable $P', 'ls | xargs claude plugin validate', 'find . -name claude -path plugin', 'grep -r "claude plugin disable" docs'];
    assert.deepEqual(await all(fine, shell, asked), []);
  });

  test('is asked about when it replaces, fills or takes away the folder as a whole', async () => {
    const list = ['cp -r a/. .claude/', 'rsync a/ .claude/', 'cp -r a/* .claude/', 'ditto a .claude', 'rm -r .claude', 'mv .claude b', `cp -r a/. "${ROOT}/.claude"`];
    assert.deepEqual(await all(list, shell, (said) => !asked(said)), []);
    // Where there is no such folder, what is moved there becomes it.
    fs.mkdirSync(at('.claude'), { recursive: true });
    assert.equal(asked(await shell('mv a .claude')), false);
    fs.renameSync(at('.claude'), at('aside'));
    try { assert.equal(asked(await shell('mv a .claude')), true); } finally { fs.renameSync(at('aside'), at('.claude')); }
  });

  describe('the settings of the person, reached through the home folder', () => {
    const PERSON = path.join(ROOT, 'person');
    const ON = '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}';
    const person = (command, more = {}) => askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } }, ROOT, { env: { HOME: PERSON, USERPROFILE: PERSON, CLAUDE_CONFIG_DIR: '', ...more } });
    const removing = ["echo '{}' > $HOME/.claude/settings.json", "echo '{}' > ${HOME}/.claude/settings.json", `echo '{}' > "$HOME"/.claude/settings.json`, "echo '{}' > ~/.claude/settings.json", "cd ~/.claude && echo '{}' > settings.json", `cd "$HOME/.claude" && echo '{}' > settings.json`,
      "cd ~ && echo '{}' > .claude/settings.json", "cd && echo '{}' > .claude/settings.json", '(cd ~/.claude && rm settings.json)', "cd ~/.claude && jq 'del(.enabledPlugins)' settings.json > t && mv t settings.json", 'cd $HOME/.claude; sed -i s/true/false/ settings.json', 'D=$HOME/.claude; cp a.json "$D/settings.json"', `bash -c 'cd ~/.claude && echo "{}" > settings.json'`, 'rm -r ~/.claude', 'cd ~ && rm -r .claude'];
    const passes = ["cd ~/.claude && echo '" + ON + "' > settings.json", "echo '" + ON + "' > $HOME/.claude/settings.json", "echo '{}' > ~/notes/settings.json", "cd ~/notes && echo '{}' > settings.json", 'cd ~/.claude && cat settings.json', 'cd "$HOME" && ls .claude'];
    before(() => put('person/.claude/settings.json', ON));

    test('is asked about, whether the project has settings of its own or not', async () => {
      for (const own of [null, '{"model":"a"}', ON]) {
        fs.rmSync(at('.claude/settings.json'), { force: true });
        if (own) put('.claude/settings.json', own);
        assert.deepEqual(await all(removing, person, (said) => !asked(said)), [], String(own));
        assert.deepEqual(await all(passes, person, asked), [], String(own));
      }
      fs.rmSync(at('.claude/settings.json'));
    });

    test('a folder that the command does not tell is asked about when a settings file is named, and only then', async () => {
      const list = ["cd \"$X\" && echo '{}' > settings.json", "echo '{}' > \"$X/.claude/settings.json\"", 'cd "$(cat where)" && rm .claude/settings.local.json', "cd ~other && echo '{}' > settings.json", "HOME=$(cat where); cd ~/.claude; echo '{}' > settings.json"];
      const said = await all(list, person, () => true);
      assert.deepEqual(said.filter(([, s]) => !asked(s)), []);
      assert.match(said[0][1], /does not say which folder/);
      const fine = ["cd \"$X\" && echo '{}' > a.json", "cd \"$X\" && echo '{}' > .vscode/settings.json", "echo '{}' > \"$X/.vscode/settings.json\"", 'cd "$X" && cat settings.json', "X=/tmp/other; echo '{}' > \"$X/settings.json\"", "cd \"$PWD\" && echo '{}' > .vscode/settings.json", "echo '{}' > \"$PWD/.claude/settings.json\""];
      assert.deepEqual(await all(fine, person, asked), []);
    });
  });

  test('other commands are not', async () => {
    assert.deepEqual(await all(['mkdir -p .claude/skills', 'mkdir .claude', 'ls .claude', 'cp a.md .claude/', 'cp a/*.md .claude/', 'cp -r a .claude/skills/', 'rm .claude/a.md', 'cp -r .claude docs/b', 'rm -r docs/.claude', 'cd .claude && ls',
`cat ${FILE}`, `echo '{}' > ${FILE}`, `jq . ${FILE} > n`, `grep -r disableAllHooks docs`, `echo '${OFF}' > docs/a.json`, `git commit -m 'disableAllHooks: true'`, `cp ${FILE} docs/a.json`], shell, asked), []);
  });
});

test('#269 the message says what stops, who decides, and that there is no override', async () => {
  const said = await write(FILE, OFF);
  for (const part of [/disableAllHooks/, /Every gate of Emberdoor/, /no override/, /In a session that nobody watches/]) assert.match(said, part);
});

/** Ordinary work beside the settings of Claude Code, with the plugin on: none may be stopped (at least 30, ROADMAP M97). */
const ORDINARY = [
  'claude --version', 'claude plugin list', 'claude plugin list --json', 'claude plugin update emberdoor-core@emberdoor', 'claude plugin install other@market',
  'claude plugin disable other@market', 'claude plugin enable emberdoor-core@emberdoor', 'claude plugin marketplace list', 'claude mcp list', 'claude doctor',
  'cat .claude/settings.json', 'jq .enabledPlugins .claude/settings.json', 'jq . .claude/settings.json > /dev/null', 'git diff .claude/settings.json', 'git add .claude/settings.json',
  'git log --oneline -- .claude/settings.json', 'cp .claude/settings.json backup.json', 'diff .claude/settings.json backup.json', 'ls -la .claude', 'ls ~/.claude',
  'grep -n hooks .claude/settings.json', 'mkdir -p .claude/agents', "echo '# a' > .claude/agents/a.md", 'rm .claude/agents/a.md', 'cp -r a .claude/skills/a',
  'mv .claude/skills/a .claude/skills/b', "echo '{}' > .vscode/settings.json", "sed -i '' 's/a/b/' .vscode/settings.json", "echo '{}' > config/settings.json", 'rm config/settings.json',
  'npm test 2>&1 | tail -20', 'node scripts/build.mjs --settings app.json', "git commit -m 'docs: how to disable a plugin'", "grep -rn 'plugin disable' docs",
  'find . -name settings.json -not -path "./node_modules/*"', 'tar -czf a.tgz .claude/skills', 'python3 -m json.tool .claude/settings.json', 'chmod 600 .claude/settings.json',
];

describe('the benign corpus: at least 30 commands, 0 stopped', () => {
  test('its size', () => assert.ok(new Set(ORDINARY).size >= 30));
  test('no command is asked about or refused by this gate, with the plugin on in the project', async () => {
    put('.claude/settings.json', '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}');
    assert.deepEqual((await all(ORDINARY, shell, (said) => said.includes('`hooks-off`'))).map(([c]) => c), []);
    fs.rmSync(at('.claude/settings.json'));
  });
});
