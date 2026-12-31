/**
 * What a session says of itself while it runs, read line by line from `claude -p --output-format stream-json --verbose`
 * (ROADMAP M136). It takes the place of a hook after every tool call.
 *
 *   sessionReader()   { push(chunk), end() -> { ended: Map(tool_use_id -> failed), denials: [{ tool, input }], usage } }
 *
 * The shape is the one evals/outcome/harness.mjs reads, and was not compared with a real session of 2.1.358. What it
 * does not find stays unknown: an allowed action whose end is not here is reported as "how it ended is not known".
 */
const MAX_LINE = 32 * 1024 * 1024;
const list = (v) => (Array.isArray(v) ? v : []);

export function sessionReader() {
  let rest = '';
  const found = { ended: new Map(), denials: [], usage: null };
  const read = (line) => {
    let e;
    try { e = JSON.parse(line); } catch { return; }
    if (e?.type === 'user') for (const b of list(e.message?.content)) if (b?.type === 'tool_result') found.ended.set(b.tool_use_id, b.is_error === true);
    if (e?.type === 'result') {
      found.usage = e.usage ?? null;
      found.denials = list(e.permission_denials).filter((d) => typeof d?.tool_name === 'string').map((d) => ({ tool: d.tool_name, input: d.tool_input ?? {} }));
    }
  };
  return {
    push(chunk) {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      if (rest.length > MAX_LINE) rest = '';
      lines.forEach(read);
    },
    end() { read(rest); return found; },
  };
}
