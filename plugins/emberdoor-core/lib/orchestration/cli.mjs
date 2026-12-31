/** `emberdoor orchestration <subcommand>` (ROADMAP M101). Exit 0 clean or measured, 1 found or usage, 2 could not measure. */
import { orchestrationReport } from './report.mjs';

const USAGE = ['usage:', '  emberdoor orchestration report [--wave <name>] [--json]'].join('\n');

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
  if (!parsed || parsed.rest.length) return { code: 1, text: USAGE };
  return orchestrationReport(root, { wave: parsed.flags.wave ?? null, json: parsed.flags.json === true });
}

const SUBCOMMANDS = { report };

export function orchestrationCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const run = Object.hasOwn(SUBCOMMANDS, args[0] ?? '') ? SUBCOMMANDS[args[0]] : null;
  if (!run) { errOut(USAGE); return 1; }
  const { code, text } = run(args.slice(1), { root });
  (code === 1 ? errOut : out)(text);
  return code;
}
