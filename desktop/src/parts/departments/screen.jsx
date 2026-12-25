import { Badge, Button, Code, Disclosure, Link, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { PRODUCT } from '../../core/identity.mjs';
import { shortOf } from './words.mjs';

const TONE = { on: 'success', off: 'neutral', 'not-installed': 'neutral', 'not-known': 'unmeasured' };
const VERB = { on: 'disable', off: 'enable', 'not-installed': 'install' };
/** The kernel is not switched off from here, and a room goes with its department. */
const KEPT_ON = `${PRODUCT.plugin}`;

function Command({ row }) {
  const { t } = useInterface();
  const verb = VERB[row.state];
  if (!verb || row.room || (row.department === KEPT_ON && verb === 'disable')) return null;
  return (
    <Disclosure id={`departments-command-${row.department}`} title={`${t(`departments.command.${row.state}`)}: ${t(`departments.name.${shortOf(row.department)}`)}`}>
      <Stack space="tight">
        {verb === 'disable' && row.department === `${PRODUCT.command}-dev` && <Words>{t('departments.security-too')}</Words>}
        <Code framed>{`claude plugin ${verb} ${row.department}@${PRODUCT.marketplace}`}</Code>
        <Words quiet>{t('departments.command.then')}</Words>
      </Stack>
    </Disclosure>
  );
}

function Department({ row }) {
  const { t } = useInterface();
  const id = row.room ?? shortOf(row.department);
  const key = `department-${id}`;
  return (
    <Section id={key} title={t(`departments.name.${id}`)} level={3} badge={<Badge tone={TONE[row.state]}>{t(`departments.state.${row.state}`)}</Badge>}>
      <Words>{t(`departments.does.${id}`)}</Words>
      {row.room && <Words small>{t('departments.same-plugin')}</Words>}
      <Disclosure id={`${key}-agents`} title={t('departments.agents')}><Words quiet>{row.agents.join(', ')}</Words></Disclosure>
      <Command row={row} />
    </Section>
  );
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (!view) return <PageState id="departments-loading" kind="loading" title={t('departments.loading')} />;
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
