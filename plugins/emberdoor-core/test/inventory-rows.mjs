/**
 * The rows that data/records-inventory.json and the two pages miss, printed ready to fill in (ROADMAP M89): each with
 * the lines of the script to read. What a script writes or sends is for a person or an agent to read in the code, so
 * every such cell says FILL IN, and the inventory test refuses a row left that way.
 */
export const FILL = 'FILL IN';
const SHOWN = 6;
const STARTS = /\b(?:spawn|spawnSync|(?<!\.)exec|execSync|execFile|execFileSync|fork)\(/;
const CONNECTS = /\bfetch\b|\bEventSource\b|\bWebSocket\b|\bsendBeacon\b|\bhttps?\b|\bnet\b|\btls\b|\bdgram\b|\bdns\b|\blisten\(/;

const linesOf = ({ rel, text }, re) => {
  const found = text.split('\n').map((l, i) => [i + 1, l.trim()]).filter(([, l]) => re.test(l) && !/^(?:\*|\/\/|\/\*|import )/.test(l));
  return [...found.slice(0, SHOWN).map(([n, l]) => `    ${rel}:${n}  ${l.slice(0, 160)}`), ...(found.length > SHOWN ? [`    and ${found.length - SHOWN} more`] : [])];
};
const page = (lang, cells) => `site/src/content/docs/${lang}/start/records.md: | ${cells.join(' | ')} |`;

const ROWS = {
  writers: {
    head: 'writes a file and is not in the inventory. Add its name to the writers of a row of "records", or a new row there and on both pages.\nOr to one of the lists: "temporary" (its own temporary folder), "onRequest" (the file a person names), "writeHelpers", "maintainerOnly".',
    of: (f) => [`${JSON.stringify({ path: `${FILL}: where`, writers: [f.name], en: `${FILL}: what it keeps`, it: `${FILL}: che cosa conserva` })},`, ...linesOf(f, f.re)],
  },
  programs: {
    head: 'can start a program and is not in "programs". Say which one, and look whether the table "Programs started" of both pages has it.',
    of: (f) => [`${JSON.stringify(f.name)}: "${FILL}: the program",`, ...linesOf(f, STARTS)],
  },
  network: {
    head: 'opens a connection and is not in "network". If it opens none, it goes in "noConnection" with the reason.',
    of: (f) => {
      const name = `\`${f.rel.split('/').at(-1)}\``;
      return [`${JSON.stringify(f.name)}: ${JSON.stringify(f.ways)},`, page('en', [name, `${FILL}: when`, `${FILL}: where`]), page('it', [name, `${FILL}: quando`, `${FILL}: verso`]), ...linesOf(f, CONNECTS)];
    },
  },
};

/** The text to print for `files` ({ rel, name, text, re?, ways? }) that `list` does not have. */
export const rowsFor = (list, files) => [`${files.length} file(s): ${ROWS[list].head}`, ...files.flatMap((f) => ['', ...ROWS[list].of(f)])].join('\n');
