/** Sixteen things that a task can touch. A person answers each with a press, and the app writes the table of the document (E-43 and E-45). */
import { AREAS } from '../../core/tasks/analysis.mjs';
import { visible } from '../../core/plain.mjs';
import { Badge, Choice, Field, List, Message, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { TickList } from '../../ui/task-pieces.jsx';
import { KINDS, placeOf, problemOf, valueOf } from './fields.mjs';

const SAID = ['yes', 'no', 'not-known'];
const DOUBTS = ['no-without-a-place', 'people-data-disagree', 'no-code-with-kinds'];
/** Where a “no” without a place does not count (core/tasks/analysis.mjs says so with a doubt). */
const NEEDS_PLACE = ['code', 'customer-data'];

function Kinds({ now }) {
  const { t, session } = useInterface();
  const field = 'touch:code:kinds';
  const chosen = valueOf(now, field).split(',').filter(Boolean);
  // One that the app does not know, written in the file by somebody, stays and has its own name.
  const all = [...KINDS, ...chosen.filter((kind) => !KINDS.includes(kind))];
  return (
    <Stack space="tight">
      <Words label>{t('analysisWrite.kinds')}</Words>
      <TickList id="write-kinds" label={t('analysisWrite.kinds')} items={all.map((id) => ({ id, label: KINDS.includes(id) ? t(`analysisWrite.kind.${id}`) : visible(id) }))} chosen={chosen} onChange={(kinds) => session.chooseInForm(field, kinds.join(','))} />
    </Stack>
  );
}

function Where({ now, area, answer }) {
  const { t, session } = useInterface();
  const field = `touch:${area}:where`;
  const reason = problemOf(now, field);
  const doubt = now.view.touches.doubts[area];
  const problem = reason ? t(`error.analysis-${reason}`) : DOUBTS.includes(doubt) ? t(`analysisWrite.doubt.${doubt}`) : undefined;
  const hint = answer === 'yes' ? 'analysisWrite.where.yes.hint' : NEEDS_PLACE.includes(area) ? undefined : 'analysisWrite.where.optional';
  return <Field name={placeOf(field)} within={`write-touch-${area}-label`} label={t(`analysisWrite.where.${answer}`)} hint={hint && t(hint)} value={valueOf(now, field)} problem={problem} onChange={(value) => session.typeInForm(field, value)} />;
}

function Area({ now, area }) {
  const { t, session } = useInterface();
  const { before } = now.view.touches;
  const answer = valueOf(now, `touch:${area}:answer`);
  return (
    <Stack>
      <Stack space="tight">
        <Choice inSight name={`write-touch-${area}`} label={t(`analysisWrite.area.${area}`)} hint={t(`analysisWrite.area.${area}.hint`)} value={answer} options={SAID.map((value) => ({ value, text: t(`analysisWrite.said.${value}`) }))} onChange={(value) => session.chooseInForm(`touch:${area}:answer`, value)} />
        {before[area] && <><Badge tone="info">{t('analysisWrite.touches.changed')}</Badge><Words quiet small>{t('analysisWrite.touches.before', { answer: t(`analysisWrite.said.${before[area]}`) })}</Words></>}
      </Stack>
      {answer !== 'not-known' && <Where now={now} area={area} answer={answer} />}
      {area === 'code' && answer === 'yes' && <Kinds now={now} />}
    </Stack>
  );
}

export function Touches({ now }) {
  const { t } = useInterface();
  const { isNew, touches: { state, unknown } } = now.view;
  if (state !== 'rows') return <Section id="write-touches" focusable title={t('analysisWrite.touches')}><Message id="write-touches-in-file" tone="neutral">{t('analysisWrite.touches.in-file')}</Message></Section>;
  return (
    <Section id="write-touches" focusable title={t('analysisWrite.touches')} badge={<Badge tone={unknown > 0 ? 'unmeasured' : 'success'}>{t('analysisWrite.touches.unknown', { unknown, count: AREAS.length })}</Badge>}>
      <Words>{t('analysisWrite.touches.explain')}</Words>
      {isNew && <Words quiet small>{t('analysisWrite.touches.start')}</Words>}
      <List kind="lines" items={AREAS.map((area) => ({ key: area, content: <Area now={now} area={area} /> }))} />
    </Section>
  );
}
