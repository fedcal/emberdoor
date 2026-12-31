/**
 * The pane, in the test kit of Claude Code: `claude plugin test plugins/emberdoor-office`. test/pane-calls.test.mjs
 * starts it from the suite of this repository and says "not measured" where there is no `claude`.
 */
import { expect, mock, test } from 'claude-code/testing'
import { floorOf, saidOf } from '../lib/floor.mjs'
import { feed, emptyTimeline } from '../lib/timeline.mjs'
import { view } from '../lib/office.mjs'
import { panelsFor } from '../lib/panels.mjs'
import { readProject } from '../lib/project.mjs'
import { EVENTS, NOW, RECORD, SESSION, TRUTH, memoryReader } from './told-session.mjs'

const DATA = '/data'
const PROJECT = '/project'
const PANE = {
  plugin: 'emberdoor-office', component: 'Pane', requestId: 'office',
  props: { title: 'Agent office', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

/** A refusal that ends as the engine's own error for a missing path does. A hook that throws would only be skipped. */
const missing = (path: string) => ({ deny: `fs.read ${path} failed: ENOENT` })

/** The disk beneath the pane: the record, which a test can add to, and the project's files. */
function world(on: any, record: { text: string }, removed: string[] = []) {
  const files = memoryReader(PROJECT)
  const clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'office-pane' } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('session.id', () => ({ value: SESSION }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.close', () => undefined)
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_DATA: DATA, CLAUDE_PROJECT_DIR: PROJECT } }))
  on('fs.stat', (_: any, e: any) => (e.path === `${DATA}/events.jsonl` ? { value: { kind: 'file', size: record.text.length, mtimeMs: 0, isLink: false, version: 1 } } : missing(e.path)))
  on('fs.read', async (_: any, e: any) => {
    if (e.path === `${DATA}/events.jsonl`) return { value: record.text.slice(e.offset ?? 0, (e.offset ?? 0) + (e.length ?? record.text.length)) }
    const text = await files.text(e.path)
    return text === null ? missing(e.path) : { value: text }
  })
  on('fs.list', async (_: any, e: any) => {
    const found = await files.list(e.path)
    return found === null ? missing(e.path) : { value: found.map((f: any) => ({ name: f.name, kind: f.folder ? 'dir' : 'file', size: 1, mtimeMs: f.at, isLink: false })) }
  })
  on('fs.remove', (_: any, e: any) => { removed.push(e.path); return { value: undefined } })
  return clock
}

const rowsOf = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((t: any) => t.text as string)

test('the pane shows the same desks as the reducer, on every surface, and no private text', async ($, on) => {
  world(on, { text: RECORD })
  const session = view(feed(emptyTimeline(), EVENTS).office, NOW).sessions[0]
  const desks = floorOf(session, NOW, panelsFor(session, EVENTS, await readProject(memoryReader(PROJECT), PROJECT))).flatMap((r: any) => r.desks)
  expect(desks.map((d: any) => [d.name, d.pose, d.gate, d.handoff?.status ?? null])).toEqual(TRUTH)
  await $.session.start({ cwd: PROJECT, surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const rows = await rowsOf(ui)
    for (const desk of desks) expect(rows.some((r: string) => r.includes(`${desk.name} (${desk.room}) `) && r.includes(saidOf(desk, desk.pose)))).toBe(true)
    expect(rows.some((r: string) => r.startsWith('No event says that you answered.'))).toBe(true)
    expect(rows.some((r: string) => r.includes('rm-recursive-force stopped spring-engineer'))).toBe(true)
    expect(rows.some((r: string) => r.includes('1,000 in, 300 out'))).toBe(true)
    expect(rows.some((r: string) => r === 'Lessons to look at: 4')).toBe(true)
    expect([surface, JSON.stringify(await ui.drawn()).includes(surface === 'terminal' ? '"Raster"' : '"Svg"')]).toEqual([surface, true])
    expect(JSON.stringify(rows)).not.toContain('MARKER')
    await ui.unmount()
  }
})

test('an event added to the record is on the pane after one look', async ($, on) => {
  const record = { text: RECORD }
  const clock = world(on, record)
  await $.session.start({ cwd: PROJECT, surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await rowsOf(ui)).some((r: string) => r.includes('Plan (lobby)'))).toBe(false)
  record.text += `${JSON.stringify({ v: 1, ts: new Date(NOW).toISOString(), event: 'SubagentStart', session_id: SESSION, agent_id: 'a-9', agent_type: 'Plan' })}\n`
  await clock.advance(1000)
  expect((await rowsOf(ui)).some((r: string) => r.includes('Plan (lobby) working'))).toBe(true)
  await ui.unmount()
})

test('with no record for this session it says so, and draws nobody', async ($, on) => {
  world(on, { text: '' })
  await $.session.start({ cwd: PROJECT, surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await rowsOf(ui)).toEqual(['Nothing is recorded for this session yet.', 'This shows what was reported. It proves nothing about the work.'])
  await ui.unmount()
})

test('the record is deleted when the plugin is switched off, and not when a session ends', async ($, on) => {
  const removed: string[] = []
  world(on, { text: RECORD }, removed)
  await $.session.start({ cwd: PROJECT, surface: 'terminal', isInteractive: true })
  await $.session.end({ reason: 'other', sessionId: SESSION } as any)
  expect(removed).toEqual([])
  await $.session.end({ reason: 'unload', sessionId: SESSION } as any)
  expect(removed).toEqual([`${DATA}/events.1.jsonl`, `${DATA}/events.jsonl`])
})
