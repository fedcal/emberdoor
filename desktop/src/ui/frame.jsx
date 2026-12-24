/** What is around every page: the header with the choices and the pages, the foot, and the line that says what is going on. */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LANGUAGES, THEMES } from '../core/preferences.mjs';
import { inPlace } from '../core/part.mjs';
import { languageName } from '../locales/index.mjs';
import { Button, Heading, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';
import { styles } from './theme.mjs';


function SkipLink() {
  const { t, session, colour } = useInterface();
  const [shown, setShown] = useState(false);
  return (
    <Pressable role="link" id="skip" onPress={() => session.moveTo('title')} onFocus={() => setShown(true)} onBlur={() => setShown(false)}
      style={[styles.skip, shown && styles.skipShown, { backgroundColor: colour('surface-raised') }]}>
      <Text style={[styles.skipText, { color: colour('text-link') }]}>{t('app.skip')}</Text>
    </Pressable>
  );
}

function Preference({ name, options }) {
  const { t, session, state, platform, colour } = useInterface();
  return (
    <View style={styles.choice}>
      <Words id={`${name}-label`} label>{t(`app.${name}`)}</Words>
      <platform.Select id={name} labelledBy={`${name}-label`} value={state.settings[name]} options={options} onChange={(value) => session.changeSetting(name, value)} colour={colour} />
    </View>
  );
}

/** What the parts that draw in this place have to show. */
export function Pieces({ place }) {
  const { parts, screens } = useInterface();
  return inPlace(parts, place).map((id) => { const Piece = screens[id]; return <Piece key={id} />; });
}

function Pages({ place, label }) {
  const { t, session, state, parts } = useInterface();
  const page = (view) => <Button key={view} id={`view-${view}`} tab meaning={{ current: view === state.view }} onPress={() => session.show(view)}>{t(`${view}.view`)}</Button>;
  return <View role="navigation" aria-label={label} style={styles.nav}>{inPlace(parts, place).map(page)}</View>;
}

function Header() {
  const { t, colour } = useInterface();
  return (
    <View role="banner" style={[styles.header, { backgroundColor: colour('surface-sunken'), borderBottomColor: colour('border-default') }]}>
      <View style={styles.bar}>
        <Words strong>{t('app.name')}</Words>
        <View style={styles.choices}>
          <Preference name="language" options={LANGUAGES.map((value) => ({ value, language: value, text: languageName(value) }))} />
          <Preference name="theme" options={THEMES.map((value) => ({ value, text: t(`app.theme.${value}`) }))} />
        </View>
      </View>
      <Pages place="main" label={t('app.views')} />
    </View>
  );
}

function Footer() {
  const { t, session, colour } = useInterface();
  return (
    <View role="contentinfo" style={[styles.footer, { backgroundColor: colour('surface-sunken'), borderTopColor: colour('border-default') }]}>
      <Pages place="more" label={t('app.more')} />
      <Pieces place="foot" />
      <Button id="author" onPress={() => session.openAddress('author')}>{t('about.author')}</Button>
    </View>
  );
}

/** Always there, and empty when there is nothing to say: a reader announces a change, not a new element. */
function StatusLine() {
  const { t, state: { status }, colour } = useInterface();
  const look = status && [styles.statusShown, { backgroundColor: colour('surface-overlay'), borderTopColor: colour('border-strong') }];
  return <View role="status" id="status" aria-live="polite" style={[styles.status, look]}>{status && <Words>{t(status.key, status.values)}</Words>}</View>;
}

/** The status line is beside the part that scrolls, so it covers nothing. */
export function PageFrame({ title, children }) {
  const { platform, state, colour } = useInterface();
  return (
    <View style={[styles.window, { backgroundColor: colour('surface-default') }]}>
      <ScrollView id="page" aria-busy={state.busy} style={styles.page} contentContainerStyle={styles.pageBody} {...platform.semantics({ focusable: true })}>
        <SkipLink />
        <Header />
        <View role="main" style={styles.main}>
          <Heading level={1} id="title" focusable>{title}</Heading>
          {children}
        </View>
        <Footer />
      </ScrollView>
      <StatusLine />
    </View>
  );
}
