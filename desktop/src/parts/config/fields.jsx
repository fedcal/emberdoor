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
  // A value of the file that this version has no words for stands as it is written there.
  const other = field.open && same.value !== '' && !choices.includes(same.value) ? [{ value: same.value, text: same.value }] : [];
  const options = [...(field.required && choices.length <= IN_SIGHT ? [] : [none]), ...choices.map((value) => ({ value, text: t(words.choice(value)) })), ...other];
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

/** One item. `owner` is the item that its list belongs to, `{ title, level }`, when it is inside another one. */
function Item({ group, list, index, owner }) {
  const { t, session } = useInterface();
  const at = `${list}.${index}`;
  const title = t(`form.item.${group.id}`, { number: index + 1 });
  const whole = owner ? `${owner.title}, ${title}` : title;
  const level = owner ? owner.level + 1 : 3;
  return (
    <Frame well role="group" labelledBy={`item-${at}`} data={{ item: at }}>
      <Heading level={level} id={`item-${at}`}>{title}</Heading>
      <Fields>{group.fields.map((field) => <FormField key={field.id} group={group} field={field} name={`${at}.${field.id}`} within={`item-${at}`} />)}</Fields>
      {group.lists?.map((inner) => <Items key={inner.id} group={inner} list={`${at}.${inner.id}`} owner={{ title: whole, level }} />)}
      <Row>
        {group.ordered && index > 0 && <Button id={`${at}.earlier`} name={t('form.earlier.name', { name: whole })} onPress={() => session.moveFormItem(list, index)}>{t('form.earlier')}</Button>}
        <Button id={`${at}.remove`} name={t('form.remove.name', { name: whole })} onPress={() => session.removeFormItem(list, index)}>{t('form.remove')}</Button>
      </Row>
    </Frame>
  );
}

/** What a list is for, its items, and the button that adds one. `list` is its dotted name. */
function Items({ group, list, owner }) {
  const { t, session, state: { form } } = useInterface();
  const items = valueAt(form.draft, list);
  const problem = useProblem()(list);
  const add = t(`form.add.${group.id}`);
  return (
    <>
      <Words quiet>{t(`form.group.${group.id}.explain`)}</Words>
      {problem && <Problem id={`${list}-error`}>{problem}</Problem>}
      {items.map((_, i) => <Item key={i} group={group} list={list} index={i} owner={owner} />)}
      {items.length < group.most
        ? <Button id={`${list}.add`} name={owner && t('form.add.name', { add, name: owner.title })} meaning={{ describedBy: problem ? `${list}-error` : undefined }} onPress={() => session.addFormItem(list)}>{add}</Button>
        : <Words quiet>{t('form.full', { most: group.most })}</Words>}
    </>
  );
}

function ItemList({ group }) {
  const { t } = useInterface();
  return <Section id={`group-${group.id}`} focusable title={t(`form.group.${group.id}`)}><Items group={group} list={group.id} /></Section>;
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
