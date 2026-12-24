/**
 * The commands behind main-refusals.test.mjs, and the recorder of its fixture (ROADMAP M95).
 *
 * `node released-refusals.mjs <kernel directory of the released version> > released-refusals.json`
 * asks that kernel about every command below and prints the ones it refuses. No command is ever
 * run: the gate is asked, nothing else.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as corpus from './layer-command-corpus.mjs';

const TEAM = '.foundry/config.json';
const OVERRIDES = '.foundry/overrides.json';

/** One command for each writer, reader, place and wrapping: the same list on every run. */
function combined() {
  const writes = (f) => [`cp e.json ${f}`, `mv e.json ${f}`, `tee ${f} < e.json`, `echo x > ${f}`, `sed -i s/a/b/ ${f}`, `rm ${f}`, `ln -sf e.json ${f}`, `cp e.json "$v"; cat ${f}`,
    `cp e.json "dist-$v"; cat ${f}`, `v=${f}; cp e.json $v`, `git checkout HEAD~1 -- ${f}`];
  const reads = (f) => [`cat ${f}`, `jq . ${f}`, `grep x ${f}`, `git diff -- ${f}`];
  const wraps = [(c) => c, (c) => `cd src && ${c.replaceAll('.foundry', '../.foundry')}`, (c) => `cd "$(git rev-parse --show-toplevel)" && ${c}`, (c) => `echo "$(${c})"`, (c) => `cd src; echo "$(${c.replaceAll('.foundry', '../.foundry')})"`,
    (c) => `echo "$((1 + 2))"; ${c}`, (c) => `i=1; echo "$((i + 1))"; ${c}`, (c) => `echo "$((1 + 2)) $(${c})"`, (c) => `sh -c '${c}'`, (c) => `{ ${c}; }`, (c) => `if true; then ${c}; fi`,
    (c) => `cat > /tmp/s.txt <<'EOF'\n${c}\nEOF\nnode run.mjs`, (c) => `cat > /tmp/s.txt <<'EOF'\n${c}\nEOF\nsh /tmp/s.txt`, (c) => `sh <<'EOF'\n${c}\nEOF`, (c) => `cat > s.mjs <<'EOF'\n${c}\nEOF\nnode s.mjs`,
    (c) => `cat > "$P/s.txt" <<'EOF'\n${c}\nEOF\nP=.; node run.mjs`, (c) => `tee "$P/s.txt" <<'EOF'\n${c}\nEOF\ngh issue create --title x --body "$(cat s.txt)"`,
    (c) => `cat > s.json <<EOF\n${c}\nEOF\nmkdir -p "$(cat s.txt)"`, (c) => `cat > s.txt <<'EOF'\n${c}\nEOF\nwc -l s.txt; git status`, (c) => `cd .foundry && echo "$((1 + 1))"; ${c.replaceAll('.foundry/', '')}`,
    (c) => `pushd src; echo "$((1 + 1))"; ${c.replaceAll('.foundry', '../.foundry')} 2>err.txt`, (c) => `cat > a.md <<'EOF'\n${c}\nEOF\ngit add a.md`, (c) => `gh issue create --title x --body-file - <<'EOF'\n${c}\nEOF`, (c) => `git commit -m "$(cat <<'EOF'\n${c}\nEOF\n)"`];
  return [TEAM, OVERRIDES].flatMap((f) => [...writes(f), ...reads(f)].flatMap((c) => wraps.map((w) => w(c))));
}

/** Every command, once. The lists of the corpus that are functions are read for two of the files. */
export function commands() {
  const listed = Object.entries(corpus).filter(([name, list]) => Array.isArray(list) && !name.includes('PWSH')).flatMap(([, list]) => list);
  return [...new Set([...listed.flatMap((c) => (typeof c === 'function' ? [c(TEAM), c(OVERRIDES)] : typeof c === 'string' ? [c] : [])), ...combined()])].map((c) => c.replaceAll('{NAME}', 'proj'));
}

/** A project named `proj` with every team file, for the relative paths of the commands. */
export function projectAt(base) {
  const root = path.join(base, 'proj');
  for (const d of ['.git', 'src', '.foundry']) fs.mkdirSync(path.join(root, d), { recursive: true });
  for (const f of ['config.json', 'config.local.json', 'overrides.json', 'approvals.json']) fs.writeFileSync(path.join(root, '.foundry', f), '{}\n');
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kernel = path.resolve(process.argv[2]);
  const from = (file) => import(pathToFileURL(path.join(kernel, 'lib', file)).href);
  const [{ commandRulesText }, { writesSwitchboard }] = [await from('heredoc-data.mjs'), await from('switchboard-write.mjs')];
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-released-')));
  const root = projectAt(base);
  const refused = commands().filter((c) => writesSwitchboard(commandRulesText(c), root));
  fs.rmSync(base, { recursive: true, force: true });
  const version = JSON.parse(fs.readFileSync(path.join(kernel, '.claude-plugin', 'plugin.json'), 'utf8')).version;
  process.stdout.write(`${JSON.stringify({ kernel: version, refused }, null, 1)}\n`);
}
