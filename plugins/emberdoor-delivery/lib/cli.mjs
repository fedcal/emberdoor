/**
 * `emberdoor delivery <command>`: arguments in, one report out. Node standard library only.
 *
 *   run(args, { root, kernel, env, out, errOut, http }) -> exit code
 *
 * Exit codes: 0 complete or done, 1 something to fix or refused, 2 could not measure (a wrong argument
 * included: nothing was looked at). With --json the standard output holds one JSON document and nothing else; its shape is
 * documented in references/json-output.md, because other programs read it.
 */
import { clean, cleanDeep } from './text.mjs';
import { check } from './check.mjs';
import { evidence, renderEvidence } from './evidence-command.mjs';
import { say } from './messages.mjs';
import { clean as cleanTask } from './clean-task.mjs';
import { area, renderArea } from './area.mjs';
import { artifact, renderArtifact } from './artifact.mjs';
import { observe, renderObserve } from './observe.mjs';
import { oneBuild, renderOneBuild } from './one-build.mjs';
import { hotfix, renderHotfix } from './hotfix-command.mjs';
import { lines, renderLines } from './lines.mjs';
import { pick, renderPick } from './pick.mjs';
import { takenOver } from './picked.mjs';
import { pipeline, renderPipelineCommand } from './pipeline-files.mjs';
import { promote, renderPromote } from './promote.mjs';
import { read } from './read.mjs';
import { reconcile } from './reconcile.mjs';
import { isRemoteName } from './record-git.mjs';
import { renderRead } from './render-read.mjs';
import { renderStart } from './render-start.mjs';
import { renderCheck, renderReconcile, renderStatus, renderVerify, renderWhy } from './render.mjs';
import { atTerminal } from './person.mjs';
import { EXPERIMENTAL, isOn, offReason } from './experimental.mjs';
import { renderSetup, setup } from './setup.mjs';
import { renderStack, stack } from './stack.mjs';
import { start } from './start.mjs';
import { renderResults, results } from './results-command.mjs';
import { status } from './status.mjs';
import { verifyLedger } from './verify-ledger.mjs';
import { why } from './why.mjs';

