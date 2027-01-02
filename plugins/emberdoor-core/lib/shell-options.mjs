/**
 * The long options of bash. It takes them with two dashes or with one (`-norc`), by their whole name, as long as no short option
 * came before: behind `-x`, the word `-norc` is four letters. Read on 2027-01-02 in the answers of bash 3.2 and 5.3.
 *
 *   longOptions(name, args, plain)   the arguments of the shell `name`, with each of those options written with two dashes, so that
 *                                    who looks for `-c` or `-n` in a group of letters does not find it in a name. `plain` takes the
 *                                    quotes off a word. Another shell gets its arguments back as they are.
 */
const LONG = /^--?(debug|debugger|dump-po-strings|dump-strings|help|init-file|login|noediting|noprofile|norc|posix|pretty-print|protected|rcfile|restricted|verbose|version|wordexp)$/;
const TAKES_FILE = new Set(['init-file', 'rcfile']);
/** `sh` is bash on macOS and on some Linux systems; where it is not, it refuses these words. */
const IS_BASH = /^(?:bash|rbash|sh)$/;

export function longOptions(name, args, plain = (word) => word) {
  if (!IS_BASH.test(name) || !String(args[0] ?? '').includes('-')) return args;
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    const long = LONG.exec(plain(args[i] ?? ''))?.[1];
    if (!long) return [...out, ...args.slice(i)];
    out.push(`--${long}`);
    if (TAKES_FILE.has(long) && i + 1 < args.length) out.push(args[i += 1]);
  }
  return out;
}
