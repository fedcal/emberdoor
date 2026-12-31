/** `emberdoor orchestration <subcommand>` (ROADMAP M101). Exit 0 clean or measured, 1 found or usage, 2 could not measure. */
import fs from 'node:fs';
import { DECLARED_ENDS, loopCommand, OUTCOMES } from './loop.mjs';
import { orchestrationReport } from './report.mjs';
import { planOverlaps } from './write-sets.mjs';

const USAGE = [
  'usage:',
  '  emberdoor orchestration report [--wave <name>] [--json]   how the subagents of each wave ended',
  '  emberdoor orchestration check <plan.json>                 tasks of a plan.v2 that may write the same files at once',
  '  emberdoor orchestration loop start <name> --goal <text> [--max-iterations n] [--max-tokens n]',
  '  emberdoor orchestration loop next <name>                  may another iteration start? 0 yes, 1 the loop has ended',
  `  emberdoor orchestration loop done <name> <n> --outcome ${OUTCOMES.join('|')} [--tokens n] [--measure <text>] [--goal-met]`,
  `  emberdoor orchestration loop end <name> --state ${DECLARED_ENDS.join('|')} [--reason <text>]`,
  '  emberdoor orchestration loop status <name>',
].join('\n');
const usage = { code: 1, text: USAGE, usage: true };

/** `{ flags, rest }`: `--name value` pairs named in `valued`, bare flags in `bare`; null on anything else. */
function parse(args, { valued = [], bare = [] }) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i].replace(/^--/, '');
    if (!args[i].startsWith('--')) rest.push(args[i]);
    else if (bare.includes(key)) flags[key] = true;
    else if (valued.includes(key) && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) { flags[key] = args[i + 1]; i += 1; } else return null;
  }
  return { flags, rest };
}

function report(args, { root }) {
  const parsed = parse(args, { valued: ['wave'], bare: ['json'] });
  if (!parsed || parsed.rest.length) return usage;
  return orchestrationReport(root, { wave: parsed.flags.wave ?? null, json: parsed.flags.json === true });
}

function check(args) {
  if (args.length !== 1 || args[0].startsWith('--')) return usage;
  let plan;
  try { plan = JSON.parse(fs.readFileSync(args[0], 'utf8')); } catch { return { code: 2, text: 'could-not-measure: the plan cannot be read as JSON' }; }
  if (plan?.schema !== 'plan.v2' || !Array.isArray(plan.tasks) || !plan.tasks.length) return { code: 2, text: 'could-not-measure: this is not a plan.v2 with tasks' };
  const found = planOverlaps(plan);
  if (!found.length) return { code: 0, text: `${plan.tasks.length} task(s): none that may run at the same time write the same files` };
  return {
    code: 1,
    text: found.map(({ a, b, pairs }) => [`${a} and ${b} may run at the same time and write the same files:`, ...pairs.map(([x, y]) => `  ${x}${x === y ? '' : ` meets ${y}`}`)].join('\n')).join('\n'),
  };
}

const LOOP_FLAGS = { valued: ['goal', 'max-iterations', 'max-tokens', 'outcome', 'tokens', 'measure', 'state', 'reason'], bare: ['goal-met'] };
const loop = (args, { root }) => loopCommand(root, parse(args, LOOP_FLAGS)) ?? usage;

const SUBCOMMANDS = { report, check, loop };

export function orchestrationCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const run = Object.hasOwn(SUBCOMMANDS, args[0] ?? '') ? SUBCOMMANDS[args[0]] : null;
  const result = run ? run(args.slice(1), { root }) : usage;
  (result.usage ? errOut : out)(result.text);
  return result.code;
}
