#!/usr/bin/env node
/**
 * Headless fan-out — run N independent Claude Code processes over a work list.
 *
 * For work larger than one session's context, or for CI: each item gets its own
 * process, its own context and a minimal tool allowlist. Results are collected
 * as JSON, never streamed back into a parent conversation.
 *
 *   node scripts/fanout.mjs --items files.json --prompt "Audit {{item}} for missing auth checks" \
 *                           --concurrency 4 --allowed-tools "Read,Grep,Glob" --out results.json
 *
 * Requires an authenticated `claude` CLI on PATH. Nothing here is Emberdoor-specific:
 * it is the mechanism the `orchestrate` skill reaches for when in-session fan-out
 * would not fit.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { planSpawn } from './win-spawn.mjs';
import { checkWritable, safeWrite } from '../lib/safe-write.mjs';

const CLAUDE_NOT_FOUND = 'the `claude` CLI was not found on PATH';

const args = parseArgs(process.argv.slice(2));

if (args.help || !args.prompt || !args.items) {
  console.log(`Usage: node scripts/fanout.mjs --items <file.json|-> --prompt "<template with {{item}}>" [options]

  --items         JSON file containing an array of strings or objects, or "-" to read stdin
  --prompt        Prompt template; {{item}} is replaced, {{index}} is the position
  --concurrency   Parallel processes (default 4)
  --allowed-tools Comma-separated tool allowlist passed to claude (default "Read,Grep,Glob")
  --mcp-config    Path to an MCP config file to pass through
  --model         Model to run each process on
  --out           Where to write the results JSON (default fanout-results.json)
  --dry-run       Print the commands without running them`);
  process.exit(args.help ? 0 : 1);
}

const items = JSON.parse(args.items === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(args.items, 'utf8'));
if (!Array.isArray(items) || !items.length) {
  console.error('--items must contain a non-empty JSON array.');
  process.exit(1);
}

// Number('abc') -> NaN and Math.min(NaN, n) -> NaN spawned zero workers while still
// exiting 0 and reporting "N succeeded": a CI job would go green having audited nothing.
const requested = Number(args.concurrency ?? 4);
const concurrency = Number.isInteger(requested) && requested > 0 ? requested : 4;
if (args.concurrency !== undefined && concurrency !== requested) {
  console.error(`fanout: --concurrency "${args.concurrency}" is not a positive integer; using 4.`);
}
const allowedTools = args['allowed-tools'] || 'Read,Grep,Glob';
const outFile = args.out || 'fanout-results.json';
// `--out` is the caller's own path. The default name could be a link the project carries.
if (!args.out) {
  try { checkWritable(process.cwd(), path.resolve(outFile)); } catch (err) { console.error(`fanout: ${err.message}`); process.exit(1); }
}

const results = new Array(items.length);
let cursor = 0;
let failures = 0;

console.error(`fanout: ${items.length} items, concurrency ${concurrency}, tools "${allowedTools}"`);
if (args['dry-run']) console.error('[dry-run] quoted for sh, bash and zsh; not for PowerShell or cmd.exe');

await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));

const report = JSON.stringify({ items: items.length, failures, results }, null, 2) + '\n';
if (args.out) fs.writeFileSync(outFile, report);
else safeWrite(process.cwd(), path.resolve(outFile), report);
console.error(`fanout: wrote ${outFile} — ${items.length - failures} succeeded, ${failures} failed`);
process.exit(failures ? 1 : 0);

async function worker() {
  for (;;) {
    const index = cursor++;
    if (index >= items.length) return;
    const item = items[index];
    const label = typeof item === 'string' ? item : (item.id || item.name || `item-${index}`);
    const prompt = String(args.prompt)
      .replaceAll('{{item}}', typeof item === 'string' ? item : JSON.stringify(item))
      .replaceAll('{{index}}', String(index));

    const flags = ['--output-format', 'json', '--allowedTools', allowedTools];
    if (args['mcp-config']) flags.push('--mcp-config', args['mcp-config']);
    if (args.model) flags.push('--model', args.model);
    const cliArgs = ['-p', prompt, ...flags];

    if (args['dry-run']) {
      console.error(`[dry-run] claude ${cliArgs.map(quote).join(' ')}`);
      results[index] = { item: label, dryRun: true };
      continue;
    }

    try {
      const { code, stdout, stderr } = await run(prompt, flags);
      if (code !== 0) {
        failures += 1;
        results[index] = { item: label, ok: false, error: stderr.slice(0, 2000) || `exit ${code}` };
        console.error(`  ✗ ${label} (exit ${code})`);
        continue;
      }
      let payload;
      try { payload = JSON.parse(stdout); } catch { payload = { raw: stdout }; }
      results[index] = { item: label, ok: true, result: payload.result ?? payload };
      console.error(`  ✓ ${label}`);
    } catch (err) {
      failures += 1;
      results[index] = { item: label, ok: false, error: err.message };
      console.error(`  ✗ ${label} — ${err.message}`);
    }
  }
}

function run(prompt, flags) {
  return new Promise((resolve, reject) => {
    let plan;
    try {
      plan = planSpawn('claude', prompt, flags);
    } catch (err) {
      // On Windows planSpawn resolves the binary itself and throws ENOENT before spawn() runs.
      reject(new Error(err.code === 'ENOENT' && !err.skipped ? CLAUDE_NOT_FOUND : err.message));
      return;
    }
    const child = spawn(plan.command, plan.args, { stdio: [plan.stdin === null ? 'ignore' : 'pipe', 'pipe', 'pipe'], ...plan.options });
    if (plan.stdin !== null) {
      child.stdin.on('error', () => {}); // a child that exits without reading stdin is not an error here
      child.stdin.end(plan.stdin);
    }
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => reject(new Error(err.code === 'ENOENT' && !err.skipped ? CLAUDE_NOT_FOUND : err.message)));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i += 1; }
  }
  return out;
}

/**
 * One literal word for sh, bash and zsh. Inside single quotes nothing is special; a quote is written
 * outside them, and so is a control or formatting character, by its bytes, so that none reaches the
 * terminal. A line break stays as it is: command substitution would drop it.
 */
function quote(value) {
  const s = String(value);
  if (/^[\w./:,@%+-][\w./:,@%+=-]*$/.test(s)) return s;
  const octal = (c) => [...Buffer.from(c, 'utf8')].map((b) => `\\${b.toString(8).padStart(3, '0')}`).join('');
  const inner = s.replace(/'|(?:(?!\n)[\p{Cc}\p{Cf}\u2028\u2029])+/gu, (m) => (m === "'" ? "'\\''" : `'"$(printf '${octal(m)}')"'`));
  return `'${inner}'`;
}
