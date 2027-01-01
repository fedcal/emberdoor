/** Where a person can go: beside the page, as icons with their word when there is less room, behind a button when there is little. */
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { inPlace } from '../core/part.mjs';
import { visible } from '../core/plain.mjs';
import { Button } from './controls.jsx';
import { useInterface } from './platform.mjs';
import { Heading, Icon, Words } from './text.jsx';

/** How many things wait for this person in all the parts. The number and the copper light come from the same place. */
export const waitingIn = (parts, state) => parts.reduce((sum, part) => sum + part.count(state), 0);

function Brand() {
  const { t, styles, widthClass } = useInterface();
  return (
    <View style={styles.brand}>
      <View aria-hidden style={styles.brandMark}><View style={styles.brandArch} /><View style={styles.brandBall} /></View>
      <Words strong small={widthClass === 'medium'}>{t('app.name')}</Words>
    </View>
  );
}

/** Whether the entry `id` is marked: true for the page that is shown, 'true' for the one that a page without an entry is reached from. */
const markOf = (id, view, parts) => id === view || (parts.some((part) => part.id === view && part.from === id) && 'true');

function Page({ part, onOpen }) {
  const { t, state, parts, platform, colour, styles } = useInterface();
  const [over, setOver] = useState(false);
  const { id, icon } = part;
  const current = markOf(id, state.view, parts);
  const count = part.count(state);
  return (
    <Pressable role="button" id={`view-${id}`} onPress={() => onOpen(id)} onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)}
      {...platform.semantics({ current })} style={({ pressed }) => [styles.nav, over && styles.navOver, pressed && styles.navDown, current && styles.navCurrent, current && over && styles.navCurrentOver]}>
      <Icon path={icon} />
      <Text style={[styles.navWords, current && styles.strong, { color: colour('text-default') }]}>{t(`${id}.view`)}</Text>
      {count > 0 && <View role="img" aria-label={t('app.waiting', { count })} style={styles.count}><Text aria-hidden style={[styles.countWords, { color: colour('text-on-accent') }]}>{count}</Text></View>}
    </Pressable>
  );
}

function Group({ place, onOpen }) {
  const { t, parts, styles, widthClass } = useInterface();
  const name = t(`app.group.${place}`);
  const ids = inPlace(parts, place);
  return (
    <View role="navigation" aria-label={name} style={styles.group}>
      {widthClass !== 'medium' && <Words hidden quiet style={styles.groupName}>{name}</Words>}
      {parts.filter(({ id }) => ids.includes(id)).map((part) => <Page key={part.id} part={part} onOpen={onOpen} />)}
    </View>
  );
}

const Groups = ({ onOpen }) => <><Group place="main" onOpen={onOpen} /><Group place="more" onOpen={onOpen} /></>;

/** Under the example it does not name the project: what the pages show is not the project's. */
function ProjectButton({ onOpen }) {
  const { t, session, state: { project, example }, styles } = useInterface();
  if (!project) return null;
  const name = example ? t('app.example') : visible(project.name);
  return (
    <View style={styles.group}>
      <Words hidden quiet style={styles.groupName}>{t('app.project')}</Words>
      <Button id="change-project" wide starts="project.choose" name={t('app.project.change', { name })} onPress={() => { onOpen?.(); session.chooseProject(); }}>{name}</Button>
    </View>
  );
}

function Rail() {
  const { session, styles, widthClass } = useInterface();
  return (
    <ScrollView style={styles.rail} contentContainerStyle={styles.railBody}>
      <Brand />
      {widthClass !== 'medium' && <ProjectButton />}
      <Groups onOpen={(view) => session.show(view)} />
    </ScrollView>
  );
}

function Strip() {
  const { t, session, platform, styles, glass } = useInterface();
  const [open, setOpen] = useState(false);
  const chosen = useRef(false);
  const close = () => setOpen(false);
  const go = (view) => { chosen.current = true; close(); session.show(view); };
  /** What closes gives the focus back to the button that opened it. When a page was chosen it belongs where that page took it. */
  const closed = () => { if (chosen.current) session.moveTo(session.getState().focus?.id ?? 'title'); chosen.current = false; };
  return (
    <View role="banner" style={styles.strip}>
      <Brand />
      <Button id="open-menu" expanded={open} onPress={() => setOpen(true)}>{t('app.menu')}</Button>
      <Modal visible={open} transparent animationType="none" onRequestClose={close} onDismiss={closed}>
        <ScrollView style={styles.veil} contentContainerStyle={styles.veilBody}>
          <View style={[styles.menuPanel, platform.glass(glass)]}>
            <View style={[styles.row, styles.apart]}><Heading level={2} id="menu-title">{t('app.menu')}</Heading><Button id="close-menu" onPress={close}>{t('app.close')}</Button></View>
            <ProjectButton onOpen={close} />
            <Groups onOpen={go} />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

export function Navigation() {
  const { widthClass } = useInterface();
  return widthClass === 'narrow' ? <Strip /> : <Rail />;
}
