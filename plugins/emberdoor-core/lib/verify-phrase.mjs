/**
 * The completion gate of 0.3.5, kept as the floor of the gate of today (ROADMAP M94, seventh review), with one repair.
 *
 * hooks/stop-verify.mjs asks it first, on the same input, and what it refuses is refused: the newer
 * reading (lib/receipt-build.mjs) is not asked then, so nothing it finds can cancel the refusal. That
 * reading may only add. The three expressions and the walk are those of the released hook, with its known
 * holes. `test/verify-gate-floor.test.mjs` compares the two on every change.
 *
 * THE ONE REPAIR (2026-12-31, after the benign corpus of ROADMAP M100
 * measured it). 0.3.5 looked for the phrase and not for its meaning, so it refused an agent that honestly wrote
 * "the change is not ready to merge": the sentence the gate exists to obtain. A phrase that is denied in its own
 * clause no longer counts (lib/negated-claim.mjs). Every other phrase of the same message still does, and a
 * denial that is not recognised is refused as before. Nothing else here may be made looser: a proposal goes
 * through a corpus of honest and of twisted messages first, as `test/negated-claim.test.mjs` does for this one.
 *
 * `"verify": { "gate": "phrase" }` leaves this as the only gate, so that its rate can be measured
 * beside the other's (ROADMAP 5.14.2, Q30). It reads the whole transcript, as the released hook did, and
 * only when the message holds one of its phrases.
 */
import fs from 'node:fs';

import { isDenied } from './negated-claim.mjs';

// `verified` on its own fired on truthful, hedged prose — "I verified the file exists, I have
// not run anything yet" was blocked — so it is anchored to an actual completion claim.
const CLAIM = /\b(all tests pass|tests are passing|everything works|it works now|fixed the (bug|issue)|build (is )?(green|passing)|verified (and (working|passing)|that (it|they|everything) (works|pass(es)?))|ready to (merge|ship|deploy)|fully working|done and tested)\b/i;
const EVERY_CLAIM = new RegExp(CLAIM.source, 'gi');
// Two independent alternatives: a runner whose name already contains the keyword (pytest, go
// test, node --test) could never match the older single form. The bounded {0,200} keeps
// backtracking linear on long transcript blobs.
const VERIFY = /\b(?:npm|pnpm|yarn|mvn|gradle|cargo|make)\b[^\n]{0,200}?\b(?:test|verify|check|build|lint|e2e|ci)\b|(?:^|[\s"'`])(?:pytest|go test|dotnet test|ng test|bun test|node --test|\.\/gradlew|\.\/mvnw|npx? (?:jest|vitest|playwright))\b/i;
// A command that only prints, reads or records the name of a runner has run nothing.
const MENTIONS_ONLY = /^\s*(?:sudo\s+)?(?:echo|printf|grep|rg|ag|cat|less|more|head|tail|sed|awk|ls|find|git\s+(?:commit|tag|grep|log|show|add|diff|status))\b/;

/** Did a test, build or lint command this gate knows end without an error in the turn that is ending? Throws when the transcript cannot be read. */
function ranVerification(transcriptPath) {
  // Walk backwards and stop at the user message that opened this turn. Only a real Bash
  // tool_use counts, and a result with is_error:true (a failed run, a rejected call) does not.
  const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n').slice(-400);
  const results = new Map();
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const role = entry.message?.role ?? entry.role;
    const content = entry.message?.content ?? entry.content ?? '';
    const blocks = Array.isArray(content) ? content : [];
    for (const c of blocks) {
      if (c?.type === 'tool_result' && c.tool_use_id) results.set(c.tool_use_id, c);
    }
    const isToolResult = blocks.some((c) => c?.type === 'tool_result');
    if (role === 'user' && !isToolResult) break;
    const ranBash = blocks.some((c) => {
      if (c?.type !== 'tool_use' || c?.name !== 'Bash') return false;
      const command = String(c.input?.command ?? '');
      if (!VERIFY.test(command) || MENTIONS_ONLY.test(command)) return false;
      return results.get(c.id)?.is_error !== true;
    });
    if (ranBash) return true;
  }
  return false;
}

/**
 * @param {object} input  what the runtime handed the Stop hook
 * @returns {string|null} the first phrase that claims something no run backs; null when the stop goes through
 */
export function refusedPhrase(input) {
  if (input.stop_hook_active) return null; // the continuation it forced
  const message = String(input.last_assistant_message || '');
  const phrase = [...message.matchAll(EVERY_CLAIM)].find((m) => !isDenied(message, m))?.[0];
  if (!phrase) return null;
  try {
    return ranVerification(input.transcript_path) ? null : phrase;
  } catch {
    return null; // it never blocked on a transcript it could not read
  }
}
