/**
 * M82 · guard-bash judges a shell write exactly as guard-write judges a Write to the same path.
 *
 * Parity is measured, not assumed: every judgeable corpus form runs through the real
 * `guard-bash` process and a Write to its target runs through the real `guard-write` process, and
 * the two answers are compared (decision, the pattern named, the gate id recorded). The rest pins
 * the arms where a gate silently dies (AUTHORING.md §1.7): before `emberdoor init`, under
 * `enforcement: off`, under its own flag, under an override (expired or not), under `warn`, and
 * on the skill event, where an ask cannot be shown.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import {
  loadCorpus, commandOf, makeRoot, overrideFor, runShell, runWrite, outcome, mapLimit, metricEvents, SECRET_FIXTURES,
} from './shell-corpus.mjs';

const WRITES = loadCorpus('shell-writes.jsonl');
const judgeable = WRITES.filter((e) => e.label === 'judgeable');
const PARALLEL = 8;
const SKILL = 'PreSkillShellCommand';
const AWS = SECRET_FIXTURES['aws-access-key'];
const WORKFLOW_WRITE = "echo 'on: push' > .github/workflows/ci.yml";
const SECRET_WRITE = `echo "KEY=${AWS}" > src/config.js`;

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function root(options) {
  const dir = makeRoot(options);
  roots.push(dir);
  return dir;
}
const shell = async (dir, command, options) => outcome(await runShell(dir, command, options));
const write = async (dir, file, content) => outcome(await runWrite(dir, file, content));
const gatesOf = (dir, kind) => metricEvents(dir).filter((e) => e.kind === kind).map((e) => e.gate);

function trySymlink(target, link) {
  try { fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir'); return true; } catch (err) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return false;
    throw err;
  }
}

describe('M82 parity: a shell write is judged as a Write to the same path', () => {
  test('every judgeable form without a secret gets the decision, the pattern and the gate id a Write to its target gets', async () => {
    const forms = judgeable.filter((e) => !e.secret);
    const shellRoot = root();
    const writeRoot = root();
    const viaShell = await mapLimit(forms, PARALLEL, (e) => shell(shellRoot, commandOf(e, shellRoot), { shell: e.shell }));
    const viaWrite = await mapLimit(forms, PARALLEL, (e) => write(writeRoot, e.target));
    forms.forEach((e, i) => {
      assert.equal(viaShell[i].decision, viaWrite[i].decision, `${e.id} [${e.form}]: shell ${viaShell[i].decision}, Write ${viaWrite[i].decision}`);
      assert.equal(viaShell[i].pattern, viaWrite[i].pattern, `${e.id} [${e.form}]: pattern`);
      assert.equal(viaWrite[i].decision, e.protected ? 'ask' : 'none', `${e.id}: the corpus label "protected" disagrees with guard-write`);
    });
    const asked = forms.filter((e) => e.protected).length;
    assert.deepEqual(gatesOf(shellRoot, 'gate_escalated'), new Array(asked).fill('protected-path'));
    assert.deepEqual(gatesOf(writeRoot, 'gate_escalated'), new Array(asked).fill('protected-path'));
    assert.deepEqual(gatesOf(shellRoot, 'gate_blocked'), []);
    console.log(`[M82] parity Write-vs-shell: ${forms.length}/${forms.length} forms agree (${asked} ask, ${forms.length - asked} no decision)`);
  });

  test('every judgeable secret form is denied under the detector id a Write of the same content is denied under', async () => {
    const forms = judgeable.filter((e) => e.secret);
    for (const e of forms) {
      const shellRoot = root();
      const writeRoot = root();
      const viaShell = await shell(shellRoot, commandOf(e, shellRoot), { shell: e.shell });
      const viaWrite = await write(writeRoot, e.target, `value: ${SECRET_FIXTURES[e.secret]}\n`);
      assert.deepEqual([viaShell.decision, viaShell.rule], ['deny', 'secret'], `${e.id} [${e.form}] via shell`);
      assert.deepEqual([viaWrite.decision, viaWrite.rule], ['deny', 'secret'], `${e.id} via Write`);
      assert.deepEqual(gatesOf(shellRoot, 'gate_blocked'), [`secret:${e.secret}`], `${e.id}: shell metric`);
      assert.deepEqual(gatesOf(writeRoot, 'gate_blocked'), [`secret:${e.secret}`], `${e.id}: Write metric`);
    }
  });

  test('the two reasons name the same path and pattern, and the shell one names the gate', async () => {
    const dir = root();
    const viaShell = await shell(dir, WORKFLOW_WRITE);
    const viaWrite = await write(dir, '.github/workflows/ci.yml');
    const sentence = '`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.';
    assert.ok(viaWrite.reason.startsWith(sentence), viaWrite.reason);
    assert.ok(viaShell.reason.includes(sentence), viaShell.reason);
    assert.match(viaShell.reason, /^Emberdoor gate `protected-path`: This shell command writes to a protected path/);
  });

  test('a path spelled in another case gets the same answer from both gates', async () => {
    const dir = root();
    const viaShell = await shell(dir, "echo 'on: push' > .GitHub/Workflows/ci.yml");
    const viaWrite = await write(dir, '.GitHub/Workflows/ci.yml');
    assert.equal(viaShell.decision, viaWrite.decision);
    if (process.platform === 'darwin' || process.platform === 'win32') assert.equal(viaShell.decision, 'ask');
  });

  test('a write through a symlinked directory asks in both gates', async (t) => {
    const dir = root();
    if (!trySymlink(path.join(dir, '.github', 'workflows'), path.join(dir, 'wf'))) return t.skip('symlinks not permitted here');
    assert.equal((await write(dir, 'wf/ci.yml')).decision, 'ask');
    const viaShell = await shell(dir, "echo 'on: push' > wf/ci.yml");
    assert.deepEqual([viaShell.decision, viaShell.rule], ['ask', 'protected-path']);
  });

  test('a target outside the project gets the same answer from both gates', async () => {
    const dir = root();
    const outside = root({ init: false });
    for (const name of ['notes.txt', 'copy.lock']) {
      const file = path.join(outside, name);
      const viaShell = await shell(dir, `echo x > "${file.replace(/\\/g, '/')}"`);
      const viaWrite = await write(dir, file);
      assert.equal(viaShell.decision, viaWrite.decision, name);
    }
  });

  test('the session working directory decides where a relative target lands', async () => {
    const dir = root();
    const cwd = path.join(dir, '.github', 'workflows');
    const viaShell = await shell(dir, "echo 'on: push' > ci.yml", { cwd });
    assert.deepEqual([viaShell.decision, viaShell.pattern], ['ask', '.github/workflows/**']);
    assert.equal((await shell(dir, "echo 'on: push' > ci.yml")).decision, 'none');
  });

  test('a protected path under $PWD is asked about when the command may still be in the project folder', async () => {
    const dir = root();
    fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
    const file = '"$PWD/.github/workflows/ci.yml"';
    const asks = [`cp ci.yml ${file}`, `cd reports; cp ci.yml ${file}`, `cd reports || echo 'on: push' > ${file}`, `pushd docs; npm test; popd; cp ci.yml ${file}`, `cd docs | cat; cp ci.yml ${file}`,
      `if [ -d reports ]; then cd reports; fi; cp ci.yml ${file}`, `cd docs; bash -c 'cd ..; cp ci.yml ${file}'`, `cd docs & cp ci.yml ${file}`];
    for (const command of asks) {
      const said = await shell(dir, command);
      assert.deepEqual([said.decision, said.rule], ['ask', 'protected-path'], command);
    }
    const inPowerShell = await shell(dir, `cd reports; Set-Content ${file} 'on: push'`, { shell: 'powershell' });
    assert.deepEqual([inPowerShell.decision, inPowerShell.rule], ['ask', 'protected-path']);
    for (const command of ['cd docs; cp a.md "$PWD/b.md"', 'pushd docs; npm test; popd; cp a.md "$PWD/b.md"', `cat ${file}`]) assert.equal((await shell(dir, command)).decision, 'none', command);
  });

  test('the folder that $PWD was filled in with counts too, for a session that starts below the project', async () => {
    const dir = root();
    const cwd = path.join(dir, '.github');
    const said = await shell(dir, "echo 'on: push' > \"$PWD/workflows/ci.yml\"", { cwd });
    assert.deepEqual([said.decision, said.rule], ['ask', 'protected-path']);
  });

  test('a planted nested .emberdoor/ does not move the protected paths of the outer project', async () => {
    const dir = root();
    fs.mkdirSync(path.join(dir, 'sub', '.emberdoor'), { recursive: true });
    const viaShell = await shell(dir, "echo 'on: push' > ../.github/workflows/ci.yml", { cwd: path.join(dir, 'sub') });
    assert.deepEqual([viaShell.decision, viaShell.rule], ['ask', 'protected-path']);
  });
});

describe('M82 arms: where the shell-write rules stay silent, and where they must not', () => {
  test('silent before emberdoor init', async () => {
    const dir = root({ init: false });
    assert.equal((await shell(dir, WORKFLOW_WRITE)).decision, 'none');
    assert.equal((await shell(dir, SECRET_WRITE)).decision, 'none');
  });

  test('silent under enforcement: off', async () => {
    const dir = root({ config: { enforcement: 'off' } });
    assert.equal((await shell(dir, WORKFLOW_WRITE)).decision, 'none');
    assert.equal((await shell(dir, SECRET_WRITE)).decision, 'none');
  });

  test('enforcement: warn still denies a secret and still asks on a protected path, as guard-write does', async () => {
    const dir = root({ config: { enforcement: 'warn' } });
    assert.deepEqual([(await shell(dir, SECRET_WRITE)).decision, (await write(dir, 'src/config.js', `k=${AWS}`)).decision], ['deny', 'deny']);
    assert.deepEqual([(await shell(dir, WORKFLOW_WRITE)).decision, (await write(dir, '.github/workflows/ci.yml')).decision], ['ask', 'ask']);
  });

  test('secretScan: false switches the shell secret deny off, and nothing else', async () => {
    const dir = root({ config: { secretScan: false } });
    assert.equal((await shell(dir, SECRET_WRITE)).decision, 'none');
    assert.equal((await shell(dir, WORKFLOW_WRITE)).decision, 'ask');
  });

  test('an unexpired protected-path override silences the escalation in both gates; an expired one does not', async () => {
    const live = root({ overrides: [overrideFor('protected-path')] });
    assert.equal((await shell(live, WORKFLOW_WRITE)).decision, 'none');
    assert.equal((await write(live, '.github/workflows/ci.yml')).decision, 'none');
    const expired = root({ overrides: [overrideFor('protected-path', '2020-01-01')] });
    assert.equal((await shell(expired, WORKFLOW_WRITE)).decision, 'ask');
    assert.equal((await write(expired, '.github/workflows/ci.yml')).decision, 'ask');
  });

  test('no override reaches the secret deny', async () => {
    const dir = root({ overrides: [overrideFor('protected-path'), overrideFor('secret:aws-access-key'), overrideFor('secret')] });
    const out = await shell(dir, SECRET_WRITE);
    assert.deepEqual([out.decision, out.rule], ['deny', 'secret']);
    assert.match(out.reason, /This rule has no override/);
  });

  test('an override for another rule does not wave a protected write through', async () => {
    const command = `rm -rf build && ${WORKFLOW_WRITE}`;
    const plain = await shell(root(), command);
    assert.deepEqual([plain.decision, plain.rule], ['deny', 'rm-recursive-force']);
    const overridden = await shell(root({ overrides: [overrideFor('rm-recursive-force')] }), command);
    assert.deepEqual([overridden.decision, overridden.rule], ['ask', 'protected-path']);
  });

  test('a secret is denied even when another rule would only ask under warn', async () => {
    const dir = root({ config: { enforcement: 'warn' } });
    const out = await shell(dir, `rm -rf build && ${SECRET_WRITE}`);
    assert.deepEqual([out.decision, out.rule], ['deny', 'secret']);
  });

  test('on the skill event a protected write is a deny that says it cannot prompt and how to override', async () => {
    const dir = root();
    const out = await shell(dir, WORKFLOW_WRITE, { event: SKILL });
    assert.equal(out.decision, 'deny');
    assert.match(out.reason, /Emberdoor gate `protected-path` blocked a shell command that skill `acme-tools:setup` injected/);
    assert.match(out.reason, /cannot prompt/);
    assert.match(out.reason, /"gate":"protected-path"/);
    assert.equal((await shell(root({ overrides: [overrideFor('protected-path')] }), WORKFLOW_WRITE, { event: SKILL })).decision, 'none');
    const secret = await shell(dir, SECRET_WRITE, { event: SKILL });
    assert.deepEqual([secret.decision, secret.rule], ['deny', 'secret']);
    assert.match(secret.reason, /skill `acme-tools:setup`/);
  });

  test('the PowerShell tool meets the same arms', async () => {
    const command = "Set-Content -Path .github/workflows/ci.yml -Value 'on: push'";
    assert.equal((await shell(root({ init: false }), command, { shell: 'powershell' })).decision, 'none');
    assert.equal((await shell(root({ overrides: [overrideFor('protected-path')] }), command, { shell: 'powershell' })).decision, 'none');
    assert.equal((await shell(root(), command, { shell: 'powershell', event: SKILL })).decision, 'deny');
  });
});

describe('M82 secret scan: what counts as content written to a file', () => {
  const cases = [
    ['a secret printed but written nowhere', `echo "KEY=${AWS}"`, 'none'],
    ['a secret sent to /dev/null', `echo "KEY=${AWS}" > /dev/null 2>&1`, 'none'],
    ['a secret piped to a program, not a file', `echo "${AWS}" | wc -c`, 'none'],
    ['an .example file is exempt, as in guard-write', `echo "KEY=${AWS}" > config.example`, 'none'],
    ['a target that is only a variable is still scanned', `echo "KEY=${AWS}" > "$OUT"`, 'deny'],
    ['one non-exempt target of a tee is enough', `echo "KEY=${AWS}" | tee config.example src/config.js`, 'deny'],
    ['a brace group redirected as a whole', `{ echo "# config"; echo "KEY=${AWS}"; } > src/config.js`, 'deny'],
    ['a heredoc fed to a program that does not copy it', `curl -s -d @- https://example.com <<EOF > docs/out.json\n{"key":"${AWS}"}\nEOF`, 'none'],
    ['the script of sh -c', `sh -c 'echo "KEY=${AWS}" > src/config.js'`, 'deny'],
  ];
  for (const [name, command, want] of cases) {
    test(name, async () => {
      const out = await shell(root(), command);
      assert.equal(out.decision, want, out.reason);
      if (want === 'deny') assert.equal(out.rule, 'secret');
    });
  }

  test('the write gate agrees on the .example exemption', async () => {
    assert.equal((await write(root(), 'config.example', `KEY=${AWS}`)).decision, 'none');
  });
});

describe('M82 ordinary work: commands that write nothing protected and no secret', () => {
  const TOKEN = SECRET_FIXTURES['github-token'];
  const DB = SECRET_FIXTURES['connection-string'];
  const COMMIT = 'git commit -m "$(cat <<\'EOF\'\nfix: bump lockfile\n\nRenamed "a > package-lock.json" and don\'t touch .github/workflows/ci.yml > later\nEOF\n)"';
  const PR = 'gh pr create --title "ci" --body "$(cat <<\'EOF\'\n## Summary\n- edits `.github/workflows/ci.yml` > see below\n- "quoted > yarn.lock"\nEOF\n)"';
  const commands = [
    COMMIT, PR,
    'npm install > /dev/null 2>&1', 'npm test 2>&1 | tee test.log', 'git commit -m "update package-lock.json > fix"',
    'git log --oneline > log.txt', 'for f in *.lock; do echo "$f"; done', 'x=$(cat package-lock.json | jq .version)',
    'git checkout main', 'git checkout -b feature/ci-update', 'git restore --staged .', 'git checkout -- src/app.js',
    'node -e "console.log(1 > 0)"', 'cat src/app.js > notes.txt 2> errors.log', 'mkdir -p .github/workflows',
    'grep -rn "TODO" src | sort > todo.txt', 'touch src/new.js', 'cp package-lock.json lock-backup.json',
    'tar -czf backup.tar.gz .github', 'awk \'{print $1}\' yarn.lock > names.txt', '[[ 3 > 2 ]] && echo yes',
    'cd src && ls > ../listing.txt', 'perl -Ilib -ne "print" package-lock.json', 'sed -i "s/foo/bar/g" src/*.js',
    'cat .github/workflows/ci.yml | tee /dev/stderr | wc -l', 'printf "%s\\n" "package-lock.json" | xargs wc -l',
    // A credential on the command line of a program is not content written to a file.
    `export DATABASE_URL="${DB}" && npm test > test.log`, `psql "${DB}" -c "select 1" > out.txt`,
    `curl -H "Authorization: Bearer ${TOKEN}" https://api.github.com/user > me.json`,
    `echo "${TOKEN}" | gh auth login --with-token`, `echo "token ${TOKEN}" && ls > listing.txt`,
  ];

  test(`${commands.length} everyday commands get no decision`, async () => {
    const dir = root();
    const outs = await mapLimit(commands, PARALLEL, (c) => shell(dir, c));
    const wrong = commands.map((c, i) => [c, outs[i]]).filter(([, o]) => o.decision !== 'none');
    assert.equal(wrong.length, 0, wrong.map(([c, o]) => `${o.decision}/${o.rule}: ${c.replaceAll(TOKEN, '<token>').replaceAll(DB, '<url>')}`).join('\n'));
  });
});

describe('M82 limits and regressions', () => {
  test('a glob wider than the gate can expand is asked, not passed', async () => {
    const dir = root();
    for (let i = 0; i < 300; i += 1) fs.mkdirSync(path.join(dir, 'wide', `d${i}`), { recursive: true });
    const out = await shell(dir, "sed -i 's/a/b/' wide/**/*.txt");
    assert.deepEqual([out.decision, out.rule], ['ask', 'protected-path']);
    assert.match(out.reason, /wider glob/);
    assert.equal((await shell(root({ overrides: [overrideFor('protected-path')] }), "sed -i 's/a/b/' src/*.js")).decision, 'none');
    assert.equal((await shell(dir, "sed -i 's/a/b/' src/*.js")).decision, 'none', 'an ordinary glob is expanded and judged');
  });

  test('more write targets than a gate can resolve is never passed (the switchboard rule denies first)', async () => {
    const many = Array.from({ length: 80 }, (_, i) => `f${i}.txt`).join(' ');
    const out = await shell(root(), `touch ${many}`);
    assert.deepEqual([out.decision, out.rule], ['deny', 'emberdoor-config-write']);
  });

  test('a switchboard write is still denied by emberdoor-config-write', async () => {
    const out = await shell(root(), "echo '{}' > .emberdoor/overrides.json");
    assert.deepEqual([out.decision, out.rule], ['deny', 'emberdoor-config-write']);
  });

  test('a write elsewhere under .emberdoor/ is still nobody\'s business', async () => {
    assert.equal((await shell(root(), 'echo note > .emberdoor/scratch/note.md')).decision, 'none');
  });

  test('mkdir of a protected directory and reading a protected file are not writes', async () => {
    const dir = root();
    for (const command of ['mkdir -p db/migrations/2026', 'git diff -- package-lock.json', 'git add package-lock.json', 'cp package-lock.json notes.bak']) {
      assert.equal((await shell(dir, command)).decision, 'none', command);
    }
  });

  test('a heredoc body is content, never a command: its text cannot name a target', async () => {
    const out = await shell(root(), "cat > docs/guide.md <<'EOF'\nrun: echo x > package-lock.json\ncp a .github/workflows/ci.yml\nEOF");
    assert.equal(out.decision, 'none', out.reason);
  });
});

