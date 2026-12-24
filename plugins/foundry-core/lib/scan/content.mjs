/** Pattern rules over text: commands, scripts and instructions. Matched text is never shown. */

const compiled = new WeakMap();

function patternsOf(rule) {
  if (!compiled.has(rule)) compiled.set(rule, rule.patterns.map((p) => new RegExp(p, `g${rule.flags || ''}`)));
  return compiled.get(rule);
}

export const lineAt = (text, index) => {
  let line = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) line += 1;
  return line;
};

/** `kind` is command, script or instruction. `offset` shifts line numbers for an excerpt. */
export function matchContent(ctx, text, kind, at, { offset = 0, label = '', numbered = true } = {}) {
  for (const rule of ctx.rules.values()) {
    if (!rule.patterns || !rule.appliesTo.includes(kind)) continue;
    let hits = 0;
    for (const re of patternsOf(rule)) {
      re.lastIndex = 0;
      for (let m = re.exec(text); m && hits < 20; m = re.exec(text)) {
        hits += 1;
        const line = numbered ? lineAt(text, m.index) + offset : null;
        ctx.add(rule.id, at, { line, key: m[0], detail: label });
      }
    }
  }
}
