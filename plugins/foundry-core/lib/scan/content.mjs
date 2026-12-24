/**
 * Content rules over commands, scripts and instructions: patterns from the catalogue, matched on
 * statements rather than raw lines, and the meaning rules of meaning.mjs. Matched text is never
 * shown.
 */
import { analyseCode, analyseInstruction } from './meaning.mjs';
import { statements, languageOf, LINE_CHARS } from './read-shell.mjs';
import { tick } from './clock.mjs';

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

/** Pattern matches as `{ id, line, key }`: on the whole text for prose, per statement for code. */
function patternHits(ctx, units, kind) {
  const hits = [];
  for (const rule of ctx.rules.values()) {
    if (!rule.patterns || !rule.appliesTo.includes(kind)) continue;
    let n = 0;
    for (const unit of units) {
      tick();
      for (const re of patternsOf(rule)) {
        re.lastIndex = 0;
        for (let m = re.exec(unit.text); m && n < 40; m = re.exec(unit.text)) {
          n += 1;
          hits.push({ id: rule.id, line: unit.line ?? lineAt(unit.text, m.index), key: m[0] });
        }
      }
    }
  }
  return hits;
}

/**
 * `kind` is command, script or instruction. `offset` shifts line numbers for an excerpt; `file`
 * gives the language of a script; `content` is what an acceptance of a match accepts.
 */
export function matchContent(ctx, text, kind, at, { offset = 0, label = '', numbered = true, file = '', content = text } = {}) {
  const lang = kind === 'command' ? 'sh' : languageOf(file, text);
  if (text.split('\n').some((l) => l.length > LINE_CHARS)) ctx.cnm(at, `lines longer than ${LINE_CHARS} characters were matched in pieces, not read whole`);
  const read = kind === 'instruction' ? analyseInstruction(text) : analyseCode(text, lang);
  const hits = [...read, ...patternHits(ctx, kind === 'instruction' ? [{ text }] : statements(text, lang), kind)];
  hits.overflow = read.overflow;
  if (read.cut) ctx.cnm(at, read.cut);
  if (hits.overflow) ctx.cnm(at, 'more matches than the scanner follows; the rest was not judged');
  for (const h of hits) {
    const line = numbered ? h.line + offset : null;
    ctx.add(h.id, at, { line, key: `${h.key} ${numbered ? '' : label}`.trim(), content, detail: label, review: h.review });
  }
}