export const USAGE = `emberdoor delivery: check and record the way to production that your own platforms run

  Everything but check and read is experimental and was never tried on real platforms. It is off until
  config.json says "delivery": { "experimental": true }. That loosens no rule.

  emberdoor delivery check [--online] [--plans] [--json]
        what is configured, what is missing, what your platform does not enforce and what costs money.
        Offline by default. --online asks your code platform with your own read-only credential;
        --plans adds what the vendors' plans offer. Nothing is written
  emberdoor delivery read [<item or release>] [--repository <owner/name>] [--json]
        what your platform shows now: items, changes, checks, releases, environments. It only reads,
        through your own gh or the token your delivery file names, and writes nothing
  emberdoor delivery setup (--plan | --apply) [--yes] [--remote <name>] [--json]
        what your code platform needs for the cycle: environments, labels, rules, the record's branch, the
        pipeline, and the automations that you switch on. --plan writes nothing. --apply makes what is
        missing and changes nothing that stands. No platform can be changed yet: --apply gives exit 2
  emberdoor delivery reconcile [--task <key> | --branch <name>] [--release <id>] [--remote <name>] [--json]
        read the platforms, compute the state again, and add what is new to the record (a branch of
        your repository) and to the check on the commit. No platform can be read yet: exit 2
  emberdoor delivery status [<item or release>] [--fetch] [--remote <name>] [--json]
        the recorded state of every task and release, since when, and who acts next
  emberdoor delivery why <digest, commit, item or release> [--fetch] [--remote <name>] [--json]
        how it got where it is: each fact with its link, or missing
  emberdoor delivery verify-ledger [--fetch] [--remote <name>] [--json]
        whether the record is as it was written, and what that proves
  emberdoor delivery promote --check <environment> (--release <id> | --task <key> --commit <id>)
        [--branch <name>] [--before-approval] [--read-only] [--page] [--remote <name>] [--json]
        may this exact version go there? Every reason against it, and exit 1; exit 2 while it waits. For
        production exit 0 needs the approval of a person on the platform. It deploys nothing
  emberdoor delivery hotfix <item> [--remote <name>] [--json]
        make the branch hotfix/<item> on the commit that runs in production, not on the main branch. It
        skips development only, and the next release is refused until it holds the change
  emberdoor delivery observe <environment> [--expect <file>] [--before <file>] [--yes] [--json]
        what runs there now, as your own observe command says. It shows the command and asks first; --yes is
        for a pipeline. With the digests that were deployed and
        the ones of before: 0 the new ones run, 1 they do not, 2 nobody knows
  emberdoor delivery stack [--file <file>] [--yes] [--json]
        your end-to-end tests on what was built: it starts the stack of ci/end-to-end.stack.yaml from the
        digests of the build, runs endToEnd.command, and removes the stack also when the tests fail. It asks
        first; --yes is for a pipeline
  emberdoor delivery artifact <component> --of <file>
        name@sha256:... of one component, from the answer of promote or observe, for your deploy command
  emberdoor delivery pipeline --at <commit> [--address <address>] [--json]
        print a pipeline for your platform, made from the delivery file, that takes Emberdoor at that one
        commit, which has to be the one of a published version. --address is a mirror that your runner can
        reach. Read it, then put it in the project yourself: nothing is written
  emberdoor delivery lines <file> [--environment <id>] [--json]
        what an answer of results, one-build or observe says, as lines that a pipeline puts on the commit
  emberdoor delivery results <kind> [--environment <id>] [--commit <id>] [--since <time>] [--json]
        the result files of one kind of test, in one form. With no test that ran: exit 2, never a pass
  emberdoor delivery one-build <folder or file> [--json]
        whether the address of an environment is inside what was built: such a build cannot be promoted
  emberdoor delivery evidence [--commit <id>] [--remote <name>] [--json]
        add the receipt of a commit to the record, without paths, names or arguments. It opens nothing
        alone: the run of your own CI on that commit has to be green as well
  emberdoor delivery pick <item> [--files <a,b>] [--to <folder>] [--as <account id>] [--remote <name>] [--json]
        a branch, a worktree and a brief for an item that is assigned. No model is started. Refused in a
        shell that holds a credential of an environment. --files: what the work will touch
  emberdoor delivery area <item> [--json] [-- <command>]
        a database and a folder of its own for one item, by the patterns under tasks.throwaway. With a
        command, that runs there: two items can run their tests at once
  emberdoor delivery clean <item> [--yes] [--json]
        remove the database, the folder and the worktree of an item. First it names everything that goes, also
        the files that git ignores, such as a local .env, and asks: for those --yes is not enough. Work that is
        not committed stays, and so does a worktree in which area never ran; the branch stays always
  emberdoor delivery start <item> [--model <id>] [--json]
        start Claude Code on one item without a person, on your account. First it prints what that will
        use, then waits for a yes. With nobody there it starts only when the delivery file sets a limit

  Exit: 0 complete or done, 1 something to fix or refused, 2 could not measure
  The file is delivery.json (contract tenant.v1 or tenant.v2) in the project's state folder.`;

/**
 * `flags` stand alone, `values` take the next argument, `key` is the one word a command may take.
 * `always`: it needs no switch (lib/experimental.mjs), because it only looks and nothing of the cycle is in it.
 * `anybody`: it may run in a worktree whose item somebody else has now.
 * `rest`: what stands after `--` is a command of the person, given on as it is.
 * `coded`: the `reason` of its JSON is a message with a code; in the other commands it is a sentence.
 */
