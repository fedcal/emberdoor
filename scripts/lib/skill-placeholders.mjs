/**
 * Finds text in a SKILL.md body that Claude Code replaces with an argument.
 *
 * `$N` is shorthand for `$ARGUMENTS[N]` and is substituted everywhere in the body, code blocks included
 * (https://code.claude.com/docs/en/skills.md, read 2026-12-17). `awk '{print $1}'` in a skill run with two
 * arguments therefore reaches Claude with the second argument in place of the field. With no argument at
 * that position the text stays as written, so the defect shows only when somebody passes arguments.
 *
 * Not reported: `\$1` (the documented escape) and `$` with two or more digits, such as `$20`: from 2.1.347
 * `$N` is one digit (changelog, not tested at run time). A skill that wants an argument writes
 * `$ARGUMENTS[N]`, so every bare `$N` is reported. In awk, `$(1)` is the same field and is never replaced.
 */
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
const PLACEHOLDER = /(\\*)(\$[0-9])(?![0-9])/g;

export function findArgumentPlaceholders(source) {
  const head = FRONTMATTER.exec(source)?.[0] ?? '';
  const firstLine = head.split('\n').length;
  return source.slice(head.length).split('\n').flatMap((line, i) =>
    [...line.matchAll(PLACEHOLDER)]
      .filter((m) => m[1].length !== 1) // exactly one backslash escapes; a doubled one does not
      .map((m) => ({ line: firstLine + i, token: m[2] })));
}
