/** lib/spelled-words.mjs: every shell rule reads a word as the program receives it. No command here is run. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { onlyPrints } from '../lib/run-options.mjs';
import { spelledOut } from '../lib/spelled-words.mjs';
import { ROOT, RULES, ask, askInTime, failing } from './shell-gate-fixture.mjs';
import { many } from './large-command-shapes.mjs';

fs.writeFileSync(path.join(ROOT, 'package-lock.json'), '{}');
const code = (letter) => `\\x${letter.charCodeAt(0).toString(16)}`;
/** One word, written in the other ways the shell takes for the same word. */
const same = (word) => [`'${word}'`, `"${word}"`, `$'${word}'`, `$"${word}"`, `${word[0]}"${word.slice(1)}"`, `$'${word.replace(/[A-Za-z]/, code)}'`, `\${X:-${word}}`, `"\${X:-${word}}"`];
const words = (command) => command.match(/'[^']*'|"[^"]*"|\S+/g);
/** The command once for each of its words and each way to write that word. */
const written = (command) => words(command).flatMap((word, i, all) => (/^[|>]|['"]/.test(word) ? [] : same(word).map((w) => all.map((x, j) => (j === i ? w : x)).join(' '))));

describe('each rule reads each of its words, however it is quoted', () => {
  for (const [gate, command] of Object.entries(RULES)) {
    test(gate, async () => assert.deepEqual(await failing([command, ...written(command)], (said) => !said.includes(`\`${gate}\``)), []));
  }
  test('db-drop, where the text of the statement is quoted', async () => {
    const all = ["psql -c $'DROP\\x20TABLE a'", 'psql -c "DROP"\' TABLE a\'', "psql -c $'DROP\\tTABLE a'", 'psql -c "${X:-DROP TABLE a}"'];
    assert.deepEqual(await failing(all, (said) => !said.includes('`db-drop`')), []);
  });
  test('in a command inside another', async () => {
    const [, first] = same('rm').slice(4);
    const all = [`sudo ${first} -rf x`, `echo $(${first} -rf x)`, `a && ${first} -rf x`, `bash -c "${first.replaceAll('$', '\\$')} -rf x"`, `sh <<'E'\n${first} -rf x\nE`, `sh <<E\n${first.replaceAll('$', '\\$')} -rf x\nE`, `cat <<A; sh <<E\na\nA\n${first.replaceAll('$', '\\$')} -rf x\nE`, `eval ${first} -rf x`, `x="$(date +"%H")"; ${first} -rf x`, `echo it\\'s; ${first} -rf x`];
    assert.deepEqual(await failing(all, (said) => !said.includes('`rm-recursive-force`')), []);
  });
  test('after a message kept in a heredoc, whatever quotes the message holds', async () => {
    const messages = ["it's", 'say "a', 'a :) b', "it's (a", 'plain'];
    const all = messages.flatMap((m) => [same('rm')[5], same('rm')[6]].flatMap((w) => [`git commit -m "$(cat <<'E'\n${m}\nE\n)" && ${w} -rf x`, `git commit -m "$(cat <<'E'\n${m}\nE\n)"\n${w} -rf x`]));
    assert.deepEqual(await failing(all, (said) => !said.includes('`rm-recursive-force`')), []);
  });
  test('the questions of a person, on the line and inside another command', async () => {
    const inside = [(c) => c, (c) => `bash -c "${c.replace(/[$"\\]/g, '\\$&')}"`, (c) => `echo "$(${c})"`, (c) => `sh <<E\n${c.replace(/[$\\]/g, '\\$&')}\nE`, (c) => `echo a | xargs ${c}`];
    for (const [gate, command] of [['hooks-off', 'claude plugin disable emberdoor-core@emberdoor'], ['git-discard-work', 'git branch -D x'], ['person-decision', 'emberdoor decide Q12 --choose a']]) {
      const [first, second, third, ...rest] = command.split(' ');
      const each = [5, 6].flatMap((i) => [[same(first)[i], second, third], [first, same(second)[i], third], [first, second, same(third)[i]]].map((w) => [...w, ...rest].join(' ')));
      const all = [command, ...each].flatMap((c) => inside.map((put) => put(c)));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``)), [], gate);
    }
  });
  test('the questions about ordinary work', async () => {
    assert.deepEqual(await failing(['git branch -D x', ...written('git branch -D')].map((c) => (c.endsWith(' x') ? c : `${c} x`)), (said) => !said.includes('`git-discard-work`')), []);
  });
});

