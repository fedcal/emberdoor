/**
 * The public names of a source file, by the way its language marks them, line by line (ROADMAP M137).
 * The basis is `matched`: no parser is run, so a declaration inside a comment or a string that starts
 * a line is taken too. Only an identifier leaves the file, never a signature or a value. Each pattern
 * runs in linear time. Pure; no I/O.
 */
import { SECRETS } from '../secrets.mjs';

const NAME = '([A-Za-z_$][A-Za-z0-9_$]{0,79})(?![A-Za-z0-9_$])';
const JS = [
  new RegExp(`^export\\s+(?:default\\s+)?(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:function\\b\\s*\\*?|class\\b|const\\b|let\\b|var\\b|interface\\b|type\\b|enum\\b)\\s*${NAME}`),
  new RegExp(`^(?:module\\.)?exports\\.${NAME}\\s*=(?!=)`),
];
const DECLARED = `(?:class|interface|record|enum|struct)\\s+${NAME}`;
const PATTERNS = {
  javascript: JS,
  typescript: JS,
  python: [new RegExp(`^(?:async\\s+)?(?:def|class)\\s+(?!_)${NAME}`)],
  go: [new RegExp(`^(?:func\\s+(?:\\([^)]{0,200}\\)\\s*)?|type\\s+)(?=[A-Z])${NAME}`)],
  rust: [new RegExp(`^pub\\s+(?:async\\s+|unsafe\\s+|const\\s+)?(?:fn|struct|enum|trait)\\s+${NAME}`)],
  java: [new RegExp(`^\\s*public\\s+(?:(?:static|final|abstract|sealed)\\s+)*${DECLARED}`)],
  csharp: [new RegExp(`^\\s*public\\s+(?:(?:static|sealed|abstract|partial|readonly)\\s+)*${DECLARED}`)],
};
const LIST = /^export\s*\{([^}]{0,2000})\}/;
const MAX_PER_FILE = 500;

export const hasExtractor = (language) => Object.hasOwn(PATTERNS, language);

/** `{ names: [{ name, line }], cut }` for one text. */
export function interfacesOf(text, language) {
  const names = [];
  if (!hasExtractor(language)) return { names, cut: false };
  const lines = text.split(/\r?\n/);
  const take = (name, line) => { if (name && !SECRETS.some((s) => s.re.test(name))) names.push({ name, line }); };
  for (let i = 0; i < lines.length && names.length <= MAX_PER_FILE; i += 1) {
    const list = PATTERNS[language] === JS ? LIST.exec(lines[i]) : null;
    if (list) for (const part of list[1].split(',')) take(/^\s*(?:type\s+)?(?:[\w$]+\s+as\s+)?([A-Za-z_$][\w$]{0,79})\s*$/.exec(part)?.[1], i + 1);
    else take(PATTERNS[language].map((re) => re.exec(lines[i])?.[1]).find(Boolean), i + 1);
  }
  return { names: names.slice(0, MAX_PER_FILE), cut: names.length > MAX_PER_FILE };
}
