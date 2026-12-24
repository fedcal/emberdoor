import { ENVIRONMENTS } from '../core/config.mjs';
import { valueAt } from '../core/session.mjs';
import { Button, Field, Frame, Heading, InnerLink, List, Message, Problem, Section, Stack, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';

const TOOL_FIELDS = [
  'repository.url', 'repository.credential', 'jira.site', 'jira.project', 'jira.credential',
  'slack.channel', 'slack.credential', 'teams.channel', 'teams.credential',
];

const problemOf = (state, field) => state.errors.find((e) => e.field === field)?.code;

/** One field of the configuration, by its dotted name. Enter saves, as in any form. */
function Setting({ name, label, hint, required = false }) {
  const { t, session, state } = useInterface();
  const code = problemOf(state, name);
  const help = hint ?? (name.endsWith('.credential') ? 'config.credential.hint' : null);
  return (
    <Field name={name} label={label ?? t(`config.${name}`)} hint={help && t(help)} problem={code && t(`invalid.${code}`)} required={required}
      value={valueAt(state.draft, name)} onChange={(text) => session.setField(name, text)} onSubmit={session.save} />
  );
}

function Fieldset({ id, title, help, children }) {
  return <Frame role="group" labelledBy={`group-${id}`}><Heading level={2} id={`group-${id}`}>{title}</Heading>{help && <Words quiet>{help}</Words>}{children}</Frame>;
}

function Approvers() {
  const { t, session, state } = useInterface();
  const code = problemOf(state, 'approvers');
  const person = (_, i) => ({
    key: i,
    content: (
      <Stack>
        <Setting name={`approvers.${i}.name`} label={t('config.approvers.name', { number: i + 1 })} required />
        <Setting name={`approvers.${i}.contact`} label={t('config.approvers.contact', { number: i + 1 })} required />
        <Button onPress={() => session.removeApprover(i)}>{t('config.approvers.remove', { number: i + 1 })}</Button>
      </Stack>
    ),
  });
  return (
    <Fieldset id="approvers" title={t('config.approvers')} help={t('config.approvers.explain')}>
      {code && <Problem id="approvers-error">{t(`invalid.${code}`)}</Problem>}
      {state.draft.approvers.length > 0 && <List kind="lines" items={state.draft.approvers.map(person)} />}
      <Button id="approvers" meaning={{ describedBy: code ? 'approvers-error' : undefined }} onPress={session.addApprover}>{t('config.approvers.add')}</Button>
    </Fieldset>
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
  const nameOf = (field) => {
    const person = /^approvers\.(\d+)\.(name|contact)$/.exec(field);
    return person ? t(`config.approvers.${person[2]}`, { number: Number(person[1]) + 1 }) : t(`config.${field}`);
  };
  const item = ({ field, code }) => ({ key: field, content: <InnerLink tone="danger" onPress={() => session.moveTo(field)}>{`${nameOf(field)}: ${t(`invalid.${code}`)}`}</InnerLink> });
  return (
    <Message id="config-errors" tone="danger" role="group" labelledBy="config-errors-title" focusable
      body={<><Words id="config-errors-title" tone="danger" label>{t('config.errors', { count: state.errors.length })}</Words><List items={state.errors.map(item)} /></>} />
  );
}

function Form() {
  const { t, session, state } = useInterface();
  if (!state.project) return <><Words>{t('error.no-project')}</Words><Button id="choose" primary onPress={session.chooseProject}>{t('project.choose')}</Button></>;
  if (!state.draft) return <Words quiet>{t('app.working')}</Words>;
  return (
    <>
      <Words>{t('config.explain')}</Words>
      {state.saved === 'unreadable' && <Message tone="warning">{t('config.unreadable')}</Message>}
      {state.errors.length > 0 && <ErrorSummary />}
      <Stack id="config" role="form" labelledBy="title">
        <Fieldset id="tenant" title={t('config.tenant')}>
          <Setting name="tenant.name" hint="config.tenant.name.hint" required />
          <Setting name="tenant.id" hint="config.tenant.id.hint" required />
        </Fieldset>
        <Fieldset id="environments" title={t('config.environments')}>
          {ENVIRONMENTS.flatMap((name) => ['url', 'credential'].map((part) => <Setting key={name + part} name={`environments.${name}.${part}`} />))}
        </Fieldset>
        <Approvers />
        <Fieldset id="tools" title={t('config.tools')} help={t('config.tools.explain')}>
          {TOOL_FIELDS.map((name) => <Setting key={name} name={`tools.${name}`} hint={name === 'teams.channel' ? 'config.tools.teams.hint' : undefined} />)}
        </Fieldset>
        <Button id="save" primary onPress={session.save}>{t('config.save')}</Button>
      </Stack>
    </>
  );
}

export const ConfigScreen = () => <><Form /><Limits /></>;
