/** On E-48 and E-49: the sites that this app still remembers and that the project does not name. Each can be disconnected. */
import { splitKey } from '../../core/tasks/jira-link.mjs';
import { Button, Code, List, Message, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { Line } from '../../ui/task-pieces.jsx';
import { Clear, useSay } from './pieces.jsx';

function Other({ one, id }) {
  const { session } = useInterface();
  const say = useSay();
  const { site, email, key } = one;
  return (
    <Line title={<Code>{site}</Code>} under={<Words quiet small>{key ? say('others.with', { email, name: splitKey(key).name }) : say('others.unread')}</Words>}
      end={<Row><Button id={id} name={say('others.do.name', { site })} onPress={() => session.forgetOtherJira(one)}>{say('others.do')}</Button></Row>} />
  );
}

export function Others({ link: { said, otherGone } }) {
  const say = useSay();
  const others = said.others ?? [];
  if (others.length === 0 && !otherGone) return null;
  return (
    <Section id="other-sites" title={say('others')}>
      {otherGone && <Message id="other-gone" tone="success" body={<><Words strong>{say('others.gone', { site: otherGone.site })}</Words>{otherGone.key && <Clear was={otherGone} platform={otherGone.platform} />}<Words>{say('gone.revoke')}</Words></>} />}
      {others.length > 0 && <Words>{say('others.explain')}</Words>}
      {others.length > 0 && <List kind="lines" items={others.map((one, i) => ({ key: one.site, content: <Other one={one} id={`forget-other-${i + 1}`} /> }))} />}
    </Section>
  );
}
