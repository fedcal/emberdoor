/** When the task is done: each condition has a number that the app gives, and two proofs, or the reason why one is not needed (E-42 and E-45). */
import { visible } from '../../core/plain.mjs';
import { NO_PROOF } from '../../core/tasks/analysis-phrases.mjs';
import { Badge, Button, Facts, Field, Fields, Frame, Heading, Link, List, Message, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { hasWords, isBareNone, placeOf, problemOf, valueOf } from './fields.mjs';

const FEW = 2;
const PLATFORMS = { github: 'GitHub', jira: 'Jira' };

function Side({ now, id, side, hint }) {
  const { t, session } = useInterface();
  const field = `condition:${id}:${side}`;
  const text = valueOf(now, field);
  const reason = problemOf(now, field);
  const isProof = side !== 'what';
  const problem = reason ? t(`error.analysis-${reason}`) : isProof && isBareNone(text) ? t('analysisWrite.proof.why', { word: NO_PROOF[now.view.language].trim() }) : undefined;
  return (
    <Stack space="tight">
      <Field name={placeOf(field)} within={`write-condition-${id}`} label={t(`analysisWrite.condition.${side}`)} hint={hint} lines={FEW} value={text} problem={problem} onChange={(value) => session.typeInForm(field, value)} />
      {isProof && !hasWords(text) && <Row><Link id={`write-not-needed-${id}-${side}`} role="button" name={t('analysisWrite.proof.not-needed.name', { id, proof: t(`analysisWrite.condition.${side}`) })} onPress={async () => { await session.chooseInForm(field, NO_PROOF[now.view.language]); session.moveTo(placeOf(field)); }}>{t('analysisWrite.proof.not-needed')}</Link></Row>}
    </Stack>
  );
}

const SIGNS = { new: 'analysisWrite.condition.new', changed: 'analysisWrite.condition.changed' };
function Sign({ now: { view: { isNew } }, is }) {
  const { t } = useInterface();
  return !isNew && SIGNS[is] ? <Badge tone="info">{t(SIGNS[is])}</Badge> : null;
}

const Drop = ({ id }) => { const { t, session } = useInterface(); return <Link id={`drop-${id}`} role="button" onPress={() => session.dropCondition(id)}>{t('analysisWrite.condition.drop', { id })}</Link>; };

function Open({ now, row: { id, is }, canClose }) {
  const { t, session } = useInterface();
  return (
    <Frame well>
      <Heading level={3} id={`write-condition-${id}`}>{t('analysisWrite.condition', { id })}</Heading>
      <Sign now={now} is={is} />
      <Side now={now} id={id} side="what" hint={t('analysisWrite.condition.what.hint')} />
      <Fields><Side now={now} id={id} side="code" hint={t('analysisWrite.condition.code.hint')} /><Side now={now} id={id} side="product" hint={t('analysisWrite.condition.product.hint')} /></Fields>
      <Row>{canClose && <Button id={`close-${id}`} name={t('analysisWrite.condition.close.name', { id })} onPress={() => session.openCondition(id, false)}>{t('analysisWrite.condition.close')}</Button>}<Drop id={id} /></Row>
    </Frame>
  );
}

function Closed({ now, row: { id, what, code, product, is } }) {
  const { t, session } = useInterface();
  const proof = (text) => (hasWords(text) ? visible(text) : <Badge tone="danger">{t('analysisWrite.proof.lacks')}</Badge>);
  return (
    <Frame well>
      <Row><Words strong>{`${id}.`}</Words><Words>{visible(what)}</Words><Sign now={now} is={is} /></Row>
      <Facts pairs={[[t('analysisWrite.condition.code'), proof(code)], [t('analysisWrite.condition.product'), proof(product)]]} />
      <Row><Link id={`open-${id}`} role="button" name={t('analysisWrite.condition.open.name', { id })} onPress={() => session.openCondition(id, true)}>{t('analysisWrite.condition.open')}</Link><Drop id={id} /></Row>
    </Frame>
  );
}

/** The words of the platform, from outside: read here first, and taken as words only when the person says so. */
function Outside({ outside: { provider, rows } }) {
  const { t, session } = useInterface();
  const platform = PLATFORMS[provider] ?? visible(provider);
  return (
    <Frame well>
      <Heading level={3} id="write-outside">{t('analysisWrite.outside', { platform, count: rows.length })}</Heading>
      <List kind="bullets" items={rows.map(({ words, isSuspect }, i) => ({ key: i, content: <Stack space="tight"><Words>{words}</Words>{isSuspect && <Badge tone="warning">{t('analysisWrite.outside.suspect')}</Badge>}</Stack> }))} />
      {rows.some(({ isSuspect }) => isSuspect) && <Words>{t('analysisWrite.outside.explain')}</Words>}
      <Words quiet small>{t('analysisWrite.outside.what')}</Words>
      <Row><Button id="take-conditions" starts="analysis.fill" onPress={session.takeConditions}>{t('analysisWrite.outside.take', { platform })}</Button></Row>
    </Frame>
  );
}

function Gone({ id }) {
  const { t, session } = useInterface();
  return <Frame well><Row apart><Words>{t('analysisWrite.condition.gone', { id })}</Words><Link id={`restore-${id}`} role="button" onPress={() => session.restoreCondition(id)}>{t('analysisWrite.condition.restore', { id })}</Link></Row></Frame>;
}

export function Conditions({ now }) {
  const { t, session } = useInterface();
  const { view: { isNew, conditions: { state, rows, dropped }, outside }, opened } = now;
  const count = <Badge tone={rows.length > 0 ? 'info' : 'neutral'}>{t('analysisWrite.conditions.count', { count: rows.length })}</Badge>;
  if (state !== 'rows') return <Section id="write-conditions" focusable title={t('analysisWrite.tab.conditions')}><Message id="write-conditions-in-file" tone="neutral">{t('analysisWrite.conditions.in-file')}</Message></Section>;
  const isOpen = (row) => isNew || row.is === 'new' || opened.includes(row.id) || Object.keys(now.view.held).some((field) => field.startsWith(`condition:${row.id}:`));
  return (
    <Section id="write-conditions" focusable title={t('analysisWrite.tab.conditions')} badge={count}>
      <Words>{t('analysisWrite.conditions.explain')}</Words>
      <Words quiet small>{t('analysisWrite.conditions.advice')}</Words>
      {rows.length === 0 && <Words strong>{t('analysisWrite.conditions.none')}</Words>}
      {rows.length === 0 && outside && <Outside outside={outside} />}
      {rows.map((row) => (isOpen(row) ? <Open key={row.id} now={now} row={row} canClose={!isNew && row.is !== 'new'} /> : <Closed key={row.id} now={now} row={row} />))}
      {dropped.map((id) => <Gone key={id} id={id} />)}
      <Row><Button id="add-condition" starts="analysis.fill" onPress={session.addCondition}>{t('analysisWrite.condition.add')}</Button></Row>
    </Section>
  );
}
