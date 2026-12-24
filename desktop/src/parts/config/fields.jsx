import { valueAt } from '../../core/at.mjs';
import { wordsOf } from '../../core/delivery-fields.mjs';
import { firstOf } from '../../core/first-of.mjs';
import { fieldsInUse, standing, titleOf } from '../../core/form-places.mjs';
import { Button, Choice, Field, Fields, Frame, Heading, Link, List, Message, Problem, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** Up to this many choices, "not said" among them, are all in sight. */
const IN_SIGHT = 4;
const useProblem = () => {
  const { t, state: { form } } = useInterface();
  return (name) => { const found = standing(form.errors, form.draft).find(({ field }) => field === name); return found && t(`invalid.${found.code}`, { line: found.line }); };
};

/** One field, drawn from what it is. `within` is the heading that says which item of a list it belongs to. */
function FormField({ group, field, name, within }) {
  const { t, session, state: { form } } = useInterface();
  const problem = useProblem()(name);
  const words = wordsOf(group, field);
  const label = field.required ? t('form.required', { label: t(words.label) }) : t(words.label);
  const same = { name, within, label, problem, value: valueAt(form.draft, name), onChange: (text) => session.setFormField(name, text) };
  if (field.kind !== 'choice' && field.kind !== 'yes-no') return <Field {...same} hint={t(words.hint)} required={field.required} onSubmit={session.reviewForm} />;
  const choices = field.kind === 'yes-no' ? ['yes', 'no'] : field.choices;
  const none = { value: '', text: t('form.none') };
  const options = [...(field.required && choices.length <= IN_SIGHT ? [] : [none]), ...choices.map((value) => ({ value, text: t(words.choice(value)) }))];
  return <Choice {...same} inSight={options.length <= IN_SIGHT} options={options} />;
}

function Group({ group }) {
  const { t, state: { form } } = useInterface();
  const fields = fieldsInUse(group, form.draft);
  const more = fields.length < group.fields.length && valueAt(form.draft, fields[0].id) === '';
  return (
    <Section id={`group-${group.id}`} focusable title={t(`form.group.${group.id}`)}>
      <Words quiet>{t(`form.group.${group.id}.explain`)}</Words>
      <Fields>{fields.map((field) => <FormField key={field.id} group={group} field={field} name={field.id} />)}</Fields>
      {more && <Words quiet small>{t('form.more-fields')}</Words>}
    </Section>
  );
}

function Item({ group, index }) {
  const { t, session } = useInterface();
  const at = `${group.id}.${index}`;
  const title = t(`form.item.${group.id}`, { number: index + 1 });
  return (
    <Frame well role="group" labelledBy={`item-${at}`} data={{ item: at }}>
      <Heading level={3} id={`item-${at}`}>{title}</Heading>
      <Fields>{group.fields.map((field) => <FormField key={field.id} group={group} field={field} name={`${at}.${field.id}`} within={`item-${at}`} />)}</Fields>
      <Row>
        {group.ordered && index > 0 && <Button id={`${at}.earlier`} name={t('form.earlier.name', { name: title })} onPress={() => session.moveFormItem(group.id, index)}>{t('form.earlier')}</Button>}
        <Button id={`${at}.remove`} name={t('form.remove.name', { name: title })} onPress={() => session.removeFormItem(group.id, index)}>{t('form.remove')}</Button>
      </Row>
    </Frame>
  );
}

function ItemList({ group }) {
  const { t, session, state: { form } } = useInterface();
  const { id, most } = group;
  const items = valueAt(form.draft, id);
  const problem = useProblem()(id);
  return (
    <Section id={`group-${id}`} focusable title={t(`form.group.${id}`)}>
      <Words quiet>{t(`form.group.${id}.explain`)}</Words>
      {problem && <Problem id={`${id}-error`}>{problem}</Problem>}
      {items.map((_, i) => <Item key={i} group={group} index={i} />)}
      {items.length < most
        ? <Button id={`${id}.add`} meaning={{ describedBy: problem ? `${id}-error` : undefined }} onPress={() => session.addFormItem(id)}>{t(`form.add.${id}`)}</Button>
        : <Words quiet>{t('form.full', { most })}</Words>}
    </Section>
  );
}

export const FormGroup = ({ group }) => (group.list ? <ItemList group={group} /> : <Group group={group} />);

/** A file can have thousands of the same mistake: the page draws the first ones, and counts all of them. */
const MOST_ERRORS = 50;

/**
 * Every problem in one place, each a link to its field (WCAG 2.2 SC 3.3.1). A place that no field shows has no link.
 * `left` is how many there are besides, which the window was not given.
 */
export function ErrorSummary({ errors, left = 0, shows }) {
  const { t, session } = useInterface();
  const { first, more: notDrawn } = firstOf(errors, MOST_ERRORS);
  const more = notDrawn + left;
  const item = ({ field, code, line }, i) => {
    const says = t(`invalid.${code}`, { line });
    const target = shows(field);
    return { key: `${field}-${i}`, content: target ? <Link tone="danger" onPress={() => session.moveTo(target)}>{`${titleOf(t, field)}: ${says}`}</Link> : <Words tone="danger">{says}</Words> };
  };
  return (
    <Message id="config-errors" tone="danger" role="group" labelledBy="config-errors-title" focusable
      body={<><Words id="config-errors-title" tone="danger" label>{t('form.errors', { count: errors.length + left })}</Words><List items={first.map(item)} />{more > 0 && <Words tone="danger">{t('form.more', { count: more })}</Words>}</>} />
  );
}
