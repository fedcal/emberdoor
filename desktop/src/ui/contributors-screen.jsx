import { Button, List, Message, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';

export function ContributorsScreen() {
  const { t, session, state: { contributors, settings } } = useInterface();
  if (!contributors) return <Message tone="warning">{t('contributors.unreadable')}</Message>;
  if (contributors.newer) return <Message tone="info">{t('contributors.newer')}</Message>;
  const person = ({ id, name, did, page }) => ({
    key: id, data: { contributor: id },
    content: (
      <>
        <Words strong>{name}</Words>
        <Words>{did[settings.language]}</Words>
        {page && <Button id={`contributor-${id}`} name={t('contributors.open.name', { name })} onPress={() => session.openAddress(id)}>{t('contributors.open')}</Button>}
      </>
    ),
  });
  return (
    <>
      {contributors.fixture && <Message tone="info">{t('contributors.fixture')}</Message>}
      <Words>{t('contributors.explain')}</Words>
      <List kind="lines" items={contributors.people.map(person)} />
    </>
  );
}
