/**
 * What Claude Code does with the question tool, for the stand-in: it reads the file of `--mcp-config`, starts the program
 * that is in it, and calls the tool of `--permission-prompt-tool`, one JSON object on each line
 * (https://modelcontextprotocol.io/specification/2025-06-18/basic/transports, "stdio").
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const after = (args, name) => args[args.indexOf(name) + 1];

let server = null;
/** Starts it once, as the program does, and keeps it for the whole run. */
async function serverOf(args) {
  if (server) return server;
  const [, name, tool] = after(args, '--permission-prompt-tool').split('__');
  const { command, args: given, env } = JSON.parse(readFileSync(after(args, '--mcp-config'), 'utf8')).mcpServers[name];
  const child = spawn(command, given, { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  const heard = [];
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line);
    if (waiting.has(message.id)) waiting.get(message.id)(message.result ?? { error: message.error }); else heard.push(message);
  });
  let last = 0;
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const ask = (method, params) => { last += 1; const id = last; return new Promise((resolve) => { waiting.set(id, resolve); send({ id, method, params }); }); };
  const hello = await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stand-in', version: '1' } });
  send({ method: 'notifications/initialized' });
  const { tools } = await ask('tools/list', {});
  server = { ask, tool, heard, hello, tools };
  return server;
}

/** The text that the tool answered, with what was heard in the meantime. */
export async function callTool(args, given) {
  const { ask, tool, heard, tools } = await serverOf(args);
  const answer = await ask('tools/call', { name: tool, arguments: given, _meta: { progressToken: 'p-1' } });
  return { answer, names: tools.map(({ name }) => name), progress: heard.filter(({ method }) => method === 'notifications/progress').length };
}
