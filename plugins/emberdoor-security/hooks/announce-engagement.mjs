#!/usr/bin/env node
/**
 * SessionStart: say that the gate of active tests is off, with the reason, and which permission is open until when. Silent when
 * there is nothing to say. It decides nothing, so a failure is said in one line and never stops a session.
 */
import { gateStatus } from '../lib/gate-status.mjs';
import { GATE_MODULES, loadKernel } from '../lib/kernel.mjs';

const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').slice(0, 500);

async function said() {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  let cwd;
  try { cwd = JSON.parse(Buffer.concat(parts).toString('utf8'))?.cwd; } catch { return []; }
  const kernel = await loadKernel({ modules: GATE_MODULES });
  return kernel.error ? [] : gateStatus(typeof cwd === 'string' ? cwd : undefined, kernel).lines;
}

const lines = await said().catch((e) => [`engagement gate: its state could not be read (${e?.name ?? 'Error'})`]);
if (lines.length) {
  const text = lines.map((l) => `Emberdoor: ${plain(l)}`).join('\n');
  process.stdout.write(`${JSON.stringify({ systemMessage: text, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } })}\n`);
}
