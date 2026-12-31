/**
 * Records the sessions that test/recorded.test.mjs replays. Not a test: a person runs it when the format changes.
 *
 *   node test/fixtures/record-sessions.mjs <blocked|handoffs|parallel> <empty folder>
 *
 * It starts the Claude Code of this computer for real, with this plugin and its neighbours, in an empty home folder and
 * an empty project. What is NOT real is the model: a small server on 127.0.0.1 gives the replies written below, so
 * nothing is paid and nobody signs in, and the traffic the program can do without is switched off. The agents, the tools, the gates, the hooks and
 * the recorder are the real ones.
 *
 * It leaves test/fixtures/sessions/<name>/: `events.jsonl`, the record exactly as the recorder wrote it, and `session.json`,
 * the truth (truth.mjs, from the transcripts Claude Code writes itself, not from the hooks) and the project's files.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { truthOf } from './truth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.resolve(HERE, '..', '..', '..');
const WITH = ['emberdoor-core', 'emberdoor-office', 'emberdoor-dev', 'emberdoor-quality', 'emberdoor-legal'];
const STATE = '.emberdoor';

const bash = (command) => ({ name: 'Bash', input: { command, description: 'A step of the sample' } });
const agent = (type, steps) => ({ name: 'Agent', input: { description: 'A step of the sample', subagent_type: type, prompt: `STEPS:${JSON.stringify(steps)}`, run_in_background: false } });
const handoff = (from, to, status) => ({ name: 'Write', input: { file_path: `$PROJECT/${STATE}/blackboard/w1/${from}.json`, content: JSON.stringify({ schema: 'handoff.v2', producedBy: from, to: [to], wave: 'w1', status, artifacts: [{ path: `docs/${from}.md` }], summary: 'A sample.' }, null, 2) } });

/** What the model is made to ask for: a list of replies, each a list of calls made at the same time. */
const SESSIONS = {
  blocked: [[
    agent('emberdoor-dev:spring-engineer', [[bash('sleep 2')], [bash('chmod 777 sample.txt')], [bash('sleep 3')]]),
    agent('emberdoor-quality:test-strategist', [[bash('sleep 7')]]),
  ]],
  handoffs: [
    [agent('emberdoor-dev:domain-modeler', [[bash('sleep 2')], [handoff('domain-modeler', 'spring-engineer', 'complete')]])],
    [agent('emberdoor-dev:spring-engineer', [[bash('sleep 3')], [handoff('spring-engineer', 'test-strategist', 'awaiting-reply')]])],
    [agent('emberdoor-quality:test-strategist', [[bash('sleep 2')], [handoff('test-strategist', 'spring-engineer', 'blocked')]])],
  ],
  parallel: [[
    agent('emberdoor-dev:spring-engineer', [[bash('sleep 6'), bash('sleep 3')], [bash('sleep 2')]]),
    agent('emberdoor-quality:test-strategist', [[bash('sleep 4')]]),
    agent('emberdoor-legal:licence-analyst', [[bash('sleep 8')]]),
    agent('Explore', [[bash('sleep 5')]]),
  ]],
};

const textsOf = (message) => (typeof message?.content === 'string' ? [message.content] : (message?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text));

/** The reply for a conversation: the steps are in its first message, and the place in them is how often the model spoke. */
function replyTo({ messages = [] }) {
  const script = messages.filter((m) => m.role === 'user').flatMap(textsOf).map((t) => t.slice(t.indexOf('STEPS:') + 6 || t.length)).find((t) => t.startsWith('[['));
  const calls = script ? JSON.parse(script)[messages.filter((m) => m.role === 'assistant').length] : null;
  if (!calls) return [{ type: 'text', text: 'Done.' }];
  return calls.map(({ name, input }) => ({ type: 'tool_use', id: `toolu_${Math.random().toString(36).slice(2, 14)}`, name, input }));
}

/** A model takes some time to answer, and longer after a refusal: long enough for a view to show the agent as blocked. */
const thinks = ({ messages = [] }) => (JSON.stringify(messages.at(-1) ?? '').includes('"is_error":true') ? 3000 : 200);

function streamed(model, blocks) {
  const event = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const usage = { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  return [
    event('message_start', { message: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage } }),
    ...blocks.flatMap((block, index) => [
      event('content_block_start', { index, content_block: block.type === 'text' ? { type: 'text', text: '' } : { ...block, input: {} } }),
      event('content_block_delta', { index, delta: block.type === 'text' ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } }),
      event('content_block_stop', { index }),
    ]),
    event('message_delta', { delta: { stop_reason: blocks[0].type === 'text' ? 'end_turn' : 'tool_use', stop_sequence: null }, usage: { output_tokens: 10 } }),
    event('message_stop', {}),
  ].join('');
}

