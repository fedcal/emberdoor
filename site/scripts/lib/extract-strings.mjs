// Source-scan extraction of the strings Emberdoor prints, for site/scripts/gen-troubleshooting.mjs.
// Scans text; imports no kernel module (the hooks execute on import). Node standard library only.
import { readRepo } from './gen-util.mjs';

const CORE = 'plugins/emberdoor-core/';

/** First '…' or `…` literal on a line after `marker`, with \' unescaped. */
function literalAfter(line, marker) {
  const rest = line.slice(line.indexOf(marker) + marker.length);
  const all = [...rest.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]);
  if (!all.length) return null;
  // the longest literal on the line is the message; shorter ones are enum values like 'gate'
  return all.sort((a, b) => b.length - a.length)[0].replace(/\\'/g, "'").replace(/\\`/g, '`');
}

function scan(file, rules) {
  const out = [];
  readRepo(file).split('\n').forEach((line, i) => {
    for (const { marker, kind, skip } of rules) {
      if (!line.includes(marker) || (skip && skip.test(line))) continue;
      const text = literalAfter(line, marker);
      if (text && text.length > 8) out.push({ kind, text, where: `${file}:${i + 1}` });
    }
  });
  return out;
}

/** Doctor labels, config issue messages and Bash rule messages. */
export function extractAll() {
  const doctor = [
    ...scan(`${CORE}bin/emberdoor.mjs`, [
      { marker: ' add(', kind: 'doctor', skip: /const add|^\s*\/\// },
      { marker: 'label:', kind: 'doctor' },
    ]),
    ...scan(`${CORE}lib/doctor-checks.mjs`, [{ marker: 'label:', kind: 'doctor' }]),
  ];
  // The blackboard line's add( call spans several lines, so its label is matched directly.
  const bb = /`(every blackboard artifact validates against its contract[^`]*)`/.exec(readRepo(`${CORE}bin/emberdoor.mjs`));
  if (bb) doctor.push({ kind: 'doctor', text: bb[1], where: `${CORE}bin/emberdoor.mjs` });
  const config = scan(`${CORE}lib/emberdoor.mjs`, [{ marker: 'issues.push(', kind: 'config', skip: /issues\.push\(\.\.\./ }]);
  // issues.push(err instanceof SyntaxError ... spans three lines: pick its two literals explicitly.
  const src = readRepo(`${CORE}lib/emberdoor.mjs`);
  for (const m of src.matchAll(/\? '(config\.json is not valid JSON[^']*)'\s*\n\s*: `(config\.json cannot be read[^`]*)`/g)) {
    config.push({ kind: 'config', text: m[1], where: `${CORE}lib/emberdoor.mjs` }, { kind: 'config', text: m[2], where: `${CORE}lib/emberdoor.mjs` });
  }
  const bash = [];
  const gb = readRepo(`${CORE}hooks/guard-bash.mjs`);
  const ruleBlock = gb.slice(gb.indexOf('const RULES = ['), gb.indexOf('/** The longest command'));
  for (const m of ruleBlock.matchAll(/id: '([a-z0-9-]+)'[\s\S]*?why: '((?:[^'\\]|\\.)*)'/g)) {
    bash.push({ kind: 'bash', id: m[1], text: m[2].replace(/\\'/g, "'"), where: `${CORE}hooks/guard-bash.mjs` });
  }
  return { doctor, config, bash };
}
