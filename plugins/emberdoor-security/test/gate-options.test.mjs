/** Which options the gate knows: one it does not know may name another system, so it is refused (review of M34, H1 and M3). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRuns } from '../lib/command-runs.mjs';
import { GATE_MODULES, loadKernel } from '../lib/kernel.mjs';
import { loadPrograms } from '../lib/programs.mjs';

const kernel = await loadKernel({ modules: GATE_MODULES });
const programs = loadPrograms();
const runs = (command) => findRuns(command, {}, programs, kernel);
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
  for (const s of ['brute', 'ssl-cert,exploit', 'http-shellshock', 'vuln', 'all', '"default or intrusive"', '+ssl-cert', 'safe', './mine.nse', 'http-*']) refused(`nmap --script ${s} 192.0.2.5`, /script|cannot be read|expands/);
});
