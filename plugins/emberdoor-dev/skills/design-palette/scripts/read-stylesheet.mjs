// Emberdoor: a stylesheet as a list of statements, none passed over. CSS, SCSS, Less and PostCSS; not indented Sass.
// Apache-2.0. Node >= 22, standard library only.
//
// Every character of the text belongs to one statement: a declaration, the head of a block, or a call (`@include x(...)`,
// `@return ...`, `.mixin(...)`). That is why a check can say that it read such a file whole.

/** `{ statements: [{ text, at, block }], whole }`. Comments must be blanks already. `whole` is false for a text cut in the middle. */
export function statementsOf(css) {
  const statements = [];
  let from = 0; let depth = 0; let braces = 0;
  const end = (i, block) => { if (css.slice(from, i).trim()) statements.push({ text: css.slice(from, i), at: from, block }); from = i + 1; };
  for (let i = 0; i < css.length; i += 1) {
    const c = css[i];
    if (c === '\\') i += 1;
    else if (c === '"' || c === "'") {
      const q = c;
      for (i += 1; i < css.length && css[i] !== q && css[i] !== '\n'; i += 1) if (css[i] === '\\') i += 1;
    } else if ((c === '#' || c === '@' || c === '$') && css[i + 1] === '{') { // an interpolation is part of the statement
      let inner = 0;
      for (i += 1; i < css.length; i += 1) { if (css[i] === '{') inner += 1; else if (css[i] === '}' && (inner -= 1) === 0) break; }
    } else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (depth) continue;
    else if (c === ';') end(i, false);
    else if (c === '{') { braces += 1; end(i, true); } else if (c === '}') { braces -= 1; end(i, false); }
  }
  end(css.length, false);
  return { statements, whole: depth === 0 && braces === 0 };
}

const NAME = String.raw`(?:[\w-]+\.)?(?:[\w$@*-]|#\{[^}]*\}|@\{[^}]*\})+`;
const DECLARATION = new RegExp(`^\\s*(${NAME})\\s*\\+?_?:([\\s\\S]*)$`);
/** Blocks whose head paints nothing: a condition, a name, a place. */
const HEAD_ONLY = /^\s*@(?:-\w+-)?(?:media|supports|container|layer|keyframes|font-face|page|scope|property|starting-style|counter-style|font-feature-values|font-palette-values|position-try|view-transition|at-root|tailwind|theme|utility|variant|custom-variant|screen|document|nest)\b/;
const NOT_A_STYLE = /^\s*@(?:charset|import|extend|namespace|layer|tailwind|source|plugin|config|reference|custom-variant|debug|warn|error|content)\b/;

/** `[{ kind: 'declaration', name, value, at } | { kind: 'call', value, at }]`, where `at` is the place of the value. */
export function readStylesheet(css) {
  const { statements, whole } = statementsOf(css);
  const parts = statements.flatMap(({ text, at, block }) => {
    const call = { kind: 'call', value: text, at };
    if (block) {
      if (HEAD_ONLY.test(text)) return [];
      if (/^\s*@/.test(text)) return [call];
      const nested = /^\s*[\w-]+:\s+\S/.test(text) && DECLARATION.exec(text); // `font: 12px { family: x }`
      if (nested && !/[&>~,]|::/.test(text)) return [{ kind: 'declaration', name: nested[1], value: nested[2], at: at + text.length - nested[2].length }];
      const bracket = text.indexOf('('); // the head of a mixin of Less, with the values it falls back to
      return bracket >= 0 && /@[\w-]+/.test(text.slice(bracket)) ? [{ kind: 'call', value: text.slice(bracket), at: at + bracket }] : [];
    }
    const m = /^\s*@(?:include|return|apply|each|if|else|use|forward|function|mixin)\b/.test(text) ? null : DECLARATION.exec(text);
    if (m) return [{ kind: 'declaration', name: m[1], value: m[2], at: at + text.length - m[2].length }];
    if (NOT_A_STYLE.test(text)) return [];
    if (/^\s*@/.test(text)) return [call];
    const bracket = text.indexOf('(');
    return bracket >= 0 ? [{ kind: 'call', value: text.slice(bracket), at: at + bracket }] : [];
  });
  return { parts, whole };
}
