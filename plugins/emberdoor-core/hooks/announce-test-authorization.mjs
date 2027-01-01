#!/usr/bin/env node
/**
 * SessionStart: say that the gate of active tests is off, with the reason, and which permission is open until when. Silent when
 * there is nothing to say. It decides nothing, so a failure is said in one line and never stops a session.
 */
import { readHookInput } from '../lib/emberdoor.mjs';
import { gateStatus } from '../lib/test-authorization.mjs';

const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').slice(0, 500);

async function said() {
  // Read through the kernel, which also notes the event for the line that times this hook.
  const input = await readHookInput();
  if (!Object.keys(input).length) return [];
  return gateStatus(typeof input.cwd === 'string' ? input.cwd : undefined).lines;
}

const lines = await said().catch((e) => [`test-authorization gate: its state could not be read (${e?.name ?? 'Error'})`]);
if (lines.length) {
  const text = lines.map((l) => `Emberdoor: ${plain(l)}`).join('\n');
  process.stdout.write(`${JSON.stringify({ systemMessage: text, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } })}\n`);
}
