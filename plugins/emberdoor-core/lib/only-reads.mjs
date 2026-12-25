/**
 * Is `emberdoor decide` only text in this bash call? For the question of guard-bash and nothing else:
 * no rule that blocks a command reads this file. Node standard library only, linear.
 *
 *   onlyCommits(command)   true for one closed form: `git commit` with a quoted message (and -a, -s),
 *                          alone or followed by `&& git push [remote [branch]]`, on one line, with no
 *                          `$`, backtick or backslash anywhere. Anything else that mentions the command
 *                          is asked, a line that only reads or searches too.
 */

import { step } from './judge-budget.mjs';
import { PRODUCT_NAMES } from './names.mjs';

/** The command line under every name the product has had: the older one still works. */
export const EMBERDOOR = new RegExp(`(?:^|/)@?(?:${PRODUCT_NAMES.join('|')})(?:-core)?(?:@[\\w.^~-]+)?(?:\\.(?:mjs|js|cmd|ps1|exe))?$`, 'i');

/** What the shell could expand or join, wherever it stands. */
const NOT_LITERAL = /[$`\\\n\r]/;
const QUOTED = `(?:"[^"]*"|'[^']*')`;
/** A remote or a branch: no option, and no `:` that would make the remote a program (`ext::`). */
const NAME = '[A-Za-z0-9_.][A-Za-z0-9_./-]*';
const COMMIT = new RegExp(`^ *git +commit(?<options>(?: +(?:-[as]+|(?:-[as]*m|--message) +${QUOTED}|--message=${QUOTED}))+) *(?:&& *git +push(?: +${NAME}){0,2} *)?$`);
const MESSAGE = new RegExp(`(?:-[as]*m|--message)[ =]+${QUOTED}`);

export function onlyCommits(command) {
  step(command.length);
  return !NOT_LITERAL.test(command) && MESSAGE.test(COMMIT.exec(command)?.groups.options ?? '');
}
