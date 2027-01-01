import { PAGE_IDS } from '../../core/about.mjs';
import { spokenVersion } from '../../core/update/version.mjs';
import { when } from '../../core/when.mjs';
import { Button, Code, Facts, List, Panel, Panels, Pieces, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** What the app did, kept on this computer only: how each operation ended, and nothing about the project. */
function Log() {
  const { t, session, state: { log, settings: { language } } } = useInterface();
  const entry = ({ at, operation, outcome, reason }, i) => ({
    key: `${at}-${i}`, data: { log: outcome },
    content: <><Words>{`${t(`log.${operation}`)}: ${t(`log.${outcome}`)}`}</Words><Words quiet>{when(at, language, 'exact')}</Words>{reason && <Code>{reason}</Code>}</>,
  });
  return (
    <Section id="log" focusable title={t('log.title')}>
      <Words>{t('log.explain')}</Words>
      {log.length === 0 && <Words quiet>{t('log.empty')}</Words>}
      {log.length > 0 && <Button id="clear-log" onPress={session.clearLog}>{t('log.clear')}</Button>}
      {log.length > 0 && <List kind="lines" items={log.map(entry)} />}
    </Section>
  );
}

export default function AboutScreen() {
  const { t, session, state: { about, version, openNotices } } = useInterface();
  return (
    <Panels>
      <Panel as="main">
        <Section id="links" title={t('about.links')}>
          <Words quiet>{t('about.links.explain')}</Words>
          {PAGE_IDS.map((id) => <Button key={id} id={`about-${id}`} onPress={() => session.openAddress(id)}>{t(`about.${id}`)}</Button>)}
          <Button id="about-contributors" onPress={() => session.show('contributors')}>{t('about.contributors')}</Button>
        </Section>
        <Section id="notices" title={t('about.notices')}>
          <Words>{t('about.notices.explain')}</Words>
          {about && <Button id="toggle-notices" expanded={openNotices} onPress={session.toggleNotices}>{t(openNotices ? 'about.notices.hide' : 'about.notices.show')}</Button>}
          {!about && <Words>{t('about.notices.missing')}</Words>}
          {about && openNotices && <Code framed>{about.notices}</Code>}
        </Section>
        <Log />
      </Panel>
      <Panel as="side">
        <Section id="facts" title={t('about.facts')}>
          <Words>{t('about.independent')}</Words>
          <Facts pairs={[[t('about.version'), spokenVersion(version).number], [t('about.licence'), t('about.licence.name')]]} />
        </Section>
        <Pieces place="about" />
      </Panel>
    </Panels>
  );
}
