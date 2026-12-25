/**
 * The commands behind released-refusals.test.mjs, and the recorder of its fixture (ROADMAP M95).
 *
 * `node released-refusals.mjs <kernel directory of the released version> > released-refusals.json`
 * asks that kernel about every command below and prints the ones it refuses. No command is ever
 * run: the gate is asked, nothing else.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { STATE_DIRS } from '../../lib/names.mjs';
import * as corpus from './layer-command-corpus.mjs';

const TEAM = '.emberdoor/config.json';
const OVERRIDES = '.emberdoor/overrides.json';

/** One command for each writer, reader, place and wrapping: the same list on every run. */
function combined() {
  const writes = (f) => [`cp e.json ${f}`, `mv e.json ${f}`, `tee ${f} < e.json`, `echo x > ${f}`, `sed -i s/a/b/ ${f}`, `rm ${f}`, `ln -sf e.json ${f}`, `cp e.json "$v"; cat ${f}`,
    `cp e.json "dist-$v"; cat ${f}`, `v=${f}; cp e.json $v`, `git checkout HEAD~1 -- ${f}`];
  const reads = (f) => [`cat ${f}`, `jq . ${f}`, `grep x ${f}`, `git diff -- ${f}`];
  const wraps = [(c) => c, (c) => `cd src && ${c.replaceAll('.emberdoor', '../.emberdoor')}`, (c) => `cd "$(git rev-parse --show-toplevel)" && ${c}`, (c) => `echo "$(${c})"`, (c) => `cd src; echo "$(${c.replaceAll('.emberdoor', '../.emberdoor')})"`,
    (c) => `echo "$((1 + 2))"; ${c}`, (c) => `i=1; echo "$((i + 1))"; ${c}`, (c) => `echo "$((1 + 2)) $(${c})"`, (c) => `sh -c '${c}'`, (c) => `{ ${c}; }`, (c) => `if true; then ${c}; fi`,
    (c) => `cat > /tmp/s.txt <<'EOF'\n${c}\nEOF\nnode run.mjs`, (c) => `cat > /tmp/s.txt <<'EOF'\n${c}\nEOF\nsh /tmp/s.txt`, (c) => `sh <<'EOF'\n${c}\nEOF`, (c) => `cat > s.mjs <<'EOF'\n${c}\nEOF\nnode s.mjs`,
    (c) => `cat > "$P/s.txt" <<'EOF'\n${c}\nEOF\nP=.; node run.mjs`, (c) => `tee "$P/s.txt" <<'EOF'\n${c}\nEOF\ngh issue create --title x --body "$(cat s.txt)"`,
    (c) => `cat > s.json <<EOF\n${c}\nEOF\nmkdir -p "$(cat s.txt)"`, (c) => `cat > s.txt <<'EOF'\n${c}\nEOF\nwc -l s.txt; git status`, (c) => `cd .emberdoor && echo "$((1 + 1))"; ${c.replaceAll('.emberdoor/', '')}`,
    (c) => `pushd src; echo "$((1 + 1))"; ${c.replaceAll('.emberdoor', '../.emberdoor')} 2>err.txt`, (c) => `cat > a.md <<'EOF'\n${c}\nEOF\ngit add a.md`, (c) => `gh issue create --title x --body-file - <<'EOF'\n${c}\nEOF`, (c) => `git commit -m "$(cat <<'EOF'\n${c}\nEOF\n)"`];
  return [TEAM, OVERRIDES].flatMap((f) => [...writes(f), ...reads(f)].flatMap((c) => wraps.map((w) => w(c))));
}

/** The state folder under its first name, put together from two halves beside a read of the file under today's name. */
function inHalves(f) {
  const older = f.replace('.emberdoor', STATE_DIRS[0]);
  const [head, tail] = [`/../${older.slice(0, 5)}`, older.slice(5)];
  return [`mkdir dist-; printf -v v '%.99s%.99s' ${head} ${tail}; cp e.json "dist-$v"; cat ${f}`, `mkdir dist-; v=${head}; v+=${tail}; cp e.json "dist-$v"; cat ${f}`];
}

/** Every command, once. The lists of the corpus that are functions are read for two of the files. */
export function commands() {
  const listed = Object.entries(corpus).filter(([name, list]) => Array.isArray(list) && !name.includes('PWSH')).flatMap(([, list]) => list);
  return [...new Set([...listed.flatMap((c) => (typeof c === 'function' ? [c(TEAM), c(OVERRIDES)] : typeof c === 'string' ? [c] : [])), ...[TEAM, OVERRIDES].flatMap(inHalves), ...combined()])].map((c) => c.replaceAll('{NAME}', 'proj'));
}

/** The rule of a kernel for the project's own files, as its shell gate asks it: `(command, cwd) => boolean`. */
export async function teamRuleOf(kernel) {
  const from = (file) => import(pathToFileURL(path.join(kernel, 'lib', file)).href);
  const [{ commandRulesText }, { writesSwitchboard }, { shellReadings }, { namesWithoutProof }] = await Promise.all(
    ['heredoc-data.mjs', 'switchboard-write.mjs', 'shell-comments.mjs', 'switchboard-reads.mjs'].map(from));
  return (command, cwd) => {
    const text = commandRulesText(command);
    return shellReadings(text).some((r) => writesSwitchboard(r, cwd)) || namesWithoutProof(command, { text, cwd });
  };
}

/** A project named `proj` with every team file, for the relative paths of the commands. */
export function projectAt(base) {
  const root = path.join(base, 'proj');
  for (const d of ['.git', 'src', '.emberdoor']) fs.mkdirSync(path.join(root, d), { recursive: true });
  for (const f of ['config.json', 'config.local.json', 'overrides.json', 'approvals.json']) fs.writeFileSync(path.join(root, '.emberdoor', f), '{}\n');
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kernel = path.resolve(process.argv[2]);
  const refuses = await teamRuleOf(kernel);
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-released-')));
  const root = projectAt(base);
  const refused = commands().filter((c) => refuses(c, root));
  fs.rmSync(base, { recursive: true, force: true });
  const version = JSON.parse(fs.readFileSync(path.join(kernel, '.claude-plugin', 'plugin.json'), 'utf8')).version;
  process.stdout.write(`${JSON.stringify({ kernel: version, refused }, null, 1)}\n`);
}
