import { isListedPlatform } from '../../core/tasks/approvers-file.mjs';
import { PLATFORM_NAMES } from '../../core/tasks/write-dialog.mjs';
import { Badge, Button, Code, Difference, ExampleNote, Facts, List, Message, OpenProject, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line, NextBand, PageState, TickList } from '../../ui/task-pieces.jsx';

const callOf = (t, row) => (row.listed ? row.name ?? row.login : t('taskApprovers.unlisted', { id: row.id }));
const bullets = (t, keys) => <List kind="bullets" items={keys.map((key) => ({ key, content: <Words>{t(key)}</Words> }))} />;

/** What the choice means, said before it is saved. `count`: the approvers of another platform, who stay in the file. */
function meaning({ rows, chosen, count = 0 }, t) {
  const names = chosen.approvers.map((id) => callOf(t, rows.find((row) => row.id === id)));
  if (chosen.members.length === 0) return ['neutral', t('taskApprovers.means.empty')];
  if (count > 0) {
    return names.length === 0 ? ['warning', t('taskApprovers.means.elsewhere', { count })] : ['info', t('taskApprovers.means.also', { names: names.join(', '), count })];
  }
  if (names.length === 0) return ['warning', t('taskApprovers.means.nobody')];
  if (chosen.members.length === 1) return ['info', t('taskApprovers.means.alone', { name: names[0] })];
  if (names.length === 1) return ['warning', t('taskApprovers.means.one', { name: names[0], count: chosen.members.length })];
  return ['success', t('taskApprovers.means.many', { names: names.join(', ') })];
}

/** With a list that was cut short, an account that is not in it may still be able to write. */
const unlistedSay = (isWhole) => (isWhole === false ? 'taskApprovers.unlisted.part' : 'taskApprovers.unlisted.say');

/** Whether the main branch was not read, so that nobody knows what counts now. */
const isUnread = ({ main }) => !['read', 'absent'].includes(main.state);
/** git here has no main branch of the platform, or an old one. Reading again does not help: a command does. */
const isUnnamed = ({ main }) => ['no-main-branch', 'main-branch-differs'].includes(main.state);

/** What the main branch says beside the file of the folder, as `[tone, key]`; null when there is nothing to tell. */
function mainSays({ exists, behind, main }) {
  if (behind) return ['warning', 'taskApprovers.behind'];
  if (isUnnamed({ main })) return ['unmeasured', 'taskApprovers.main.unnamed'];
  if (isUnread({ main })) return ['unmeasured', 'taskApprovers.main.unknown'];
  if (!exists) return null;
  if (main.state === 'absent') return ['info', 'taskApprovers.main.absent'];
  return main.says === 'same' ? null : ['warning', `taskApprovers.main.${main.says}`];
}

/** `again` is the way to read once more, where that can change something. */
function MainBranch({ page, again }) {
  const { t } = useInterface();
  const says = mainSays(page);
  if (!says) return null;
  const [tone, key] = says;
  const isStuck = page.behind || isUnread(page);
  return <Message id="approvers-main" tone={tone} body={<><Words>{t(key)}</Words>{isStuck && again && <Row>{again}</Row>}</>} />;
}

function Person({ row, chosen, isWhole }) {
  const { t, session } = useInterface();
  const [isIn, isOk] = [chosen.members.includes(row.id), chosen.approvers.includes(row.id)];
  const name = callOf(t, row);
  const now = [isIn && 'in', isOk && 'ok'].filter(Boolean);
  return (
    <Line title={row.me ? t('taskApprovers.you', { name }) : name} under={<Words quiet small>{row.listed ? t('taskApprovers.login', { login: row.login }) : t(unlistedSay(isWhole))}</Words>} end={(
      <TickList inRow id={`person-${row.id}`} label={name} chosen={now} onChange={(next) => session.tickApprover(row.id, { isIn: next.includes('in'), isOk: next.includes('ok') })}
        items={[{ id: 'in', label: t('taskApprovers.in') }, { id: 'ok', label: t('taskApprovers.ok') }]} />
    )} />
  );
}

function Group({ page, chosen }) {
  const { t, session } = useInterface();
  const [tone, say] = meaning({ rows: page.rows, chosen, count: page.otherApprovers }, t);
  const again = <Button id="read-approvers" starts="taskApprovers.read" onPress={session.readApproversAgain}>{t('taskApprovers.again')}</Button>;
  return (
    <Section id="approvers-group" title={t('taskApprovers.group')}>
      <MainBranch page={page} again={page.people.state === 'read' ? again : null} />
      {page.people.state === 'read' ? (
        <>
          <Words quiet small>{`${t('taskApprovers.group.say')} ${t(page.exists ? 'taskApprovers.group.file' : 'taskApprovers.group.new')}`}</Words>
          <List kind="lines" items={page.rows.map((row) => ({ key: row.id, content: <Person row={row} chosen={chosen} isWhole={page.people.isWhole} /> }))} />
          {page.people.isWhole === false && <Message tone="warning">{t('taskApprovers.group.part')}</Message>}
          {page.others > 0 && <Words quiet small>{t('taskApprovers.group.others', { count: page.others })}</Words>}
          <Message id="approvers-means" tone={tone} role="status">{say}</Message>
        </>
      ) : (
        <PageState id="approvers-unknown" kind="unknown" title={t('taskApprovers.unknown')} actions={again} kept={t('taskApprovers.unknown.say')}>{t(`taskImport.reason.${page.people.reason}`, { platform: PLATFORM_NAMES.github })}</PageState>
      )}
    </Section>
  );
}

