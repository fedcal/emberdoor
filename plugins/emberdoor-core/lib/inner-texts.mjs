/**
 * The text that a command gives to PowerShell or to `cmd` as commands: `powershell -Command "…"`, `pwsh -c "…"`,
 * `cmd /c …`, and `cmd //c …` as Git Bash wants it. In both a backslash parts folders. Not read: `-EncodedCommand`, a
 * script file, and what comes in on standard input. Node standard library only.
 */
const CMD_RUNS = /^\/{1,2}[ck]$/i;
const PWSH_RUNS = /^(?:--?|\/)c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?$/i;
const PWSH_OTHER = /^(?:--?|\/)(?:f|e)/i;

/** One word is the text; of several, those with a space in them had quotes. */
const joined = (words) => (words.length === 1 ? words[0] : words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(' '));

/** @returns {string|null} the text, null when the command gives none */
export function textForWindowsShell(name, args) {
  if (name === 'cmd') {
    const at = args.findIndex((a) => CMD_RUNS.test(a));
    return at === -1 ? null : joined(args.slice(at + 1)) || null;
  }
  if (name !== 'powershell' && name !== 'pwsh') return null;
  const at = args.findIndex((a) => PWSH_RUNS.test(a));
  if (at !== -1) return joined(args.slice(at + 1)) || null;
  // `powershell "…"`: without an option the words are the command.
  return args.some((a) => PWSH_OTHER.test(a)) ? null : args.find((a) => /\s/.test(a)) ?? null;
}
