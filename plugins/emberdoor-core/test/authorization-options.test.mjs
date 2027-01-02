/** Which options the gate knows: one it does not know may name another system, so it is refused (review of M34, H1 and M3). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';
import { runsIn } from './authorization-fixture.mjs';

const programs = loadPrograms();
const runs = (command) => runsIn(command, {}, programs, kernel);
const refused = (command, why = /./) => {
  const got = runs(command);
  assert.ok(got.length && got.some((r) => r.problem), `every target was read: ${command} ${JSON.stringify(got)}`);
  assert.match(got.find((r) => r.problem).problem, why, command);
};
const reads = (command, targets) => assert.deepEqual(runs(command).map((r) => [r.problem, r.targets]), [[null, targets]], command);

/** A command of each program whose targets can be read, at a system of the permission. */
const PLAIN = {
  nmap: 'nmap 192.0.2.5', masscan: 'masscan 192.0.2.5 -p80', rustscan: 'rustscan -a 192.0.2.5', naabu: 'naabu -host 192.0.2.5', nikto: 'nikto -h 192.0.2.5',
  gobuster: 'gobuster dir -u http://192.0.2.5/', ffuf: 'ffuf -u http://192.0.2.5/', feroxbuster: 'feroxbuster -u http://192.0.2.5/', wpscan: 'wpscan --url http://192.0.2.5/',
  nuclei: 'nuclei -u http://192.0.2.5/', whatweb: 'whatweb 192.0.2.5', wafw00f: 'wafw00f 192.0.2.5', hydra: 'hydra -l a -P w.txt 192.0.2.5 ssh', sqlmap: 'sqlmap -u http://192.0.2.5/',
};

test('an option in no list is refused, with one dash or two, with its value glued, joined or as the next word', () => {
  const readable = [...programs.values()].filter((p) => !['never', 'none'].includes(p.reads)).map((p) => p.name);
  assert.deepEqual(Object.keys(PLAIN).sort(), readable.sort());
  for (const [name, command] of Object.entries(PLAIN)) {
    assert.equal(runs(command)[0].problem, null, command);
    for (const more of ['--invented=198.51.100.7', '--invented 198.51.100.7', '-invented=198.51.100.7', '--invented', '--', '-']) refused(`${command} ${more}`);
    assert.match(runs(`${command} --invented=198.51.100.7`)[0].problem, new RegExp(`${name}.*--invented`), name);
  }
});

test('the options that brought in another system', () => {
  for (const command of [
    'nuclei -u http://192.0.2.5/ --list=hosts.txt', 'sqlmap -u http://192.0.2.5/ --second-url=http://198.51.100.7/', 'sqlmap -u http://192.0.2.5/ --proxy=http://198.51.100.7/',
    'nmap --script-args newtargets 192.0.2.5', 'nmap --script-args-file=x 192.0.2.5', 'nmap --proxies http://198.51.100.7 192.0.2.5', 'nmap -sI 198.51.100.7 192.0.2.5', 'nmap -b 198.51.100.7 192.0.2.5', 'nmap -D 198.51.100.7 192.0.2.5',
    'naabu -host 192.0.2.5 -nmap-cli "nmap 198.51.100.7"', 'whatweb -i hosts.txt 192.0.2.5', 'nikto -h 192.0.2.5 -useproxy http://198.51.100.7/', 'hydra -l a -p b 192.0.2.5 http-proxy-urlenum http://198.51.100.7/',
  ]) refused(command);
  for (const command of [
    'nmap -PS 198.51.100.7 192.0.2.5', 'nmap -PA 198.51.100.7 192.0.2.5', 'nmap -PU 198.51.100.7 192.0.2.5', 'nuclei -u http://192.0.2.5/ --target=http://198.51.100.7/', 'naabu -host 192.0.2.5 --host=198.51.100.7',
    'nikto -h 192.0.2.5 --host=198.51.100.7', 'masscan 192.0.2.5 --range=198.51.100.7', 'nuclei -u http://192.0.2.5/,http://198.51.100.7/', 'whatweb -v 198.51.100.7 192.0.2.5',
  ]) assert.ok(runs(command)[0].targets.some((t) => t.includes('198.51.100.7')), `${command} ${JSON.stringify(runs(command))}`);
});

test('ordinary options are read, and the target stays the only one', () => {
  for (const command of ['nmap -sV -sC -T4 -Pn -n -vv -p22,443 --open --reason -oN out.txt 192.0.2.5', 'nmap -PS22,80 -PE --top-ports 100 --max-retries=2 192.0.2.5', 'nmap --script ssl-cert,http-title -p 443 192.0.2.5', 'nmap --script=default 192.0.2.5',
    'masscan 192.0.2.5 -p1-1000 --rate 100 -oJ out.json', 'naabu -host 192.0.2.5 -p 80 -silent -json', 'hydra -l root -P words.txt -t4 -f -V ssh://192.0.2.5', 'nikto -host 192.0.2.5 -port 443 -ssl -Tuning 1 -o r.txt', 'rustscan -a192.0.2.5 -p 22 --no-banner']) reads(command, ['192.0.2.5']);
  for (const command of ['nuclei -u http://192.0.2.5/ -severity high,critical -tags cve -jsonl -o out.txt', 'ffuf -u http://192.0.2.5/ -w words.txt -mc 200 -ac', 'gobuster dir -u http://192.0.2.5/ -w words.txt -x php,txt -q',
    'feroxbuster -u http://192.0.2.5/ -w words.txt -n --quiet', 'sqlmap -u http://192.0.2.5/ --batch --level=3 --risk 2 -p id --dbs', 'wpscan --url http://192.0.2.5/ -e vp --no-update']) reads(command, ['http://192.0.2.5/']);
});