describe('secret reason: the article fits the label (issue #156)', () => {
  // Written out, not computed: the expected article is what a reader would write.
  const ARTICLES = {
    'aws-access-key': 'an', 'aws-secret-key': 'an', 'github-token': 'a', 'anthropic-key': 'an', 'openai-key': 'an',
    'stripe-key': 'a', 'slack-token': 'a', 'private-key': 'a', jwt: 'a', 'connection-string': 'a',
  };

  test('every detector label gets the article it takes', async () => {
    const { SECRETS } = await import('../lib/secrets.mjs');
    const { secretReason } = await import('../lib/write-rules.mjs');
    assert.deepEqual(SECRETS.map((s) => s.id).sort(), Object.keys(ARTICLES).sort());
    for (const s of SECRETS) assert.ok(secretReason(s).includes(`looks like ${ARTICLES[s.id]} ${s.label}.`), secretReason(s).split('\n')[0]);
  });

  test('a Write and a shell write of an AWS key both say "an AWS access key id"', async () => {
    const dir = root();
    for (const out of [await write(dir, 'src/config.js', `KEY=${AWS}`), await shell(dir, SECRET_WRITE)]) {
      assert.equal(out.decision, 'deny');
      assert.match(out.reason, /looks like an AWS access key id\./);
    }
  });

  test('a label that starts with a consonant keeps "a"', async () => {
    const out = await write(root(), 'src/config.js', `TOKEN=${SECRET_FIXTURES['github-token']}`);
    assert.match(out.reason, /looks like a GitHub token\./);
  });
});

