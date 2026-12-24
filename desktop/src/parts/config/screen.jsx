import { STORES } from '../../core/credential-stores.mjs';
import { PLATFORMS } from '../../core/platforms.mjs';
import { valueAt } from '../../core/at.mjs';
import { namesOthers } from '../../core/config.mjs';
import { Button, Choice, Field, Frame, Heading, InnerLink, List, Message, Problem, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The words for a field, by its dotted name: one of a list says which, and a credential says whose. */
function labelOf(t, field) {
  const [, credential, part] = /^(.+\.credential)\.(store|name)$/.exec(field) ?? [];
  if (credential) return t(`config.credential.${part}`, { credential: labelOf(t, credential) });
  const [, list, index, name] = /^(\w+)\.(\d+)\.(\w+)$/.exec(field) ?? [];
  return list ? t(`config.${list}.${name}`, { number: Number(index) + 1 }) : t(`config.${field}`);
}

const problemOf = (state, field) => state.errors.find((e) => e.field === field)?.code;

/** One field of the configuration, by its dotted name. Enter saves, as in any form. */
function Setting({ name, hint, required = false }) {
  const { t, session, state } = useInterface();
  const code = problemOf(state, name);
  return (
    <Field name={name} label={labelOf(t, name)} hint={hint && t(hint)} problem={code && t(`invalid.${code}`)} required={required}
      value={valueAt(state.draft, name)} onChange={(text) => session.setField(name, text)} onSubmit={session.save} />
  );
}

/** Where a credential is kept, and its name there. There is no field for the credential itself. */
function Credential({ name }) {
  const { t, session, state } = useInterface();
  const store = valueAt(state.draft, `${name}.store`);
  const code = problemOf(state, `${name}.store`);
  const options = [{ value: '', text: t('config.store.none') }, ...STORES.map((value) => ({ value, text: t(`config.store.${value}`) }))];
  return (
    <>
      <Choice name={`${name}.store`} label={labelOf(t, `${name}.store`)} problem={code && t(`invalid.${code}`)} value={store} options={options} onChange={(value) => session.setStore(name, value)} />
      {store !== '' && <Setting name={`${name}.name`} hint={`config.store.${store}.hint`} required />}
    </>
  );
}

function Fieldset({ id, title, help, children }) {
  return <Frame role="group" labelledBy={`group-${id}`}><Heading level={2} id={`group-${id}`}>{title}</Heading>{help && <Words quiet>{help}</Words>}{children}</Frame>;
}

/** People or environments: as many as there are, each with its fields and a way to take it out. */
function ItemList({ name, children, ordered = false }) {
  const { t, session, state } = useInterface();
  const code = problemOf(state, name);
  const items = state.draft[name];
  const item = (_, i) => ({
    key: i,
    content: (
      <Stack>
        {children(`${name}.${i}`)}
        {ordered && i > 0 && <Button id={`${name}.${i}.earlier`} onPress={() => session.moveEarlier(name, i)}>{t(`config.${name}.earlier`, { number: i + 1 })}</Button>}
        <Button id={`${name}.${i}.remove`} onPress={() => session.removeItem(name, i)}>{t(`config.${name}.remove`, { number: i + 1 })}</Button>
      </Stack>
    ),
  });
  return (
    <Fieldset id={name} title={t(`config.${name}`)} help={t(`config.${name}.explain`)}>
      {code && <Problem id={`${name}-error`}>{t(`invalid.${code}`)}</Problem>}
      {items.length > 0 && <List kind="lines" items={items.map(item)} />}
      <Button id={name} meaning={{ describedBy: code ? `${name}-error` : undefined }} onPress={() => session.addItem(name)}>{t(`config.${name}.add`)}</Button>
    </Fieldset>
  );
}

function Approver({ at }) {
  return <><Setting name={`${at}.name`} required /><Setting name={`${at}.contact`} required /></>;
}

function Environment({ at }) {
  const { t, session, state } = useInterface();
  const name = `${at}.needsApproval`;
  const options = ['yes', 'no'].map((value) => ({ value, text: t(`config.approval.${value}`) }));
  return (
    <>
      <Setting name={`${at}.name`} required />
      <Setting name={`${at}.url`} />
      <Choice name={name} label={labelOf(t, name)} value={valueAt(state.draft, name) === true ? 'yes' : 'no'} options={options} onChange={(value) => session.setField(name, value === 'yes')} />
      <Credential name={`${at}.credential`} />
    </>
  );
}

function Platform({ platform: { id, fields } }) {
  return (
    <>
      {fields.map((field) => <Setting key={field.id} name={`tools.${id}.${field.id}`} hint={field.hint} />)}
      <Credential name={`tools.${id}.credential`} />
    </>
  );
}

/** What needs a paid plan of a platform, and what nobody enforces without it. No prices: the provider's page has them. */
function Limits() {
  const { t, session, state } = useInterface();
  const item = ({ id, platform, read }) => {
    const needs = t(`limit.${id}.needs`);
    return {
      key: id, data: { limit: id },
      content: (
        <>
          <Words strong>{needs}</Words>
          <Words>{t(`limit.${id}.without`)}</Words>
          <Button id={`limit-${id}`} name={t('limits.open.name', { platform, needs })} onPress={() => session.openLimitPage(id)}>{t('limits.open', { platform })}</Button>
          <Words quiet>{t('limits.read', { date: read })}</Words>
        </>
      ),
    };
  };
  return <Section id="limits" title={t('limits.title')}><Words>{t('limits.explain')}</Words><List kind="lines" items={state.limits.map(item)} /></Section>;
}

/** Every problem in one place, each a link to its field (WCAG 2.2 SC 3.3.1). */
function ErrorSummary() {
  const { t, session, state } = useInterface();
  const item = ({ field, code }) => ({ key: field, content: <InnerLink tone="danger" onPress={() => session.moveTo(field)}>{`${labelOf(t, field)}: ${t(`invalid.${code}`)}`}</InnerLink> });
  return (
    <Message id="config-errors" tone="danger" role="group" labelledBy="config-errors-title" focusable
      body={<><Words id="config-errors-title" tone="danger" label>{t('config.errors', { count: state.errors.length })}</Words><List items={state.errors.map(item)} /></>} />
  );
}

/** The project's own file names other environments than this configuration. */
function OtherNames() {
  const { t, session, state: { delivery, draft } } = useInterface();
  if (!namesOthers(delivery, draft)) return null;
  const names = delivery.environments.map(({ name }) => name).join(', ');
  return <Message tone="info" body={<><Words>{t('config.other-environments', { names })}</Words><Button id="use-environments" onPress={session.useProjectEnvironments}>{t('config.other-environments.use')}</Button></>} />;
}

function Form() {
  const { t, session, state } = useInterface();
  if (!state.project) return <><Words>{t('error.no-project')}</Words><Button id="choose" primary onPress={session.chooseProject}>{t('project.choose')}</Button></>;
  if (state.saved === 'failed') return <Message tone="danger" body={<><Words>{t('config.failed')}</Words><Button id="load-config" onPress={session.loadConfig}>{t('config.failed.again')}</Button></>} />;
  if (!state.draft) return <Words quiet>{t('app.working')}</Words>;
  if (state.saved === 'newer') return <Message tone="warning">{t('error.newer')}</Message>;
  return (
    <>
      <Words>{t('config.explain')}</Words>
      <Words quiet>{t('config.guard')}</Words>
      {state.unsaved && <Message tone="info">{t('config.unsaved')}</Message>}
      {state.saved === 'unreadable' && <Message tone="warning">{t('config.unreadable')}</Message>}
      {state.saved === 'proposed' && !state.unsaved && <Message tone="info">{t('config.proposed')}</Message>}
      <OtherNames />
      {state.saved === 'more' && <Message tone="warning">{t('config.more')}</Message>}
      {state.saved === 'aside' && <Message tone="warning">{t('config.aside')}</Message>}
      {state.saved === 'migrated' && <Message tone="info">{t('config.migrated')}</Message>}
      {state.errors.length > 0 && <ErrorSummary />}
      <Stack id="config" role="form" labelledBy="title">
        <Fieldset id="tenant" title={t('config.tenant')}>
          <Setting name="tenant.name" hint="config.tenant.name.hint" required />
          <Setting name="tenant.id" hint="config.tenant.id.hint" required />
        </Fieldset>
        <ItemList name="environments" ordered>{(at) => <Environment at={at} />}</ItemList>
        <ItemList name="approvers">{(at) => <Approver at={at} />}</ItemList>
        <Fieldset id="tools" title={t('config.tools')} help={t('config.tools.explain')}>
          {PLATFORMS.map((platform) => <Platform key={platform.id} platform={platform} />)}
        </Fieldset>
        <Button id="save" primary starts="config.save" onPress={session.save}>{t('config.save')}</Button>
      </Stack>
    </>
  );
}

export default function ConfigScreen() {
  return <><Form /><Limits /></>;
}
