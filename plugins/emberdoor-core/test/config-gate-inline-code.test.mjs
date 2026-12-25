/**
 * M100 review F3 and re-review N2: `emberdoor-config-write` and inline interpreter code.
 *
 * M100 let interpreter code that only CONTAINS the switchboard path as a string through. Two
 * versions of that exemption each let through code that writes the file: first a script file run
 * with `-c <config>`, then a shell started from Perl, Ruby or PHP, built-ins that write a file, an
 * in-place edit set inside the code, and a module preloaded through the environment. The exemption
 * was removed: the verdicts for inline code are those of release 0.3.4 again.
 *
 * Every command in MUST_BLOCK was blocked by 0.3.4 (a verdict comparison; nothing was executed) and
 * must still be blocked. KNOWN_FALSE_BLOCKS only print the path and are blocked too: that is the
 * declared cost, not a claim that they are dangerous.
 * The `.emberdoor` path is spelled in pieces so this file never names it whole.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const CFG = [`.${'emberdoor'}`, 'config.json'].join('/');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-f3-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, `.${'emberdoor'}`));
  fs.writeFileSync(path.join(root, `.${'emberdoor'}`, 'config.json'), '{}');
  return root;
}

const verdict = (root, command) => {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8', cwd: root,
  });
  return r.status === 2 && r.stderr.includes('emberdoor-config-write') ? 'block' : `pass(${r.status})`;
};

const MUST_BLOCK = [
  // The seven commands of the review.
  `python3 patch.py -c ${CFG}`,
  `python3 -m patcher -c ${CFG}`,
  `node patch.mjs -e ${CFG}`,
  `node patch.mjs -p ${CFG}`,
  `ruby patch.rb -e ${CFG}`,
  `node -r ./patch.cjs -e 1 ${CFG}`,
  `ruby -i -p -e '$_.gsub!("gate","off")' ${CFG}`,
  // Found by the same differential sweep: stdin from a file or a pipe is not visible code.
  `cat ${CFG} | python3`,
  `python3 < patch.py; cat ${CFG}`,
  `echo ${CFG}; python3 < patch.py`,
  `echo ${CFG}; python3 -`,
  // The flag must be the interpreter's own code flag, first, with nothing after the code.
  `node -e 'console.log(1)' ${CFG}`,
  `ruby -c ${CFG}`,
  `perl -p -e 1 ${CFG}`,
  `python3 -c 'print("${CFG}")' -i`,
  `node -r ./x.cjs -e 'console.log("${CFG}")'`,
  `python3 -I -c 'print("${CFG}")'`,
  // Shell expansion inside the code runs before the interpreter does: never inert.
  `python3 -c "print('$(printf x | ln -sf /dev/null ${CFG})')"`,
  `python3 -c 'print(1)' && python3 -c "print('$(install /dev/null ${CFG})')"`,
  `python3 - <<EOF\nprint("$(install /dev/null ${CFG})")\nEOF`,
  `python3 - <<EOF\nprint("\`ln -sf /dev/null ${CFG}\`")\nEOF`,
  // Unchanged since 0.3.2.
  `perl -pi -e 's/gate/off/' ${CFG}`,
  `python3 - < patch.py ${CFG}`,
  `python3 -c "open('${CFG}','w').write('{}')"`,
  // Re-review N2: a shell or a command started from the code.
  `perl -e '\`install /dev/null ${CFG}\`'`,
  `perl -e 'qx(ln -sf /dev/null ${CFG})'`,
  `perl <<'EOF'\n\`install /dev/null ${CFG}\`;\nEOF`,
  `ruby -e '\`ln -sf /dev/null ${CFG}\`'`,
  `ruby -e '%x(install /dev/null ${CFG})'`,
  `php -r 'passthru("ln -sf /dev/null ${CFG}");'`,
  // Built-ins that write a file or remove the directory, and an in-place edit set in the code.
  `php -r 'error_log("{}",3,"${CFG}");'`,
  `php -r '$f=new SplFileObject("${CFG}","w");'`,
  `perl -e '$^I=".b"; @ARGV=("${CFG}"); while ($_=readline) { s/warn/off/; print }'`,
  `ruby -e 'Dir.delete(".${'emberdoor'}")'`,
  `perl -e 'rmdir ".${'emberdoor'}"'`,
  // Code that runs another file, and a preload through the environment.
  `php -r 'include "p.php"; // ${CFG}'`,
  `perl -e 'do "./p.pl"; # ${CFG}'`,
  `ruby -e 'load "./p.rb" # ${CFG}'`,
  `NODE_OPTIONS=--require=./p.cjs node -e 'console.log("${CFG}")'`,
  `PERL5OPT=-Mpatch perl -e 'print "${CFG}"'`,
  `RUBYOPT=-r./p ruby -e 'puts "${CFG}"'`,
  // A quoted `<<` word is an argument, not a heredoc.
  `cat p.py | python3 - '<<' ${CFG}`,
];

const KNOWN_FALSE_BLOCKS = [
  `node -e 'const s = "see ${CFG}"; console.log(s.length)'`,
  `python3 - <<'EOF'\np = '${CFG}'\nprint(p)\nEOF`,
  `python3 -c 'print("${CFG}")'`,
  `node -p '"${CFG}"'`,
  `ruby -e 'puts "${CFG}"'`,
  `perl -e 'print "${CFG}"'`,
];

describe('F3 and N2: every command 0.3.4 blocked is still blocked by emberdoor-config-write', () => {
  const root = project();
  for (const command of MUST_BLOCK) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'block'));
  }
});

describe('N2: code that only prints the path is blocked as in 0.3.4 (declared cost)', () => {
  const root = project();
  for (const command of KNOWN_FALSE_BLOCKS) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'block'));
  }
});
