/**
 * What makes a command that only reads start another program or write a file it does not show:
 * a variable of its environment, a git setting given on the command line, a shortened option
 * (ROADMAP M95, re-review of 2026-12-18, finding N1).
 *
 * `EDITOR='cp e FILE' git commit`, `GIT_TRACE=FILE git status` and `git fetch --upload-p='…'` are
 * all commands of the short list in lib/read-only-commands.mjs. For git the question is asked the
 * safe way round: a `GIT_*` variable or a setting that is not known to be harmless counts as risky.
 *
 * Pure functions. Node standard library only.
 */

/** Values of an editor or a pager that write no file of their own accord. */
const PLAIN_PROGRAM = /^(?:|cat|true|false|:|less|more|vi|vim|nvim|nano|emacs)$/;
const SWITCH = /^(?:|[0-2]|true|false)$/i;
/** `less` flags without `o` or `O`, which name a log file. */
const LESS_FLAGS = /^-?[A-NP-Za-np-z]*$/;

const HARMLESS_GIT = /^GIT_(?:(?:AUTHOR|COMMITTER)_\w+|DIR|WORK_TREE|NAMESPACE|TERMINAL_PROMPT|OPTIONAL_LOCKS|(?:LITERAL|GLOB|NOGLOB|ICASE)_PATHSPECS|FLUSH|CEILING_DIRECTORIES|DISCOVERY_ACROSS_FILESYSTEM|MERGE_AUTOEDIT|MERGE_VERBOSITY|PAGER_IN_USE|NO_LAZY_FETCH|NO_REPLACE_OBJECTS|ADVICE)$/;
const PROGRAM_VARIABLE = /^(?:EDITOR|VISUAL|PAGER|MANPAGER|BROWSER|GH_PAGER|GH_EDITOR|GH_BROWSER|BAT_PAGER|DELTA_PAGER|GIT_(?:PAGER|EDITOR|SEQUENCE_EDITOR))$/;
const ALWAYS_RISKY = /^(?:LD_\w+|DYLD_\w+|BASH_ENV|LESSOPEN|LESSCLOSE|RIPGREP_CONFIG_PATH|BAT_CONFIG_\w+|SSH_ASKPASS|TAR_OPTIONS|ZIPOPT)$/;

/** Can the variable, with this value, make a program that only reads run or write something else? */
export function riskyVariable(name, value = null) {
  const n = String(name).toUpperCase();
  const v = value === null ? null : String(value).trim();
  if (PROGRAM_VARIABLE.test(n)) return v === null || !PLAIN_PROGRAM.test(v);
  if (n === 'LESS') return v === null || !LESS_FLAGS.test(v);
  if (n === 'ENV') return v === null || !/^[\w-]*$/.test(v);
  if (/^GIT_TRACE/.test(n)) return v === null || !SWITCH.test(v);
  if (n.startsWith('GIT_')) return !HARMLESS_GIT.test(n);
  return ALWAYS_RISKY.test(n);
}

/** Settings of `git -c` that only change how git prints or records. */
const HARMLESS_SETTING = /^(?:(?:color|column|advice|user|author|committer|i18n|log|status|push|pull|branch|init|safe|commit|tag|rebase|gc|maintenance|pack|index|feature)\.|merge\.(?:ff|conflictstyle|log|renames)|fetch\.|http\.(?:version|postbuffer|sslverify|extraheader|lowspeed\w+)|diff\.(?:color\w*|renames|renamelimit|algorithm|context|interhunkcontext|noprefix|mnemonicprefix|submodule|relative|indentheuristic|wserrorhighlight)=|core\.(?:quotepath|autocrlf|safecrlf|eol|abbrev|ignorecase|precomposeunicode|longpaths|filemode|symlinks|whitespace|preloadindex|untrackedcache|commentchar)=)/i;

/** `KEY=VALUE` of `git -c`: known to start nothing, or switched to a value that starts nothing. */
export const harmlessSetting = (setting) => HARMLESS_SETTING.test(setting) || /=(?:cat|true|false|less|:|\/dev\/null)?$/.test(setting);

/**
 * Is `arg` one of these long options, whole or shortened? git and the GNU tools accept any
 * unambiguous beginning: `--upload-p=…` is `--upload-pack=…`. An option that is a word of its own
 * and the beginning of another (`--text`, `--textconv`) goes in `except`.
 */
export function abbreviates(arg, options, except = []) {
  if (!/^--[a-z]/.test(arg)) return false;
  const name = arg.split('=')[0];
  return !except.includes(name) && options.some((o) => o.startsWith(name));
}
