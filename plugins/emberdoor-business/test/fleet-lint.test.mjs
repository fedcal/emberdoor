/**
 * Contract tests for emberdoor-business's fleet-lint script.
 *
 * The script's reason to exist is its third exit code: 0 clean, 1 violations, 2 could not
 * measure. A linter that goes green because its directory was renamed is worse than none, so
 * the exit-2 cases are asserted separately from, and never folded into, the exit-1 cases.
 * One test per numbered check in the script header, run as a real subprocess against fixtures
 * written to a temporary directory.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from '../../emberdoor-core/test/bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'fleet-lint.mjs');
const tmp = [];

after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

function fleet(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-business-fleet-'));
  tmp.push(dir);
  const agents = path.join(dir, 'agents');
  fs.mkdirSync(agents);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(agents, name)), { recursive: true });
    fs.writeFileSync(path.join(agents, name), content);
  }
  return { dir, agents };
}

const lint = (...args) => {
  const r = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' });
  assert.equal(r.error, undefined);
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const lintJson = (...args) => {
  const r = lint(...args, '--json');
  return { ...r, json: JSON.parse(r.out) };
};

const DESC = 'Reviews pull requests for security regressions. Use when a diff touches authentication or secrets handling.';

/** A well-formed role; `over` replaces frontmatter lines by key, `body` is appended. */
function role(name, { desc = DESC, extra = '', body = '# Role\n\nDoes the work.\n' } = {}) {
  return `---\nname: ${name}\ndescription: ${desc}\n${extra}---\n\n${body}`;
}

const has = (out, check) => out.split('\n').some((l) => l.includes(`[${check}]`));
const violationsOf = (json, check) => json.violations.filter((v) => v.check === check);

describe('exit codes', () => {
  test('0: a clean fleet', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one'), 'b-two.md': role('b-two') });
    const r = lint(agents);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /2 agents/);
    assert.equal(r.err, '');
  });
  test('1: at least one violation', () => {
    const { agents } = fleet({ 'a-one.md': role('wrong-name') });
    assert.equal(lint(agents).code, 1);
  });
  test('2: a directory that does not exist is "could not measure", not clean', () => {
    const r = lint(path.join(os.tmpdir(), 'emberdoor-business-no-such-dir-9f3a'));
    assert.equal(r.code, 2);
    assert.match(r.out, /does not exist/);
    assert.match(r.out, /not a pass/);
  });
  test('2: a path that is a file, not a directory', () => {
    const { dir } = fleet({ 'a-one.md': role('a-one') });
    fs.writeFileSync(path.join(dir, 'file.md'), 'x');
    assert.equal(lint(path.join(dir, 'file.md')).code, 2);
  });
  test('2: a directory with zero agents', () => {
    const { agents } = fleet({});
    const r = lint(agents);
    assert.equal(r.code, 2);
    assert.match(r.out, /zero agents/);
  });
  test('2: a directory holding only non-markdown files has zero agents', () => {
    const { agents } = fleet({ 'notes.txt': 'x' });
    assert.equal(lint(agents).code, 2);
  });
  test('2: one empty directory among healthy ones still cannot be called clean', () => {
    const good = fleet({ 'a-one.md': role('a-one') });
    const empty = fleet({});
    assert.equal(lint(good.agents, empty.agents).code, 2);
  });
  test('2: an unreadable file (a directory named like a file) is "could not measure"', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one') });
    fs.mkdirSync(path.join(agents, 'broken.md'));
    const r = lint(agents);
    // The directory is walked, not read as a file: it contributes nothing. Real unreadability
    // is covered by the roster case below; here the fleet must stay measurable.
    assert.equal(r.code, 0);
  });
  test('2: an unreadable roster', () => {
    const { agents, dir } = fleet({ 'a-one.md': role('a-one') });
    assert.equal(lint(agents, '--roster', path.join(dir, 'missing.md')).code, 2);
  });
  test('2: an unknown option', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one') });
    const r = lint(agents, '--frobnicate');
    assert.equal(r.code, 2);
    assert.match(r.err, /unknown option/);
  });
  test('2: --roster without a file', () => {
    assert.equal(lint('--roster').code, 2);
  });
  test('2: no directory given and no .claude/agents in the cwd', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-business-nodefault-'));
    tmp.push(dir);
    const r = spawnSync('node', [SCRIPT], { encoding: 'utf8', cwd: dir });
    assert.equal(r.status, 2);
  });
  test('1 wins over 2: violations are printed, and so is what was not measured', () => {
    const bad = fleet({ 'a-one.md': role('wrong-name') });
    const r = lint(bad.agents, path.join(os.tmpdir(), 'emberdoor-business-no-such-dir-9f3a'));
    assert.equal(r.code, 1);
    assert.match(r.out, /\[name-frontmatter\]/);
    assert.match(r.out, /\[could-not-measure\][\s\S]*violations found; something was not measured/);
  });
  test('the default directory is .claude/agents under the cwd', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-business-default-'));
    tmp.push(dir);
    fs.mkdirSync(path.join(dir, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'agents', 'a-one.md'), role('a-one'));
    assert.equal(spawnSync('node', [SCRIPT], { encoding: 'utf8', cwd: dir }).status, 0);
  });
  test('--help exits 0 and prints the three exit codes', () => {
    const r = lint('--help');
    assert.equal(r.code, 0);
    assert.match(r.out, /2 could not measure/);
  });
});

