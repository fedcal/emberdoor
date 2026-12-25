import { definePart } from '../../core/part.mjs';
import { readinessOf } from '../../core/engine/readiness.mjs';
import words from './words.mjs';

/** What is found takes the place of the check before, and that one leaves its time when this one gave no answer. */
function found(kit, facts) {
  const last = kit.get().engineCheck;
  const { kind, todo } = readinessOf(facts);
  const before = kind === 'checked' ? null : last && readinessOf(last.facts).kind === 'checked' ? last.facts.at : last?.before ?? null;
  kit.change({ engineCheck: { facts, before } });
  return kind === 'checked' ? todo : kind;
}

const look = (kit, use = () => {}) => kit.act('engineCheck.look', { project: kit.get().project?.path ?? null }, (facts) => use(found(kit, facts)), 'engineCheck.looking');

/** The first sentence of the page. It never says that everything is good while something is not known. */
function leadOf({ engineCheck }) {
  if (!engineCheck) return ['engineCheck.lead'];
  const { kind, todo, proven, rows } = readinessOf(engineCheck.facts);
  if (kind !== 'checked') return ['engineCheck.lead.no-answer'];
  if (todo === 'update' && rows.some(({ id, state }) => id === 'version' && state === 'too-old')) return ['engineCheck.lead.too-old'];
  return [todo === 'go-on' && !proven ? 'engineCheck.lead.unproven' : `engineCheck.lead.${todo}`];
}

/**
 * Whether the engine is ready: six checks, the one thing to do, and what works without it (REQ-DESK-267 and 268). It is
 * asked when the page is first shown and when the person asks, never when the app starts, and it starts no model.
 */
export default definePart({
  // Until slice F6 is joined, no other place is known. Then it is `place: 'page', from: 'workspace'`, without `icon` (docs/tasks/c0.md).
  id: 'engineCheck', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M10 3h4v4M10 3v4M5 7h14v11H5zM8 18v3M16 18v3M9 11h6v4H9z',
  heading: (state) => ({ title: ['engineCheck.title'], lead: leadOf(state) }),
  commands: ['engineCheck.look', 'engineCheck.guide', 'engineCheck.signIn'],
  /** Which plugins are on depends on the folder, so another project is another check. */
  perProject: { engineCheck: null },
  async onShow(kit) {
    // The project before this one may still be asked about: its answer is dropped, and this one is asked after it.
    await kit.settled('engineCheck.look');
    if (!kit.get().engineCheck) await look(kit);
  },
  actions: (kit) => ({
    checkEngine: () => look(kit, (what) => kit.say(what === 'go-on' ? 'engineCheck.looked.nothing' : 'engineCheck.looked')),
    openEngineGuide: () => kit.act('engineCheck.guide', undefined, () => kit.say('engineCheck.guide.opened')),
    signInToEngine: () => kit.act('engineCheck.signIn', undefined, ({ outcome }) => kit.say(`engineCheck.sign-in.${outcome}`)),
  }),
});