test('nmap scripts outside a short list of harmless ones are refused: they do more than look at the network', () => {
  for (const s of ['brute', 'ssl-cert,exploit', 'http-shellshock', 'vuln', 'all', '"default or intrusive"', '+ssl-cert', 'safe', './mine.nse', 'http-*']) refused(`nmap --script ${s} 192.0.2.5`, /script|shell puts/);
});

test('the text for a shell is found behind options written in one group', () => {
  const RUN = 'nmap 192.0.2.5';
  for (const options of ['-ceuo pipefail', '-ceo pipefail', '-co pipefail', '-cO extglob', '-oc pipefail', '-oec pipefail', '-coo pipefail errexit', '-euo pipefail -c', '-c -o pipefail', '-c -oO pipefail extglob', '-ce', '-login -c', '-noprofile -norc -c', '-posix -o pipefail -c', '-login -euo pipefail -c', String.raw`-n \+n -c`]) {
    for (const way of [(t) => t, (t) => `sudo ${t}`, (t) => `docker run --rm kali ${t}`, (t) => `ssh lab "${t}"`]) reads(way(`bash ${options} '${RUN}'`), ['192.0.2.5']);
    assert.deepEqual(runs(`bash ${options} 'ls nmap'`), [], options);
  }
  // The word behind the group is its value, and no script: the shell reads its input. Behind a whole word, as `-login`, it is the script.
  reads(`echo '${RUN}' | bash -oeu pipefail`, ['192.0.2.5']);
  assert.deepEqual(runs(`echo '${RUN}' | bash -login run.sh`), []);
  // An option is the value of none.
  for (const options of ['-o -c', '-oo -c']) assert.ok(runs(`bash ${options} '${RUN}'`).length, options);
  for (const shell of ['zsh -ceuo pipefail', 'zsh -c -oexec', 'ksh -c +onoexec']) reads(`${shell} '${RUN}'`, ['192.0.2.5']);
  for (const command of ['bash -euo pipefail scripts/nmap-notes.sh', 'bash -oeu pipefail run.sh nmap', 'bash -login run.sh nmap', String.raw`bash -n \-c 'nmap 192.0.2.5'`]) assert.deepEqual(runs(command), [], command);
});

test('an option that takes no word, or one that holds the text itself, hides no program', () => {
  for (const command of ['watch -d nmap 192.0.2.5', 'watch -n 5 -d nmap 192.0.2.5', 'watch -d=cumulative nmap 192.0.2.5', "watch -dt 'nmap 192.0.2.5'"]) refused(command, /it starts later or again/);
  for (const command of ["env -S'nmap 192.0.2.5'", "env -S 'nmap 192.0.2.5'", 'env -vS"nmap 192.0.2.5"', "env '-Snmap 192.0.2.5'", "env -i -S'A=1 nmap 192.0.2.5'", "env -S'nmap' 192.0.2.5", "env --split-string='nmap 192.0.2.5'", "env --split-string 'nmap 192.0.2.5'", "env --split='nmap 192.0.2.5'"]) reads(command, ['192.0.2.5']);
  // For env and sudo a word with `=` in it is a value, also with a command in it.
  for (const command of ["env -S'ls nmap'", 'env -u S ls nmap', "env 'A=1; nmap 192.0.2.5'", "sudo 'A=1; nmap 192.0.2.5'"]) assert.deepEqual(runs(command), [], command);
});

test('a lone dash of env, options inside the text of -S, and more words in front of a case hide no program', () => {
  for (const command of ['env - nmap 192.0.2.5', 'env - A=1 nmap 192.0.2.5', "env -S '- nmap 192.0.2.5'", "env -S '-i nmap 192.0.2.5'", "env -S'-i nmap 192.0.2.5'", "env --split-string='-i nmap 192.0.2.5'"]) reads(command, ['192.0.2.5']);
  // A lone dash is read as `-i` is.
  for (const command of ['env - ls nmap', 'env -i ls nmap']) refused(command, /no target of nmap/);
  assert.deepEqual(runs('env - ls notes.txt'), []);
  for (const command of ['echo "$(time -p case a in a) nmap 192.0.2.5 ;; esac)"', 'echo "$(coproc case a in a) nmap 192.0.2.5 ;; esac)"']) reads(command, ['192.0.2.5']);
});
