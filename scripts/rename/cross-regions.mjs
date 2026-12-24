// cross-regions.mjs <file>: in a file with conflict marks, takes main's side of each conflict that lies
// wholly between two `gen:` marks, because a generator writes those lines again. Leaves every other one.
// Exit 0 when no conflict is left in the file, 1 when some are or when there was none to solve.
import fs from 'node:fs';

const file = process.argv[2];
if (!fs.existsSync(file)) process.exit(1);
const MARK = /(?:<!--|\{\/\*) *(\/?)gen:[\w:-]*?(:end)? *(?:--|\*\/)/;
const out = [];
let inside = false; let hunk = null; let solved = 0; let left = 0;
for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  if (!hunk && line.startsWith('<<<<<<< ')) { hunk = { all: [line], main: [], side: 'ours' }; continue; }
  if (!hunk) {
    const m = MARK.exec(line);
    if (m) inside = !(m[1] || m[2]);
    out.push(line);
    continue;
  }
  hunk.all.push(line);
  if (line.startsWith('||||||| ')) hunk.side = 'base';
  else if (line === '=======') hunk.side = 'main';
  else if (line.startsWith('>>>>>>> ')) {
    const marked = hunk.all.some((l) => MARK.test(l));
    if (inside && !marked) { out.push(...hunk.main); solved += 1; } else { out.push(...hunk.all); left += 1; }
    if (marked) inside = false;
    hunk = null;
  } else if (hunk.side === 'main') hunk.main.push(line);
}
if (hunk) process.exit(1);
if (solved) fs.writeFileSync(file, out.join('\n'));
process.exit(solved && !left ? 0 : 1);
