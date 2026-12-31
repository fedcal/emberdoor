/**
 * Commands that would have Emberdoor's own program write its configuration without the checks that the program makes.
 * Node standard library only.
 */
import { PRODUCT_NAMES, envNames } from './names.mjs';

// `emberdoor profile` and `emberdoor uninstall --apply` write the switchboard themselves. Since the
// re-review of f674d17 (F1c) neither has a trust path: in an initialised project a profile never
// loosens and uninstall refuses while a gate is on, whatever the flags, terminal or environment
// (lib/profile-guard.mjs, bin/emberdoor.mjs). The CLI is the boundary. The denials below are
// defence in depth only, and are known to miss a CLI reached through a symlink, a variable, a
// glob or an escape; no test may rely on them.
// `emberdoor.mjs profile`, and the argv-list spelling `'emberdoor.mjs', 'profile'` of a wrapper.
// `migrate --apply` adds a person's own allow rules, so it is judged the same way.
const emberdoorCli = (verbs) => new RegExp(String.raw`(?:${PRODUCT_NAMES.join('|')})(?:\.mjs)?["']?[\s,"'\]\[]+(?:${verbs})\b`, 'i');
const EMBERDOOR_CLI = emberdoorCli('profile|uninstall');
const MIGRATE = emberdoorCli('migrate');
const CLEARS_CLAUDECODE = new RegExp([
  String.raw`\bCLAUDECODE=(?:''|""|(?=[\s;&|)]|$))`, // CLAUDECODE= node …
  String.raw`\bunset\b[^;&|\n]*\bCLAUDECODE\b`,
  String.raw`\b(?:export\s+-n|typeset\s+\+x|declare\s+\+x|unexport|unsetenv)\b[^;&|\n]*\bCLAUDECODE\b`,
  String.raw`\bset\s+-e[a-z]*\s+CLAUDECODE\b`, // fish: set -e CLAUDECODE
  String.raw`(?:-u\s*|--unset[= ])CLAUDECODE\b`,
  String.raw`\benv\b[^;&|\n]*\s(?:-i|--ignore-environment|-)(?=\s)`,
  String.raw`Env:\\?CLAUDECODE\b`,
  String.raw`\$env:CLAUDECODE\s*=`,
  String.raw`delete\s+process\.env\.CLAUDECODE|environ\.pop\(\s*['"]CLAUDECODE`,
].join('|'), 'i');

// A caller-chosen profile, --force (no longer an option; a sign of the old bypass), or a
// pseudo-terminal wrapper of the kind that once satisfied a TTY check.
const LOOSENS_EMBERDOOR_CLI = new RegExp([
  String.raw`\b(?:${envNames('PROFILES_DIR').join('|')})\b`,
  String.raw`(?:^|\s)--force\b|\b(?:script|unbuffer|expect|socat|ptyexec|pexpect|winpty|conpty)\b|\bpty\.(?:spawn|fork|openpty)|node-pty`,
].join('|'), 'i');

/**
 * `git commit -m '…'`, the message in quotes with nothing for the shell to fill in. It starts its own command and no
 * quote comes before it, so the quotes read here are the ones the shell reads.
 */
const COMMIT_MESSAGE = /^((?:[^"'`$\\#<(]*[;&|\n])?[ \t]*git[ \t]+commit)(?:[ \t]+(?:-[A-Za-z]+|"[^"$`\\]*"|'[^'$`\\]*'))+/;
export function clearsClaudeCodeForEmberdoorCli(text) {
  const loosens = (t) => CLEARS_CLAUDECODE.test(t) || LOOSENS_EMBERDOOR_CLI.test(t);
  if (EMBERDOOR_CLI.test(text) && loosens(text)) return true;
  // `migrate` is an ordinary word of a commit message.
  const run = text.replace(COMMIT_MESSAGE, '$1');
  return MIGRATE.test(run) && loosens(run);
}
