import { replaceAt, valueAt } from '../../core/at.mjs';
import { emptyApprover, emptyConfig, emptyEnvironment, environmentsOf } from '../../core/config.mjs';
import { definePart, joinOnce } from '../../core/part.mjs';
import checkWords from './check-words.mjs';
import formWords from './form-words.mjs';
import { formActions, loadForm } from './form.mjs';
import ownWords from './words.mjs';

const wordsIn = (language) => joinOnce('text', [ownWords, formWords, checkWords].map((words) => words[language]));
const words = { en: wordsIn('en'), it: wordsIn('it') };

/** The lists a person makes longer and shorter, and what a new item is. */
const NEW_ITEM = Object.freeze({ approvers: emptyApprover, environments: emptyEnvironment });

/** `failed` when it could not be read at all: the page says it and offers to try again. */
async function load(kit, project = kit.get().project, here = () => kit.get().project === project) {
  const reply = await kit.request('config.load', { project: project?.path });
  if (here()) kit.change(reply.ok ? { draft: reply.data.config, saved: reply.data.state } : { draft: null, saved: 'failed' });
}

function actions(kit) {
  const { change, moveTo, say } = kit;
  const draft = () => kit.get().draft;
  const edit = (next, more) => change({ draft: next, unsaved: true, leaving: false, ...more });
  const set = (name, value) => edit(replaceAt(draft(), name, value));
  /** The errors name an item by its place, so they go when the places change. */
  const setList = (name, next, focus) => {
    edit({ ...draft(), [name]: next(draft()[name]) }, { errors: [] });
    moveTo(focus);
  };
  return {
    async loadConfig() { await load(kit); moveTo('title'); },
    setField: set,
    /** Without a place the name means nothing, and it would stay in the file unseen. */
    setStore: (name, store) => set(name, { store, name: store === '' ? '' : valueAt(draft(), `${name}.name`) }),
    addItem: (name) => setList(name, (list) => [...list, NEW_ITEM[name]()], `${name}.${draft()[name].length}.name`),
    removeItem: (name, index) => { setList(name, (list) => list.filter((_, i) => i !== index), name); say(`config.${name}.removed`); },
    moveEarlier: (name, index) => { setList(name, (list) => list.with(index - 1, list[index]).with(index, list[index - 1]), `${name}.${index - 1}.name`); say('config.moved', { number: index }); },
    /** Takes the environments from the project's own file, and keeps what was written about those with the same name. */
    useProjectEnvironments: () => { setList('environments', (list) => environmentsOf(kit.get().delivery, list), 'environments'); say('config.environments.taken'); },
    save() {
      const sent = draft();
      return kit.act('config.save', { project: kit.get().project?.path, config: { ...emptyConfig(), ...sent } },({ errors, kept }) => {
        const good = errors.length === 0;
        // What was typed while it was being saved is still to be saved.
        change({ errors, saved: good ? 'saved' : kit.get().saved, unsaved: !good || draft() !== sent });
        if (good) say(kept ? 'config.saved.kept' : 'config.saved');
        else moveTo('config-errors');
      });
    },
    openLimitPage: (id) => kit.act('limits.open', { id }),
    ...formActions(kit),
  };
}

export default definePart({
  id: 'config', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7', actions,
  commands: ['config.load', 'config.save', 'limits.read', 'limits.open', 'config.open', 'config.review', 'config.write', 'config.check'],
  quiet: ['config.open', 'config.review'],
  state: { limits: [] },
  perProject: { draft: null, saved: null, unsaved: false, errors: [], form: null },
  async onStart(kit) {
    const reply = await kit.request('limits.read');
    if (reply.ok) kit.change({ limits: reply.data });
  },
  onProject: (...given) => Promise.all([load(...given), loadForm(...given)]),
});
