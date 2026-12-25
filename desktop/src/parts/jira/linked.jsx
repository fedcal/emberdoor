/** Screen E-49: which account answered, when and what it may do, and the way to disconnect. */
import { commandFor, rightsOf, splitKey, toolOf } from '../../core/tasks/jira-link.mjs';
import { Badge, Button, Code, Facts, List, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, PageState } from '../../ui/task-pieces.jsx';
import { STARTS } from './page.mjs';
import { atStart, Next, OpenAtlassian, useDay, useSay } from './pieces.jsx';

const MAY = { yes: 'success', no: 'neutral', 'not-known': 'unmeasured' };

function CheckAgain({ fresh }) {
  const { session } = useInterface();
  const say = useSay();
  return <Button id="check-link" starts={STARTS.check} onPress={session.checkJira}>{say(fresh ? 'linked.checked' : 'linked.again')}</Button>;
}

function Who({ said: { last, email, key }, fresh, isBlind }) {
  const { session } = useInterface();
  const say = useSay();
  const day = useDay();
  const pairs = [
    ...(last.name ? [[say('linked.account'), last.name]] : []),
    [say('linked.email'), email], [say('linked.when'), fresh ? say('linked.now') : atStart(day(last.at))], [say('linked.key'), <Code key="name">{splitKey(key).name}</Code>],
  ];
  return (
    <Section id="who-answered" title={say('linked.who')} badge={<Badge tone={isBlind ? 'warning' : 'success'}>{say(isBlind ? 'linked.blind' : 'linked.badge')}</Badge>}>
      <Facts pairs={pairs} />
      {!isBlind && <Row><CheckAgain fresh={fresh} /><Button id="another-key" onPress={session.useAnotherKey}>{say('linked.another')}</Button></Row>}
    </Section>
  );
}

function Rights({ said: { last, project } }) {
  const { session, parts } = useInterface();
  const say = useSay();
  // That page has a slice of its own. Until it is there no button leads to it.
  const hasRules = parts.some(({ id, screen }) => id === 'taskRules' && screen);
  const { kind, rights } = rightsOf(last.can);
  return (
    <Section id="rights" title={say('rights')}>
      <Words>{say(`rights.${kind}`, { project })}</Words>
      <List kind="lines" items={rights.map(({ name, may }) => ({ key: name, data: { right: name, may }, content: <Line title={say(`right.${name}`)} end={<Row><Badge tone={MAY[may]}>{say(`may.${may}`)}</Badge></Row>} /> }))} />
      {kind !== 'read-only' && hasRules && <Row><Button id="by-itself" onPress={() => session.show('taskRules')}>{say('rights.by-itself')}</Button></Row>}
    </Section>
  );
}

export function Linked({ link: { said, fresh } }) {
  const { session } = useInterface();
  const say = useSay();
  const isBlind = said.last.state !== 'answered';
  return (
    <>
      {isBlind && (
        <PageState id="no-project" kind="error" level={2} title={say('blind.title', { project: said.project })} kept={say('blind.kept')}
          actions={<><Button id="another-key" primary onPress={session.useAnotherKey}>{say('linked.another')}</Button><CheckAgain fresh={false} /></>}>{say('blind.text')}</PageState>
      )}
      <Panels>
        <Panel as="main">
          <Who said={said} fresh={fresh} isBlind={isBlind} />
          {!isBlind && <Next id="bring-tasks" text={say('bring')} explain={say('bring.explain')} onPress={() => session.show('taskImport')} />}
          {!isBlind && <Rights said={said} />}
        </Panel>
        <Panel as="side">
          <Section id="the-key" title={say('linked.the-key')}><Words>{say('never')}</Words><Words quiet small>{say('linked.expires')}</Words></Section>
          <Section id="disconnect" title={say('forget')}><Words>{say('forget.explain')}</Words><Row><Button id="forget-link" onPress={session.forgetJira}>{say('forget.do')}</Button></Row></Section>
        </Panel>
      </Panels>
    </>
  );
}

/** How to take the key away too: the app cannot, because it never had it. */
function Clear({ was: { email, key }, platform }) {
  const say = useSay();
  const { place, name } = splitKey(key);
  if (place === 'env') return <Words>{say('gone.env', { name })}</Words>;
  const command = commandFor('clear', { platform, email, key });
  if (!command) return <Words>{say('gone.odd', { name, tool: toolOf(platform).words.tool })}</Words>;
  return <><Words>{say('gone.store')}</Words><Code framed>{command}</Code></>;
}

export function Gone({ was, platform }) {
  const { session } = useInterface();
  const say = useSay();
  return (
    <>
      <Message id="link-gone" tone="success" body={<><Words strong>{say('gone.done')}</Words><Words>{say('gone.tasks')}</Words></>} />
      <Section id="key-is-there" title={say('gone.key')}><Clear was={was} platform={platform} /><Words>{say('gone.revoke')}</Words><OpenAtlassian /></Section>
      <Next id="to-connections" text={say('to-connections')} explain={say('gone.next')} onPress={() => session.show('connect')} />
    </>
  );
}
