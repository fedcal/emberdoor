/**
 * What happened in a session, from the transcripts Claude Code writes itself. Nothing here comes from a hook, so it can
 * be compared with what the office says. Only names, identifiers and times are taken out: no prompt and no answer.
 */
import fs from 'node:fs';
import path from 'node:path';

const linesOf = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const partsOf = (line, type) => (Array.isArray(line.message?.content) ? line.message.content.filter((c) => c.type === type).map((c) => ({ ...c, ts: line.timestamp })) : []);

/**
 * Each call from the moment the model asked for it to the moment its result was there. Of calls asked together, Claude
 * Code may run one after the other, and the transcript does not say when a later one began: those are `behind` another.
 */
function callsOf(lines) {
  const results = new Map(lines.flatMap((l) => partsOf(l, 'tool_result')).map((r) => [r.tool_use_id, r]));
  return lines.flatMap((l) => partsOf(l, 'tool_use')).map(({ id, name, ts }) => ({ id, tool: name, from: ts, to: results.get(id)?.ts ?? null, failed: results.get(id)?.is_error === true }))
    .map((call, i, all) => ({ ...call, behind: all.slice(0, i).some((c) => c.to > call.from) }));
}
/** The handoffs an agent wrote: read from what it asked to write, not from the file the office reads. */
const handoffsOf = (lines, agent) => lines.flatMap((l) => partsOf(l, 'tool_use')).filter((c) => c.name === 'Write' && /handoff\.v2/.test(c.input?.content ?? ''))
  .map((c) => { const { producedBy: from, to, status } = JSON.parse(c.input.content); return { agent, from, to, status, at: c.ts }; });

/** `folder` holds `<session>.jsonl` and `<session>/subagents/`. */
export function truthOf(folder, session) {
  const inner = path.join(folder, session, 'subagents');
  const agents = fs.readdirSync(inner).filter((f) => f.endsWith('.jsonl')).map((file) => {
    const lines = linesOf(path.join(inner, file));
    const id = lines.find((l) => l.agentId).agentId;
    const { agentType: type, toolUseId: call } = JSON.parse(fs.readFileSync(path.join(inner, file.replace(/\.jsonl$/, '.meta.json')), 'utf8'));
    const spoken = lines.filter((l) => l.type === 'user' || l.type === 'assistant').map((l) => l.timestamp);
    return { id, type, call, began: spoken[0], ended: spoken.at(-1), calls: callsOf(lines), handoffs: handoffsOf(lines, id) };
  });
  return {
    session, main: { calls: callsOf(linesOf(path.join(folder, `${session}.jsonl`))) },
    agents: agents.map(({ handoffs: _, ...a }) => a).sort((a, b) => (a.began < b.began ? -1 : 1)),
    handoffs: agents.flatMap((a) => a.handoffs).sort((a, b) => (a.at < b.at ? -1 : 1)),
  };
}