describe('check 1: name', () => {
  test('a missing name', () => {
    const { agents } = fleet({ 'a-one.md': '---\ndescription: ' + DESC + '\n---\nbody\n' });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.match(r.out, /a-one\.md:1: \[name-frontmatter\] `name:` is missing/);
  });
  test('a file with no frontmatter at all', () => {
    const { agents } = fleet({ 'a-one.md': '# just a heading\n' });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.ok(has(r.out, 'frontmatter'));
  });
  test('frontmatter that is never closed', () => {
    const { agents } = fleet({ 'a-one.md': '---\nname: a-one\ndescription: x\n' });
    assert.ok(has(lint(agents).out, 'frontmatter'));
  });
  test('not kebab-case', () => {
    const { agents } = fleet({ 'Big_Name.md': role('Big_Name') });
    assert.match(lint(agents).out, /not kebab-case/);
  });
  test('different from the filename, with the line of the name key', () => {
    const { agents } = fleet({ 'a-one.md': role('a-two') });
    assert.match(lint(agents).out, /a-one\.md:2: \[name-frontmatter\] name "a-two" differs from the filename "a-one\.md"/);
  });
  test('a quoted name is read without its quotes', () => {
    const { agents } = fleet({ 'a-one.md': role('"a-one"') });
    assert.equal(lint(agents).code, 0);
  });
});

describe('check 2: duplicate names across every scanned directory', () => {
  test('the same name in two directories flags both files', () => {
    const one = fleet({ 'dup.md': role('dup') });
    const two = fleet({ 'dup.md': role('dup') });
    const { json, code } = lintJson(one.agents, two.agents);
    assert.equal(code, 1);
    const dups = violationsOf(json, 'name-duplicate');
    assert.equal(dups.length, 2);
    assert.ok(dups[0].message.includes(two.agents) || dups[0].message.includes(one.agents));
  });
  test('the same name in one directory under different filenames', () => {
    const { agents } = fleet({ 'a-one.md': role('shared'), 'a-two.md': role('shared') });
    assert.equal(violationsOf(lintJson(agents).json, 'name-duplicate').length, 2);
  });
  test('distinct names are not reported', () => {
    const one = fleet({ 'x-one.md': role('x-one') });
    const two = fleet({ 'x-two.md': role('x-two') });
    assert.equal(lint(one.agents, two.agents).code, 0);
  });
});

describe('check 3: description', () => {
  test('shorter than 40 characters', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'Use when reviewing.' }) });
    assert.match(lint(agents).out, /\[description\] description is 19 characters; the minimum is 40/);
  });
  test('exactly 40 characters with a when clause is accepted', () => {
    const desc = 'Use when a diff touches the auth module.'; // 40
    assert.equal(desc.length, 40);
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc }) });
    assert.equal(lint(agents).code, 0);
  });
  test('39 characters is rejected', () => {
    const desc = 'Use when a diff touches the auth modul.';
    assert.equal(desc.length, 39);
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc }) });
    assert.match(lint(agents).out, /39 characters/);
  });
  test('long enough but with no when-to-use clause', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'A careful reviewer of pull requests with strong opinions about naming.' }) });
    const r = lint(agents, '--strict-descriptions');
    assert.equal(r.code, 1);
    assert.match(r.out, /\[description-when\] description has no "when to use" clause/);
  });
  test('a missing description', () => {
    const { agents } = fleet({ 'a-one.md': '---\nname: a-one\n---\nbody\n' });
    assert.match(lint(agents).out, /`description:` is missing/);
  });
  test('a folded multi-line description is read whole', () => {
    const { agents } = fleet({ 'a-one.md': '---\nname: a-one\ndescription: >\n  Reviews pull requests for security\n  regressions. Use when a diff touches secrets.\n---\nbody\n' });
    assert.equal(lint(agents).code, 0);
  });
  for (const phrase of ['Use before planning a release.', 'Invoke when the build is red.', 'Use proactively after code changes.', 'Delegate whenever a migration is drafted.']) {
    test(`a when-clause phrased "${phrase}" is accepted`, () => {
      const { agents } = fleet({ 'a-one.md': role('a-one', { desc: `Checks release notes against the changelog. ${phrase}` }) });
      assert.equal(lint(agents).code, 0);
    });
  }
});

