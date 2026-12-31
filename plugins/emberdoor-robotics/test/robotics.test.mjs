/** ROADMAP M134: workspace, review, simulation, firmware and the four steps (REQ-CONS-IND-043 to -058). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import * as industry from '../../emberdoor-core/lib/industry-kit.mjs';
import { readInside } from '../../emberdoor-core/lib/safe-write.mjs';
import { controlFiles } from '../../emberdoor-core/lib/simulation-state.mjs';
import { validate, loadSchema } from '../../emberdoor-core/lib/emberdoor.mjs';
import { cleanUp, decision, fact, git, project, put, run as runAny } from '../../emberdoor-industry/test/helpers.mjs';
import { countFindings, reviewFirmwareSource } from '../lib/firmware.mjs';
import { reviewSource } from '../lib/review.mjs';
import { run as runCli } from '../lib/cli.mjs';
import { casesOf } from '../lib/simulate.mjs';
import { releaseStatus } from '../lib/workspace.mjs';

after(cleanUp);
const NAME = 'emberdoor-robotics';
const run = (root, args) => runAny(root, args, NAME);
const make = (files = {}, robotics = {}, options = {}) => project(['robotics'], files, { ...options, extra: { robotics } });
const data = JSON.parse(fs.readFileSync(new URL('../data/ros-releases.json', import.meta.url), 'utf8'));
const xml = (name, more = '<license>MIT</license>') => `<package format="3"><name>${name}</name><version>1.0.0</version><maintainer email="a@example.org">A</maintainer>${more}</package>`;
const valid = (root, file, id) => { const { schema, dir } = loadSchema(id); assert.deepEqual(validate(schema, JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')), { schemaDir: dir }), []); };

describe('workspace (REQ-CONS-IND-051, -054)', () => {
  test('dates come from the data; a distribution that is not there is undetermined, with what was searched', async () => {
    assert.deepEqual(releaseStatus('kilted', data, '2026-11-30').state, 'maintained');
    assert.deepEqual(releaseStatus('kilted', data, '2026-12-01').state, 'ended');
    assert.deepEqual(releaseStatus('humble', data, '2027-05-31').state, 'maintained', 'a month with no day ends on its last day');
    const r = await run(make({ 'src/a/package.xml': xml('a'), Dockerfile: 'FROM ros:zebra\n' }), ['workspace']);
    assert.equal(r.code, 2);
    assert.match(r.out, /names the distribution "zebra", which is not in the release data: undetermined\. Searched: https/);
    assert.doesNotMatch(r.out, /zebra.*(?:supported|end of life)/);
  });
  test('found in a Dockerfile, a workflow or a script; an ended one is a finding, a commented one is not read', async () => {
    const ended = await run(make({ 'package.xml': xml('a'), '.github/workflows/ci.yml': 'env:\n  ROS_DISTRO: foxy\n' }), ['workspace']);
    assert.equal(ended.code, 1);
    assert.match(ended.out, /Foxy Fitzroy reached its end of life \(2023-06-20\): https:\S+, read 2026-12-31/);
    const good = await run(make({ 'package.xml': xml('a'), 'env.sh': '# source /opt/ros/foxy/setup.sh\nsource /opt/ros/lyrical/setup.bash\n' }), ['workspace']);
    assert.equal(good.code, 0, good.out);
    assert.equal((await run(make({ 'package.xml': xml('a') }), ['workspace'])).code, 2, 'nothing names a distribution');
    assert.equal((await run(make(), ['workspace'])).code, 2, 'no package');
  });
  test('a level is read where the maintainer declares it; undeclared is listed, and a finding only when required', async () => {
    const files = { 'src/a/package.xml': xml('a'), 'src/a/QUALITY_DECLARATION.md': 'claims to be in the **Quality Level 3** category', 'src/b/package.xml': xml('b', '<license>TODO</license>'), Dockerfile: 'FROM ros:jazzy' };
    const r = await run(make(files), ['workspace']);
    assert.match(r.out, /a +1\.0\.0 +quality: level 3, declared in src\/a\/QUALITY_DECLARATION\.md/);
    assert.match(r.out, /b +1\.0\.0 +quality: undeclared/);
    assert.match(r.out, /src\/b\/package\.xml {2}declares no licence/);
    assert.doesNotMatch(r.out, /declares no quality level/);
    assert.match((await run(make(files, { requireQualityDeclaration: true }), ['workspace'])).out, /src\/b\/package\.xml {2}declares no quality level/);
  });
});

describe('robot source (REQ-CONS-IND-044)', () => {
  const texts = (code, file = 'n.py') => reviewSource(code, file).map((f) => `${f.line} ${f.text}`).join('\n');
  test('a command topic with no limit is named with its file, line and topic, in Python and in C++', async () => {
    assert.match(texts("import rclpy\nx = self.create_publisher(Twist, '/robot/cmd_vel', 10)\n"), /^2 publishes to the command topic "\/robot\/cmd_vel"/);
    assert.match(texts('pub_ = create_publisher<geometry_msgs::msg::Twist>("cmd_vel", 10);', 'n.cpp'), /"cmd_vel"/);
    const r = await run(make({ 'src/n.py': "import rclpy\nx = n.create_publisher(Twist, 'cmd_vel', 10)\n" }), ['review', 'src']);
    assert.equal(r.code, 1);
    assert.match(r.out, /src\/n\.py:2 .*"cmd_vel"/);
  });
  test('a declared limit, another topic and a comment are left alone', () => {
    assert.equal(texts("n.declare_parameter('max_speed', 0.2)\nx = n.create_publisher(Twist, 'cmd_vel', 10)"), '');
    assert.equal(texts("x = n.create_publisher(Image, 'camera/image', 10)"), '');
    assert.equal(texts("# x = n.create_publisher(Twist, 'cmd_vel', 10)"), '');
  });
  test('commands that stop coming, and a node that sleeps', () => {
    assert.match(texts("s = n.create_subscription(T, 'joint_commands', cb, 10)"), /nothing in this file stops when the commands stop/);
    assert.equal(texts("s = n.create_subscription(T, 'joint_commands', cb, 10)\nif now - self.last_cmd > 1: stop()"), '');
    assert.match(texts('import rclpy\ndef cb():\n    time.sleep(1)\n'), /3 sleeps in a node/);
  });
  test('no robot source is not measured', async () => assert.equal((await run(make({ 'a.py': 'print(1)' }), ['review'])).code, 2));
});

/** The commands of this plugin with a `spawn` that starts nothing and says what it was given. */
async function stopped(root, args) {
  const started = [];
  const lines = [];
  const spawn = (command, rest) => { started.push([command, ...(Array.isArray(rest) ? rest : [])].join(' ')); return { status: 0, stdout: 'x 1.0\n', stderr: '' }; };
  const code = await runCli(args, { root, kernel: { industry, readInside, loadSchema, validate }, out: (l) => lines.push(l), errOut: (l) => lines.push(l), spawn });
  return { r: { code, out: lines.join('\n') }, started };
}

