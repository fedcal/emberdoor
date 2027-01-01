/** What is around every page: the light behind it, the navigation, the title, the notice and the foot. */
import { spokenVersion } from '../core/update/version.mjs';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { inPlace } from '../core/part.mjs';
import { Button, FootButton } from './controls.jsx';
import { Bar, useShown } from './loading.jsx';
import { Navigation, waitingIn } from './navigation.jsx';
import { useInterface } from './platform.mjs';
import { Heading, Words } from './text.jsx';
import { placeLight } from './theme.mjs';
import { FullScreenButton, ZoomControl } from './window-size.jsx';

/** The field of light. The copper one is lit only while something waits for the person. */
function Field() {
  const { platform, state, parts, lights, styles } = useInterface();
  const size = useWindowDimensions();
  const calls = waitingIn(parts, state) > 0;
  return (
    <View aria-hidden style={styles.lights}>
      {lights.map(({ kind, colour, light }, i) => (kind !== 'calling' || calls) && <platform.Light key={i} colour={colour} place={placeLight(light, size)} />)}
    </View>
  );
}

function SkipLink() {
  const { t, session, colour, styles } = useInterface();
  const [shown, setShown] = useState(false);
  return (
    <Pressable role="link" id="skip" onPress={() => session.moveTo('title')} onFocus={() => setShown(true)} onBlur={() => setShown(false)} style={[styles.skip, shown && styles.skipShown]}>
      <Text style={[styles.label, styles.underlined, { color: colour('text-link') }]}>{t('app.skip')}</Text>
    </Pressable>
  );
}

/** What the parts that draw in this place have to show. */
export function Pieces({ place }) {
  const { parts, screens } = useInterface();
  return inPlace(parts, place).map((id) => { const Piece = screens[id]; return <Piece key={id} />; });
}

function Foot() {
  const { t, session, state, styles, widthClass } = useInterface();
  return (
    <View role="contentinfo" id="foot" style={styles.foot}>
      <View style={styles.footSide}><Pieces place="foot" /></View>
      <View style={styles.footSide}>
        <ZoomControl id="zoom" />
        <FullScreenButton id="full-screen" />
        {/* The About page has the version too. */}
        {state.version !== '' && widthClass !== 'narrow' && <Words small>{t('app.version', { version: spokenVersion(state.version).number })}</Words>}
        <FootButton id="author" onPress={() => session.openAddress('author')}>{t('about.author')}</FootButton>
      </View>
    </View>
  );
}

/**
 * Always there, and empty when there is nothing to say: a reader announces a change, not a new element. It stays until
 * it is closed. A reader says all of it at each change, so what was done is heard again with what ended after it.
 *
 * Work that goes on has its bar here, unless the page shows the same work with a bar of its own (loading.jsx): then it
 * is not drawn a second time, and its sentence stays here for a reader only.
 */
function Notice() {
  const { t, session, state: { status }, styles } = useInterface();
  const loading = [...new Set(useShown().map(({ text }) => text))];
  const said = [status?.beside, status].filter(Boolean).map(({ key, values }) => t(key, values));
  const going = status?.waiting ? said.at(-1) : null;
  const drawn = said.filter((text) => text !== going || !loading.includes(text));
  const unseen = loading.filter((text) => !drawn.includes(text));
  return (
    <View style={[styles.notice, drawn.length > 0 && styles.noticeShown]}>
      <View style={[styles.noticeWords, styles.noticeWork]}>
        <View role="status" id="status" aria-live="polite">{drawn.map((text) => <Words key={text} free>{text}</Words>)}{unseen.map((text) => <Words key={text} style={styles.unseen}>{text}</Words>)}</View>
        {drawn.includes(going) && <Bar label={going} />}
      </View>
      {status && !status.waiting && <Button id="close-notice" onPress={() => session.closeNotice()}>{t('app.close')}</Button>}
    </View>
  );
}

/** Nothing covers the page: the notice and the foot are under what scrolls, and the navigation beside it. */
export function PageFrame({ title, lead, children }) {
  const { platform, state, moves, styles } = useInterface();
  useEffect(() => { if (moves) platform.enter('content'); }, [platform, moves, state.view]);
  return (
    <View style={styles.window}>
      <Field />
      <SkipLink />
      <View style={styles.body}>
        <Navigation />
        <ScrollView id="page" aria-busy={state.busy} style={styles.page} contentContainerStyle={styles.pageBody} {...platform.semantics({ focusable: true })}>
          <View role="main" id="content" style={styles.content}>
            <View style={styles.headWords}><Heading level={1} id="title" focusable>{title}</Heading>{lead && <Words quiet>{lead}</Words>}</View>
            {children}
          </View>
        </ScrollView>
      </View>
      <Notice />
      <Foot />
    </View>
  );
}