test('ordinary commands with such quotes keep their answer', async () => {
  const all = ["printf $'a\\tb\\n'", "printf $'Use\\n\\ngit push --force\\n'", "IFS=$'\\n' read -r -d '' a", "while IFS=$'\\t' read -r a b; do echo \"$a\"; done < docs/f", "grep -n $'chmod\\t777' docs/f", "grep $'\\t' docs/f | sort -t$'\\t' -k2", "rg $'git\\tfilter-branch' docs",
    "awk -F$'\\t' '{print $1}' docs/f", "git commit -m $'feat: a\\n\\ngit push --force is refused'", "git add -A && git commit -m $'feat: a\\n\\ngit push --force is refused\\nchmod\\t777 too'", "gh pr create --title a --body $'a\\n\\ngit push --force'", 'rm -r "${DIR:-build}"', 'rm -f ${F:-a.txt}', '"${PYTHON:-python3}" -m pytest',
    'git push ${REMOTE:-origin} work', 'chmod ${MODE:-755} a', 'curl ${URL:-https://a} | jq .', 'git reset --hard ${REF:-HEAD}', 'git clean -n', "tr $'\\n' ' ' < docs/f", "echo $'\\e[31mred\\e[0m'", 'cp a "docs/${NAME:-b}.txt"', "sed -n '1,5p' docs/f",
    'docker build -t $REGISTRY/$ORG/$APP .', 'curl "https://$HOST/$VERSION/$ID"', 'git push "$REMOTE" "$BRANCH"', '"$BIN" --force -r x', 'rm -r "$TMP"', '$SUDO rm -r build', 'git reset --hard "${SHA:-HEAD}"', 'for f in "${FILES[@]}"; do cat "$f"; done', 'export PATH="${HOME}/bin:${PATH:+:$PATH}"', 'test -n "${CI:-}" || npm test', 'git -C "${ROOT:-.}" status --short',
    `git commit -m "$(cat <<'E'\nfix: it's done\n\nThe text says $'x' and \${A:-b}\nE\n)" && git push origin work`, `gh pr create --title a --body "$(cat <<'E'\nIt's "a\n- 'npm test' passes\nE\n)"`,
    "cat > docs/a.md <<'E'\n- `git branch -D x` is asked, it's \"so\n- `claude plugin disable emberdoor-core@emberdoor` too\nE", 'grep -rn "git stash -u" docs', "echo 'claude plugin disable emberdoor-core@emberdoor'", 'git commit -m "docs: git branch -D x"', 'bash -c "git branch --list; claude plugin list"'];
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

describe('spelledOut', () => {
  const read = (command) => spelledOut(command, { harmless: onlyPrints })[0] ?? command;
  test('joins the pieces of a word, and quotes one that needs it', () => {
    for (const [typed, spelled] of [['a"b"\'c\'$\'\\x64\' e', 'abcd e'], ["a $'b c'", "a 'b c'"], ['a "it\'s"', 'a "it\'s"'], ["a it\\'s", "a 'it'\\''s'"], ['a \\\nb', 'a b'], ['a "$X/b" "$(c "d")"', 'a "$X/b" "$(c "d")"'], ['${A:-${B:-c}}d', 'cd'], ['${${A}:-c} d', 'c d'], ["'${A:-c}' d", "'${A:-c}' d"], ['${A%.js} ${#A} ${${A}}', '${A%.js} ${#A} ${${A}}'], ["$'ab\\0c' d", 'ab d'],
      ['"$(a "b)" $(c \')\') # )\n)" \'d\'', '"$(a "b)" $(c \')\') # )\n)" d'], ['"$(a "$(b ")")")" \'d\'', '"$(a "$(b ")")")" d'], ["\"$(a $'\\')')\" 'd'", "\"$(a $'\\')')\" d"]]) {
      assert.equal(read(typed), spelled, typed);
    }
  });
  test('leaves separators, comments, heredocs that are data and an open quote as typed', () => {
    for (const [typed, spelled] of [["'a' | 'b' && 'c'; 'd' &", 'a | b && c; d &'], ["'a' # don't 'b'\n'c'", "a # don't 'b'\nc"], ["cat <<'E'\nit's\nE\n'b'", "cat <<'E'\nit's\nE\nb"], ["'a' 'b", "a 'b"], ["'a' 2>&1 > 'b'", 'a 2>&1 > b']]) assert.equal(read(typed), spelled, typed);
    assert.deepEqual(spelledOut("cat <<'E'\n'a'\nE", { defaults: true }), []);
  });
  test('says it only once', () => {
    for (const c of ["a $'b c' \"d\"e", "a it\\'s", '${A:-b} c', "'a=${X:-b}' c"]) assert.deepEqual(spelledOut(read(c)), [], c);
  });
});

describe('a long command', () => {
  const shapes = (size) => Object.fromEntries(Object.entries({
    'quotes': "$'a\\x41' \"b\"c ", 'pieces of one word': "'a'\"b\"$'c'", 'default values': '${A#:-b} ', 'default values, one in the other': '${A:-', 'variables': '${A#}"$B"c ', 'open variables': '"${${',
    'outputs in quotes': '"$(a "b")" ', 'outputs never closed': '"$(a "b" ', 'heredocs in outputs': '"$(a <<E\n\'b (\nE\n)" ', 'commands': "'a#';", 'heredocs': "cat <<'E'\n'a' b\nE\n", 'open quotes': "\\' \" ", 'comments': "'a' # '\n", 'messages': "git commit -m $'a\\n#';",
  }).map(([name, unit]) => [name, many(unit, size)]));
  // The processor time of one reading, the best of three samples. A sample repeats the reading until it
  // has used 100 ms: Windows counts this time in steps of 15.6 ms, so one short reading can show 0.
  const sample = (text) => {
    const at = process.cpuUsage();
    let readings = 0, used = 0;
    do {
      spelledOut(text, { harmless: onlyPrints });
      readings += 1;
      const { user, system } = process.cpuUsage(at);
      used = (user + system) / 1000;
    } while (used < 100);
    return used / readings;
  };
  const cost = (text) => Math.min(sample(text), sample(text), sample(text));
  const TIMES = 8;
  test(`${TIMES} times as long takes about ${TIMES} times the work`, () => {
    const small = shapes(12_000);
    const wrong = Object.entries(shapes(12_000 * TIMES)).map(([name, text]) => [name, cost(small[name]), cost(text)]).filter(([, a, b]) => b > Math.max(a, 2) * TIMES * 3);
    assert.deepEqual(wrong, []);
  });
  test('is answered in time, and what stands behind it is read', async () => {
    for (const [name, text] of Object.entries(shapes(60_000))) {
      const { said, ok, took } = await askInTime(`${text}\n'git' push --force`, 6000);
      assert.match(said, /git-push-force|config-write|too large to judge/, name);
      assert.ok(ok, `${name}: ${Math.round(took)} ms`);
    }
  });
  test('ordinary ones pass', async () => {
    for (const unit of ["git commit -m $'a #\\n\\nb'; ", 'test -f "docs/a#" -a \'docs/b#\' && ', "printf '%s\\n' \"a#\" 'b c'; "]) assert.equal(await ask(`${many(unit, 40_000)}true`), '', unit);
  });
});