describe('simulation (REQ-CONS-IND-046 to -048, -052)', () => {
  const RESULT = '<testsuite><testcase classname="cup" name="empty table"/><testcase name="full table"></testcase></testsuite>';
  const sim = (xmlText = RESULT, over = {}, files = {}) => make({ 'src/c.py': '1', 'sim/scenarios/a.yaml': 'a', 'sim/scenarios/b.yaml': 'b', 'r.txt': xmlText, 'run.mjs': "import fs from 'node:fs'; fs.mkdirSync('sim/results', { recursive: true }); fs.copyFileSync('r.txt', 'sim/results/r.xml'); fs.utimesSync('sim/results/r.xml', new Date(), new Date());", ...files }, { hardwarePaths: ['src'], simulation: { command: 'node run.mjs', scenarios: 'sim/scenarios', resultGlob: 'sim/results/*.xml', ...over } });
  test('all passed: the count, the commit, a valid check-result.v1 and a valid handoff.v2 that points at it', async () => {
    const root = sim();
    const r = await run(root, ['simulate']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /scenarios passed: 2 of 2 at [0-9a-f]{40}/);
    assert.match(r.out, /says nothing about the hardware/);
    const [, check, hand] = /written: (.*)/.exec(r.out)[1].split(', ');
    valid(root, check, 'check-result.v1');
    valid(root, hand, 'handoff.v2');
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, hand), 'utf8')).artifacts[0].path, check);
    const record = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/robotics/simulation.json'), 'utf8'));
    assert.deepEqual(record.files, controlFiles(root, ['src']).files);
  });
  test('each missing key is named, and nothing runs', async () => {
    for (const key of ['command', 'scenarios', 'resultGlob']) {
      const r = await run(sim(RESULT, { [key]: undefined }), ['simulate']);
      assert.equal(r.code, 2);
      assert.match(r.out, new RegExp(`robotics\\.simulation\\.${key} is not set`));
    }
  });
  test('0 scenarios, a failure, a skipped one and too few results are not a pass', async () => {
    const none = await run(sim(RESULT, { scenarios: 'sim/none' }), ['simulate']);
    assert.equal(none.code, 1);
    assert.match(none.out, /0 scenarios/);
    for (const [text, says] of [['<testsuite><testcase name="a"><failure/></testcase><testcase name="b"/></testsuite>', /failed: a/], ['<testsuite><testcase name="a"><skipped/></testcase><testcase name="b"/></testsuite>', /skipped: a/], ['<testsuite><testcase name="a"/></testsuite>', /2 scenario files and 1 results/], ['<testsuite></testsuite>', /0 scenarios in the results/]]) {
      const r = await run(sim(text), ['simulate']);
      assert.equal(r.code, 1, text);
      assert.match(r.out, says);
    }
  });
  test('an old result, a command that is not there and one that writes to a board are not measured', async () => {
    const old = sim(RESULT, { command: 'node -e 0' }, { 'sim/results/r.xml': RESULT });
    fs.utimesSync(path.join(old, 'sim/results/r.xml'), new Date('2020-01-01'), new Date('2020-01-01'));
    assert.match((await run(old, ['simulate'])).out, /wrote no result/);
    assert.equal((await run(sim(RESULT, { command: 'no-such-simulator-here' }), ['simulate'])).code, 2);
  });
  test('every command of the line is judged before it starts: with one that writes to a board, nothing runs', async () => {
    for (const command of ['pio run -t upload', 'node run.mjs && west flash', 'ros2 launch sim up.launch.py && west flash', 'uv run idf.py flash', 'node run.mjs; bash -c "esptool.py write_flash 0x0 a.bin"', 'node run.mjs > /dev/ttyUSB0', '$FLASHER --all']) {
      const root = sim(RESULT, { command });
      const { r, started } = await stopped(root, ['simulate']);
      assert.deepEqual([r.code, started], [2, []], command);
      assert.match(r.out, /reaches hardware .*was not started/, command);
    }
  });
  test('a robot graph is started, because the gate asked before; the words of the project count as well', async () => {
    const { started } = await stopped(sim(RESULT, { command: 'ros2 launch sim up.launch.py' }), ['simulate']);
    assert.deepEqual(started, ['ros2 launch sim up.launch.py']);
    const own = project(['robotics'], { 'src/c.py': '1', 'sim/scenarios/a.yaml': 'a' }, { industry: { actuationCommands: ['./arm-up.sh'] }, extra: { robotics: { simulation: { command: './arm-up.sh', scenarios: 'sim/scenarios', resultGlob: 'r/*.xml' } } } });
    assert.deepEqual((await stopped(own, ['simulate'])).started, []);
  });
  test('JSON results are read, other files are refused', () => {
    assert.deepEqual(casesOf('{"scenarios":[{"name":"a","passed":true},{"name":"b","status":"FAILED"}]}', 'r.json').map((c) => c.state), ['passed', 'failed']);
    assert.equal(casesOf('{"a":1}', 'r.json'), null);
    assert.equal(casesOf('<html/>', 'r.xml'), null);
  });
});

