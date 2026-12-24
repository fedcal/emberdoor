/**
 * What a platform answered about the project: asked only from the button, always with the time it was read. The rules of
 * what may be said are in core/remote-view.mjs. Without the part `remote` nothing of this is drawn.
 */
import { canBeAsked, countsOf, decisionsIn, environmentIn, heldIn, isOutdated, LATER_WORDS, readingOf, stepOf, turnOf, whatOf } from '../core/remote-view.mjs';
import { visible } from '../core/plain.mjs';
import { isWorking } from '../core/session.mjs';
import { when } from '../core/when.mjs';
import { Button } from './controls.jsx';
import { useInterface } from './platform.mjs';
import { Badge, Facts, Frame, List, Message, Row, Section, Stack } from './surfaces.jsx';
import { Heading, Words } from './text.jsx';

/** Where the person puts right what kept the app from reading. For the others the way is to read again, and without a file the page itself says it. */
const FIX = { 'no-repository': ['config', 'group-forge', 'repository'], 'no-program': ['connect', null, 'connect'], 'signed-out': ['connect', null, 'connect'] };

/** The answer, and the words that need the platform, the language and the clock of the person. */
export function useRemote() {
  const { t, session, state } = useInterface();
  const { delivery, settings: { language } } = state;
  const remote = readingOf(state);
  const platform = remote?.platform ?? delivery?.platform;
  const time = (iso, style) => when(iso, language, style);
  const what = (one) => { const named = whatOf(one); return named.version ? visible(named.version) : t('remote.what.commit', named); };
  return {
    remote, changed: isOutdated(state), platform, time, what,
    offered: Boolean(session.askRemote) && canBeAsked(delivery),
    say: (key, values) => t(`remote.${key}`, { platform, ...values }),
    dated: (one) => t('remote.what.time', { what: what(one), time: time(one.at) }),
  };
}

/** The button that reads, what it does, and while it reads how long that can take. When an older reading is of another file, why it is gone. */
export function AskRemote({ primary }) {
  const { session, state } = useInterface();
  const { remote, changed, offered, say } = useRemote();
  if (!offered) return null;
  return (
    <>
      {changed && <Message id="remote-changed" tone="warning">{say('changed')}</Message>}
      <Button id="ask-remote" primary={primary} starts="remote.ask" onPress={session.askRemote}>{say(remote ? 'ask.again' : 'ask')}</Button>
      {isWorking(state, 'remote.ask') ? <Words quiet small>{say('asking')}</Words> : !remote && <Words quiet small>{say('explain')}</Words>}
    </>
  );
}

/** Where it was read and when, beside everything that comes from it. */
export function RemoteFrom() {
  const { remote, say, time } = useRemote();
  return remote?.state === 'read' ? <Words quiet small>{say('from', { repository: visible(remote.repository), time: time(remote.at) })}</Words> : null;
}

/** Before the facts of a reading: whether it broke off, and whether the project has another name there now. */
export function ReadingNotes() {
  const { remote, say, time } = useRemote();
  if (remote?.state !== 'read') return null;
  const { ended, until, asked, repository, versions } = remote;
  return (
    <>
      {ended && <Message id="read-in-part" tone="warning"><Words>{say(`ended.${ended}`)}</Words>{until && <Words>{say('until', { time: time(until, 'hour') })}</Words>}</Message>}
      {asked && <Message id="renamed" tone="warning">{say('renamed', { asked: visible(asked), repository: visible(repository) })}</Message>}
      {versions !== 'read' && <Words quiet small>{say('no-versions')}</Words>}
    </>
  );
}

/** What was read and when; or why nothing was, and what to do. */
export function RemoteAnswer() {
  const { session } = useInterface();
  const { remote, say, time } = useRemote();
  if (!remote) return null;
  const { state, repository, until } = remote;
  const later = until && <Words>{say('until', { time: time(until, 'hour') })}</Words>;
  if (state === 'read') return <><Words quiet small>{say('limits')}</Words><RemoteFrom /></>;
  const [view, place, fix] = FIX[state] ?? [];
  const go = async () => { await session.show(view); if (place) session.moveTo(place); };
  return (
    <Stack id="remote-problem" data={{ remote: state }}>
      <Message tone="warning"><Words>{say(`why.${state}`, { repository: visible(repository ?? '') })}</Words></Message>
      {later}
      {repository && <Words quiet small>{say('tried', { repository: visible(repository), time: time(remote.at) })}</Words>}
      {view && <Button id="fix-remote" onPress={go}>{say(`fix.${fix}`)}</Button>}
    </Stack>
  );
}

/** The step of an environment on the line. Without an answer it is what the page says when nothing was read. */
export function useRemoteStep() {
  const { remote, say, dated, what } = useRemote();
  return (id) => {
    if (remote?.state !== 'read') return null;
    const { state, say: words, of } = stepOf(remote, id);
    return { state, say: say(`step.${words}`, of ? { what: ['yours', 'held'].includes(words) ? what(of) : dated(of) } : {}) };
  };
}

const unread = (state) => ['no-access', 'unreadable', 'unfinished'].includes(state);

export function LatestRelease() {
  const { session } = useInterface();
  const { remote, say, dated } = useRemote();
  if (remote?.state !== 'read') return null;
  const { release } = remote;
  const words = release.state === 'read' ? dated(release) : say(unread(release.state) ? `part.${release.state}` : 'release.none');
  return (
    <>
      <Facts pairs={[[say('release'), words]]} />
      {release.state === 'read' && <Row><Button id="open-release" onPress={() => session.openRemote('release')}>{say('release.open')}</Button></Row>}
    </>
  );
}

