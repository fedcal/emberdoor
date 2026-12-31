/**
 * The completion gate of 0.3.5, kept whole as the floor of the gate of today (ROADMAP M94, seventh review).
 *
 * hooks/stop-verify.mjs asks it first, on the same input, and what it refuses is refused: the newer
 * reading (lib/receipt-build.mjs) is not asked then, so nothing it finds can cancel the refusal. That
 * reading may only add. The three expressions and the walk are those of the released hook, with its known
 * holes: do not repair them here. `test/verify-gate-floor.test.mjs` compares the two on every change.
 * `"verify": { "gate": "phrase" }` leaves this as the only gate, so that its rate can be measured
 * beside the other's (ROADMAP 5.14.2, Q30). The released hook read the whole transcript to look at its last
 * 400 lines; this one reads those lines from the end, and no more than PHRASE_BYTES. A check further back
 * than that in one turn is not credited, so the answer can only be stricter than that of 0.3.5.
 */
import { linesFromEnd } from './tail-lines.mjs';

const WINDOW_LINES = 400;
export const PHRASE_BYTES = 16 * 1024 * 1024;

// `verified` on its own fired on truthful, hedged prose — "I verified the file exists, I have
// not run anything yet" was blocked — so it is anchored to an actual completion claim.
const CLAIM = /\b(all tests pass|tests are passing|everything works|it works now|fixed the (bug|issue)|build (is )?(green|passing)|verified (and (working|passing)|that (it|they|everything) (works|pass(es)?))|ready to (merge|ship|deploy)|fully working|done and tested)\b/i;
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
  const results = new Map();
  for (const line of linesFromEnd(transcriptPath, { maxLines: WINDOW_LINES, maxBytes: PHRASE_BYTES })) {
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
 * @returns {string|null} the phrase for which 0.3.5 refuses this stop; null when it lets the stop through
 */
export function refusedPhrase(input) {
  if (input.stop_hook_active) return null; // the continuation it forced
  const phrase = CLAIM.exec(String(input.last_assistant_message || ''))?.[0];
  if (!phrase) return null;
  try {
    return ranVerification(input.transcript_path) ? null : phrase;
  } catch {
    return null; // it never blocked on a transcript it could not read
  }
}
