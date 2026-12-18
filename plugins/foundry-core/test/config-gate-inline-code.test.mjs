/**
 * M100 review F3: the `foundry-config-write` exemption for inline interpreter code.
 *
 * M100 let interpreter code that only CONTAINS the switchboard path as a string through. The first
 * version accepted the code flag anywhere in the argument list and judged the whole command line
 * as "the code", so a script file run with `-c <config>` (or `-e`, `-p`, `-r`) and an in-place
 * `ruby -i` edit passed where release 0.3.2 blocked them. Stdin fed from a file or a pipe was
 * exempt too. These fixtures were taken from a differential run of the 0.3.2 hook against the
 * branch, which compared verdicts only and executed nothing.
 *
 * Every command in MUST_BLOCK was blocked by 0.3.2 and must still be blocked. The commands in
 * STILL_EXEMPT are the benign twin: code visible on the command line that only prints the path.
 * The `.foundry` path is spelled in pieces so this file never names it whole.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const CFG = [`.${'foundry'}`, 'config.json'].join('/');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-f3-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, `.${'foundry'}`));
  fs.writeFileSync(path.join(root, `.${'foundry'}`, 'config.json'), '{}');
  return root;
}

const verdict = (root, command) => {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8', cwd: root,
  });
  return r.status === 2 && r.stderr.includes('foundry-config-write') ? 'block' : `pass(${r.status})`;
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
];

const STILL_EXEMPT = [
  `node -e 'const s = "see ${CFG}"; console.log(s.length)'`,
  `python3 - <<'EOF'\np = '${CFG}'\nprint(p)\nEOF`,
  `python3 -c 'print("${CFG}")'`,
  `node -p '"${CFG}"'`,
  `ruby -e 'puts "${CFG}"'`,
  `perl -e 'print "${CFG}"'`,
];

describe('F3: every command 0.3.2 blocked is still blocked by foundry-config-write', () => {
  const root = project();
  for (const command of MUST_BLOCK) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'block'));
  }
});

describe('F3 twin: code visible on the command line that only prints the path still passes', () => {
  const root = project();
  for (const command of STILL_EXEMPT) {
    test(command.replace(/\n/g, '\\n'), () => assert.equal(verdict(root, command), 'pass(0)'));
  }
});
