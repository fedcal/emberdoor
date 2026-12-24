/**
 * The phrase-matching completion gate that the receipt gate replaced (ROADMAP M94), kept
 * selectable with `"verify": { "gate": "phrase" }` so that its V7 rate can be measured beside
 * the rate of the gate that replaced it (ROADMAP 5.14.2, Q30). The two expressions and the walk
 * are the ones hooks/stop-verify.mjs shipped up to 0.3.0, unchanged: this is a measured
 * instrument, so its known holes are left open here on purpose. It still reads the whole
 * transcript to keep 400 lines of it (performance defect D6, fixed only in the receipt gate,
 * which asks this one what it refused and hands it the lines it read: lib/earlier-refusals.mjs).
 */
import fs from 'node:fs';

// `verified` on its own fired on truthful, hedged prose — "I verified the file exists, I have
// not run anything yet" was blocked — so it is anchored to an actual completion claim.
export const CLAIM = /\b(all tests pass|tests are passing|everything works|it works now|fixed the (bug|issue)|build (is )?(green|passing)|verified (and (working|passing)|that (it|they|everything) (works|pass(es)?))|ready to (merge|ship|deploy)|fully working|done and tested)\b/i;
// Two independent alternatives: a runner whose name already contains the keyword (pytest, go
// test, node --test) could never match the older single form. The bounded {0,200} keeps
// backtracking linear on long transcript blobs.
const VERIFY = /\b(?:npm|pnpm|yarn|mvn|gradle|cargo|make)\b[^\n]{0,200}?\b(?:test|verify|check|build|lint|e2e|ci)\b|(?:^|[\s"'`])(?:pytest|go test|dotnet test|ng test|bun test|node --test|\.\/gradlew|\.\/mvnw|npx? (?:jest|vitest|playwright))\b/i;
// A command that only prints, reads or records the name of a runner has run nothing.
const MENTIONS_ONLY = /^\s*(?:sudo\s+)?(?:echo|printf|grep|rg|ag|cat|less|more|head|tail|sed|awk|ls|find|git\s+(?:commit|tag|grep|log|show|add|diff|status))\b/;

/**
 * @param {{message: string, transcriptPath?: string, lines?: string[]}} args  lines: the transcript, when the caller has read it
 * @returns {'no-claim'|'verified'|'unverified'|'unreadable'}
 * unreadable: the transcript could not be read; the old gate never blocked on that.
 */
export function phraseGate({ message, transcriptPath, lines: given = null }) {
  if (!CLAIM.test(String(message || ''))) return 'no-claim';
  try {
    // Walk backwards and stop at the user message that opened this turn. Only a real Bash
    // tool_use counts, and a result with is_error:true (a failed run, a rejected call) does not.
    const lines = (given ?? fs.readFileSync(transcriptPath, 'utf8').split('\n')).slice(-400);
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
      if (ranBash) return 'verified';
    }
  } catch {
    return 'unreadable';
  }
  return 'unverified';
}
