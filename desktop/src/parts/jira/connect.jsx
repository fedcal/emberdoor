/** Screen E-48: the email, the name of the key and how the key gets under that name. The key itself has no place here. */
import { commandFor, isPlainEmail, KEY_PLACES, PLUGIN_COMMANDS, PLUGIN_NAME, problemsOfForm, signInOf, splitKey, toolOf } from '../../core/tasks/jira-link.mjs';
import { DELIVERY_FILE } from '../../core/delivery-file.mjs';
import { useConfigField } from '../../ui/config-link.jsx';
import { Badge, Button, Choice, Code, Facts, Field, Frame, Heading, Link, List, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { PageState } from '../../ui/task-pieces.jsx';
import { STARTS } from './page.mjs';
import { Others } from './others.jsx';
import { Next, OpenAtlassian, useSay } from './pieces.jsx';

const Numbers = ({ texts }) => <List kind="numbers" items={texts.map((text) => ({ key: text, content: <Words>{text}</Words> }))} />;

/** How the key gets under its name, for what is typed now. A command to copy never has a sign that a shell reads. */
function PutIt({ link: { said: { platform }, form, copied } }) {
  const { session } = useInterface();
  const say = useSay();
  const problems = problemsOfForm(form);
  const { email, key } = signInOf(form);
  const name = form.names[form.place].trim();
  const [, inEnv] = KEY_PLACES;
  function steps() {
    if (form.place === inEnv) {
      if (problems.includes('key')) return <Words>{say('put.first.env')}</Words>;
      return <><Numbers texts={[say('put.env', { name }), say('put.env.back')]} /><Words quiet small>{say('put.env.who')}</Words></>;
    }
    if (problems.length > 0) return <Words>{say('put.first.store')}</Words>;
    const { words } = toolOf(platform);
    if (!isPlainEmail(email)) return <><Words>{say('put.odd')}</Words><Numbers texts={[say('put.odd.tool', words), say('put.odd.label', { ...words, name }), say('put.odd.email', { ...words, sign: '\\' }), say('put.odd.paste')]} /></>;
    return (
      <>
        <Words>{say('put.command')}</Words>
        <Code framed>{commandFor('store', { platform, email, key })}</Code>
        <Row><Button id="copy-command" onPress={session.copyKeyCommand}>{say(copied ? 'put.copied' : 'put.copy')}</Button></Row>
        <Words quiet small>{say('put.no-key')}</Words>
      </>
    );
  }
  return <Frame well><Heading level={3}>{say('put.title')}</Heading>{steps()}</Frame>;
}

function Account({ link: { said: { site }, form } }) {
  const { session } = useInterface();
  const say = useSay();
  const toField = useConfigField();
  const isWrong = form.email.trim() !== '' && problemsOfForm(form).includes('email');
  return (
    <Section id="your-account" title={say('account')}>
      <Facts pairs={[[say('site'), <Code key="site">{site}</Code>]]} />
      <Row><Link id="change-site" onPress={() => toField('tracker.site')}>{say('site.change')}</Link></Row>
      <Field name="email" label={say('email')} hint={say('email.hint')} problem={isWrong ? say('email.wrong') : undefined} value={form.email} onChange={(value) => session.typeSignIn('email', value)} />
    </Section>
  );
}

function KeyName({ link }) {
  const { session } = useInterface();
  const say = useSay();
  const { form } = link;
  const { place } = form;
  const name = form.names[place];
  const isWrong = name.trim() !== '' && problemsOfForm(form).includes('key');
  return (
    <Section id="key-name" title={say('name')}>
      <Choice inSight name="key-place" label={say('place')} value={place} options={KEY_PLACES.map((value) => ({ value, text: say(`place.${value}`) }))} onChange={(value) => session.typeSignIn('place', value)} />
      <Field key={place} name={`name-${place}`} label={say(`name.${place}`)} hint={say('name.hint')} problem={isWrong ? say(`name.${place}.wrong`) : undefined} value={name} onChange={(value) => session.typeSignIn('name', value)} />
      <PutIt link={link} />
    </Section>
  );
}

/** Why the last check did not go well. `unfinished` has the sentence of its reason, because it was not drawn. */
function Failed({ link: { shown, said } }) {
  const { t } = useInterface();
  const say = useSay();
  if (!shown) return null;
  if (shown === 'pasted') return <Message id="key-pasted" role="alert" tone="warning" body={<><Words strong>{say('pasted')}</Words><Words>{say('pasted.gone')}</Words></>} />;
  const { place, name } = splitKey(said.key);
  const { reason, detail } = said.last;
  const text = shown === 'unfinished' ? t(detail ? `task.write.detail.${detail}` : `task.write.reason.${reason}`) : say(shown === 'missing' ? `missing.${place}` : `${shown}.text`, { name, site: said.site });
  return <PageState id="link-not-made" kind="error" level={2} title={say(`${shown}.title`)} kept={say(`${shown}.kept`)}>{text}</PageState>;
}

function Side() {
  const say = useSay();
  return (
    <Panel as="side">
      <Section id="no-key-yet" title={say('create')}>
        <Numbers texts={[say('create.open'), say('create.expires'), say('create.copy')]} />
        <OpenAtlassian />
        <Words quiet small>{say('create.kind')}</Words>
      </Section>
      <Section id="remembers" title={say('keeps')}>
        <List kind="bullets" items={['email', 'name', 'site', 'time'].map((what) => ({ key: what, content: <Words>{say(`keeps.${what}`)}</Words> }))} />
        <Words quiet small>{say('keeps.where')}</Words>
      </Section>
    </Panel>
  );
}

/** What takes the place of the form while it cannot be filled in. */
function Checking({ site }) {
  const { session } = useInterface();
  const say = useSay();
  return (
    <>
      <PageState id="checking" kind="loading" level={2} title={say('checking', { site })} actions={<Button id="stop-check" onPress={session.stopJira}>{say('checking.stop')}</Button>} />
      <Message id="store-may-ask" tone="info">{say('checking.store')}</Message>
    </>
  );
}

function OnWindows() {
  const { session } = useInterface();
  const say = useSay();
  return (
    <Section id="not-here" title={say('windows.title')} badge={<Badge tone="neutral">{say('windows.badge')}</Badge>}>
      <Words>{say('windows.why')}</Words><Words>{say('windows.others')}</Words>
      <Row><Button id="to-connections" primary onPress={() => session.show('connect')}>{say('to-connections')}</Button></Row>
    </Section>
  );
}

/** The file of the project has to say where: the site first, and the project of Jira. */
function NotSaid({ what }) {
  const say = useSay();
  const toField = useConfigField();
  return (
    <Section id="not-said" title={say(`no-${what}.title`)} badge={<Badge tone="neutral">{say(`no-${what}.badge`)}</Badge>}>
      <Words>{say(`no-${what}.why`)}</Words>
      <Row><Button id="write-where" primary onPress={() => toField(`tracker.${what}`)}>{say(`no-${what}.do`)}</Button></Row>
      <Words quiet small>{say(`no-${what}.file`, { file: DELIVERY_FILE })}</Words>
    </Section>
  );
}

function NoProgram() {
  const { session } = useInterface();
  const say = useSay();
  return (
    <>
      <PageState id="link-not-made" kind="error" level={2} title={say('program.title')} kept={say('program.kept')}
        actions={<><Button id="to-plugins" primary onPress={() => session.show('plugins')}>{say('program.open')}</Button><Button id="check-link" starts={STARTS.check} onPress={session.checkJira}>{say('linked.again')}</Button></>}>
        {say('program.text', { plugin: PLUGIN_NAME })}
      </PageState>
      <Section id="in-claude" title={say('program.claude')}><Words>{say('program.type')}</Words>{PLUGIN_COMMANDS.map((line) => <Code key={line} framed>{line}</Code>)}</Section>
    </>
  );
}

const NOT_SAID = { none: 'site', 'no-site': 'site', 'no-project': 'project' };

function Step({ link }) {
  const { session } = useInterface();
  const say = useSay();
  const { said, form, shown, checking } = link;
  if (said.state === 'not-on-windows') return <OnWindows />;
  if (said.state !== 'found') return <NotSaid what={NOT_SAID[said.state]} />;
  if (checking) return <Checking site={said.site} />;
  if (shown === 'program') return <NoProgram />;
  const [first] = problemsOfForm(form);
  return (
    <>
      <Failed link={link} />
      <Panels>
        <Panel as="main">
          <Account link={link} />
          <KeyName link={link} />
          <Next id="connect-link" text={say(shown && shown !== 'pasted' ? 'again' : 'do')} explain={say('do.explain')} why={first && say(`first.${first}`)} starts={STARTS.save} onPress={session.connectJira} />
        </Panel>
        <Side />
      </Panels>
    </>
  );
}

/** While Jira is asked there is only that. */
export const Connect = ({ link }) => <><Step link={link} />{!link.checking && <Others link={link} />}</>;
