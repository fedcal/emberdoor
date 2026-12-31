/**
 * What Emberdoor adds to a session, measured (ROADMAP M88, REQ-BENCH-P-006): the tokens the model received for the
 * first reply of a session with Emberdoor, minus those of the same session without it. Both numbers are the `usage`
 * that Claude Code keeps in the transcript; nothing here starts a session, since that is a paid call.
 *
 * Two sessions can be compared only with the same model, version of Claude Code and first prompt. The rest (other
 * plugins, settings, the folder) is not in the transcript: who gives the files answers for it. Counts only: no text of
 * a transcript is returned. The shape of the transcript was observed (2026-12-31), it is not documented.
 * Node standard library only.
 */
import { modelText } from './emberdoor.mjs';

const parsed = (line) => { try { return JSON.parse(line); } catch { return null; } };
const plain = (content) => (Array.isArray(content) ? content.map((c) => c?.text ?? '').join('\n') : String(content));
const VERSION = /^\d+\.\d+\.\d+$/;

/** `{ prompt, tokens, model, claudeCode }` of the first reply that a model wrote in the main conversation, or null. */
function firstReply(transcript) {
  let prompt = null;
  for (const line of transcript.split('\n')) {
    const o = line.trim() ? parsed(line) : null;
    if (!o || o.isSidechain || o.isMeta) continue;
    if (o.type === 'user') prompt ??= plain(o.message?.content);
    const u = o.type === 'assistant' ? o.message?.usage : null;
    if (!u) continue;
    const counts = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].map((n) => (Number.isFinite(n) ? n : 0));
    const tokens = counts.reduce((a, b) => a + b, 0);
    if (tokens > 0) return { prompt, tokens, model: modelText(o.message.model), claudeCode: VERSION.test(o.version) ? o.version : 'unknown' };
  }
  return null;
}

/** `{ tokens, withTokens, withoutTokens, model, claudeCode }`, or `{ reason }` when the two cannot be compared. */
export function measuredEager(withText, withoutText) {
  const [on, off] = [firstReply(withText), firstReply(withoutText)];
  if (!on || !off) return { reason: `the session ${on ? 'without' : 'with'} Emberdoor holds no reply with a token count` };
  if (on.model !== off.model) return { reason: 'the two sessions used different models' };
  if (on.claudeCode !== off.claudeCode) return { reason: 'the two sessions ran on different versions of Claude Code' };
  if (on.prompt !== off.prompt) return { reason: 'the two sessions have different first prompts' };
  if (on.tokens <= off.tokens) return { reason: 'the session with Emberdoor is not larger than the one without: are the two files in the right order?' };
  return { tokens: on.tokens - off.tokens, withTokens: on.tokens, withoutTokens: off.tokens, model: on.model, claudeCode: on.claudeCode };
}