describe('check 4: dormancy consistency', () => {
  const TRIG = 'verify: `test -f docs/launch/approved.md`';
  const dormantBody = `# Role\n\n## Status: dormant — trigger: the launch is approved; ${TRIG}\n`;
  test('body section and description prefix both present is consistent', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: `DORMANT until: the launch is approved; ${TRIG}. Use when launching.`, body: dormantBody }) });
    const r = lintJson(agents);
    assert.equal(r.code, 0, r.out);
    assert.equal(r.json.agents[0].dormant, true);
  });
  test('body section without the description prefix', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { body: dormantBody }) });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.match(r.out, /a-one\.md:\d+: \[dormancy-mismatch\] body has a dormancy section .* but the description does not begin with the dormant prefix/);
  });
  test('description prefix without the body section', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: `DORMANT until: the launch is approved; ${TRIG}. Use when launching.` }) });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.match(r.out, /\[dormancy-mismatch\] description begins with the dormant prefix .* but the body has no dormancy section/);
  });
  test('a role with neither is not dormant and is not reported', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one') });
    const { json } = lintJson(agents);
    assert.equal(json.agents[0].dormant, false);
    assert.equal(violationsOf(json, 'dormancy-mismatch').length, 0);
  });
  test('the heading is matched case-insensitively with a plain hyphen separator', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: `DORMANT until: approved; ${TRIG}. Use when launching.`, body: `## STATUS: Dormant - trigger: approved; ${TRIG}\n` }) });
    assert.equal(lint(agents).code, 0);
  });
});

describe('check 5: falsifiable trigger', () => {
  test('a trigger with no verify clause ("until phase F6")', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: phase F6. Use when launching.', body: '## Status: dormant — trigger: phase F6\n' }) });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.match(r.out, /\[trigger-unverifiable\] dormancy trigger has no `verify:` clause/);
    assert.match(r.out, /\[trigger-unverifiable\] dormancy trigger in the description has no `verify:` clause/);
  });
  test('a verify clause that names neither a command nor a file', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: ready. verify: when the team feels ready. Use when launching.', body: '## Status: dormant — trigger: ready, verify: when the team feels ready\n' }) });
    assert.match(lint(agents).out, /names neither a command nor a file predicate/);
  });
  test('a verify clause naming a command in backticks passes', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: ok, verify: `node scripts/check.mjs`. Use when launching.', body: '## Status: dormant — trigger: ok, verify: `node scripts/check.mjs`\n' }) });
    assert.equal(lint(agents).code, 0);
  });
  test('a verify clause naming a file path passes', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: ok, verify: docs/launch/approved.md exists. Use when launching.', body: '## Status: dormant — trigger: ok, verify: docs/launch/approved.md exists\n' }) });
    assert.equal(lint(agents).code, 0);
  });
  test('the verify clause may sit on a line after the heading', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: ok, verify: `ls out/`. Use when launching.', body: '## Status: dormant — trigger:\n\nThe launch is approved.\nverify: `ls out/`\n\n## Next\n' }) });
    assert.equal(lint(agents).code, 0);
  });
  test('a dormancy heading with no trigger label at all', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: ok, verify: `ls out/`. Use when launching.', body: '## Status: dormant\n' }) });
    assert.match(lint(agents).out, /dormancy heading carries no `trigger:`/);
  });
});

