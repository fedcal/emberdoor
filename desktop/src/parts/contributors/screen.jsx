import { dayOf } from '../../core/when.mjs';
import { Button, Frame, List, Message, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The pages of one account, each opened in the browser by its id. */
function Pages({ name, pages }) {
  const { t, session } = useInterface();
  return pages.map(({ id, kind }) => <Button key={id} id={`open-${id}`} name={t(`contributors.${kind}.name`, { name })} onPress={() => session.openAddress(id)}>{t(`contributors.${kind}`)}</Button>);
}

export default function ContributorsScreen() {
  const { t, state: { contributors, settings: { language } } } = useInterface();
  if (!contributors) return <Message tone="warning">{t('contributors.unreadable')}</Message>;
  if (contributors.newer) return <Message tone="info">{t('contributors.newer')}</Message>;
  const person = ({ id, name, did, since, isCreator, pages }) => ({
    key: id, data: { contributor: id },
    content: (
      <>
        <Words strong>{name}</Words>
        {isCreator && <Words>{t('contributors.creator')}</Words>}
        <Words>{did.map((kind) => kind[language] ?? kind.en).join(', ')}</Words>
        {since !== '' && <Words quiet>{t('contributors.since', { date: dayOf(since, language) })}</Words>}
        <Pages name={name} pages={pages} />
      </>
    ),
  });
  const automation = ({ id, name, pages }) => ({ key: id, content: <><Words strong>{name}</Words><Pages name={name} pages={pages} /></> });
  return (
    <>
      {contributors.fixture && <Message tone="info">{t('contributors.fixture')}</Message>}
      <Frame><List kind="lines" items={contributors.people.map(person)} /></Frame>
      {contributors.automations.length > 0 && <Section id="automations" title={t('contributors.automations')}><List kind="lines" items={contributors.automations.map(automation)} /></Section>}
    </>
  );
}
