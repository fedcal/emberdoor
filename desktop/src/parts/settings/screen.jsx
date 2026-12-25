/** The choices about the app itself. Each is saved when it is taken, so there is no button to save. */
import { CHOICES } from '../../core/preferences.mjs';
import { languageName } from '../../locales/index.mjs';
import { Choice, FullScreenButton, Link, Panel, Panels, Pieces, Row, Section, Words, ZoomControl } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

function Preference({ name, hint }) {
  const { t, session, state } = useInterface();
  const options = CHOICES[name].map((value) => (name === 'language' ? { value, language: value, text: languageName(value) } : { value, text: t(`settings.${name}.${value}`) }));
  return <Choice inSight name={name} label={t(`settings.${name}`)} hint={hint && t(`settings.${name}.hint`)} value={state.settings[name]} options={options} onChange={(value) => session.changeSetting(name, value)} />;
}

export default function Settings() {
  const { t, session } = useInterface();
  return (
    <Panels>
      <Panel as="half">
        <Section id="settings-look" title={t('settings.look')} fill>
          <Preference name="theme" />
          <Preference name="density" hint />
          <Preference name="language" />
        </Section>
      </Panel>
      <Panel as="half">
        <Section id="settings-ease" title={t('settings.ease')} fill>
          <Words quiet small>{t('settings.ease.explain')}</Words>
          <Preference name="transparency" hint />
          <Preference name="contrast" />
          <Preference name="motion" />
        </Section>
      </Panel>
      <Panel as="half">
        <Section id="settings-size" title={t('settings.size')} fill>
          <Words>{t('settings.size.explain')}</Words>
          <Row><ZoomControl id="settings-zoom" usual /><FullScreenButton id="settings-full-screen" edged /></Row>
        </Section>
      </Panel>
      <Panel as="half">
        <Section fill id="settings-not-here" title={t('settings.not-here')}>
          <Words>{t('settings.not-here.explain')}</Words>
          <Link id="settings-config" onPress={() => session.show('config')}>{t('settings.open-config')}</Link>
        </Section>
      </Panel>
      <Pieces place="settings" />
    </Panels>
  );
}
