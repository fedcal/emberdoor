import { definePart } from '../../core/part.mjs';
import { formFor, isLinked, signInOf, typedInto } from '../../core/tasks/jira-link.mjs';
import { aboutOf, headingOf, shownOf, viewOf } from './page.mjs';
import othersWords from './others-words.mjs';
import ownWords from './words.mjs';

const words = { en: { ...ownWords.en, ...othersWords.en }, it: { ...ownWords.it, ...othersWords.it } };

const FRESH = Object.freeze({ checking: false, fresh: false, copied: false, shown: null, gone: null, otherGone: null });
const merged = (kit, next) => kit.change({ jiraLink: { ...kit.get().jiraLink, ...next } });

/** Reads what is known here. Jira is not asked. What was typed stays while it is about the same site. */
async function load(kit) {
  const { project } = kit.get();
  if (!project) return;
  const reply = await kit.request('jira.read', { project: project.path });
  if (kit.get().project !== project) return;
  const said = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  const before = kit.get().jiraLink;
  const isSame = Boolean(before?.form) && before.said.site === said.site;
  // Both are about an answer of Jira, which may be gone by now: a page about nothing cannot be drawn.
  const view = before && before.view !== 'linked' ? before.view : viewOf(said);
  const shown = before?.shown && before.shown !== 'pasted' ? shownOf(said) : before?.shown ?? null;
  kit.change({ jiraLink: { ...FRESH, ...before, ...aboutOf(said), view, shown, form: said.state === 'found' ? (isSame ? before.form : formFor(said)) : null } });
}

/** The page as it opens: what the last check came to decides which of the two it is. */
async function open(kit) {
  await load(kit);
  const link = kit.get().jiraLink;
  if (link && !link.checking) merged(kit, { ...FRESH, view: viewOf(link.said), shown: shownOf(link.said) });
}

/** The words at the top change with the view, so the reader begins there again; not when another page is shown by now. */
function turned(kit, next) {
  merged(kit, next);
  if (kit.get().view === 'jira') kit.moveTo('title');
}

/** Only after a press. */
async function check(kit) {
  const { project, jiraLink } = kit.get();
  if (jiraLink.view === 'connect') turned(kit, { checking: true, shown: null });
  let answer = null;
  await kit.act('jira.check', { project: project.path }, (data) => { answer = data; }, 'jira.status.checking');
  if (kit.get().project !== project) return;
  if (!answer) { merged(kit, { checking: false }); return; }
  // To disconnect stops the check, and the page says that already.
  if (kit.get().jiraLink.view === 'gone') { merged(kit, { checking: false }); return; }
  const { said, isStopped } = answer;
  const shown = shownOf(said);
  turned(kit, { ...aboutOf(said), checking: false, view: isStopped ? 'connect' : viewOf(said), fresh: isLinked(said) && !isStopped, shown });
  kit.say(isStopped ? 'jira.status.stopped' : shown ? `jira.${shown}.title` : 'jira.status.linked');
}

/** The email and the name go to the computer's side, which asks the person; the check follows a yes. */
async function connect(kit) {
  const { project, jiraLink: { said: { site }, form } } = kit.get();
  let outcome = null;
  await kit.act('jira.save', { project: project.path, site, ...signInOf(form) }, (answer) => { ({ outcome } = answer); });
  if (!outcome || kit.get().project !== project) return;
  if (outcome === 'written') { await load(kit); await check(kit); return; }
  if (outcome === 'other-site') await open(kit);
  kit.say(`jira.status.${['cancelled', 'other-site'].includes(outcome) ? outcome : 'refused'}`);
}

/** `other` is a site that the project does not name, from `said.others`; without it, the site of this page. */
async function forget(kit, other = null) {
  const { project, jiraLink: { said: { platform, ...own } } } = kit.get();
  const { site, email, key } = other ?? own;
  let outcome = null;
  await kit.act('jira.forget', { project: project.path, site }, (answer) => { ({ outcome } = answer); });
  if (!outcome || kit.get().project !== project) return;
  if (outcome === 'cancelled') { kit.say('jira.status.cancelled'); return; }
  // Beside a site that is only listed the form may be half filled in, so the page is read again and not opened again.
  await (other ? load : open)(kit);
  if (kit.get().project !== project) return;
  if (outcome !== 'forgotten') { kit.say(other ? 'jira.status.cancelled' : 'jira.status.other-site'); return; }
  // The file may name another site by now: then the page is about that one, and this one is said among the others.
  if (kit.get().jiraLink.said.site === site) { turned(kit, { view: 'gone', gone: { email, key, platform }, form: formFor({ site }) }); kit.say('jira.gone.lead'); return; }
  turned(kit, { otherGone: { site, email, key, platform } });
  kit.say('jira.others.gone', { site });
}

/**
 * Connecting Jira (E-48), the connected account (E-49), and what the card of the connections (B-01) says of it. `jiraLink` is null until
 * it was read, else `{ said, card, view: 'connect' | 'linked' | 'gone', form, shown, checking, fresh, copied, gone, otherGone }`: `said` is what
 * `jira.read` answered, `card` how the card looks, `shown` why the last check failed. A key that is pasted by mistake never gets into it.
 */
export default definePart({
  id: 'jira', place: 'page', from: 'connect', words, screen: () => import('./screen.jsx'),
  heading: headingOf,
  commands: ['jira.read', 'jira.save', 'jira.check', 'jira.stop', 'jira.forget', 'jira.copy', 'jira.keys'],
  perProject: { jiraLink: null },
  onProject: (kit) => load(kit),
  onShow: (kit) => open(kit),
  actions: (kit) => ({
    /** For the card: only what is known here. */
    readJira: () => load(kit),
    typeSignIn(field, value) {
      const { form: before, shown } = kit.get().jiraLink;
      const { form, isKey } = typedInto(before, field, value);
      merged(kit, { form, copied: false, shown: isKey ? 'pasted' : shown === 'pasted' ? null : shown });
    },
    connectJira: () => connect(kit),
    checkJira: () => check(kit),
    stopJira: () => kit.request('jira.stop', { project: kit.get().project?.path }),
    forgetJira: () => forget(kit),
    forgetOtherJira: (other) => forget(kit, other),
    useAnotherKey: () => turned(kit, { ...FRESH, view: 'connect', form: formFor(kit.get().jiraLink.said) }),
    copyKeyCommand: () => kit.act('jira.copy', { project: kit.get().project.path, ...signInOf(kit.get().jiraLink.form) }, () => { merged(kit, { copied: true }); kit.say('jira.put.copied'); }),
    openAtlassian: () => kit.act('jira.keys', {}),
  }),
});