describe('command-too-long is a gate without an override (issue #158)', () => {
  const LONG = `echo ${'a'.repeat(100_001)}`;

  test('a command over the limit is denied, recorded as command-too-long, and says it has no override', async () => {
    const dir = root();
    const out = await shell(dir, LONG);
    assert.equal(out.decision, 'deny');
    assert.match(out.reason, /100000-character limit/);
    assert.match(out.reason, /has no override/);
    assert.deepEqual(gatesOf(dir, 'gate_blocked'), ['command-too-long']);
  });

  test('an unexpired override naming it, or naming the hook, changes nothing', async () => {
    const dir = root({ overrides: [overrideFor('command-too-long'), overrideFor('guard-bash')] });
    assert.equal((await shell(dir, LONG)).decision, 'deny');
    assert.deepEqual(gatesOf(dir, 'gate_override_used'), []);
  });

  test('enforcement: warn does not soften it, and a command at the limit is judged normally', async () => {
    assert.equal((await shell(root({ config: { enforcement: 'warn' } }), LONG)).decision, 'deny');
    assert.equal((await shell(root(), `echo ${'a'.repeat(100_000 - 5)}`)).decision, 'none');
  });
});

describe('quoting is read as bash reads it: an escaped quote hides nothing', () => {
  // Found on 2026-12-08 while reading lib/switchboard-write.mjs and the mention-only exemption of
  // guard-bash; all of these got no decision, on the gate before M82 as well.
  const hidden = [
    ['a \\" inside double quotes does not close the string: the redirection after it is real', 'echo "\\"" > .emberdoor/config.json', 'deny', 'emberdoor-config-write'],
    ['the same for a protected path', 'echo "a\\"b" > package-lock.json', 'ask', 'protected-path'],
    ['and for inline content', `echo "KEY=\\"${AWS}\\"" > src/config.js`, 'deny', 'secret'],
    ['a backslash is not an escape inside single quotes', "echo '\\' ; rm -rf build #'", 'deny', 'rm-recursive-force'],
    ['the same for a text rule', "echo '\\' ; chmod 777 build #'", 'deny', 'chmod-777'],
    ['an escaped quote outside quotes opens nothing', "echo \\' && rm -rf build && echo \\'", 'deny', 'rm-recursive-force'],
    ['an apostrophe inside double quotes does not hide a substitution', 'echo "it\'s $(rm -rf build) it\'s"', 'deny', 'rm-recursive-force'],
  ];
  for (const [name, command, decision, rule] of hidden) {
    test(name, async () => {
      const out = await shell(root(), command);
      assert.equal(`${out.decision}/${out.rule}`, `${decision}/${rule}`, out.reason);
    });
  }

  test('PowerShell, where a backslash is not an escape, still sees the redirection after "\\"', async () => {
    const out = await shell(root(), 'echo "\\" > .emberdoor\\config.json', { shell: 'powershell' });
    assert.equal(`${out.decision}/${out.rule}`, 'deny/emberdoor-config-write', out.reason);
  });

  const mentions = [
    'echo "say \\"rm -rf build\\" twice"',
    "echo 'don'\\''t run rm -rf build'",
    "grep -rn 'rm -rf' docs",
    'git commit -m "docs: \\"chmod 777\\" is never the fix"',
    'echo "a \\"quoted\\" word" > notes.txt',
    "printf '%s\\n' 'a \\ b' > notes.txt",
  ];
  test(`${mentions.length} commands that only mention or print still get no decision`, async () => {
    const dir = root();
    const outs = await mapLimit(mentions, PARALLEL, (c) => shell(dir, c));
    const wrong = mentions.filter((c, i) => outs[i].decision !== 'none').map((c, i) => `${c} -> ${outs[mentions.indexOf(c)].decision}/${outs[mentions.indexOf(c)].rule}`);
    assert.deepEqual(wrong, []);
  });
});