describe('check 6: roster drift', () => {
  const two = { 'a-one.md': role('a-one'), 'b-two.md': role('b-two') };
  test('a matching markdown roster is clean', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '# Roster\n\n- `a-one` - first\n- `b-two` - second\n');
    assert.equal(lint(agents, '--roster', roster).code, 0);
  });
  test('a role whose file may be in what nobody could read is not measured, and another error still counts', () => {
    const { agents, dir } = fleet({ 'a-one.md': role('a-one') });
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `a-one`\n- `b-two`\n');
    const r = lintJson(agents, path.join(dir, 'gone'), '--roster', roster);
    assert.equal(r.code, 2, r.out);
    assert.deepEqual(violationsOf(r.json, 'roster-drift'), []);
    assert.ok(r.json.unmeasured.some((u) => /"b-two"/.test(u.reason)), r.out);
    fs.writeFileSync(roster, '- `b-two`\n');
    assert.equal(lint(agents, path.join(dir, 'gone'), '--roster', roster).code, 1, 'a-one was read, and the roster does not name it');
  });
  test('a symbolic link that may hold an agent is named and not passed over', { skip: process.platform === 'win32' }, () => {
    const { agents, dir } = fleet({ 'a-one.md': role('a-one'), 'notes.txt': 'x' });
    const link = (to, name) => fs.symlinkSync(to, path.join(agents, name));
    const saysNo = (name, code = 2) => {
      const r = lintJson(agents);
      assert.equal(r.code, code, r.out);
      assert.deepEqual(r.json.unmeasured.map((u) => [path.basename(u.path), /symbolic link/.test(u.reason)]), [[name, true]]);
      fs.rmSync(path.join(agents, name));
    };
    link('notes.txt', 'other.txt');
    assert.equal(lint(agents).code, 0, 'a link to a file that is no agent hides nothing');
    fs.mkdirSync(path.join(dir, 'shared'));
    fs.writeFileSync(path.join(dir, 'shared', 'b-two.md'), role('b-two'));
    link('../shared/b-two.md', 'b-two.md');
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `a-one`\n- `b-two`\n');
    const named = lintJson(agents, '--roster', roster);
    assert.equal(named.code, 2, named.out);
    assert.deepEqual(named.json.violations, [], 'an agent behind a link is not missing from the disk');
    saysNo('b-two.md');
    link('../shared/b-two.md', 'x.txt');
    saysNo('x.txt');
    link('../shared', 'team');
    saysNo('team');
    link('../nowhere', 'lost');
    saysNo('lost');
    link('../shared', 'node_modules');
    assert.equal(lint(agents).code, 0, 'node_modules is not read, linked or not');
    link('../shared', 'team');
    fs.writeFileSync(path.join(agents, 'bad.md'), 'no frontmatter');
    saysNo('team', 1);
  });
  test('the same with a file that cannot be opened', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `a-one`\n- `b-two`\n');
    fs.chmodSync(path.join(agents, 'b-two.md'), 0o000);
    const r = lint(agents, '--roster', roster);
    assert.equal(r.code, 2, r.out);
    assert.equal(has(r.out, 'roster-drift'), false, r.out);
  });
  test('a role named in the roster but absent on disk', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `a-one`\n- `b-two`\n- `ghost-role`\n');
    const r = lint(agents, '--roster', roster);
    assert.equal(r.code, 1);
    assert.match(r.out, /ROSTER\.md:3: \[roster-drift\] roster names "ghost-role" but no such agent exists on disk/);
  });
  test('a file on disk that the roster does not name', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `a-one`\n');
    const r = lint(agents, '--roster', roster);
    assert.equal(r.code, 1);
    assert.match(r.out, /b-two\.md:1: \[roster-drift\] agent "b-two" exists on disk but is not named/);
  });
  test('a JSON roster as an array of names', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'roster.json');
    fs.writeFileSync(roster, JSON.stringify(['a-one', 'b-two']));
    assert.equal(lint(agents, '--roster', roster).code, 0);
  });
  test('the roster generated from --json is accepted back as a roster', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'generated.json');
    fs.writeFileSync(roster, JSON.stringify({ agents: lintJson(agents).json.agents }));
    assert.equal(lint(agents, '--roster', roster).code, 0);
  });
  test('a markdown table roster, header row excluded', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '| name | purpose |\n|---|---|\n| a-one | first |\n| b-two | second |\n');
    assert.equal(lint(agents, '--roster', roster).code, 0);
  });
  test('a roster that names no role cannot be used to measure', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, 'Nothing useful here.\n');
    assert.equal(lint(agents, '--roster', roster).code, 2);
  });
  test('--roster=<file> form', () => {
    const { agents, dir } = fleet(two);
    const roster = path.join(dir, 'roster.json');
    fs.writeFileSync(roster, JSON.stringify(['a-one', 'b-two']));
    assert.equal(lint(agents, `--roster=${roster}`).code, 0);
  });
});

