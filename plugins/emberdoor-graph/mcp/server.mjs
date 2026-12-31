#!/usr/bin/env node
/**
 * The questions of `emberdoor graph` as tools of an MCP server over standard input and output (JSON-RPC 2.0).
 * A client has these tools only while the plugin is on. Each answer is what the command line prints, after a line
 * with `fresh` (true, false, or unknown when there is no graph to compare) and the tree that was read. Read-only:
 * no tool writes a file, not even the count the command line keeps, and none can build the graph.
 */
import fs from 'node:fs';
import path from 'node:path';
import { projectRoot, run } from '../lib/cli.mjs';
import { clean } from '../lib/query.mjs';
import { readSettings } from '../lib/scope.mjs';

const { instructions, tools } = JSON.parse(fs.readFileSync(new URL('../data/mcp-tools.json', import.meta.url), 'utf8'));
const PROTOCOL = '2025-06-18';
/** Tokens of one answer when neither the call nor `graph.queryBudget` says. */
const BUDGET = 1500;
const LONGEST = 1000;
const MOST_FILES = 200;
const text = { type: 'string', minLength: 1, maxLength: LONGEST };
const whole = { type: 'integer', minimum: 1 };
const TYPES = { string: text, integer: whole, strings: { type: 'array', items: text, minItems: 1, maxItems: MOST_FILES } };

const TOOLS = tools.map(({ name, description, properties, required }) => ({
  name,
  description,
  annotations: { readOnlyHint: true, openWorldHint: false },
  inputSchema: {
    type: 'object',
    properties: { ...Object.fromEntries(Object.entries(properties).map(([k, t]) => [k, TYPES[t]])), ...(name === 'status' ? {} : { budget: { ...whole, description: 'Most tokens to return.' } }) },
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  },
}));

const isText = (v) => typeof v === 'string' && v.length > 0 && v.length <= LONGEST;
const FITS = { string: isText, integer: (v) => Number.isSafeInteger(v) && v >= 1 && v < 1e9, array: (v) => Array.isArray(v) && v.length > 0 && v.length <= MOST_FILES && v.every(isText) };

/** What is wrong with the arguments, or null. */
function problem({ inputSchema: { properties, required = [] } }, args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return 'they must be an object';
  const missing = required.find((k) => !Object.hasOwn(args, k));
  if (missing) return `${missing} is missing`;
  for (const [k, v] of Object.entries(args)) {
    if (!Object.hasOwn(properties, k)) return `${clean(k).slice(0, 60)} is not an argument of this tool`;
    if (!FITS[properties[k].type](v)) return `${k} does not fit ${JSON.stringify(properties[k])}`;
  }
  return null;
}

/** A lone `-` means standard input on the command line, which here is the client. */
const named = (s) => (s === '-' ? './-' : s);

/** The project's own ceiling. A setting that cannot be read is reported by run(), with its reason. */
const settled = (root) => { try { return readSettings(root).queryBudget; } catch { return undefined; } };

function ask(tool, args) {
  const root = projectRoot(process.env.CLAUDE_PROJECT_DIR || undefined);
  const names = [args.file, args.text, ...(args.files ?? []), args.from, args.to].filter((v) => v !== undefined).map(named);
  const lines = [];
  let fresh = 'unknown';
  const code = run([
    tool.name, '--root', root, ...(tool.name === 'status' ? [] : ['--budget', String(args.budget ?? settled(root) ?? BUDGET)]),
    ...(args.depth ? ['--depth', String(args.depth)] : []), '--', ...names,
  ], { out: (l) => lines.push(l), count: false, seen: (f) => { fresh = f; } });
  return result([`fresh: ${fresh}  tree: ${clean(root)}`, ...lines].join('\n'), code === 2);
}

const result = (value, isError) => ({ content: [{ type: 'text', text: value }], ...(isError ? { isError: true } : {}) });
const say = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const refuse = (id, code, message) => say({ id, error: { code, message } });

function dispatch({ id, method, params }) {
  if (id === undefined) return undefined; // a notification
  if (method === 'initialize') return say({ id, result: { protocolVersion: PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'emberdoor-graph', version: '1' }, instructions } });
  if (method === 'ping') return say({ id, result: {} });
  if (method === 'tools/list') return say({ id, result: { tools: TOOLS } });
  if (method !== 'tools/call') return refuse(id, -32601, 'unknown method');
  const tool = TOOLS.find((t) => t.name === params?.name);
  if (!tool) return refuse(id, -32601, 'unknown tool');
  const args = params.arguments ?? {};
  const wrong = problem(tool, args);
  return say({ id, result: wrong ? result(`invalid arguments: ${wrong}`, true) : ask(tool, args) });
}

function receive(line) {
  let message;
  try { message = JSON.parse(line); } catch { return refuse(null, -32700, 'parse error'); }
  if (message === null || typeof message !== 'object' || Array.isArray(message)) return refuse(null, -32600, 'invalid request');
  try { return dispatch(message); } catch (err) { return refuse(message.id ?? null, -32603, `internal error: ${clean(err.code ?? err.name)}`); }
}

let pending = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  const lines = (pending + chunk).split('\n');
  pending = lines.pop();
  for (const line of lines) if (line.trim()) receive(line);
});