const COMMANDS = {
  check: { flags: ['online', 'plans'], run: check, render: renderCheck, coded: true, always: true },
  read: { values: ['repository'], key: 'optional', run: read, render: renderRead, always: true },
  reconcile: { values: ['task', 'release', 'branch', 'remote'], run: reconcile, render: renderReconcile },
  status: { flags: ['fetch'], values: ['remote'], key: 'optional', run: status, render: renderStatus },
  why: { flags: ['fetch'], values: ['remote'], key: 'required', run: why, render: renderWhy },
  promote: { flags: ['before-approval', 'read-only', 'page'], values: ['check', 'release', 'task', 'branch', 'commit', 'remote'], run: promote, render: renderPromote },
  results: { values: ['environment', 'commit', 'since'], key: 'required', run: results, render: renderResults },
  observe: { flags: ['yes'], values: ['expect', 'before'], key: 'required', run: observe, render: renderObserve },
  hotfix: { values: ['remote'], key: 'required', run: hotfix, render: renderHotfix },
  artifact: { values: ['of'], key: 'required', run: artifact, render: renderArtifact },
  pipeline: { values: ['at', 'address'], run: pipeline, render: renderPipelineCommand },
  lines: { values: ['environment'], key: 'required', run: lines, render: renderLines },
  'one-build': { key: 'required', run: oneBuild, render: renderOneBuild },
  evidence: { values: ['commit', 'remote'], run: evidence, render: renderEvidence },
  pick: { values: ['files', 'to', 'as', 'remote'], key: 'required', run: pick, render: renderPick, anybody: true },
  area: { key: 'required', rest: true, run: area, render: renderArea },
  clean: { flags: ['yes'], key: 'required', run: cleanTask, render: renderArea, anybody: true },
  setup: { flags: ['plan', 'apply', 'yes'], values: ['remote'], run: setup, render: renderSetup },
  stack: { flags: ['yes'], values: ['file'], run: stack, render: renderStack },
  start: { values: ['model'], key: 'required', run: start, render: renderStart },
  'verify-ledger': { flags: ['fetch'], values: ['remote'], run: verifyLedger, render: renderVerify },
};

export const USAGE_COMMANDS = Object.freeze(Object.keys(COMMANDS));

/** The arguments of one command as options, or null when one of them is not known. */
function parse(command, args) {
  const options = {};
  const own = command.rest && args.includes('--') ? args.slice(0, args.indexOf('--')) : args;
  if (own !== args) options.rest = args.slice(own.length + 1);
  for (let i = 0; i < own.length; i += 1) {
    const name = own[i].startsWith('--') ? own[i].slice(2) : null;
    if (name === 'json' || command.flags?.includes(name)) options[name] = true;
    else if (command.values?.includes(name) && own[i + 1] !== undefined && !own[i + 1].startsWith('-')) options[name] = own[i += 1];
    else if (name === null && command.key && options.key === undefined && own[i] !== '' && !own[i].startsWith('-')) options.key = own[i];
    else return null;
  }
  if (command.key === 'required' && options.key === undefined) return null;
  return options.remote === undefined || isRemoteName(options.remote) ? options : null;
}

export async function run(args, { root, kernel, env = process.env, out = console.log, errOut = console.error, http = {}, person = atTerminal() }) {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help' || name === '--help' || name === '-h') { out(USAGE); return 0; }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  const parsed = command ? parse(command, rest) : null;
  if (!parsed) { errOut(`Unknown argument.\n\n${USAGE}`); return 2; }
  const { json, ...options } = parsed;
  if (!command.always) {
    if (!isOn(root, kernel)) {
      const reason = offReason({ root, kernel, env });
      out(json ? JSON.stringify({ command: name, format: 1, verdict: 'could-not-measure', exitCode: 2, experimental: true, reason }, null, 2) : `Not measured: ${reason} (exit 2)`);
      return 2;
    }
    if (!json) errOut(EXPERIMENTAL);
  }
  // Every answer of the cycle carries the mark, also a refusal and a crash.
  const marked = command.always ? {} : { experimental: true };
  let report;
  try {
    const gone = command.anybody ? null : await takenOver({ root, kernel, env, http });
    if (gone) {
      const reason = command.coded ? say('taken-over', { detail: gone }) : gone;
      out(json ? JSON.stringify({ command: name, format: 1, verdict: 'refused', exitCode: 1, ...marked, reason }, null, 2) : `Refused: ${gone} (exit 1)`);
      return 1;
    }
    report = await command.run({ root, kernel, env, http, person, tell: json ? errOut : out, quiet: Boolean(json) }, options);
  } catch (err) {
    // A crash is never a finding: nothing was measured.
    const reason = say('unexpected-error', { detail: clean(err?.message ?? 'unknown', 300) });
    if (json) out(JSON.stringify({ command: name, format: 1, verdict: 'could-not-measure', exitCode: 2, ...marked, reason: command.coded ? reason : reason.text }, null, 2));
    else errOut(`emberdoor delivery ${name}: ${reason.text} (exit 2)`);
    return 2;
  }
  out(json ? JSON.stringify(cleanDeep({ ...report, ...marked }), null, 2) : command.render(report, options, kernel));
  return report.exitCode;
}
