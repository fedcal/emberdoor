/** What a person reads before a yes (E-16): the version, what was checked, who may answer, what follows and what is written. */
import { visible } from '../../core/plain.mjs';
import { hasPage } from '../../core/tasks/page.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Facts, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, LongText } from '../../ui/task-pieces.jsx';
import { useNames, Withdrawing } from './given.jsx';

function Version({ data }) {
  const { version, brief, path } = data;
  const { t, session } = useInterface();
  const words = (id) => <LongText id={`approval-brief-${id}`} text={brief[id] === null ? null : visible(brief[id])} more={t('analysisApproval.more')} less={t('analysisApproval.less')} unknown={t('analysisApproval.not-said')} />;
  return (
    <Section bare level={3} id="approval-version" title={t('analysisApproval.version', { version })}>
      <Facts pairs={[...['outcome', 'estimate', 'outside'].map((id) => [t(`analysisApproval.brief.${id}`), words(id)]), [t('analysisApproval.file'), <Code key="file">{path}</Code>], [t('analysisApproval.digest'), <Code key="digest">{data.document}</Code>]]} />
      <Row><Button id="read-to-approve" onPress={session.readBeforeApproval}>{t('analysisApproval.read-again')}</Button></Row>
    </Section>
  );
}

const ok = (is) => (is ? ['success', 'fine'] : ['danger', 'missing']);

/** Each thing that was looked at. The text of the task is read again only at the press, and the page says what of it has no words. */
function Checks({ data: { gaps, stop, hasUnseen, readAt, isLocal } }) {
  const { t, state: { settings: { language } } } = useInterface();
  const unread = ['unmeasured', 'not-known'];
  const rows = [
    ['parts', gaps ? ok(gaps.missing.length === 0) : unread, gaps && t(gaps.missing.length === 0 ? 'analysisApproval.check.parts.all' : 'analysisApproval.check.parts.missing', { count: gaps.missing.length })],
    ['questions', gaps ? ok(gaps.open === 0) : unread, gaps && t(gaps.open === 0 ? 'analysisApproval.check.questions.none' : 'analysisApproval.check.questions.open', { count: gaps.open })],
    ...(isLocal ? [] : [
      ['sent', stop === 'apart' || stop === 'not-sent' ? ok(false) : ['success', 'fine'], t(stop === 'apart' || stop === 'not-sent' ? `analysisApproval.stop.${stop}` : 'analysisApproval.check.sent.yes')],
      ['text', ['neutral', 'at-the-press'], t(hasUnseen ? 'analysisApproval.check.text.parts' : 'analysisApproval.check.text.press', { at: when(readAt, language) })],
    ]),
  ];
  return (
    <Section bare level={3} id="approval-checks" title={t('analysisApproval.checks')}>
      <List kind="lines" items={rows.map(([id, [tone, word], say]) => ({ key: id, content: <Line title={t(`analysisApproval.check.${id}`)} under={say || t('analysisApproval.stop.analysis-not-read')} end={[<Badge key="is" tone={tone}>{t(`analysisApproval.is.${word}`)}</Badge>]} /> }))} />
    </Section>
  );
}

/** Those on the list of the project. No agent and no rule ever is: only a dialog of the system gives a yes. */
function People({ data: { approvers, me, right } }) {
  const { t } = useInterface();
  const names = useNames();
  const mine = right.may ? ['success', 'may'] : ['neutral', 'not-this'];
  const rows = (approvers ?? []).map((one) => ({ key: one.account, title: names(one), under: one.isMe ? t('analysisApproval.you') : null, is: one.isMe ? mine : ['neutral', 'on-the-list'] }));
  const all = [...rows, { key: 'agents', title: t('analysisApproval.agents'), under: t('analysisApproval.agents.explain'), is: ['neutral', 'never'] }];
  return (
    <Section bare level={3} id="approval-people" title={t('analysisApproval.people')}>
      {me && !approvers?.some(({ isMe }) => isMe) && <Words>{t('analysisApproval.you.are', { name: names(me) })}</Words>}
      <List kind="lines" items={all.map(({ key, title, under, is: [tone, word] }) => ({ key, content: <Line title={title} under={under} end={[<Badge key="is" tone={tone}>{t(`analysisApproval.is.${word}`)}</Badge>]} /> }))} />
    </Section>
  );
}

function After({ data: { letting, isLocal, branch, folder } }) {
  const { t } = useInterface();
  const next = ['start', 'nothing', 'back'].map((id) => ({ key: id, content: <Words>{t(`analysisApproval.after.${id}`)}</Words> }));
  return (
    <>
      <Section bare level={3} id="approval-after" title={t('analysisApproval.after')}>
        {letting.map(({ area, point }) => <Message key={area} id={`approval-lets-${area}`} tone="warning">{t(`analysisApproval.lets.${area}`, { point: visible(point ?? '') })}</Message>)}
        <List kind="bullets" items={next} />
      </Section>
      <Section bare level={3} id="approval-writes" title={t('analysisApproval.writes')}>
        <Words>{t(isLocal ? 'analysisApproval.writes.here' : 'analysisApproval.writes.there')}</Words>
        <Code>{branch}</Code>
        <Code>{`${folder}/`}</Code>
        <Words>{t(isLocal ? 'analysisApproval.writes.alone' : 'analysisApproval.writes.twice')}</Words>
        <Words quiet>{t('analysisApproval.stated')}</Words>
      </Section>
    </>
  );
}

/** The addresses that no known account has: all of them, where the person can recognise one of their own. */
function Unplaced({ unplaced }) {
  const { t } = useInterface();
  if (unplaced.length === 0) return null;
  return <Message id="approval-unplaced" tone="warning" body={<><Words>{t('analysisApproval.ready.unplaced')}</Words><List kind="bullets" items={unplaced.map(({ email, versions }) => ({ key: email, content: <Words>{t('analysisApproval.unplaced.one', { email: visible(email), versions: versions.join(', ') })}</Words> }))} /></>} />;
}

/** Why the button cannot be pressed is always written beside it. */
function Press({ data: { version, stop, right, isUnknown } }) {
  const { t, session, parts } = useInterface();
  const why = stop ?? (isUnknown ? 'look-first' : null);
  return (
    <Section bare level={3} id="approval-press" title={t(why ? 'analysisApproval.not-yet' : 'analysisApproval.ready')}>
      {why ? <Words id="approval-why">{t(`analysisApproval.stop.${why}`)}</Words> : <Words>{t(right.ownWork ? 'analysisApproval.ready.own' : 'analysisApproval.ready.explain')}</Words>}
      {why === 'nobody' && hasPage(parts, 'taskApprovers') && <Row><Button id="write-approvers" onPress={() => session.show('taskApprovers')}>{t('analysisApproval.write-approvers')}</Button></Row>}
      {!why && <Unplaced unplaced={right.unplaced} />}
      <Row><Button id="approve-analysis" disabled={why !== null} meaning={{ describedBy: why ? 'approval-why' : undefined }} starts="analysisApproval.approve" onPress={session.approveAnalysis}>{t('analysisApproval.approve', { version })}</Button></Row>
    </Section>
  );
}

export function Asking({ data }) {
  return (
    <>
      {data.canWithdraw && <Withdrawing data={data} />}
      {data.isRead && data.stop !== 'merged' && <><Version data={data} /><Checks data={data} /><People data={data} /><After data={data} /><Press data={data} /></>}
    </>
  );
}
