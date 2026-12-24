/**
 * The person's own Claude Code, started by its full path, unmodified, and spoken to in JSON lines
 * (https://code.claude.com/docs/en/headless, read 2026-12-24). The person signs in to it by themselves: this
 * file has no sign-in, reads no credential, and passes on neither the address nor the organisation it is told.
 *
 * `--permission-prompt-tool stdio` is what makes it ask the app instead of refusing. The two libraries of
 * Anthropic use it; the reference of the command line names only the tool of an MCP server. With
 * `asksHere: false` nothing is asked and what would be asked is refused, which is documented in full.
 */
import { createLines } from './lines.mjs';
import { nothingKnown, read } from '../../core/agents/stream.mjs';

/** The first with the fields and flags used here: `run_id` and `parent_task_id` are of 2.1.292, asking before each call by default of 2.1.302. */
export const OLDEST_CLAUDE = '2.1.302';
const ANSWER_WITHIN_MS = 30_000;
const LEAVE_WITHIN_MS = 5_000;
/** If the app disappears, what the session left in the background is stopped after this, not after ten minutes. */
const BACKGROUND_AFTER_CLOSE_MS = '5000';
const ASKING_MODES = ['default', 'plan'];
const GATES = 'foundry-core';
/** What the office is told of the end; a trouble that is not here has failed. */
const OUTCOME = { ended: 'stopped', finished: 'completed', limit: 'budget', crashed: 'crashed', 'no-gates': 'refused', mode: 'refused' };
const whose = ({ agent, tool, call }) => ({ agent_id: agent === 'main' ? undefined : agent, tool_name: tool, tool_use_id: call });
const isGates = (name) => typeof name === 'string' && (name === GATES || name.startsWith(`${GATES}@`));

/** Every start is this list. The mode is written out, so a setting that asks less does not count here. */
export function argumentsFor({ id, resume = false, limitUsd = null, asksHere }) {
  return [
    '--print', '--input-format=stream-json', '--output-format=stream-json', '--verbose', '--include-partial-messages', '--forward-subagent-text',
    '--permission-mode=default', '--disallowedTools=AskUserQuestion',
    asksHere ? '--permission-prompt-tool=stdio' : '--permission-prompts=none',
    ...(limitUsd === null ? [] : [`--max-budget-usd=${limitUsd}`]),
    `${resume ? '--resume' : '--session-id'}=${id}`,
  ];
}

/** Who pays, from what the program says of the account. The rest of the account is not kept. */
export function signInOf({ apiProvider, subscriptionType, apiKeySource } = {}) {
  if (apiProvider && apiProvider !== 'firstParty') return 'cloud';
  if (apiKeySource && apiKeySource !== 'none') return 'key';
  return subscriptionType ? 'subscription' : 'unknown';
}

