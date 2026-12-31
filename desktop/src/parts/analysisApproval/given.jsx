/** A yes that is there and how it is taken back, a no, and an answer that no longer counts, with what changed since (E-17). */
import { visible } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { Badge, Button, Code, Difference, Facts, Field, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** A name, or the number of an account that the task has no name for. */
export function useNames() {
  const { t } = useInterface();
  return ({ name, account }) => (name === null ? t('analysisApproval.account', { account: visible(account) }) : visible(name));
}

/** Who answered, when, and to which text. */
function About({ last }) {
  const { t, state: { settings: { language } } } = useInterface();
  const names = useNames();
  return (
    <Facts pairs={[
      [t('analysisApproval.who'), <Words key="who">{names(last)}</Words>], [t('analysisApproval.when'), <Words key="when">{when(last.at, language)}</Words>],
      [t('analysisApproval.what'), <Words key="what">{t('analysisApproval.version', { version: last.version })}</Words>], [t('analysisApproval.digest'), <Code key="digest">{last.document}</Code>],
      ...(last.ownWork ? [[t('analysisApproval.own'), <Words key="own">{t('analysisApproval.own.was')}</Words>]] : []), ...(last.isStated ? [[t('analysisApproval.word'), <Words key="word">{t('analysisApproval.word.was')}</Words>]] : []), ...(last.reason ? [[t('analysisApproval.why'), <Words key="why">{visible(last.reason)}</Words>]] : []),
    ]} />
  );
}

/** Taking a yes back: a reason first, then the dialog of the system. */
export function Withdrawing({ data: { toMerge, branch } }) {
  const { t, session, state: { analysisApproval: { isAsking, reason } } } = useInterface();
  if (!isAsking) return <Row><Button id="withdraw-approval" onPress={() => session.askWithdrawal(true)}>{t('analysisApproval.withdraw')}</Button></Row>;
  const isEmpty = reason.trim() === '';
  return (
    <Stack>
      <Field name="approval-reason" label={t('analysisApproval.reason')} hint={t('analysisApproval.reason.hint')} required value={reason} onChange={session.writeWithdrawal} />
      <Words>{t('analysisApproval.withdraw.explain')}</Words>
      {toMerge && <Words>{t('analysisApproval.withdraw.to-merge', { branch })}</Words>}
      {isEmpty && <Words quiet>{t('analysisApproval.reason.first')}</Words>}
      <Row>
        <Button id="send-withdrawal" danger disabled={isEmpty} starts="analysisApproval.withdraw" onPress={session.withdrawApproval}>{t('analysisApproval.withdraw')}</Button>
        <Button id="leave-withdrawal" onPress={() => session.askWithdrawal(false)}>{t('analysisApproval.withdraw.leave')}</Button>
      </Row>
    </Stack>
  );
}

export function Given({ data }) {
  const { last, canWithdraw, path, lost } = data;
  const { t, session } = useInterface();
  // While the platform has lost something the yes counts for nothing, so the page does not call the version approved.
  const badge = lost ? <Badge tone="warning" data={{ approval: 'unsure' }}>{t('analysisApproval.is.unsure')}</Badge> : <Badge tone="success" data={{ approval: 'yes' }}>{t('analysisApproval.is.approved')}</Badge>;
  return (
    <Section bare level={3} id="approval-given" title={t(lost ? 'analysisApproval.given.unsure' : 'analysisApproval.given', { version: last.version })} badge={badge}>
      <About last={last} />
      <Code>{path}</Code>
      {!lost && <Words>{t('analysisApproval.given.next')}</Words>}
      <Words quiet>{t('analysisApproval.stated')}</Words>
      <Row><Button id="read-approved" onPress={session.readBeforeApproval}>{t('analysisApproval.read-again')}</Button></Row>
      {canWithdraw ? <Withdrawing data={data} /> : <Words quiet>{t('analysisApproval.withdraw.not-you')}</Words>}
    </Section>
  );
}

export function Refusal({ data: { last } }) {
  const { t } = useInterface();
  return <Section bare level={3} id="approval-no" title={t('analysisApproval.no', { version: last.version })} badge={<Badge tone="danger" data={{ approval: 'no' }}>{t('analysisApproval.is.no')}</Badge>}><About last={last} /></Section>;
}

/** The words before and after, with who changed them when that is known. A platform does not say it. */
function Changed({ data: { lapsed, change, isLocal, readAt } }) {
  const { t, state: { settings: { language } } } = useInterface();
  if (!change) return <Words>{t('analysisApproval.change.not-here')}</Words>;
  const by = change.by !== null ? t('analysisApproval.change.by', { by: visible(change.by), at: when(change.at, language) }) : isLocal ? null : t('analysisApproval.change.read', { at: when(readAt, language) });
  return (
    <>
      <Difference label={t(`analysisApproval.lapsed.${lapsed}`)} lines={change.lines.map((line) => (line.text === undefined ? line : { ...line, text: visible(line.text) }))} />
      {change.mark && <Words>{t(`task.write.mark.${change.mark}`)}</Words>}
      {by && <Words quiet>{by}</Words>}
    </>
  );
}

export function Lapsed({ data }) {
  const { t } = useInterface();
  const { last, lapsed, waits, toMerge, branch } = data;
  return (
    <Section bare level={3} id="approval-lapsed" title={t('analysisApproval.lapsed')} badge={<Badge tone="warning" data={{ approval: lapsed }}>{t('analysisApproval.is.lapsed')}</Badge>}>
      <Words strong>{t(`analysisApproval.lapsed.${lapsed}`)}</Words>
      {lapsed !== 'withdrawn' && <Changed data={data} />}
      {lapsed === 'withdrawn' && toMerge && <Message id="approval-to-merge" tone="warning">{t('analysisApproval.lapsed.to-merge', { branch })}</Message>}
      {!waits && last && <About last={last} />}
      <Words>{t('analysisApproval.lapsed.work')}</Words>
    </Section>
  );
}
