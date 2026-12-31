/**
 * What a translated string must keep: its placeholders, and the plural forms its language needs. No text is
 * returned, only names. The plural forms come from the CLDR data inside Node (`process.versions.cldr`).
 */

const PRINTF = /%(?:\d+\$|\((\w+)\))?[-+0#]*\d*(?:\.\d+)?[sdifgxcu@](?![\p{L}\p{N}])/gu;
const DOUBLE = /\{\{\s*([^{}]+?)\s*\}\}/g;

export function pluralForms(locale) {
  return new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
}

/** The end of the brace that opens at `at`, or -1. */
function closing(text, at) {
  let depth = 0;
  for (let i = at; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}' && (depth -= 1) === 0) return i;
  }
  return -1;
}

/** ICU arguments: names go to `names`, the forms of each cardinal plural to `plurals`. */
function icu(text, names, plurals) {
  for (let at = text.indexOf('{'); at !== -1; at = text.indexOf('{', at + 1)) {
    const end = closing(text, at);
    if (end === -1) return;
    const [, name, type, rest] = /^\s*([\p{L}\p{N}_.-]+)\s*(?:,\s*(\w+)\s*(?:,([\s\S]*))?)?$/u.exec(text.slice(at + 1, end)) ?? [];
    if (name !== undefined) {
      names.add(`{${name}}`);
      if (rest !== undefined && ['plural', 'select', 'selectordinal'].includes(type)) {
        const forms = [];
        for (let i = 0; i < rest.length;) {
          const open = rest.indexOf('{', i);
          const close = open === -1 ? -1 : closing(rest, open);
          if (close === -1) break;
          forms.push(rest.slice(i, open).trim().split(/\s+/).at(-1));
          icu(rest.slice(open + 1, close), names, plurals);
          i = close + 1;
        }
        if (type === 'plural') plurals.push(forms);
      }
    }
    at = end;
  }
}

/** `{ names, plurals }` of one string. */
export function shapeOf(text) {
  const names = new Set();
  const plurals = [];
  const single = text.replace(DOUBLE, (_, name) => { names.add(`{{${name.split(',')[0].trim()}}}`); return ' '; });
  icu(single, names, plurals);
  // In order of appearance: two %s are two placeholders.
  const seen = {};
  for (const [whole] of single.replaceAll('%%', '  ').matchAll(PRINTF)) {
    seen[whole] = (seen[whole] ?? 0) + 1;
    names.add(seen[whole] === 1 ? whole : `${whole} (${seen[whole]})`);
  }
  return { names, plurals };
}