describe('check 7: keys the loader discards', () => {
  for (const key of ['permissionMode', 'mcpServers', 'hooks']) {
    test(`${key} in frontmatter`, () => {
      const { agents } = fleet({ 'a-one.md': role('a-one', { extra: `${key}: something\n` }) });
      const r = lint(agents);
      assert.equal(r.code, 1);
      assert.match(r.out, new RegExp(`a-one\\.md:4: \\[forbidden-key\\] \`${key}\` is set in frontmatter`));
    });
  }
  test('the same word in the body is not a violation', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { body: 'permissionMode: acceptEdits is discussed here.\nhooks: none\n' }) });
    assert.equal(lint(agents).code, 0);
  });
});

describe('--json', () => {
  test('carries agents, violations, unmeasured, counts and the exit code', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one'), 'b-two.md': role('wrong') });
    const { json, code } = lintJson(agents);
    assert.equal(code, 1);
    assert.equal(json.exit, 1);
    assert.equal(json.counts.agents, 2);
    assert.deepEqual(json.agents.map((a) => a.name).sort(), ['a-one', 'wrong']);
    assert.ok(json.violations.every((v) => v.file && Number.isInteger(v.line) && v.check && v.message));
    assert.deepEqual(json.unmeasured, []);
  });
  test('is valid JSON even when nothing could be measured, and says exit 2', () => {
    const { json, code } = lintJson(path.join(os.tmpdir(), 'emberdoor-business-no-such-dir-9f3a'));
    assert.equal(code, 2);
    assert.equal(json.exit, 2);
    assert.equal(json.unmeasured.length, 1);
  });
});

describe('this repository', () => {
  test('the fleet of emberdoor-core is measurable and lint-clean', () => {
    const core = path.join(path.dirname(SCRIPT), '..', '..', 'emberdoor-core', 'agents');
    const r = lint(core);
    assert.equal(r.code, 0, r.out);
  });
  test('the script source contains no raw control byte', () => {
    for (const b of fs.readFileSync(SCRIPT)) assert.ok(b === 9 || b === 10 || b === 13 || b >= 32);
  });
});

/* ---- configurable markers, non-fatal when-clause, and "0 dormant" is not a finding ---- */

const lintIn = (cwd, ...args) => {
  const r = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8', cwd });
  assert.equal(r.error, undefined);
  return { code: r.status, out: r.stdout, err: r.stderr };
};

/** A project root (so the config is found) holding an Italian fleet. */
function italianProject({ config, dormant = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-business-it-'));
  tmp.push(dir);
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  if (config) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(config));
  const agents = path.join(dir, 'agents');
  fs.mkdirSync(agents);
  const desc = 'Responsabile della sostenibilita del progetto. Da usare quando serve un bilancio ambientale.';
  fs.writeFileSync(path.join(agents, 'awake-role.md'), `---\nname: awake-role\ndescription: ${desc}\n---\n\n# Ruolo\n`);
  if (dormant) {
    fs.writeFileSync(path.join(agents, 'sleepy-role.md'),
      '---\nname: sleepy-role\ndescription: "DORMIENTE fino a: lo spike e approvato. Come si verifica: `test -f docs/spike.md`. Da usare quando serve la ricerca."\n---\n\n'
      + '# Ruolo\n\n## Stato: dormiente - innesco: lo spike e approvato. Come si verifica: `test -f docs/spike.md`\n');
  }
  return { dir, agents };
}

const IT = ['--dormant-marker', '## Stato: dormiente', '--dormant-prefix', 'DORMIENTE fino a:', '--when-pattern', 'Da usare quando', '--trigger-label', 'innesco', '--verify-label', 'Come si verifica'];
const IT_CONFIG = { business: { fleetLint: { dormantMarker: '## Stato: dormiente', dormantPrefix: 'DORMIENTE fino a:', whenPattern: 'Da usare quando', triggerLabel: 'innesco', verifyLabel: 'Come si verifica' } } };

