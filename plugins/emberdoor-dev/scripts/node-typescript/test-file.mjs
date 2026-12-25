/**
 * How to run one test file, derived from the script that runs them all. Node standard library only.
 *
 *   runnersIn(script)               the names of the test runners a script starts.
 *   oneFile(name, script, local)    { command } with {file} in it, or { problem }.
 *
 * The variables and the options of the script are kept whole and its files are left out. Where that cannot be done
 * for certain there is no command: another program comes first, the shell decides a value, the runner would keep
 * watching, or a word after an option may be its value or a file. An option this file does not know is kept when the
 * question does not arise: written as --name=value, or followed by another option or by nothing.
 *
 * The options are those of `node --help` (26.13) and `bun test --help`, and of the pages of Jest (jestjs.io/docs/cli), Vitest
 * (vitest.dev/guide/cli), Mocha (mochajs.org/running/cli/) and AVA (docs/05-command-line.md in its repository), read 2026-12-25.
 */

const words = (text) => text.split(' ');

const RUNNERS = {
  'node:test': {
    start: ['node'],
    value: words('-r --require --import --loader --experimental-loader --env-file --env-file-if-exists -C --conditions --test-concurrency --test-coverage-branches --test-coverage-exclude --test-coverage-functions --test-coverage-include --test-coverage-lines --test-global-setup --test-isolation --test-name-pattern --test-reporter --test-reporter-destination --test-shard --test-skip-pattern --test-timeout'),
    flag: words('--test --enable-source-maps --experimental-strip-types --experimental-test-coverage --experimental-test-module-mocks --experimental-vm-modules --no-warnings --test-force-exit --test-only --test-randomize --test-update-snapshots'),
    endless: ['--watch'],
    command: (options) => ['node', ...options, '{file}'],
  },
  'bun test': {
    start: ['bun', 'test'],
    value: words('--timeout --preload -r -t --test-name-pattern --reporter --reporter-outfile --coverage-reporter --coverage-dir --max-concurrency --seed --rerun-each --retry'),
    flag: words('--coverage --only --todo --concurrent --randomize --dots --only-failures --pass-with-no-tests --update-snapshots -u --isolate'),
    endless: ['--watch', '--hot'],
    command: (options) => ['bun', 'test', './{file}', ...options],
  },
  vitest: {
    start: ['vitest'], drop: 'run', other: words('watch dev related bench init list doctor complete'),
    value: words('-c --config -r --root -p --project --environment --reporter --mode -t --testNamePattern --pool --maxWorkers'),
    flag: words('--run --passWithNoTests --globals --dom'),
    endless: ['-w', '--watch', '--ui'],
    command: (options, local) => [local, 'vitest', 'run', '{file}', ...options],
  },
  jest: {
    start: ['jest'],
    value: words('-c --config --env -w --maxWorkers --testTimeout -t --testNamePattern'),
    flag: words('--coverage --collectCoverage -i --runInBand --ci --verbose --silent --passWithNoTests --detectOpenHandles --forceExit --no-cache'),
    endless: ['--watch', '--watchAll'],
    command: (options, local) => [local, 'jest', '--runTestsByPath', '{file}', ...options],
  },
  mocha: {
    start: ['mocha'],
    value: words('-r --require --config --package --extension -t --timeout -R --reporter -u --ui -g --grep -f --fgrep -s --slow --retries -j --jobs -O --reporter-option -n --node-option'),
    flag: words('--recursive --exit -b --bail -p --parallel --check-leaks --forbid-only --forbid-pending --full-trace -A --async-only --color --colors -c --no-colors -C'),
    endless: ['-w', '--watch'],
    command: (options, local) => [local, 'mocha', '{file}', ...options],
  },
  ava: {
    start: ['ava'],
    value: words('--config -c --concurrency -m --match --node-arguments -T --timeout'),
    flag: words('--color --fail-fast --no-worker-threads -s --serial -t --tap -u --update-snapshots -v --verbose'),
    endless: ['-w', '--watch'],
    command: (options, local) => [local, 'ava', '{file}', ...options],
  },
};

const NAMED = { 'node:test': /(?:^|\s)node\s(?:[^&|;]*\s)?--test(?=\s|$)/, 'bun test': /(?:^|\s)bun test(?=\s|$)/ };
const named = (name) => NAMED[name] ?? new RegExp(`(?:^|[\\s/])${name}(?=\\s|$)`);

export const RUNNER_NAMES = Object.freeze(Object.keys(RUNNERS));
export const runnersIn = (script) => RUNNER_NAMES.filter((name) => named(name).test(script));

const TOKEN = /&&|\|\||[;|&<>()]|(?:"[^"]*"|'[^']*'|[^\s"'&|;<>()])+/g;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;

/** The words of the first command of a script; what follows `&&`, `||`, `;` or `|` runs after the tests. */
function firstCommand(script) {
  const tokens = script.match(TOKEN) ?? [];
  const lost = script.replace(TOKEN, '').trim(); // a quote that never closes
  const end = tokens.findIndex((t) => ['&&', '||', ';', '|'].includes(t));
  const own = end === -1 ? tokens : tokens.slice(0, end);
  const shell = lost || own.some((t) => /^[&<>()]$/.test(t) || /[$`\\%]|\p{Cc}/u.test(t));
  return shell ? null : own;
}

/** The options of the runner without its files, or { problem }. */
function optionsOf(args, { value, flag, endless, drop, other = [] }) {
  const kept = [];
  const rest = args[0] === drop ? args.slice(1) : args;
  if (other.includes(rest[0])) return { problem: `"${rest[0]}" is another command of the runner` };
  for (let i = 0; i < rest.length; i += 1) {
    const [word, next] = [rest[i], rest[i + 1]];
    if (word === '--') return { problem: 'the script passes "--"' };
    if (endless.includes(word) || endless.some((e) => word === `${e}=true`)) return { problem: `with ${word} the runner does not end` };
    if (!word.startsWith('-')) continue;
    kept.push(word);
    if (word.includes('=') || flag.includes(word) || next === undefined) continue;
    if (value.includes(word)) { kept.push(next); i += 1; } else if (!next.startsWith('-')) return { problem: `${next} may be the value of ${word} or a file` };
  }
  return { kept };
}

export function oneFile(name, script, local) {
  const runner = RUNNERS[name];
  if (!script) return { command: runner.command(name === 'node:test' ? ['--test'] : [], local).join(' ') };
  const tokens = firstCommand(script);
  if (!tokens) return { problem: 'the shell decides part of the test script' };
  const at = tokens.findIndex((t) => !ASSIGNMENT.test(t));
  const { start } = runner;
  if (!start.every((word, i) => tokens[at + i] === word)) return { problem: `the test script starts something else before ${name}` };
  const { kept, problem } = optionsOf(tokens.slice(at + start.length), runner);
  return problem ? { problem } : { command: [...tokens.slice(0, at), ...runner.command(kept, local)].join(' ') };
}
