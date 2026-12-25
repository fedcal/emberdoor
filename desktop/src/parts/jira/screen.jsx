import { useInterface } from '../../ui/platform.mjs';
import { Message } from '../../ui/kit.jsx';
import { Connect } from './connect.jsx';
import { Gone, Linked } from './linked.jsx';

/** Screens E-48 (connecting) and E-49 (connected, and disconnected). Nothing is asked of Jira by showing them. */
export default function JiraScreen() {
  const { t, state: { jiraLink } } = useInterface();
  if (!jiraLink) return null;
  if (jiraLink.said.state === 'failed') return <Message id="link-failed" tone="warning">{t(`error.${jiraLink.said.error}`)}</Message>;
  if (jiraLink.view === 'gone') return <Gone was={jiraLink.gone} platform={jiraLink.said.platform} />;
  return jiraLink.view === 'linked' ? <Linked link={jiraLink} /> : <Connect link={jiraLink} />;
}