function Last({ environment: { state, last, more, name } }) {
  const { say, dated } = useRemote();
  if (name === null) return <Words>{say('last.no-name')}</Words>;
  if (unread(state)) return <Words>{say(`part.${state}`)}</Words>;
  if (!last) return <Words>{say(`last.${more ? 'unknown' : state === 'none' ? 'none' : 'failed'}`, { name: visible(name) })}</Words>;
  return <><Words>{dated(last)}</Words>{last.inactive && <Words quiet small>{say('last.replaced')}</Words>}</>;
}

/** What the platform calls a state that the app has no word for is shown as it is. */
function Later({ later }) {
  const { say, dated } = useRemote();
  return <Words>{`${dated(later)}: ${LATER_WORDS.includes(later.state) ? say(`later.${later.state}`) : visible(later.state)}`}</Words>;
}

function Checks({ checks }) {
  const { say } = useRemote();
  if (unread(checks.state)) return <Words>{say(`part.${checks.state}`)}</Words>;
  const counts = checks.state === 'read' ? countsOf(checks) : [];
  return <Words>{counts.length > 0 ? counts.map(([result, count]) => say(`checks.${result}`, { count })).join(' · ') : say('checks.none')}</Words>;
}

/** The facts of one environment for its card, none when nothing was read. */
export function useRemoteFacts() {
  const { remote, say } = useRemote();
  return (id) => {
    const environment = environmentIn(remote, id);
    if (!environment) return [];
    const { later, checks } = environment;
    return [
      [say('last'), <Last environment={environment} />],
      ...(checks ? [[say('checks'), <Checks checks={checks} />]] : []),
      ...(later ? [[say('later'), <Later later={later} />]] : []),
    ];
  };
}

function Held({ item, primary }) {
  const { session } = useInterface();
  const { say, time, what } = useRemote();
  const { id, name, startedAt } = item;
  const turn = turnOf(item);
  const names = { what: what(item), name: visible(name) };
  const action = say(turn === 'mine' ? 'held.open' : 'held.look');
  return (
    <Frame role="article" labelledBy={`held-${id}`} calls={turn === 'mine'} data={{ held: id, turn }}>
      <Heading level={3} id={`held-${id}`}>{say('held', names)}</Heading>
      <Words>{say(`held.${turn}`)}</Words>
      {startedAt && <Words quiet small>{say('held.started', { time: time(startedAt) })}</Words>}
      <Button id={`open-held-${id}`} primary={primary} name={say('held.name', { action, ...names })} onPress={() => session.openRemote(`waiting.${id}`)}>{action}</Button>
    </Frame>
  );
}

/** Until somebody has seen one: no real release that waits was ever read. It is said also when nothing waits. */
function Untried() {
  const { say } = useRemote();
  return <Message id="untried" tone="info">{say('untried')}</Message>;
}

/** The way to what this person may decide; nothing when nothing is known to wait for them. */
export function SeeDecisions() {
  const { session } = useInterface();
  const { remote, say } = useRemote();
  return heldIn(remote).mine.length > 0 && <Row><Button id="see-decisions" primary onPress={() => session.show('approvals')}>{say('see-decisions')}</Button></Row>;
}

/** On Home, before anything else: what this person may decide. Nothing is there when nothing is known to wait for them. */
export function WaitsForYou() {
  const { remote, say, what } = useRemote();
  const { mine } = heldIn(remote);
  if (mine.length === 0) return null;
  const items = mine.map((item) => ({ key: item.id, content: <Words>{say('held', { what: what(item), name: visible(item.name) })}</Words> }));
  return <Section id="waits-for-you" lead calls title={say('decisions.yours')}><List items={items} /><Untried /><RemoteFrom /><SeeDecisions /></Section>;
}

/** The decisions of the project as the platform has them. `children` are the ways to its pages. */
export function RemoteDecisions({ children }) {
  const { t } = useInterface();
  const { remote, say } = useRemote();
  const kind = decisionsIn(remote);
  const { mine, others } = heldIn(remote);
  const { state, more } = remote.waiting;
  const [first, second] = mine.length > 0 ? [mine, others] : [others, []];
  return (
    <>
      <Section id="decisions" lead fill calls={mine.length > 0} title={kind === 'unknown' ? t('approvals.unknown') : say(`decisions.${kind}`)} badge={kind === 'unknown' && <Badge tone="unmeasured">{t('delivery.unmeasured')}</Badge>}>
        <ReadingNotes />
        {unread(state) && <Words>{say(`part.${state}`)}</Words>}
        {kind === 'nothing' && <Words>{say('decisions.nothing.explain')}</Words>}
        {first.map((item, i) => <Held key={item.id} item={item} primary={i === 0 && mine.length > 0} />)}
        {more && <Message tone="info">{say('decisions.more')}</Message>}
        {remote.state === 'read' && <Untried />}
        <RemoteAnswer />
        <AskRemote primary={mine.length === 0} />
        {children}
      </Section>
      {second.length > 0 && <Section bare id="held" title={say('decisions.others')}>{second.map((item) => <Held key={item.id} item={item} />)}</Section>}
    </>
  );
}