describe('firmware (REQ-CONS-IND-045, -055)', () => {
  const FW = { 'fw/main.c': 'uint32_t ticks = 0;\nvolatile int ok;\nvoid EXTI0_IRQHandler(void) { ticks++; ok = 1; HAL_Delay(5); }\nint main(void) { HAL_Delay(100); }\n' };
  test('a wait and a shared variable in an interrupt; the same call outside it is left alone', () => {
    const out = reviewFirmwareSource(FW['fw/main.c'], 'main.c').map((f) => `${f.line} ${f.text}`);
    assert.equal(out.length, 2, out.join('\n'));
    assert.match(out[0], /^3 .*EXTI0_IRQHandler calls HAL_Delay/);
    assert.match(out[1], /^1 "ticks" .*not volatile/);
    assert.match(reviewFirmwareSource('void IRAM_ATTR onPulse() { Serial.println("x"); }', 'a.ino')[0].text, /onPulse calls Serial\.println/);
  });
  test('an absent tool is announced, and the checks without a tool still run', async () => {
    for (const staticAnalysis of [{}, { command: 'no-such-tool-here fw' }]) {
      const r = await run(make(FW, { staticAnalysis }), ['firmware', 'fw']);
      assert.equal(r.code, 2);
      assert.match(r.out, /2 places to look at without a tool/);
      assert.match(r.out, /could-not-measure: .*(?:staticAnalysis\.command is not set|absent or did not run)/);
    }
  });
  test('an analysis command or a compiler that reaches a machine is not started', async () => {
    for (const command of ['west flash', 'cppcheck fw; west flash', 'ros2 launch arm up.launch.py', 'uv run idf.py flash']) {
      const { r, started } = await stopped(make(FW, { staticAnalysis: { command } }), ['firmware']);
      assert.deepEqual([r.code, started], [2, []], command);
      assert.match(r.out, /reaches hardware/, command);
    }
    const root = make({ 'a.bin': 'x', sdkconfig: 'x' });
    for (const tool of ['JLinkExe', 'openocd', 'cansend']) assert.deepEqual((await stopped(root, ['build', 'a.bin', '--config', 'sdkconfig', '--tool', tool])).started, [], tool);
    assert.deepEqual((await stopped(root, ['build', 'a.bin', '--config', 'sdkconfig', '--tool', 'arm-none-eabi-gcc'])).started, ['arm-none-eabi-gcc --version']);
  });
  test('the tool is reported in its own words and kept for the index', async () => {
    assert.deepEqual(countFindings('a.c:3:1: warning: x\na.c:4:1: error: y\na.c:4:1: note: z\n'), { warning: 1, error: 1 });
    assert.deepEqual(countFindings('<results version="2"><errors><error id="a" severity="style"/><error id="i" severity="information"/></errors></results>'), { style: 1 });
    assert.deepEqual(countFindings('{"runs":[{"results":[{"level":"error"},{}]}]}'), { error: 1, warning: 1 });
    const root = make({ 'fw/a.c': 'int a;', 'tool.mjs': "console.log('fw/a.c:1:5: warning: unused')" }, { staticAnalysis: { command: 'node tool.mjs' } });
    const r = await run(root, ['firmware']);
    assert.equal(r.code, 1);
    assert.match(r.out, /1 warning/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/robotics/static-analysis.json'), 'utf8')).counts, { warning: 1 });
  });
  test('two builds of one commit with different results are not reproducible, here and in the index', async () => {
    const root = make({ 'fw/a.c': 'int a;', 'fw/sdkconfig': 'x', '.gitignore': 'out.bin\n.emberdoor/\n', ...fact({ 'product.embedded-firmware': true }) });
    const build = (text) => { put(root, 'out.bin', text); return run(root, ['build', 'out.bin', '--config', 'fw/sdkconfig', '--tool', 'node']); };
    assert.equal((await build('one')).code, 0);
    const second = await build('two');
    assert.equal(second.code, 1);
    assert.match(second.out, /build not reproducible: digests differ/);
    assert.match((await runAny(root, ['index'])).out, /build not reproducible: digests differ/);
    assert.equal((await run(root, ['build', 'out.bin', '--config', 'none', '--tool', 'node'])).code, 2);
  });
});

describe('the four steps (REQ-CONS-IND-050)', () => {
  const MOVES = fact({ 'product.physical-actuation': true });
  const CASE = '# Pick a cup\n\n## Success measure\n\n95 of 100 cups\n\n## Scenarios\n\n- empty table\n- full table\n';
  const yes = (id) => decision('robotics', id, 'yes');
  const place = decision('robotics', 'd1', 'A workshop, one person, the emergency stop on the wall');
  const plan = async (root) => { const r = await run(root, ['assess', 'docs/use-case.md', '--json']); return { code: r.code, plan: JSON.parse(r.out) }; };
  const simulated = (root, cases = ['empty table', 'full table']) => put(root, '.emberdoor/robotics/simulation.json', { scenarios: cases.length, passed: cases.length, failed: 0, finishedAt: '2026-12-01T00:00:00Z', commit: null, cases: cases.map((name) => ({ name, state: 'passed' })), files: controlFiles(root, ['src']).files });

  test('no success measure: the first step holds the question and no later step is ready', async () => {
    const { code, plan: p } = await plan(make({ ...MOVES, 'docs/use-case.md': '# Pick\n\n## Success measure\n\nTODO\n', ...place, ...yes('d7') }));
    assert.equal(code, 1);
    assert.equal(p.waves.length, 4);
    assert.match(p.waves[0].gate.open[0], /how will you know that it worked\?/);
    assert.deepEqual(p.waves.map((w) => w.gate.ready), [true, false, false, false]);
  });
  test('the place not recorded names b02', async () => {
    const { plan: p } = await plan(make({ ...MOVES, 'docs/use-case.md': CASE, ...yes('d7') }));
    assert.match(p.waves[0].gate.open.join(), /b02: Where does it run/);
    assert.equal(p.waves[1].gate.ready, false);
  });
  test('a scenario with no result, a "no", and a test with no log hold their steps', async () => {
    const root = make({ ...MOVES, 'docs/use-case.md': CASE, 'src/c.py': '1', ...place, ...yes('d7'), ...decision('robotics', 'd8', 'no'), ...yes('d5') }, { hardwarePaths: ['src'] });
    simulated(root, ['empty table']);
    const { plan: p } = await plan(root);
    assert.deepEqual(p.waves.map((w) => w.gate.ready), [true, true, false, false]);
    assert.match(p.waves[1].gate.open.join('\n'), /no result names the scenario "full table"[\s\S]*Ada Rossi answered "no" to robotics d8/);
    assert.match(p.waves[2].gate.open.join(), /names no log of the physical test/);
  });
  test('everything recorded: every step is ready, and the plan still says that it is not a statement of safety', async () => {
    const d5 = decision('robotics', 'd5', 'yes');
    d5['.emberdoor/industry/decisions/robotics.d5.json'].basis = ['docs/test-log.md'];
    const root = make({ ...MOVES, '.gitignore': '.emberdoor/\n', 'docs/use-case.md': CASE, 'docs/test-log.md': 'log', 'src/c.py': '1', ...place, ...yes('d7'), ...yes('d8'), ...d5, ...yes('d9') }, { hardwarePaths: ['src'] });
    const head = git(root, 'rev-parse', 'HEAD');
    simulated(root);
    put(root, '.emberdoor/industry/index.json', { commit: head, rollup: 'evidence-complete', packs: [{ id: 'robotics' }], rows: [{ pack: 'robotics', id: 'b13', state: 'present' }] });
    const { code, plan: p } = await plan(root);
    assert.deepEqual(p.waves.flatMap((w) => w.gate.open), []);
    assert.equal(code, 0);
    assert.ok(p.waves.every((w) => w.gate.ready && w.gate.closed));
    assert.match(p.outOfScope.join(' '), /not a statement of safety/);
    put(root, 'src/c.py', '2');
    const later = (await plan(root)).plan;
    assert.match(later.waves[1].gate.open.join(), /src\/c\.py changed after the last one/, 'a change to the control code opens step 2 again');
  });
});

describe('the robotics pack in the index (REQ-CONS-IND-056 to -058)', () => {
  test('machinery: the documents wait for the decision of a person, who is named by role', async () => {
    const files = fact({ 'product.physical-actuation': true, 'product.aerial': true });
    const open = await runAny(make(files), ['index']);
    assert.match(open.out, /route EU machinery \(undetermined, waits for decision robotics d2/);
    assert.match(open.out, /open decision: robotics d2, for the risk owner/);
    assert.match(open.out, /undetermined +robotics b16[\s\S]*No legal pack covers this: consult the aviation authority/);
    const chosen = await runAny(make({ ...files, ...decision('robotics', 'd2', 'machinery-law-applies') }), ['index']);
    assert.match(chosen.out, /route EU machinery \(chosen/);
    assert.match(chosen.out, /Risk assessment {2}\[a person writes it\]/);
  });
  test('industrial security: two references with their edition, and no check that cites a clause', () => {
    const pack = JSON.parse(fs.readFileSync(new URL('../../emberdoor-industry/packs/robotics.json', import.meta.url), 'utf8'));
    const rows = pack.pendingStandards.filter((s) => s.id.startsWith('iec-62443'));
    assert.deepEqual(rows.map((r) => [r.id, r.edition !== 'unknown', r.source.startsWith('https://webstore.iec.ch/')]), [['iec-62443-3-3', true, true], ['iec-62443-4-1', true, true]]);
    assert.doesNotMatch(JSON.stringify(pack.records), /62443[^"]*(?:clause|SR \d|SM-\d)/i);
  });
});