export function startClaudeSession({ program, cwd, env, spawn, after, newId, onNews, id, resume, limitUsd, asksHere = true }) {
  let known = nothingKnown();
  let phase = 'starting';
  let reason = null;
  let unread = 0;
  let cancelTimer = () => {};
  const asked = new Map();
  const waiting = new Map();
  let gone;
  const over = new Promise((resolve) => { gone = resolve; });

  const child = spawn(program, argumentsFor({ id, resume, limitUsd, asksHere }), { cwd, env: { ...env, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: BACKGROUND_AFTER_CLOSE_MS }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const alive = () => phase !== 'over' && phase !== 'leaving';
  const write = (message) => { if (child.stdin.writable) child.stdin.write(`${JSON.stringify(message)}\n`); };
  const wait = (ms, action) => { cancelTimer(); cancelTimer = after(ms, action); };

  function request(subtype, fields = {}) {
    const requestId = newId();
    asked.set(requestId, subtype);
    write({ type: 'control_request', request_id: requestId, request: { subtype, ...fields } });
  }
  function finish(why) {
    if (phase === 'over') return;
    phase = 'over';
    cancelTimer();
    waiting.clear();
    if (lines.end()) unread += 1;
    onNews({ say: 'event', event: { event: 'SessionEnd', outcome: OUTCOME[reason ?? why] ?? 'failed' } });
    onNews({ say: 'over', reason: reason ?? why, unread });
    gone();
  }
  /** Asks the program to go, and makes it go when it does not. Only the process started here is ever signalled. */
  function leave(why) {
    if (!alive()) return over;
    const answered = phase !== 'starting';
    reason = why;
    phase = 'leaving';
    if (answered) request('interrupt', { cancel_queued: true });
    child.stdin.end();
    wait(LEAVE_WITHIN_MS, () => { child.kill('SIGTERM'); wait(LEAVE_WITHIN_MS, () => child.kill('SIGKILL')); });
    return over;
  }
  /** For a session that must not go on: asked to stop at once, it starts no other call and sends no other request. */
  function refuse(why) {
    if (!alive()) return;
    reason = why;
    phase = 'leaving';
    child.kill('SIGTERM');
    wait(LEAVE_WITHIN_MS, () => child.kill('SIGKILL'));
  }

  const HANDLED = {
    reply({ id: requestId, ok, body }) {
      const what = asked.get(requestId);
      asked.delete(requestId);
      if (what !== 'initialize' || phase !== 'starting') return;
      if (!ok) { refuse('no-answer'); return; }
      const agents = (Array.isArray(body.agents) ? body.agents : []).map((a) => a?.name).filter((name) => typeof name === 'string');
      if (!agents.some((name) => name.startsWith(`${GATES}:`))) { refuse('no-gates'); return; }
      cancelTimer();
      phase = 'ready';
      onNews({ say: 'ready', signIn: signInOf(body.account), agents });
    },
    started({ mode, plugins, broken }) {
      if (!ASKING_MODES.includes(mode)) refuse('mode');
      else if (!plugins.some(isGates) || broken.some(isGates)) refuse('no-gates');
    },
    mode({ mode }) { if (!ASKING_MODES.includes(mode)) refuse('mode'); },
    unsupported({ id: requestId }) {
      write({ type: 'control_response', response: { subtype: 'error', request_id: requestId, error: 'This program does not support that request.' } });
    },
    ask(news) { waiting.set(news.request.id, news.request); onNews(news); },
    withdrawn(news) {
      const call = waiting.get(news.id);
      if (!call) return;
      waiting.delete(news.id);
      onNews(news);
      onNews({ say: 'event', event: { event: 'PermissionWithdrawn', ...whose(call) } });
    },
    turn(news) {
      if (phase === 'working') phase = 'ready';
      onNews(news);
      if (news.outcome === 'budget') leave('limit');
    },
  };
  function hear(message) {
    const [next, news] = read(known, message);
    known = next;
    for (const one of news) if (phase !== 'over') (HANDLED[one.say] ?? onNews)(one);
  }
  const lines = createLines({
    onLine(line) { let message; try { message = JSON.parse(line); } catch { unread += 1; return; } hear(message); },
    onSkipped() { unread += 1; },
  });

  child.stdout.on('data', (piece) => lines.write(piece));
  // Read so that the program is never held up, and not kept: it can quote the conversation.
  child.stderr.resume();
  // A program that is gone cannot be written to; `close` says so.
  child.stdin.on('error', () => {});
  child.on('error', () => finish('not-started'));
  child.on('close', (code) => finish(code === 0 ? 'finished' : 'crashed'));
  request('initialize');
  wait(ANSWER_WITHIN_MS, () => refuse('no-answer'));
  onNews({ say: 'event', event: { event: 'SessionStart' } });

  return Object.freeze({
    send(text) {
      if (phase !== 'ready' && phase !== 'working') return false;
      phase = 'working';
      write({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null, uuid: newId() });
      onNews({ say: 'event', event: { event: 'UserPromptSubmit' } });
      return true;
    },
    /** The call goes ahead exactly as it was shown, this once: no rule is saved and nothing in it is changed. */
    answer(requestId, yes) {
      const call = waiting.get(requestId);
      if (!call || !alive()) return false;
      waiting.delete(requestId);
      const response = yes === true
        ? { behavior: 'allow', updatedInput: call.input, decisionClassification: 'user_temporary' }
        : { behavior: 'deny', message: 'The person refused this call.', decisionClassification: 'user_reject' };
      write({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } });
      onNews({ say: 'event', event: { event: yes === true ? 'PreToolUse' : 'PermissionDenied', ...whose(call) } });
      return true;
    },
    /** Also between two messages: what ends in the background can start a turn of its own. */
    interrupt() { if (phase !== 'ready' && phase !== 'working') return false; request('interrupt', { cancel_queued: true }); return true; },
    stopAgent(agent) { if (!alive() || !Object.hasOwn(known.agents, agent)) return false; request('stop_task', { task_id: agent }); return true; },
    end: () => leave('ended'),
  });
}
