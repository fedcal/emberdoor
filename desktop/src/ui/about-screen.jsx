import { Button, Code, Facts, Section, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';

export function AboutScreen() {
  const { t, session, state: { about, version, openNotices } } = useInterface();
  return (
    <>
      <Words>{t('about.independent')}</Words>
      <Facts pairs={[[t('about.version'), version], [t('about.licence'), t('about.licence.name')]]} />
      <Button id="about-author" onPress={() => session.openAddress('author')}>{t('about.author')}</Button>
      <Button id="about-source" onPress={() => session.openAddress('source')}>{t('about.source')}</Button>
      <Section id="notices" title={t('about.notices')}>
        <Words>{t('about.notices.explain')}</Words>
        {about && <Button id="toggle-notices" expanded={openNotices} onPress={session.toggleNotices}>{t(openNotices ? 'about.notices.hide' : 'about.notices.show')}</Button>}
        {!about && <Words>{t('about.notices.missing')}</Words>}
        {about && openNotices && <Code framed>{about.notices}</Code>}
      </Section>
    </>
  );
}