function scriptedModel() {
  const asked = [];
  const server = http.createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    asked.push(`${request.method} ${request.url.split('?')[0]}`);
    if (request.method !== 'POST' || !request.url.startsWith('/v1/messages')) { response.writeHead(404, { 'Content-Type': 'application/json' }); response.end('{"type":"error","error":{"type":"not_found_error","message":"not here"}}'); return; }
    const input = JSON.parse(body);
    if (request.url.includes('count_tokens')) { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end('{"input_tokens":10}'); return; }
    const blocks = replyTo(input);
    await new Promise((resolve) => { setTimeout(resolve, thinks(input)); });
    if (input.stream) { response.writeHead(200, { 'Content-Type': 'text/event-stream' }); response.end(streamed(input.model, blocks)); return; }
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: input.model, content: blocks, stop_reason: blocks[0].type === 'text' ? 'end_turn' : 'tool_use', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
  });
  return new Promise((resolve) => { server.listen(0, '127.0.0.1', () => resolve({ asked, url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } })); });
}

const filesUnder = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

/** The parts of the project's state folder that the office reads. */
const READ = /^(?:config\.json|metrics\/events\.jsonl|blackboard\/.*\.json)$/;
function save(name, { home, project }) {
  const record = filesUnder(path.join(home, '.claude', 'plugins', 'data')).find((f) => /emberdoor-office[^/\\]*[/\\]events\.jsonl$/.test(f));
  const events = fs.readFileSync(record, 'utf8');
  const { session_id: session } = JSON.parse(events.split('\n')[0]);
  const transcripts = path.dirname(filesUnder(path.join(home, '.claude', 'projects')).find((f) => path.basename(f) === `${session}.jsonl`));
  const state = path.join(project, STATE);
  const files = filesUnder(state).map((f) => ({ path: path.relative(state, f).split(path.sep).join('/'), text: fs.readFileSync(f, 'utf8'), at: fs.statSync(f).mtime.toISOString() })).filter((f) => READ.test(f.path));
  const program = spawnSync('claude', ['--version'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } }).stdout.trim();
  const to = path.join(HERE, 'sessions', name);
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(path.join(to, 'events.jsonl'), events);
  fs.writeFileSync(path.join(to, 'session.json'), `${JSON.stringify({ recorded: { with: program, on: process.platform, model: 'scripted, on 127.0.0.1' }, truth: truthOf(transcripts, session), files }, null, 2)}\n`);
}

async function main([name, folder]) {
  const script = Object.hasOwn(SESSIONS, name ?? '') ? SESSIONS[name] : null;
  if (!script || !folder || (fs.existsSync(folder) && fs.readdirSync(folder).length > 0)) { console.error('Use: record-sessions.mjs <blocked|handoffs|parallel> <empty folder>'); return 2; }
  const [home, project] = ['home', 'project'].map((d) => path.join(path.resolve(folder), d));
  for (const dir of [path.join(home, '.claude'), path.join(project, STATE)]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(project, STATE, 'config.json'), '{ "enforcement": "gate" }\n');
  fs.writeFileSync(path.join(project, 'sample.txt'), 'a sample\n');
  spawnSync('git', ['init', '-q'], { cwd: project });
  const model = await scriptedModel();
  // A closed list: no key, token or address of the person who runs this reaches the session.
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: process.env.TMPDIR ?? '/tmp', LANG: 'en_US.UTF-8', CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
    ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: 'not-a-key', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
  };
  const settings = { enabledPlugins: Object.fromEntries(WITH.map((p) => [`${p}@inline`, true])), permissions: { allow: ['Bash(sleep *)', 'Agent', `Write(/${project}/${STATE}/blackboard/**)`, `Edit(/${project}/${STATE}/blackboard/**)`] } };
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify(settings));
  const prompt = `STEPS:${JSON.stringify(script)}`.replaceAll('$PROJECT', project);
  const args = ['-p', prompt, '--output-format', 'json', '--model', 'claude-opus-5-6', ...WITH.flatMap((p) => ['--plugin-dir', path.join(PLUGINS, p)])];
  const code = await new Promise((resolve) => {
    const child = spawn('claude', args, { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const log = fs.createWriteStream(path.join(folder, 'claude.log'));
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    const limit = setTimeout(() => child.kill(), 170_000);
    child.on('close', (status) => { clearTimeout(limit); resolve(status); });
  });
  model.close();
  console.log(`claude ended with ${code}; the scripted model was asked ${model.asked.length} times: ${[...new Set(model.asked)].join(', ')}`);
  if (code !== 0) return 1;
  save(name, { home, project });
  return 0;
}
process.exitCode = await main(process.argv.slice(2));
