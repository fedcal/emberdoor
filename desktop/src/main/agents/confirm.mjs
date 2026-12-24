/** The two questions about agents, in dialogs drawn by the system, where the safe answer is the default one. */
import { visible } from '../../core/agents/request-text.mjs';

const [LATER, DENY, ALLOW] = [0, 1, 2];

/** `translate()` gives `t(key, values)` for the words of src/locales/agents.mjs. */
export function createAgentDialogs({ dialog, window, translate }) {
  /** `allow`, `deny`, or `later` when the dialog is closed: then the call goes on waiting. */
  async function askPermission({ described, project, agent, signal }) {
    const t = translate();
    const lines = [
      agent === null ? t('agents.ask.main') : t('agents.ask.agent', { agent: visible(agent) }),
      t('agents.ask.project', { project: visible(project) }),
      ...described.fields.map(({ name, text }) => `${name}: ${text}`),
      ...described.counted.map(({ name, length }) => t('agents.ask.counted', { name, length })),
      ...(described.path === null ? [] : [t('agents.ask.path', { path: described.path })]),
      ...(described.reason === null ? [] : [t('agents.ask.reason', { reason: described.reason })]),
      ...(described.hidden ? [t('agents.ask.hidden')] : []),
      t(described.whole ? 'agents.ask.once' : 'agents.ask.too-long'),
    ];
    const buttons = [t('agents.ask.later'), t('agents.ask.deny'), ...(described.whole ? [t('agents.ask.allow')] : [])];
    const title = t('agents.ask.title', { tool: described.tool });
    const { response } = await dialog.showMessageBox(window(), { type: 'warning', title, message: title, detail: lines.join('\n'), buttons, defaultId: LATER, cancelId: LATER, noLink: true, signal });
    if (response === DENY) return 'deny';
    return described.whole && response === ALLOW ? 'allow' : 'later';
  }

  /** Asked at each start: a project can run programs of its own as soon as a session begins. */
  async function askStart({ project, limitUsd }) {
    const t = translate();
    const title = t('agents.start.title');
    const detail = [
      t('agents.ask.project', { project: visible(project) }), t('agents.start.runs'), t('agents.start.rules'), t('agents.start.uses'),
      limitUsd === null ? t('agents.start.no-limit') : t('agents.start.limit', { limit: limitUsd }),
    ].join('\n\n');
    const { response } = await dialog.showMessageBox(window(), { type: 'question', title, message: title, detail, buttons: [t('agents.start.no'), t('agents.start.yes')], defaultId: 0, cancelId: 0, noLink: true });
    return response === 1;
  }
  return Object.freeze({ askPermission, askStart });
}