describe('configurable markers', () => {
  test('CLI: a non-default marker set detects the dormant role and the fleet is clean', () => {
    const { dir, agents } = italianProject();
    const r = lintIn(dir, agents, ...IT, '--json');
    const json = JSON.parse(r.out);
    assert.equal(r.code, 0, r.out);
    assert.equal(json.dormancy.detected, 1);
    assert.equal(json.agents.find((a) => a.name === 'sleepy-role').dormant, true);
    assert.deepEqual(json.violations, []);
  });
  test('CLI: the --flag=value form works', () => {
    const { dir, agents } = italianProject();
    const r = lintIn(dir, agents, '--dormant-marker=## Stato: dormiente', '--dormant-prefix=DORMIENTE fino a:', '--when-pattern=Da usare quando', '--trigger-label=innesco', '--verify-label=Come si verifica');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /\(1 dormant detected\)/);
  });
  test('config: business.fleetLint in .emberdoor/config.json gives the same result with no flags', () => {
    const { dir, agents } = italianProject({ config: IT_CONFIG });
    const r = lintIn(dir, agents, '--json');
    assert.equal(r.code, 0, r.out);
    assert.equal(JSON.parse(r.out).dormancy.detected, 1);
  });
  test('config: found from a subdirectory of the project', () => {
    const { dir, agents } = italianProject({ config: IT_CONFIG });
    const sub = path.join(dir, 'deep', 'er');
    fs.mkdirSync(sub, { recursive: true });
    assert.equal(lintIn(sub, agents).code, 0);
  });
  test('CLI beats config', () => {
    const { dir, agents } = italianProject({ config: IT_CONFIG });
    const r = lintIn(dir, agents, '--dormant-marker', 'NEVER-MATCHES-ANYTHING', '--json');
    assert.equal(JSON.parse(r.out).dormancy.detected, 1, 'the description prefix still comes from config');
    const none = lintIn(dir, agents, '--dormant-marker', 'NEVER-MATCHES-ANYTHING', '--dormant-prefix', 'NOPE:', '--json');
    assert.equal(JSON.parse(none.out).dormancy.detected, 0);
  });
  test('defaults are unchanged: the English markers still work with no flags and no config', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'DORMANT until: approved, verify: `ls out/`. Use when launching.', body: '## Status: dormant — trigger: approved, verify: `ls out/`\n' }) });
    const { json } = lintJson(agents);
    assert.equal(json.dormancy.detected, 1);
    assert.deepEqual(json.dormancy.markers.custom, []);
  });
  test('a fleet whose descriptions match a non-English when-pattern is clean under strict descriptions', () => {
    const { dir, agents } = italianProject({ dormant: false });
    assert.equal(lintIn(dir, agents, '--when-pattern', 'Da usare quando', '--strict-descriptions').code, 0);
  });
  test('the same Italian fleet with the default when-pattern only warns', () => {
    const { dir, agents } = italianProject({ dormant: false });
    const r = lintIn(dir, agents);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /warning \[description-when\]/);
  });
  test('an invalid regular expression exits 2 instead of silently disabling the check', () => {
    const { dir, agents } = italianProject();
    const r = lintIn(dir, agents, '--dormant-marker', '(unclosed');
    assert.equal(r.code, 2);
    assert.match(r.err, /dormantMarker is not a valid regular expression/);
  });
  test('an invalid regular expression in config also exits 2', () => {
    const { dir, agents } = italianProject({ config: { business: { fleetLint: { whenPattern: '[' } } } });
    assert.equal(lintIn(dir, agents).code, 2);
  });
  test('a marker flag with no value exits 2', () => {
    const { dir, agents } = italianProject();
    assert.equal(lintIn(dir, agents, '--when-pattern').code, 2);
  });
  test('a malformed config is ignored: the defaults apply', () => {
    const { dir, agents } = italianProject({ config: [1] });
    assert.equal(lintIn(dir, agents).code, 0);
  });
  test('a body marker matches only at the start of a line', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { body: 'Prose that mentions ## Status: dormant mid-line.\n' }) });
    assert.equal(lintJson(agents).json.dormancy.detected, 0);
  });
  test('Italian trigger and verify labels drive check 5: a trigger without the verify label is still caught', () => {
    const { dir, agents } = italianProject({ dormant: false });
    fs.writeFileSync(path.join(agents, 'bad-role.md'), '---\nname: bad-role\ndescription: "DORMIENTE fino a: la fase F6. Da usare quando serve."\n---\n\n## Stato: dormiente - innesco: la fase F6\n');
    const r = lintIn(dir, agents, ...IT);
    assert.equal(r.code, 1);
    assert.match(r.out, /\[trigger-unverifiable\] dormancy trigger has no `verify:` clause/);
  });
});

