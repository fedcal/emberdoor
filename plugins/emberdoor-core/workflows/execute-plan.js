export const meta = {
  name: 'emberdoor-execute-plan',
  description: 'Carry out a plan.v2 one task at a time, each closed by its own check; a run that was cut short goes on from the ledger',
  whenToUse: 'An agreed plan.v2 with several tasks, when each should be done by a fresh agent and the run may be interrupted.',
  phases: [
    { title: 'Tasks' },
    { title: 'Closing checks' },
  ],
}

// args: { plan: string (path of a plan.v2 file), attempts?: number }
const plan = args?.plan
if (typeof plan !== 'string' || !plan.trim()) return { error: 'Pass the path of a plan.v2 file in args.plan.' }
const ATTEMPTS = Number.isInteger(args?.attempts) && args.attempts > 0 ? args.attempts : 2
// A plan has fewer tasks than this; the bound is for a ledger that never moves.
const MAX_STEPS = 200

// A workflow script cannot read a file, so an agent asks the ledger. The script never remembers what
// is done: a second run starts with the same question and gets the same answer.
const CLI = 'Emberdoor\'s command line is `emberdoor`; if the shell does not find it, use `node <folder of the emberdoor-core plugin>/bin/emberdoor.mjs` in its place, here and in any line it prints.'
const NEXT_SCHEMA = {
  type: 'object',
  required: ['exitCode', 'output'],
  properties: {
    exitCode: { type: 'integer' },
    output: { type: 'string', description: 'standard output, whole and unchanged' },
  },
}
const ask = async () => {
  const r = await agent(
    `Run \`emberdoor plan next ${JSON.stringify(plan)} --json\` and return its exit code and its standard output, unchanged. ${CLI} Do nothing else.`,
    { label: 'ledger', phase: 'Tasks', model: 'haiku', effort: 'low', schema: NEXT_SCHEMA },
  )
  try { return JSON.parse(r.output) } catch { return { state: 'unread', why: r ? `exit ${r.exitCode}` : 'no answer' } }
}

const BUILD_SCHEMA = {
  type: 'object',
  required: ['finished', 'summary'],
  properties: {
    finished: { type: 'boolean', description: 'true only if the finish line was run and printed "recorded"' },
    summary: { type: 'string', maxLength: 600 },
    checkOutput: { type: 'string', maxLength: 600, description: 'the real end of the last run of the check' },
  },
}

phase('Tasks')
let tries = 0
let last = null
let state = await ask()
for (let i = 0; i < MAX_STEPS && state.state === 'ready'; i += 1) {
  const { task, finish } = state
  tries = task.id === last?.task ? tries + 1 : 1
  if (tries > ATTEMPTS) {
    return { status: 'stopped', task: task.id, reason: `its check did not pass in ${ATTEMPTS} attempts`, done: state.done, total: state.total, lastReport: last.report }
  }
  log(`${state.done.length} of ${state.total} done; ${task.id}, attempt ${tries}`)
  const report = await agent(
    `Carry out one task of the plan in ${plan}. Do this task and no other:\n\n${JSON.stringify(task, null, 2)}\n\n` +
    `Follow its steps in order: the failing test first, seen to fail, then the code. Touch only the files it names; if it needs another, stop and say so.\n` +
    (last?.task === task.id ? `An earlier attempt did not pass: ${last.report?.summary ?? 'no report'}\nFind the cause before you change code.\n` : '') +
    `Commit the task. Then run this line exactly as it is, in one call:\n\n    ${finish}\n\n` +
    `It writes the ledger only if the check passes. ${CLI} Never run the part after the last && by itself, and never change the check to make it pass.`,
    { label: `task:${task.id}`, phase: 'Tasks', model: 'sonnet', effort: 'medium', schema: BUILD_SCHEMA },
  )
  last = { task: task.id, report }
  // The report is not what decides: the ledger is asked again.
  state = await ask()
}

if (state.state !== 'complete') {
  return { status: 'stopped', reason: state.why ?? `more than ${MAX_STEPS} steps`, done: state.done ?? null, total: state.total ?? null }
}

phase('Closing checks')
const closing = state.closingChecks.length
  ? await agent(
      `Every task of the plan in ${plan} is recorded as done. Run its closing checks and report the real output of each; change nothing:\n` +
      state.closingChecks.map((c) => `- \`${c.command}\` (expected: ${c.expected})`).join('\n'),
      { label: 'closing', phase: 'Closing checks', model: 'sonnet', effort: 'low', schema: { type: 'object', required: ['passed', 'output'], properties: { passed: { type: 'boolean' }, output: { type: 'string', maxLength: 1200 } } } },
    )
  : null
if (!closing) log('The plan has no closing check: nothing says that the whole works together.')

return {
  status: closing ? (closing.passed ? 'complete' : 'closing checks failed') : 'complete, not checked as a whole',
  done: state.done,
  total: state.total,
  closing,
  next: 'Nobody has reviewed these commits: ask for a review before a merge.',
}