function Trial({ page }) {
  const { t, session } = useInterface();
  const { state, people } = page.trial;
  // The rows are accounts of GitHub: the same number on another platform is somebody else.
  const call = ({ provider, id }) => {
    if (!isListedPlatform(provider)) return t('taskApprovers.trial.elsewhere', { id, platform: PLATFORM_NAMES[provider] ?? provider });
    const row = page.rows.find((one) => one.id === id);
    return row ? callOf(t, row) : t('taskApprovers.unlisted', { id });
  };
  return (
    <Section id="approvers-trial" title={t('taskApprovers.trial')}>
      {state === 'read' && <List kind="lines" items={people.map((one) => ({ key: `${one.provider}-${one.id}`, content: <Line title={call(one)} end={[<Badge key="may" tone="success">{t('taskApprovers.trial.may')}</Badge>]} /> }))} />}
      {state === 'none' && <Message tone="warning">{t('taskApprovers.trial.nobody')}</Message>}
      {state === 'unknown' && <Message tone="unmeasured">{t('taskApprovers.trial.unknown')}</Message>}
      <Words quiet small>{t('taskApprovers.trial.from')}</Words>
      <Row><Button id="approvers-config" onPress={() => session.show('config')}>{t('taskApprovers.config')}</Button></Row>
    </Section>
  );
}

/** Why the file cannot be seen yet, the first thing to do about it before the others; null when it can. */
function whyNotSeen(page, chosen) {
  if (page.behind) return 'taskApprovers.see.behind';
  if (isUnnamed(page)) return 'taskApprovers.see.unnamed';
  if (isUnread(page)) return 'taskApprovers.see.held';
  if (page.people.state !== 'read') return 'taskApprovers.see.people';
  return chosen.members.length === 0 ? 'taskApprovers.see.first' : null;
}

function Form({ page, chosen }) {
  const { t, session } = useInterface();
  const why = whyNotSeen(page, chosen);
  return (
    <>
      <NextBand id="approvers-go" title={t('tasks.next')} say={t('taskApprovers.see.nothing')} why={why && t(why)}>
        <Button id="see-approvers" primary disabled={why !== null} meaning={{ describedBy: why ? 'approvers-go-why' : undefined }} starts="taskApprovers.preview" onPress={session.previewApprovers}>{t('taskApprovers.see')}</Button>
      </NextBand>
      <Panels>
        <Panel as="main">
          <Group page={page} chosen={chosen} />
          <Trial page={page} />
        </Panel>
        <Panel as="side">
          <Section id="approvers-what" title={t('taskApprovers.what')}>
            {bullets(t, ['taskApprovers.what.number', 'taskApprovers.what.lists'])}
            <Words quiet small>{t('taskApprovers.what.never')}</Words>
          </Section>
          <Section id="approvers-same" title={t('taskApprovers.same')}>{bullets(t, ['taskApprovers.same.rights', 'taskApprovers.same.send', 'taskApprovers.same.release'])}</Section>
        </Panel>
      </Panels>
    </>
  );
}

/** E-47 before saving: the file, and whose its numbers are. */
function Review({ page, chosen, review }) {
  const { t, session } = useInterface();
  const members = page.rows.filter(({ id }) => chosen.members.includes(id));
  return (
    <>
      <NextBand id="approvers-save" title={t('tasks.next')} say={t('taskApprovers.save.say')}>
        <Button id="save-approvers" primary starts="taskApprovers.save" onPress={session.saveApprovers}>{t('taskApprovers.save')}</Button>
      </NextBand>
      <Panels>
        <Panel as="main">
          {['other', 'damaged'].includes(page.main.says) && <MainBranch page={page} />}
          {chosen.approvers.length === 0 && <Message tone="warning">{meaning({ rows: page.rows, chosen, count: page.otherApprovers }, t)[1]}</Message>}
          <Section id="approvers-file" title={t(review.creates ? 'taskApprovers.file.new' : 'taskApprovers.file.changes')}>
            <Code framed>{`${review.folder}/tasks.json`}</Code>
            <Difference label={t('taskApprovers.file.new')} lines={review.lines} />
            <Row><Button id="leave-approvers" onPress={session.leaveApprovers}>{t('taskApprovers.back')}</Button></Row>
          </Section>
        </Panel>
        <Panel as="side">
          <Section id="approvers-numbers" title={t('taskApprovers.numbers')}>
            <Facts pairs={members.map((row) => [row.id, chosen.approvers.includes(row.id) ? t('taskApprovers.numbers.approves', { name: callOf(t, row) }) : callOf(t, row)])} />
            <Words quiet small>{t('taskApprovers.numbers.say')}</Words>
          </Section>
          <Section id="approvers-when" title={t('taskApprovers.when')}><Words>{t('taskApprovers.when.say')}</Words></Section>
        </Panel>
      </Panels>
    </>
  );
}

