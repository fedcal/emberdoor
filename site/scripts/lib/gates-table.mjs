// The decision and switch of each gate, and the rule table of start/limits.md built from them.
// gen-gates.mjs renders the gate pages from the same values, so the two cannot disagree.

export const DECISION = {
  bash: { en: 'deny; at `warn` ask (a skill-injected command: deny)', it: 'deny; con `warn` ask (comando iniettato da una skill: deny)' },
  limit: { en: 'deny', it: 'deny' },
  skill: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  failclosed: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  secrets: { en: 'deny at `gate` and at `warn`', it: 'deny con `gate` e con `warn`' },
  'ask-write': { en: 'ask at `gate` and at `warn`', it: 'ask con `gate` e con `warn`' },
  'ask-shell': { en: 'ask at `gate` and at `warn` (a skill-injected command: deny)', it: 'ask con `gate` e con `warn` (comando iniettato da una skill: deny)' },
  'ask-commit': { en: 'by `defaultBranchCommit`: ask (default) or deny (a skill-injected command: deny)', it: 'secondo `defaultBranchCommit`: ask (predefinito) o deny (comando iniettato da una skill: deny)' },
  'note-commit': { en: 'by `commitMessage`: a note (default) or deny', it: 'secondo `commitMessage`: una nota (predefinito) o deny' },
  'ask-connector': { en: 'ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver', it: 'ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore' },
  // By the level of the category (ADR-0005). The skill-injected command cannot ask, so there an ask is a denial.
  levelled: { en: 'by `securityLevels`: recorded at `relaxed` and `standard`, ask at `strict`, deny at `locked`', it: 'secondo `securityLevels`: registrato a `relaxed` e `standard`, ask a `strict`, deny a `locked`' },
  'levelled-ask': { en: 'by `securityLevels`: ask, and deny at `locked`', it: 'secondo `securityLevels`: ask, e deny a `locked`' },
  'levelled-deny': { en: 'by `securityLevels`: ask at `relaxed` (also `enforcement: "warn"`), deny above', it: 'secondo `securityLevels`: ask a `relaxed` (anche con `enforcement: "warn"`), deny sopra' },
  stop: { en: 'block at `gate` and at `warn`', it: 'block con `gate` e con `warn`' },
  // strike-check follows its own key, not `enforcement`.
  'stop-strike': { en: 'by `lateralStrike`: `block` blocks, `warn` adds context', it: 'secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto' },
};

export const SWITCH = {
  'git-commit-default-branch': '`defaultBranchCommit: "off"`', 'commit-message': '`commitMessage: "off"`',
  'verify-before-claiming': '`verifyOnStop: false`', 'subagent-firewall': '`enforcement: "off"`', 'strike-check': '`lateralStrike: "off"` (default)',
  secrets: '`secretScan: false`', 'read-before-write': '`readBeforeWrite: false`', 'protected-path': '`protectedPaths: []`', connector: '`connectors.gate: false`', 'person-decision': '`enforcement: "off"`',
  'secret-path-read': '`secretScan: false`', 'commit-scan': '`secretScan: false`',
  'hooks-off': '`enforcement: "off"`', 'unreadable-input': '`enforcement: "off"`', 'command-too-long': '`enforcement: "off"`',
};

/** The gates on Emberdoor's own configuration files: no setting switches them off. */
const ALWAYS_ON = new Set(['emberdoor-config', 'emberdoor-config-write']);

export const START = '<!-- gen:gates:start -->';
export const END = '<!-- gen:gates:end -->';

const TEXT = {
  en: {
    intro: 'Generated from the pages under [Gates](/en/reference/gates/). A rule with an override id accepts an expiring entry in `.emberdoor/overrides.json`; a rule marked "none" does not.',
    bash: (n) => `The Bash rules (${n}) are`, and: 'and', none: 'none', head: ['Rule', 'Hook script', 'Decision', 'Override', 'Switch'],
  },
  it: {
    intro: 'Generata dalle pagine sotto [Gate](/it/reference/gates/). Una regola con un id di deroga accetta una voce a scadenza in `.emberdoor/overrides.json`; una regola "nessuno" no.',
    bash: (n) => `Le regole Bash (${n}) sono`, and: 'e', none: 'nessuno', head: ['Regola', 'Script hook', 'Decisione', 'Deroga', 'Interruttore'],
  },
};

const code = (s) => `\`${s}\``;
const row = (cells) => `| ${cells.join(' | ')} |`;

/** The generated part of start/limits.md in one locale: the Bash rule list and one row per gate. */
export function limitsRegion(loc, gates) {
  const t = TEXT[loc];
  const bash = Object.entries(gates).filter(([, g]) => g.kind === 'bash').map(([id]) => code(id));
  const list = `${bash.slice(0, -1).join(', ')} ${t.and} ${bash.at(-1)}`;
  const rows = Object.keys(gates).sort().map((id) => {
    const g = gates[id];
    const scripts = g.script.split(',').map((s) => code(s.trim().replace(/ \(.*/, '')));
    // A Bash or skill rule has no switch of its own: only `enforcement: "off"` turns it off.
    const off = ALWAYS_ON.has(id) ? t.none : SWITCH[id] ?? code('enforcement: "off"');
    return row([
      `[${code(id)}](/${loc}/reference/gates/${id}/)`, scripts.join(', '), DECISION[g.kind][loc],
      g.override ? code('overrides.json') : t.none, off,
    ]);
  });
  return [`${t.intro} ${t.bash(bash.length)} ${list}.`, '', row(t.head), '|---|---|---|---|---|', ...rows].join('\n');
}

/** `doc` with the text between the markers replaced by `region`. */
export function fillRegion(doc, region) {
  const from = doc.indexOf(START);
  const to = doc.indexOf(END);
  if (from < 0 || to < from) throw new Error(`the page lacks the ${START} and ${END} markers`);
  return `${doc.slice(0, from + START.length)}\n\n${region}\n\n${doc.slice(to)}`;
}
