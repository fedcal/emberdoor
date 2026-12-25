/**
 * The question tool. Claude Code starts this program, with the person's Node.js, from the file that the app gave it with
 * `--mcp-config`, and asks its one tool for each call that needs a yes (`--permission-prompt-tool`). It decides nothing: it
 * gives the question to the app, waits, and gives back what the app says. Without the app every answer is a no.
 *
 * It speaks MCP on its standard input and output, one JSON object on each line
 * (https://modelcontextprotocol.io/specification/2025-06-18/basic/transports), and imports nothing of the app. A person can
 * think for a long time, and a call with no sign of life is ended after 30 minutes
 * (https://code.claude.com/docs/en/env-vars, CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT), so it gives one each minute.
 */
import net from 'node:net';
import { createInterface } from 'node:readline';

const { ASK_AT: at, ASK_MARK: mark, ASK_EVERY_MS: every = '60000' } = process.env;
const TOOL = Object.freeze({
  name: 'ask',
  description: 'Asks the person for a permission. Only Claude Code itself uses it: a call by an agent is refused.',
  // What Claude Code gives to it is not in the documentation, so nothing is refused here for its form.
  inputSchema: { type: 'object' },
});
const NO = Object.freeze({ behavior: 'deny', message: 'The app that asks the person is not there. Do not try again.' });

const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
/** The calls that wait, by the id that Claude Code gave them. */
const waiting = new Map();

function answer(id, decision) {
  const one = waiting.get(id);
  if (!one) return;
  clearInterval(one);
  waiting.delete(id);
  send({ id, result: { content: [{ type: 'text', text: JSON.stringify(decision) }] } });
}

let isOpen = true;
const app = net.connect(at);
const lost = () => { isOpen = false; for (const id of [...waiting.keys()]) answer(id, NO); };
app.on('error', lost);
app.on('close', lost);
app.write(`${JSON.stringify({ mark })}\n`);
createInterface({ input: app }).on('line', (line) => { const { id, decision } = JSON.parse(line); answer(id, decision); }).on('error', lost);

function call(id, { arguments: asked, _meta: { progressToken } = {} }) {
  let progress = 0;
  const live = () => { progress += 1; if (progressToken !== undefined) send({ method: 'notifications/progress', params: { progressToken, progress } }); };
  waiting.set(id, setInterval(live, Number(every)));
  if (isOpen) app.write(`${JSON.stringify({ id, asked })}\n`); else answer(id, NO);
}

const METHODS = {
  initialize: (id, { protocolVersion }) => send({ id, result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'emberdoor-app', version: '1.0.0' } } }),
  ping: (id) => send({ id, result: {} }),
  'tools/list': (id) => send({ id, result: { tools: [TOOL] } }),
  'tools/call': call,
  /** Something else has decided first, such as a hook. */
  'notifications/cancelled': (_id, { requestId }) => {
    clearInterval(waiting.get(requestId));
    if (waiting.delete(requestId) && isOpen) app.write(`${JSON.stringify({ id: requestId, isOver: true })}\n`);
  },
};

createInterface({ input: process.stdin }).on('line', (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  const { id, method, params = {} } = message;
  if (Object.hasOwn(METHODS, String(method))) METHODS[method](id, params);
  else if (id !== undefined && method !== undefined) send({ id, error: { code: -32601, message: 'There is no such method.' } });
}).on('close', () => process.exit(0));