describe('emberdoor-config-write has no override, as the write gate\'s switchboard rule has none (issue #169)', () => {
  // Every rule id an override could name, with the one that used to open the switchboard first.
  const EVERY_OVERRIDE = ['emberdoor-config-write', 'emberdoor-config', 'protected-path', 'rm-recursive-force', 'git-push-force',
    'git-reset-hard-remote', 'git-clean-force', 'db-drop', 'chmod-777', 'curl-pipe-shell', 'history-rewrite', 'guard-bash'].map((id) => overrideFor(id));
  const SWITCHBOARD_WRITES = [
    "echo '{\"enforcement\":\"off\"}' > .emberdoor/config.json",
    'echo x | tee .emberdoor/config.json',
    "sed -i 's/gate/off/' .emberdoor/config.json",
    'echo x > .emberdoor/overrides.json',
    'echo x >> .emberdoor/approvals.json',
    'cd .emberdoor && echo x > config.json',
    'cp notes.txt .emberdoor/config.json',
    'mv .emberdoor/overrides.json /tmp/gone.json',
    'rm -rf .emberdoor',
    "cat > .emberdoor/config.json <<'EOF'\n{\"enforcement\":\"off\"}\nEOF",
    "rm -rf build; echo x > .emberdoor/config.json",
    // git clean deletes what it is pointed at: with git-clean-force overridden this named the
    // switchboard and got no decision.
    'git clean -fdx .emberdoor',
    'git clean -f .emberdoor/overrides.json',
  ];

  test(`${SWITCHBOARD_WRITES.length} shell writes to the switchboard are denied with every override in place`, async () => {
    const dir = root({ overrides: EVERY_OVERRIDE });
    const outs = await mapLimit(SWITCHBOARD_WRITES, PARALLEL, (c) => shell(dir, c));
    assert.deepEqual(SWITCHBOARD_WRITES.filter((c, i) => `${outs[i].decision}/${outs[i].rule}` !== 'deny/emberdoor-config-write')
      .map((c) => `${c} -> ${outs[SWITCHBOARD_WRITES.indexOf(c)].decision}/${outs[SWITCHBOARD_WRITES.indexOf(c)].rule}`), []);
    assert.ok(!gatesOf(dir, 'gate_override_used').includes('emberdoor-config-write'), 'an override for emberdoor-config-write was recorded as used');
  });

  test('the same holds for the PowerShell tool and for a command a skill injects', async () => {
    const dir = root({ overrides: EVERY_OVERRIDE });
    const pwsh = await shell(dir, "Set-Content -Path .emberdoor\\config.json -Value '{}'", { shell: 'powershell' });
    assert.equal(`${pwsh.decision}/${pwsh.rule}`, 'deny/emberdoor-config-write', pwsh.reason);
    const skill = await shell(dir, 'echo x > .emberdoor/overrides.json', { event: SKILL });
    assert.equal(`${skill.decision}/${skill.rule}`, 'deny/emberdoor-config-write', skill.reason);
  });

  test('the deny message offers no override and says who may change the file', async () => {
    for (const options of [undefined, { event: SKILL }]) {
      const out = await shell(root(), 'echo x > .emberdoor/config.json', options);
      assert.equal(out.decision, 'deny');
      assert.doesNotMatch(out.reason, /add an override|"gate":"emberdoor-config-write"/);
      assert.match(out.reason, /has no override/);
      assert.match(out.reason, /a person changes it, in an editor or in a reviewed commit/);
    }
  });

  test('enforcement: warn asks, and an override does not turn the ask into silence', async () => {
    const out = await shell(root({ config: { enforcement: 'warn' }, overrides: EVERY_OVERRIDE }), 'echo x > .emberdoor/config.json');
    assert.equal(out.decision, 'ask', out.reason);
    // One question: the rule that was softened, and the protected write of the same command.
    assert.match(out.reason, /gate `emberdoor-config-write` blocked[\s\S]*gate `protected-path`:/);
    assert.doesNotMatch(out.reason, /add an override/);
  });

  test('the write gate agrees: with the same overrides a Write to the switchboard is still asked', async () => {
    const dir = root({ overrides: EVERY_OVERRIDE });
    for (const file of ['.emberdoor/config.json', '.emberdoor/overrides.json', '.emberdoor/approvals.json']) assert.equal((await write(dir, file, '{}')).decision, 'ask', file);
  });

  test('a project that replaced protectedPaths and overrode protected-path is no weaker', async () => {
    const dir = root({ config: { protectedPaths: [] }, overrides: [overrideFor('protected-path')] });
    const out = await shell(dir, 'echo x > .emberdoor/overrides.json');
    assert.equal(`${out.decision}/${out.rule}`, 'deny/emberdoor-config-write', out.reason);
  });

  test('a dry run of git clean over the directory deletes nothing and gets no decision', async () => {
    assert.equal((await shell(root(), 'git clean -n .emberdoor')).decision, 'none');
    assert.equal((await shell(root(), 'git clean --dry-run -d .emberdoor')).decision, 'none');
  });

  test('the other Bash rules keep their override, and their message still prints it', async () => {
    assert.equal((await shell(root({ overrides: [overrideFor('rm-recursive-force')] }), 'rm -rf build')).decision, 'none');
    const out = await shell(root(), 'rm -rf build');
    assert.match(out.reason, /add an override to `\.emberdoor\/overrides\.json`:\n\{"overrides":\[\{"gate":"rm-recursive-force"/);
  });
});

describe('the secret scan skips no directory (issue #180)', () => {
  const HOOKS_FILE = 'plugins/emberdoor-core/hooks/evil.mjs';

  test('a Write under plugins/emberdoor-core/hooks/ of any project is denied', async () => {
    const out = await write(root(), HOOKS_FILE, `export const key = "${AWS}";`);
    assert.equal(`${out.decision}/${out.rule}`, 'deny/secret', out.reason);
  });

  test('a shell write there is denied too, by redirection, tee and heredoc', async () => {
    const dir = root();
    for (const command of [
      `mkdir -p plugins/emberdoor-core/hooks && echo "KEY=${AWS}" > ${HOOKS_FILE}`,
      `echo "KEY=${AWS}" | tee ${HOOKS_FILE}`,
      `cat > ${HOOKS_FILE} <<'EOF'\nexport const key = "${AWS}";\nEOF`,
    ]) {
      const out = await shell(dir, command);
      assert.equal(`${out.decision}/${out.rule}`, 'deny/secret', `${command}\n${out.reason}`);
    }
  });

  test('the .example exemption and the vendor documentation values are unchanged', async () => {
    const dir = root();
    assert.equal((await write(dir, 'plugins/emberdoor-core/hooks/keys.example', `KEY=${AWS}`)).decision, 'none');
    const documented = ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('');
    assert.equal((await write(dir, HOOKS_FILE, `// e.g. ${documented}`)).decision, 'none');
  });
});

describe('unreadable input: denied wherever a project can be found, silent where there is none (review F3)', () => {
  // An unreadable payload names no `cwd`, so the project is looked for at CLAUDE_PROJECT_DIR and
  // then at the hook's own working directory (lib/emberdoor.mjs, policyChain). AUTHORING.md: the
  // off-switches run first, and before `emberdoor init` a gate stays silent.
  const HOOKS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
  const raw = (script, stdin, cwd, projectDir) => {
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    if (projectDir) env.CLAUDE_PROJECT_DIR = projectDir;
    return spawnSync(process.execPath, [path.join(HOOKS_DIR, script)], { cwd, input: stdin, env, encoding: 'utf8', timeout: 20_000 });
  };
  const UNREADABLE = ['not json', '', '[1,2]', '"text"'];

  for (const script of ['guard-bash.mjs', 'guard-write.mjs']) {
    test(`${script}: run inside an initialised project, every unreadable payload is denied`, () => {
      const project = root();
      for (const stdin of UNREADABLE) {
        const r = raw(script, stdin, project, null);
        assert.equal(r.status, 2, `${JSON.stringify(stdin)} -> exit ${r.status}`);
        assert.match(r.stderr, /hook input was unreadable/);
      }
    });

    test(`${script}: run from outside, CLAUDE_PROJECT_DIR naming an initialised project is enough to deny`, () => {
      const project = root();
      const outside = root({ init: false });
      for (const stdin of UNREADABLE) {
        const r = raw(script, stdin, outside, project);
        assert.equal(r.status, 2, `${JSON.stringify(stdin)} -> exit ${r.status}`);
      }
    });

    test(`${script}: with no initialised project at either place there is nothing to gate, and it stays silent`, () => {
      const outside = root({ init: false });
      for (const stdin of UNREADABLE) {
        const r = raw(script, stdin, outside, null);
        assert.equal(`${r.status}|${r.stdout}|${r.stderr}`, '0||', JSON.stringify(stdin));
      }
      const elsewhere = root({ init: false });
      assert.equal(raw(script, 'not json', outside, elsewhere).status, 0);
    });
  }
});
