/**
 * Is a whole shell command one interpreter with code that can do nothing but print (ROADMAP M100, REQ-BENCH-E-002)?
 *
 * Two earlier versions asked what the code must NOT hold, and each let through code that writes a file. This one is a
 * closed grammar instead: every character of the command is accounted for, or the answer is no.
 *  - the command is `node -e CODE`, `python3 -c CODE`, or `python3 - <<'WORD'` with its body, and nothing else: no other
 *    command, option, variable before it, redirection or word after it;
 *  - the shell opens nothing in the code: no `$`, backtick, backslash or `!`;
 *  - each statement gives a plain string a name, or prints a string, a name or its length;
 *  - a string holds only ASCII letters, digits, spaces and `_ . / : , -`.
 * Such a command does what the same command does with any other string in it. Node standard library only.
 */
import { step } from './judge-budget.mjs';

const TEXT = String.raw`(?:"[\w ./:,-]*"|'[\w ./:,-]*')`;
const NAME = String.raw`[A-Za-z_]\w*`;
const LANGUAGES = {
  node: { flag: '-e', statement: new RegExp(`^(?:(?:const|let|var) ${NAME} = ${TEXT}|console\\.log\\((?:${TEXT}|${NAME}(?:\\.length)?)\\))$`) },
  python: { flag: '-c', statement: new RegExp(`^(?:${NAME} = ${TEXT}|print\\((?:${TEXT}|${NAME}|len\\(${NAME}\\))\\))$`) },
};
const INLINE = /^(node|python)3? (-[ec]) (?:'([^'\\\r]*)'|"([^"\\$`!\r]*)")$/;
const HEREDOC = /^(node|python)3? - ?<<'(\w+)'\n([^\r]*)\n(\w+)$/;

/** No string of the grammar holds a `;` or a new line, so these always end a statement. */
const onlyPrints = (code, { statement }) => {
  const parts = code.split(/[;\n]/).map((s) => s.replace(/^ +| +$/g, '')).filter(Boolean);
  return parts.length > 0 && parts.every((s) => statement.test(s));
};

/** @param {string} command the whole command, as the tool received it */
export function printsOnly(command) {
  step(command.length);
  const inline = INLINE.exec(command);
  if (inline) return LANGUAGES[inline[1]].flag === inline[2] && onlyPrints(inline[3] ?? inline[4], LANGUAGES[inline[1]]);
  const heredoc = HEREDOC.exec(command);
  return heredoc !== null && heredoc[2] === heredoc[4] && onlyPrints(heredoc[3], LANGUAGES[heredoc[1]]);
}
