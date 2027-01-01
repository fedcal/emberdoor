// Emberdoor: which files a check of colours can say that it read whole, and why it cannot for the others.
// Apache-2.0. Node >= 22, standard library only.
//
// A program can make a colour in ways that no reader covers. So a script is read whole only when it is data: literals, and
// nothing worked out. A page is read whole only when no program is in it. Everything else is read in part, and named.

const LABELS = {
  js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', tsx: 'TypeScript', vue: 'Vue', svelte: 'Svelte', astro: 'Astro',
  dart: 'Dart', sass: 'Sass (indented)', xml: 'XML', html: 'page with a program in it', htm: 'page with a program in it', xhtml: 'page with a program in it', svg: 'SVG with a program or an entity in it',
};
export const partName = (ext) => LABELS[ext.slice(1)] ?? `${ext} template`;

const STRING = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\$]|\$(?!\{))*`/g;
/** Whether a script, its comments blanked, holds only literals: `export default { ... }`, `const x = { ... }`. */
export function isData(clean) {
  if (!/["'`]/.test(clean)) return false;
  const rest = clean.replace(STRING, '""')
    .replace(/^\s*(?:"";?\s*)*/, '') // "use strict"
    .replace(/\bimport\s+type\s+[^;"]*?from\s*"";?/g, ' ')
    .replace(/\bexport\s+(?:default|const\s+[\w$]+(?:\s*:\s*[\w$.<>, ]+?)?\s*=)(?=\s*[{["])|\b(?:const|let|var)\s+[\w$]+(?:\s*:\s*[\w$.<>, ]+?)?\s*=(?=\s*[{["])|\bmodule\.exports\s*=(?=\s*[{[])/g, ' ')
    .replace(/\bexport\s+default\s+[\w$]+\s*;?\s*$/, ' ')
    .replace(/\bas\s+const\b/g, ' ').replace(/\bsatisfies\s+[\w$.]+(?:<[\w$., <>]*>)?/g, ' ')
    .replace(/[\w$]+\s*:|""\s*:/g, ' ')
    .replace(/(?<![\w$])(?:true|false|null|undefined|-?(?:0x[\da-f]+|\d*\.?\d+(?:e[+-]?\d+)?))(?![\w$])/gi, ' ');
  return /^[\s{}[\],;"]*$/.test(rest);
}

/** The tags of a page: `[{ name, at, attributes: [{ name, value, at }] }]`. */
export function tagsOf(text) {
  return [...text.matchAll(/<([a-z][\w:.-]*)((?:[^"'>]|"[^"]*"|'[^']*')*)>/gi)].map((m) => {
    const from = m.index + 1 + m[1].length;
    const attributes = [...m[2].matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map((a) => {
      const value = a[2] ?? a[3] ?? a[4] ?? '';
      return { name: a[1].toLowerCase(), value, at: from + a.index + a[0].length - value.length - (a[4] === undefined && value !== '' ? 1 : 0) };
    });
    return { name: m[1].toLowerCase(), at: m.index, attributes };
  });
}

const DATA_SCRIPT = /^(?:application\/(?:[\w.-]+\+)?json|importmap|speculationrules)$/i;
export const holdsData = (tag) => tag.name === 'script' && tag.attributes.some((a) => a.name === 'type' && DATA_SCRIPT.test(a.value.trim()));
const BINDING = /^(?:[[(*@:]|v-|x-|ng-|on[a-z:-]|hx-on|(?:style|class|bind|on|use|transition|animate):)/i;
/** Whether a program, a template or an entity stands in a page, so that its text is not all that it can show. */
export function hasProgram(text) {
  if (/\{\{|\{%|\{#|<%|<\?(?!xml)|<!ENTITY|@(?:if|for|switch|defer)\s*[({]|\sstyle\s*=\s*["'][^"']*&(?:#|[a-z])/i.test(text)) return true;
  const tags = tagsOf(text);
  return tags.some((t) => (t.name === 'script' && !holdsData(t) && !t.attributes.some((a) => /^(xlink:)?(src|href)$/.test(a.name)) && !/^\s*<\/script/i.test(text.slice(text.indexOf('>', t.at) + 1)))
    || t.attributes.some((a) => BINDING.test(a.name) || a.name === 'srcdoc' || /^[{]/.test(a.value) || /^\s*javascript:/i.test(a.value)));
}

/** Whether an Android file is a list of colours and nothing else. */
export const isColourList = (text) => /<color\b/.test(text) && !text.split(/<!--[\s\S]*?-->/).join('').replace(/<\?xml[^>]*\?>/, '').replace(/<\/?resources\b[^>]*>/g, '').replace(/<color\s+name="[^"]+"\s*>\s*#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\s*<\/color>/gi, '').trim();
