import { Badge, Button, Disclosure, Link, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { jobOf } from '../../core/engine/jobs.mjs';
import { PRODUCT } from '../../core/identity.mjs';
import { shortOf } from './words.mjs';

const TONE = { on: 'success', off: 'neutral', 'not-installed': 'neutral', 'not-known': 'unmeasured' };

/** Switching one on or off is done where the plugins are, with the command of Claude Code. Nothing runs from here. */
function Switch({ row }) {
  const { t, session } = useInterface();
  if (row.room || row.state === 'not-known' || (row.department === PRODUCT.plugin && row.state === 'on')) return null;
  const name = `${t(`departments.switch.${row.state}`)} ${t(`departments.name.${shortOf(row.department)}`)}`;
  return <Row><Link id={`departments-switch-${row.department}`} name={name} onPress={() => session.show('plugins')}>{t(`departments.switch.${row.state}`)}</Link></Row>;
}

function Department({ row }) {
  const { t } = useInterface();
  const id = row.room ?? shortOf(row.department);
  const key = `department-${id}`;
  return (
    <Section id={key} title={t(`departments.name.${id}`)} level={3} badge={<Badge tone={TONE[row.state]}>{t(`departments.state.${row.state}`)}</Badge>}>
      <Words>{t(`departments.does.${id}`)}</Words>
      {row.room && <Words small>{t('departments.same-plugin')}</Words>}
      <Disclosure id={`${key}-agents`} title={t('departments.agents')}>{row.agents.map((agent) => <Words key={agent} quiet>{`${jobOf(t, agent)} · ${agent}`}</Words>)}</Disclosure>
      <Switch row={row} />
    </Section>
  );
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (!view) return <PageState id="departments-loading" kind="loading" shape="cards" title={t('departments.loading')} />;
  if (view.state === 'failed') {
    return <PageState id="departments-failed" kind="error" title={t('departments.failed')} actions={<><Button onPress={session.readDepartments}>{t('departments.again')}</Button><Button onPress={() => session.show('engineCheck')}>{t('departments.engine')}</Button></>} />;
  }
  const here = view.departments.filter((row) => row.agents.length > 0);
  const coming = view.departments.filter((row) => row.status === 'planned' && row.agents.length === 0 && !row.room);
  return (
    <>
      {here.map((row) => <Department key={`${row.department}-${row.room}`} row={row} />)}
      {coming.length > 0 && (
        <Section id="departments-coming" title={t('departments.coming')}>
          <Words>{coming.map((row) => t(`departments.name.${shortOf(row.department)}`)).join(', ')}</Words>
          <Words quiet small>{t('departments.coming.note')}</Words>
        </Section>
      )}
    </>
  );
}

export default function DepartmentsScreen() {
  const { t, session, state } = useInterface();
  return (
    <Stack>
      <Body view={state.departments?.view} />
      <Row><Link id="departments-back" onPress={() => session.show('workspace')}>{t('departments.workspace')}</Link></Row>
    </Stack>
  );
}
