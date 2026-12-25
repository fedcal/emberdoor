/** One document that was handed over, open, and what is known of its passage. All of it is text: no link in it is one here. */
import { nameOf } from '../../core/engine/places.mjs';
import { InTurns } from '../../ui/document.jsx';
import { Button, Code, Disclosure, Facts, Frame, Heading, Link, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { LongText, PageState, Sign } from '../../ui/task-pieces.jsx';
import { TOP } from './part.mjs';

export function useTitle() {
  const { t } = useInterface();
  return ({ title, more }) => (title === '' ? t('handoffs.untitled') : more > 0 ? t('handoffs.title-more', { title, count: more }) : title);
}
export const namesOf = (agents, t) => (agents.length > 0 ? agents.map(nameOf).join(', ') : t('handoffs.not-known'));

const codes = (all) => all.map((one, i) => ({ key: i, content: <Code>{one}</Code> }));
const lines = (all, id) => all.map((text, i) => ({ key: i, content: <Text id={`${id}-${i}`} text={text} /> }));

function Text({ id, text }) {
  const { t } = useInterface();
  return <LongText id={id} text={text} more={t('handoffs.more')} less={t('handoffs.less')} unknown={t('handoffs.unsaid')} />;
}

/** What is not written in the document is said, and never left out: an empty list says something else than none. */
function Texts({ name, all, none }) {
  const { t } = useInterface();
  if (all === null) return <Sign sign="not-known">{t('handoffs.unsaid')}</Sign>;
  return all.length > 0 ? <InTurns kind="bullets" items={lines(all, `paper-${name}`)} /> : <Words quiet>{none}</Words>;
}

/** Another time of the same work: the later one counts, and says so before the text. */
function Newer({ paper: { round, newer } }) {
  const { t, session } = useInterface();
  if (!newer) return null;
  return <Message id="handoff-old" tone="warning" body={<><Words>{t('handoffs.newer', { round, newer: newer.round })}</Words><Row><Button id="handoff-newer" onPress={() => session.openHandoff(newer.file)}>{t('handoffs.newer.open', { round: newer.round })}</Button></Row></>} />;
}

/** Why the program does not take a file, in its own words. */
export function Reasons({ id, why }) {
  const { t } = useInterface();
  return why.length > 0 && <Disclosure id={id} title={t('handoffs.reasons')}><List kind="bullets" items={codes(why)} /></Disclosure>;
}

function Refused({ paper: { file, reason, why } }) {
  const { t } = useInterface();
  return (
    <Frame>
      <Heading level={2} id={TOP} focusable>{t(`handoffs.refused.${reason}`)}</Heading>
      <Code>{file}</Code>
      <PageState id="handoff-refused" kind="error" title={t('handoffs.refused.explain')}><Reasons id="handoff-why" why={why} /></PageState>
    </Frame>
  );
}

export function Paper({ paper }) {
  const { t, session } = useInterface();
  const titleOf = useTitle();
  if (paper.state === 'refused') return <Refused paper={paper} />;
  const part = (name, content) => <><Heading level={3} id={`paper-${name}-title`}>{t(`handoffs.${name}`)}</Heading>{content}</>;
  const { file, older, before, gives, artifacts, asks, wants, assumed, questions, blockedBy } = paper;
  return (
    <>
      <Newer paper={paper} />
      <Frame>
        <Heading level={2} id={TOP} focusable>{titleOf(paper)}</Heading>
        <Code>{file}</Code>
        {before && <Words quiet>{t('handoffs.before')}</Words>}
        {part('gives', <><Text id="paper-gives" text={gives} /><InTurns kind="bullets" items={codes(artifacts)} /></>)}
        {part('asks', <Text id="paper-asks" text={asks} />)}
        {wants && part('wants', <Text id="paper-wants" text={wants} />)}
        {part('assumed', <Texts name="assumed" all={assumed} none={t('handoffs.assumed.nothing')} />)}
        {questions.length > 0 && part('questions', <Texts name="questions" all={questions} />)}
        {blockedBy.length > 0 && part('blockedBy', <Texts name="blockedBy" all={blockedBy} />)}
        <Words quiet small>{t('handoffs.as-text')}</Words>
        {older && <Row><Link id="handoff-older" role="button" onPress={() => session.openHandoff(older.file)}>{t('handoffs.older.open', { round: older.round })}</Link></Row>}
      </Frame>
    </>
  );
}

const STATUSES = ['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress'];
/** Who gave it to whom, and what of it is known. */
export function Passage({ paper }) {
  const { t } = useInterface();
  if (paper.state === 'refused') return null;
  const { from, to, cc, status, wave, round, run, before, number } = paper;
  const unknown = <Sign sign="not-known">{t('handoffs.not-known')}</Sign>;
  const english = (text) => <Words meaning={{ language: 'en' }}>{text}</Words>;
  const pairs = [
    ['from', english(nameOf(from))], ['to', to.length > 0 ? english(namesOf(to, t)) : unknown], ...(cc.length > 0 ? [['cc', english(namesOf(cc, t))]] : []),
    ['form', t('handoffs.fact.form.valid')], ['status', STATUSES.includes(status) ? t(`handoffs.status.${status}`) : unknown], ['wave', <Code key="wave">{wave}</Code>],
    ['round', round ? String(round) : unknown], ['run', run ? <Code key="run">{run}</Code> : before ? unknown : t('handoffs.fact.run.none')], ['time', t('handoffs.fact.time.unknown')],
  ];
  return (
    <Section id="this-passage" title={t('handoffs.this')}>
      <Words quiet>{t('handoffs.number', { number })}</Words>
      <Facts pairs={pairs.map(([name, content]) => [t(`handoffs.fact.${name}`), content])} />
    </Section>
  );
}