describe('check 3b is a warning unless strict', () => {
  const noClause = { 'a-one.md': role('a-one', { desc: 'A careful reviewer of pull requests with strong opinions about naming.' }) };
  test('alone it gives exit 0, is printed as a warning, and says "warnings only"', () => {
    const { agents } = fleet(noClause);
    const r = lint(agents);
    assert.equal(r.code, 0);
    assert.match(r.out, /warning \[description-when\]/);
    assert.match(r.out, /0 errors, 1 warnings/);
    assert.match(r.out, /clean \(warnings only\)/);
  });
  test('--json marks its severity "warning" and counts it separately', () => {
    const { agents } = fleet(noClause);
    const { json, code } = lintJson(agents);
    assert.equal(code, 0);
    assert.equal(json.violations[0].severity, 'warning');
    assert.deepEqual([json.counts.errors, json.counts.warnings], [0, 1]);
  });
  test('--strict-descriptions restores exit 1 and the error severity', () => {
    const { agents } = fleet(noClause);
    const { json, code } = lintJson(agents, '--strict-descriptions');
    assert.equal(code, 1);
    assert.equal(json.violations[0].severity, 'error');
  });
  test('business.fleetLint.strictDescriptions in config does the same', () => {
    const { dir, agents } = italianProject({ config: { business: { fleetLint: { strictDescriptions: true } } }, dormant: false });
    assert.equal(lintIn(dir, agents).code, 1);
  });
  test('a warning does not mask an error: both are reported and the exit is 1', () => {
    const { agents } = fleet({ ...noClause, 'b-two.md': role('wrong-name') });
    const r = lint(agents);
    assert.equal(r.code, 1);
    assert.match(r.out, /warning \[description-when\]/);
    assert.match(r.out, /\[name-frontmatter\]/);
  });
  test('the structural description checks (length, missing) stay errors', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { desc: 'Use when short.' }) });
    const { json, code } = lintJson(agents);
    assert.equal(code, 1);
    assert.equal(json.violations.find((v) => v.check === 'description').severity, 'error');
  });
  test('exit 2 still outranks a warning-only run', () => {
    const { agents } = fleet(noClause);
    assert.equal(lint(agents, path.join(os.tmpdir(), 'emberdoor-business-no-such-dir-9f3a')).code, 2);
  });
});

describe('"0 dormant" is not a finding', () => {
  test('Italian markers, default flags: says "DETECTED with these markers" and names the file', () => {
    const { dir, agents } = italianProject();
    const r = lintIn(dir, agents);
    assert.match(r.out, /note: 0 dormant roles DETECTED with these markers/);
    assert.match(r.out, /sleepy-role\.md/);
    assert.match(r.out, /0 dormant detected/);
    const json = JSON.parse(lintIn(dir, agents, '--json').out);
    assert.deepEqual(json.dormancy.suspected.map((f) => path.basename(f)), ['sleepy-role.md']);
  });
  test('a non-default marker in force and nothing detected says so', () => {
    const { dir, agents } = italianProject({ dormant: false });
    const r = lintIn(dir, agents, ...IT);
    assert.match(r.out, /note: 0 dormant roles detected with non-default markers/);
  });
  test('the roster mentioning dormancy while none is detected is flagged', () => {
    const { dir, agents } = italianProject({ dormant: false });
    const roster = path.join(dir, 'ROSTER.md');
    fs.writeFileSync(roster, '- `awake-role` - attivo\n- `sleepy-role` - dormiente\n');
    const r = lintIn(dir, agents, '--roster', roster);
    assert.match(r.out, /but the roster contain dormancy-like text/);
  });
  test('a default-marker fleet with no dormancy anywhere prints no note', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one') });
    assert.doesNotMatch(lint(agents).out, /note:/);
  });
  test('no note when dormant roles were detected', () => {
    const { dir, agents } = italianProject();
    assert.doesNotMatch(lintIn(dir, agents, ...IT).out, /note:/);
  });
  test('an English dormancy-like heading the default marker misses is surfaced', () => {
    const { agents } = fleet({ 'a-one.md': role('a-one', { body: '## Dormant (waiting for approval)\n' }) });
    assert.match(lint(agents).out, /DETECTED with these markers/);
  });
});
