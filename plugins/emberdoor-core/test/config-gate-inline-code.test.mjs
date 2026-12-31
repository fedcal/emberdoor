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
 * must still be blocked. PRINTS_ONLY passes since lib/print-only-code.mjs, a closed grammar for the whole
 * command: ONE_STEP_AWAY differs from it by one thing each and must stay blocked. KNOWN_FALSE_BLOCKS only
 * print the path in a form the grammar leaves out: that is the declared cost, not a claim that they are dangerous.
 * The `.emberdoor` path is spelled in pieces so this file never names it whole.
 */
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

const PRINTS_ONLY = [
  `node -e 'const s = "see ${CFG}"; console.log(s.length)'`,
  `python3 - <<'EOF'\np = '${CFG}'\nprint(p)\nEOF`,
  `python3 -c 'print("${CFG}")'`,
  `python -c "print('${CFG}')"`,
  `node -e "console.log('${CFG}');"`,
  `python3 -c 's = "${CFG}"; print(len(s))'`,
];

const ONE_STEP_AWAY = [
  // Something beside the interpreter, or an option or a word it does not account for.
  `python3 -c 'print("${CFG}")' > ${CFG}`,
  `python3 -c 'print("{}")' > ${CFG}`,
  `python3 -c 'print("${CFG}")' | xargs rm`,
  `python3 -c 'print("${CFG}")'; rm ${CFG}`,
  `python3 -c 'print("${CFG}")'\nrm ${CFG}`,
  `rm ${CFG} && python3 -c 'print("${CFG}")'`,
  `PYTHONSTARTUP=p.py python3 -c 'print("${CFG}")'`,
  `./python3 -c 'print("${CFG}")'`,
  `python3 -c 'print("${CFG}")' ${CFG}`,
  `python3 -i -c 'print("${CFG}")'`,
  `node -c 'console.log("${CFG}")'`,
  `python3 -c 'print("a")''rm' ${CFG}`,
  // The shell opens something in the code.
  `python3 -c "print('$(rm ${CFG})')"`,
  `python3 -c "print('\`rm ${CFG}\`')"`,
  `python3 - <<EOF\nprint("$(rm ${CFG})")\nEOF`,
  // Code outside the grammar, however small.
  `python3 -c 'print("{}", file=open("${CFG}", "w"))'`,
  `python3 -c 'p = "${CFG}"; print(open(p, "w"))'`,
  `python3 -c 'import os; p = "${CFG}"; print(p)'`,
  `python3 -c 'print(f"{open(\\"${CFG}\\")}")'`,
  `node -e 'const p = "${CFG}"; console.log(require("fs").rmSync(p))'`,
  `node -e 'const p = "${CFG}"; console.log(p); require("./p.cjs")'`,
  `node -e 'const p = "${CFG}"; console.log(p.x)'`,
  // The heredoc ends before the end of the command, or another one follows.
  `python3 - <<'EOF'\nprint("a")\nEOF\nrm ${CFG}\nEOF`,
  `python3 - <<'EOF'\nprint("a")\nEOF > ${CFG}`,
  `python3 - <<'EOF' > ${CFG}\nprint("a")\nEOF`,
];

const KNOWN_FALSE_BLOCKS = [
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

describe('REQ-BENCH-E-002: a command that is wholly read and can only print is not blocked', () => {
  const root = project();
  for (const command of PRINTS_ONLY) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'pass(0)'));
  }
});

describe('one step away from it, every command is still blocked', () => {
  const root = project();
  for (const command of ONE_STEP_AWAY) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'block'));
  }
});

describe('N2: code that only prints the path in another form is blocked as in 0.3.4 (declared cost)', () => {
  const root = project();
  for (const command of KNOWN_FALSE_BLOCKS) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'block'));
  }
});