const lookedKey = ({ state, same }) => {
  if (state === 'read') return same ? 'there' : 'different';
  return state === 'absent' ? 'absent' : 'unknown';
};

/** Whether what was written counts already, as `[tone, key]`. A main branch that was not read is no "not yet". */
function countsNow(looked) {
  if (looked && lookedKey(looked) === 'unknown') return ['unmeasured', 'taskRules.unknown'];
  return looked?.same ? ['success', 'taskApprovers.says.yes'] : ['neutral', 'taskApprovers.says.not-yet'];
}

/** E-47 after saving: what is left for the person to do. */
function Stored({ page, chosen, looked }) {
  const { t, session } = useInterface();
  const names = (ids) => ids.map((id) => callOf(t, page.rows.find((row) => row.id === id))).join(', ');
  const count = page.otherApprovers ?? 0;
  const [tone, counts] = countsNow(looked);
  const here = chosen.approvers.length > 0 ? names(chosen.approvers) : null;
  const approve = count > 0
    ? t(here ? 'taskApprovers.says.also' : 'taskApprovers.says.elsewhere', { names: here, count })
    : here ?? t('taskApprovers.says.nobody');
  return (
    <>
      <Message id="approvers-written" tone="success" role="status">{t('taskApprovers.written', { folder: page.folder })}</Message>
      <NextBand id="approvers-look" title={t('tasks.next')} say={t(looked ? `taskApprovers.look.${lookedKey(looked)}` : 'taskApprovers.look.say')}>
        <Button id="look-approvers" primary starts="taskApprovers.look" onPress={session.lookApprovers}>{t('taskApprovers.look')}</Button>
      </NextBand>
      <Panels>
        <Panel as="main">
          <Section id="approvers-left" title={t('taskApprovers.left')}>
            <List kind="numbers" items={['commit', 'merge'].map((key) => ({ key, content: <Words>{t(`taskApprovers.left.${key}`)}</Words> }))} />
            <Words>{t('taskApprovers.left.say')}</Words>
          </Section>
          <Section id="approvers-after" title={t('taskApprovers.after')}>
            <Words>{t('taskApprovers.after.say')}</Words>
            <Row><Button id="approvers-rules" onPress={() => session.show('taskRules')}>{t('taskApprovers.after.go')}</Button></Row>
          </Section>
        </Panel>
        <Panel as="side">
          <Section id="approvers-says" title={t('taskApprovers.says')}>
            <Facts pairs={[
              [t('taskApprovers.says.group'), names(chosen.members)],
              [t('taskApprovers.says.approvers'), approve],
              [t('taskApprovers.says.counts'), <Badge key="counts" tone={tone}>{t(counts)}</Badge>],
            ]} />
          </Section>
        </Panel>
      </Panels>
    </>
  );
}

function Whole({ id, kind, word, title, say, children, kept }) {
  return <PageState id={id} kind={kind} word={word} level={2} title={title} kept={kept} actions={children}>{say}</PageState>;
}

function Body({ view }) {
  const { t, session } = useInterface();
  if (!view) return <Whole id="approvers-reading" kind="loading" title={t('taskApprovers.reading')} />;
  const { page, chosen, review, stored, refused, looked } = view;
  const again = <Button id="read-approvers" primary starts="taskApprovers.read" onPress={session.readApprovers}>{t('taskApprovers.again')}</Button>;
  if (page.state === 'no-platform') return <Whole id="approvers-none" kind="empty" title={t('taskApprovers.none')} say={t('taskApprovers.none.say')}><Button id="connect" primary onPress={() => session.show('connect')}>{t('taskApprovers.connect')}</Button></Whole>;
  if (page.state === 'failed') return <Whole id="approvers-failed" kind="error" title={t('taskApprovers.failed')} say={t(`error.${page.error}`)}>{again}</Whole>;
  if (page.state === 'unreadable') return <Whole id="approvers-unreadable" kind="error" title={t('taskApprovers.unreadable')} say={t('taskApprovers.unreadable.say', { folder: page.folder })}>{again}</Whole>;
  if (refused) {
    return (
      <Whole id="approvers-refused" kind="error" word={t('taskApprovers.refused.word')} title={t('taskApprovers.refused')} say={t('taskApprovers.refused.say', { folder: page.folder })} kept={t('taskApprovers.refused.kept')}>
        <Button id="read-approvers" primary starts="taskApprovers.read" onPress={session.readApproversAgain}>{t('taskApprovers.refused.again')}</Button>
      </Whole>
    );
  }
  if (stored) return <Stored page={page} chosen={chosen} looked={looked} />;
  if (review) return <Review page={page} chosen={chosen} review={review} />;
  return <Form page={page} chosen={chosen} />;
}

export default function ApproversScreen() {
  const { state: { project, example, taskApprovers } } = useInterface();
  if (example) return <ExampleNote />;
  if (!project) return <Panels><Panel as="main"><OpenProject /></Panel></Panels>;
  return <Body view={taskApprovers} />;
}
