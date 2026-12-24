import { FORM } from '../../core/delivery-fields.mjs';
import { fieldsInUse, placeOf } from '../../core/form-places.mjs';
import { Button, Choice, Message, OpenProject, Panel, Panels, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Contents, NotChecked, Plans } from './beside.jsx';
import { ErrorSummary, FormGroup } from './fields.jsx';
import { Review } from './review.jsx';

function ReadAgain({ primary }) {
  const { t, session } = useInterface();
  return <Button id="load-form" primary={primary} starts="config.open" onPress={session.loadForm}>{t('form.again')}</Button>;
}

/** The file cannot be a form. It says why, and nothing here changes it. */
function NoForm({ form: { state, problem } }) {
  const { t } = useInterface();
  const wrong = state === 'unreadable';
  return (
    <Section id="no-form" lead title={t('form.none-shown')}>
      <Message tone={state === 'newer' ? 'info' : 'warning'} body={<>{wrong && problem && <Words strong>{t(`form.problem.${problem.code}`, { line: problem.line, field: problem.field })}</Words>}<Words>{t(`form.${state}`)}</Words></>} />
      {state !== 'newer' && <ReadAgain primary />}
    </Section>
  );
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

function Form({ form }) {
  const { t, session } = useInterface();
  const { state, draft, errors, kept, changed, unsaved } = form;
  return (
    <Panels>
      <Panel as="main">
        <Stack>
          <Words>{t('form.explain')}</Words>
          {state === 'absent' && <Message tone="info">{t('form.absent')}</Message>}
          {changed ? <Changed /> : errors.length > 0 && <ErrorSummary shows={targetIn(draft)} />}
          <Comments {...form} />
          {kept.length > 0 && <Words quiet>{t('form.kept', { names: kept.join(', ') })}</Words>}
        </Stack>
        <Stack id="config" role="form" labelledBy="title">
          {FORM.map((group) => <FormGroup key={group.id} group={group} />)}
          <Section bare id="finish" title={t('form.finish')}>
            <Words quiet>{t(unsaved ? 'form.unsaved' : 'form.finish.explain')}</Words>
            <Button id="review-form" primary starts="config.review" disabled={changed} onPress={session.reviewForm}>{t('form.review')}</Button>
          </Section>
        </Stack>
      </Panel>
      <Panel as="side"><Contents /><NotChecked /><Plans /></Panel>
    </Panels>
  );
}

export default function ConfigScreen() {
  const { t, state: { project, form } } = useInterface();
  if (!project) return <OpenProject />;
  if (!form) return <Words quiet>{t('app.working')}</Words>;
  if (!form.draft) return <NoForm form={form} />;
  return form.review ? <Review /> : <Form form={form} />;
}
