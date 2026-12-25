/** A command that only reads or prints is exempt from the shell rules, but not what it runs inside itself. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bash, cleanUp, project } from './helpers/decision-project.mjs';

after(cleanUp);

test('a process substitution is judged like any other command', () => {
  const root = project();
  for (const c of ['cat <(rm -rf x)', 'cat =(rm -rf x)', 'echo x > >(rm -rf x)', 'grep a <(git push --force)', 'echo "$(rm -rf x)"']) assert.equal(bash(root, c).decision, 'deny', c);
});

test('the same characters in quotes are text', () => {
  const root = project();
  for (const c of ["grep -rn 'cat <(rm -rf x)' docs", 'git commit -m "explain cat <(rm -rf x)"', 'cat <(sort a) b']) assert.equal(bash(root, c).decision, 'none', c);
});
