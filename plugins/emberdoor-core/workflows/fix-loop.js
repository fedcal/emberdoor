export const meta = {
  name: 'emberdoor-fix-loop',
  description: 'Review a branch, repair what the review finds, and review again, up to a set number of rounds; then a person decides',
  whenToUse: 'A branch whose review has findings that should be repaired without going round in circles.',
  phases: [
    { title: 'Review' },
    { title: 'Repair' },
    { title: 'Adjudication' },
  ],
}

// args: { base: string, branch: string, wave: string, rounds?: number, escalate?: number }
const { base, branch, wave } = args ?? {}
if (![base, branch, wave].every((v) => typeof v === 'string' && v.trim())) {
  return { error: 'Pass args.base (the ref the branch started from), args.branch and args.wave (the blackboard wave for the records).' }
}

// A workflow script cannot read the configuration, so an agent prints it. A limit nobody could read
// is not replaced by a larger one: the built-in values are the ceiling then, and the result says so.
const BUILT_IN = { rounds: 5, escalate: 3 }
const count = (v) => (Number.isInteger(v) && v >= 1 && v <= 1000 ? v : null)
let limits = { rounds: count(args.rounds), escalate: count(args.escalate) }
let source = 'args'
if (!limits.rounds || !limits.escalate) {
  const shown = await agent(
    'Run `emberdoor config show --json` and return its standard output, unchanged. If the shell does not find `emberdoor`, use ' +
    '`node <folder of the emberdoor-core plugin>/bin/emberdoor.mjs`. Do nothing else.',
    { label: 'limits', phase: 'Review', model: 'haiku', effort: 'low', schema: { type: 'object', required: ['output'], properties: { output: { type: 'string' } } } },
  )
  let keys = null
  try { keys = new Map(JSON.parse(shown.output).keys.map((k) => [k.key, k.value])) } catch { /* said below */ }
  source = keys ? 'configuration' : 'built in: the configuration was not read'
  limits = {
    rounds: limits.rounds ?? count(keys?.get('disciplines.fixRounds')) ?? BUILT_IN.rounds,
    escalate: limits.escalate ?? count(keys?.get('disciplines.escalateRound')) ?? BUILT_IN.escalate,
  }
}
log(`At most ${limits.rounds} rounds, a stronger model from round ${limits.escalate} (${source})`)

const REVIEW_SCHEMA = {
  type: 'object',
  required: ['verdict', 'head', 'findings', 'record'],
  properties: {
    verdict: { type: 'string', enum: ['clean', 'findings', 'not-reviewable'] },
    head: { type: 'string', description: 'the full commit id that was reviewed' },
    record: { type: 'string', description: 'path of the review.v2 written with blackboard_write' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'severity', 'what', 'where'],
        properties: { id: { type: 'string' }, severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] }, what: { type: 'string', maxLength: 300 }, where: { type: 'string' } },
      },
    },
  },
}
const REPAIR_SCHEMA = {
  type: 'object',
  required: ['fixed', 'disputed', 'summary'],
  properties: {
    fixed: { type: 'array', items: { type: 'object', required: ['id', 'test'], properties: { id: { type: 'string' }, test: { type: 'string', description: 'the name of the test that failed before the repair and passes now' } } } },
    disputed: { type: 'array', items: { type: 'object', required: ['id', 'evidence'], properties: { id: { type: 'string' }, evidence: { type: 'string', maxLength: 300 } } } },
    summary: { type: 'string', maxLength: 600 },
  },
}

/** Why a review cannot be used, or null. Its verdict is never believed against its own list. */
const unusable = (r) => {
  if (!r || r.verdict === 'not-reviewable') return 'the review could not be made'
  if (!Array.isArray(r.findings)) return 'the review has no list of findings'
  if (r.verdict === 'findings' && !r.findings.length) return 'the review says that there are findings and lists none'
  if (!/^[0-9a-f]{7,64}$/.test(r.head ?? '')) return 'the review does not name the commit it read'
  if (!r.record?.trim()) return 'the review left no record'
  return null
}

const history = []
let open = []
let clean = false
const seen = new Map()
let stopped = null
for (let round = 1; round <= limits.rounds; round += 1) {
  const known = open.map((f) => f.id)
  const review = await agent(
    `Review the commits ${base}..${branch} with fresh eyes; read the code, not the reports about it. Run the tests yourself.\n` +
    (known.length ? `Say first whether each of these is still there, and keep its id if it is: ${known.join(', ')}.\n` : '') +
    `List what is still wrong, and nothing that is only a matter of taste. Write the review with blackboard_write as review.v2, wave "${wave}-r${round}", agent "code-reviewer". ` +
    `If you cannot read the commits, the verdict is "not-reviewable".`,
    { label: `review:${round}`, phase: 'Review', model: 'opus', effort: 'high', schema: REVIEW_SCHEMA },
  )
  stopped = unusable(review)
  if (stopped) { history.push({ round, open: null }); break }
  open = review.findings
  open.forEach((f) => seen.set(f.id, f))
  history.push({ round, head: review.head, record: review.record, open: open.map((f) => f.id) })
  log(`Round ${round}: ${open.length} open`)
  if (!open.length) { clean = true; break }
  if (round === limits.rounds) break
  const strong = round >= limits.escalate
  const repair = await agent(
    `Repair these review findings on ${branch}, highest severity first, one commit for each:\n${JSON.stringify(open, null, 2)}\n\n` +
    `For each: check it against the code first. If it is real, write the test that fails because of it, then repair it. If it is wrong, change nothing and give the evidence under "disputed". ` +
    `Do not weaken a test, and do not touch what no finding names.` +
    (strong ? `\nEarlier rounds did not close these. Look for the one cause behind several of them before you change code.` : ''),
    { label: `repair:${round}`, phase: 'Repair', model: strong ? 'opus' : 'sonnet', effort: strong ? 'high' : 'medium', schema: REPAIR_SCHEMA },
  )
  history[history.length - 1].repair = repair ?? null
}

