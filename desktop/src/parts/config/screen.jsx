import { FORM } from '../../core/delivery-fields.mjs';
import { fieldsInUse, placeOf, standing, titleOf } from '../../core/form-places.mjs';
import { Button, Choice, Heading, Loading, Message, OpenProject, Panel, Panels, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { Pieces } from '../../ui/frame.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Check, Contents, NotChecked, Plans, ReadAgain } from './beside.jsx';
import { ErrorSummary, FormGroup } from './fields.jsx';
import { Review } from './review.jsx';

/** The file cannot be a form. It says why, and nothing here changes it. */
function NoForm({ form: { state, problem } }) {
  const { t } = useInterface();
  const wrong = state === 'unreadable';
  return (
    <Section id="no-form" lead title={t('form.none-shown')}>
      <Message tone={['newer', 'by-command'].includes(state) ? 'info' : 'warning'} body={<>{wrong && problem && <Words strong>{t(`form.problem.${problem.code}`, { ...problem, what: titleOf(t, problem.field ?? '') })}</Words>}<Words>{t(`form.${state}`)}</Words></>} />
      {state !== 'newer' && <ReadAgain primary />}
    </Section>
  );
}

/** The folder is not there, so there is nothing to fill in. */
function FolderGone() {
  const { t } = useInterface();
  return <Section id="no-form" lead title={t('form.none-shown')}><Message tone="warning">{t('delivery.gone')}</Message><ReadAgain primary /></Section>;
}

/** Comments and loose commas: the command line reads neither. */
function Comments({ comments, strict, draft }) {
  const { t, session } = useInterface();
  if (comments === 0 && strict) return null;
  const options = ['yes', 'no'].map((value) => ({ value, text: t(`form.yes-no.${value}`) }));
  return (
    <Message tone="warning" body={(
      <>
        <Words>{comments > 0 ? t('form.comments', { count: comments }) : t('form.comments.loose')}</Words>
        {comments > 0 && <Choice inSight name="drop-comments" label={t('form.comments.drop')} value={draft.dropComments ? 'yes' : 'no'} options={options} onChange={(value) => session.dropComments(value === 'yes')} />}
      </>
    )} />
  );
}

/** Another program changed the file. What was typed cannot be written over it, and stays in sight to be copied. */
function Changed() {
  const { t } = useInterface();
  return <Message id="config-errors" tone="danger" role="group" labelledBy="changed" focusable body={<><Words id="changed" label tone="danger">{t('form.changed')}</Words><ReadAgain /></>} />;
}

/** Where the link of an error goes: to the field, to the button that adds to a list, or nowhere. */
function targetIn(draft) {
  return (name) => {
    const place = placeOf(name);
    if (!place) return null;
    if (!place.field) return `${name}.add`;
    return place.group.list || fieldsInUse(place.group, draft).includes(place.field) ? name : `group-${place.group.id}`;
  };
}

/** `gone`: the folder went away while something was typed, which stays in sight to be copied. */
function Form({ form, gone }) {
  const { t, session } = useInterface();
  const { state, draft, kept, keptMore, changed, unsaved, folder, other } = form;
  const errors = standing(form.errors, draft);
  return (
    <Panels>
      <Panel as="main">
        <Stack>
          <Words>{t('form.explain', { folder })}</Words>
          {gone && <Message tone="warning">{t('delivery.gone')}</Message>}
          {state === 'absent' && !gone && !other && <Message tone="info">{t('form.absent')}</Message>}
          {other && !gone && <Message tone="warning">{t(state === 'absent' ? 'form.absent.second' : 'delivery.second', { folder, other })}</Message>}
          {changed ? <Changed /> : errors.length > 0 && <ErrorSummary errors={errors} left={form.errorsMore} shows={targetIn(draft)} />}
          <Comments {...form} />
        </Stack>
        <Stack id="config" role="form" labelledBy="title">
          {FORM.map((group) => <FormGroup key={group.id} group={group} />)}
          <Section bare id="finish" title={t('form.finish')}>
            <Words quiet>{t(unsaved ? 'form.unsaved' : 'form.finish.explain')}</Words>
            {kept.length > 0 && <Words quiet>{t('form.kept', { names: [...kept, ...(keptMore > 0 ? [t('form.more', { count: keptMore })] : [])].join(', ') })}</Words>}
            <Button id="review-form" primary starts="config.review" disabled={changed || gone} onPress={session.reviewForm}>{t('form.review')}</Button>
          </Section>
        </Stack>
        <Pieces place="config" />
      </Panel>
      <Panel as="side"><Contents /><Check /><NotChecked /><Plans /></Panel>
    </Panels>
  );
}

/** Under the example nothing of the project is shown, and nothing can be changed: the main process refuses it, whatever is pressed. */
function InExample() {
  const { t, session, state: { project } } = useInterface();
  return (
    <Stack>
      <Message tone="demo" role="group" labelledBy="example" body={(
        <>
          <Heading level={2} id="example" focusable>{t('cycle.example.nothing-changes')}</Heading>
          <Button id="open-own" primary starts={project ? 'cycle.close' : 'project.choose'} onPress={project ? session.leaveExample : session.chooseProject}>{t('cycle.example.own')}</Button>
        </>
      )} />
      <Row>
        <Button id="review-form" disabled>{t('form.review')}</Button>
        <Button id="write-form" disabled>{t('form.write')}</Button>
      </Row>
    </Stack>
  );
}

export default function ConfigScreen() {
  const { t, state: { project, example, form, delivery } } = useInterface();
  if (example) return <InExample />;
  const gone = delivery?.state === 'gone';
  if (!project) return <OpenProject />;
  if (!form) return <Loading title={t('app.reading')} shape="cards" />;
  if (gone && !form.unsaved) return <FolderGone />;
  if (!form.draft) return <NoForm form={form} />;
  return form.review ? <Review /> : <Form form={form} gone={gone} />;
}