// A finding that the last review no longer has was repaired or refuted. Which one, and with what evidence, goes into a
// copy of that review, where review-status.mjs looks for it. With neither, nobody can say why it went: a person decides. The last round that speaks of a finding
// counts: what an older one said was overtaken.
const lastRepair = (id) => history.findLast((h) => ['fixed', 'disputed'].some((k) => h.repair?.[k]?.some((x) => x.id === id)))?.repair
const said = (key, id) => lastRepair(id)?.[key]?.findLast((x) => x.id === id)
const gone = [...seen.values()].filter((f) => !open.some((o) => o.id === f.id))
const fixed = gone.filter((f) => said('fixed', f.id)?.test?.trim())
const refuted = gone.filter((f) => !fixed.includes(f) && said('disputed', f.id)?.evidence?.trim())
const unexplained = gone.filter((f) => !fixed.includes(f) && !refuted.includes(f))
const dispositions = {
  ...(fixed.length && { fixed: fixed.map((f) => ({ findingId: f.id, testName: said('fixed', f.id).test, decidedBy: 'agent' })) }),
  ...(refuted.length && { rejected: refuted.map((f) => ({ findingId: f.id, evidence: said('disputed', f.id).evidence, decidedBy: 'agent' })) }),
}
const latest = history.findLast((h) => h.record)
let recorded = null
if (fixed.length || refuted.length) {
  const copy = await agent(
    `Read the review in ${latest.record}. Write it again with blackboard_write (mcp__plugin_emberdoor-core_emberdoor__blackboard_write), wave "${wave}-r${latest.round}", agent "dispositions", schema "review.v2", ` +
    `with every field as it is and this key added exactly, and return the path it prints. Decide nothing yourself.\n\n${JSON.stringify({ dispositions }, null, 2)}`,
    { label: 'dispositions', phase: 'Adjudication', model: 'haiku', effort: 'low', schema: { type: 'object', required: ['path'], properties: { path: { type: 'string' } } } },
  )
  recorded = copy?.path ?? null
  if (!recorded) log('The dispositions were not written: review-status.mjs will still call those findings open.')
}
if (clean && !unexplained.length) {
  const written = recorded !== null || !gone.length
  return { status: written ? 'clean' : 'clean, not recorded', rounds: history.length, limits, source, history, head: latest.head, dispositions, recorded }
}

phase('Adjudication')
// What a person has to decide, as a handoff.v2 with the baton on them. The script builds it, so the
// agent that writes it has nothing to choose.
const rounds = history.length
const again = open.filter((f) => history.filter((h) => h.open?.includes(f.id)).length > 1)
const disputes = history.flatMap((h) => h.repair?.disputed ?? []).filter((d) => open.some((f) => f.id === d.id))
const cut = (text, n) => (text.length > n ? `${text.slice(0, n - 3)}...` : text)
const record = {
  schema: 'handoff.v2',
  producedBy: 'emberdoor-fix-loop',
  to: ['maintainer'],
  wave,
  status: 'awaiting-reply',
  requestedAction: 'Decide each open finding: repair it by hand, reject it with evidence, or accept it and say why. Then record it in the review as a disposition with decidedBy human.',
  expectedOutput: 'one decision for each open finding',
  // The contract wants one artifact; with no usable review, what there is to look at is the range itself.
  artifacts: latest ? history.filter((h) => h.record).map((h) => ({ path: h.record, schema: 'review.v2' })) : [{ path: `${base}..${branch}` }],
  summary: cut(clean
    ? `The last review of ${branch} found nothing, and ${unexplained.length} earlier finding(s) went away with no test and no evidence.`
    : stopped
    ? `The fix loop on ${branch} stopped in round ${rounds}: ${stopped}. ${open.length} finding(s) were open before it.`
    : `The fix loop on ${branch} stopped at its limit of ${limits.rounds} round(s) with ${open.length} finding(s) open. ${again.length} of them came back after a repair.`, 1200),
  openQuestions: [
    ...unexplained.map((f) => cut(`${f.id} [${f.severity}] ${f.where}: ${f.what} The last review no longer has it, and there is no test and no evidence that says why.`, 400)),
    ...open.map((f) => cut(`${f.id} [${f.severity}] ${f.where}: ${f.what}`, 400)),
    ...disputes.map((d) => cut(`${d.id} is disputed by the agent that repairs: ${d.evidence}`, 400)),
  ],
}
const written = await agent(
  `Write this artifact with blackboard_write (mcp__plugin_emberdoor-core_emberdoor__blackboard_write), wave "${wave}", agent "adjudication", schema "handoff.v2", exactly as it is, and return the path it prints. Decide nothing yourself.\n\n${JSON.stringify(record, null, 2)}`,
  { label: 'adjudication', phase: 'Adjudication', model: 'haiku', effort: 'low', schema: { type: 'object', required: ['path'], properties: { path: { type: 'string' } } } },
)
if (!written?.path) log('The adjudication record was not written: it is in this result under `record`.')

return { status: stopped ? 'not reviewed' : 'needs a person', rounds, limits, source, open, unexplained, dispositions, recorded, history, adjudication: written?.path ?? null, record }
