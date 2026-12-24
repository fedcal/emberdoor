/** The zoom and full screen, for who does not use the menu or the keys. */
import { View } from 'react-native';
import { Button, Words } from './kit.jsx';
import { useInterface } from './platform.mjs';
import { styles } from './theme.mjs';
import { useWindow } from './window-state.mjs';

export function WindowControls() {
  const { t, platform } = useInterface();
  const { zoom, fullScreen } = useWindow();
  const ask = (request) => () => platform.changeWindow({ zoom: request });
  return (
    <View role="group" aria-label={t('zoom.group')} style={styles.row}>
      <Button id="zoom-out" onPress={ask('out')}>{t('zoom.smaller')}</Button>
      <View id="zoom" aria-live="polite"><Words>{t('zoom.now', { zoom })}</Words></View>
      <Button id="zoom-in" onPress={ask('in')}>{t('zoom.larger')}</Button>
      <Button id="zoom-reset" onPress={ask('reset')}>{t('zoom.usual')}</Button>
      <Button id="full-screen" onPress={() => platform.changeWindow({ fullScreen: !fullScreen })}>{t(fullScreen ? 'screen.leave' : 'screen.full')}</Button>
    </View>
  );
}

/** Beside the part that scrolls, so the way out can always be seen. */
export function FullScreenBar() {
  const { t, platform, session, colour } = useInterface();
  const { fullScreen } = useWindow();
  const leave = () => { platform.changeWindow({ fullScreen: false }); session.moveTo('page'); };
  if (!fullScreen) return null;
  return (
    <View style={[styles.statusShown, styles.row, { backgroundColor: colour('surface-overlay'), borderTopColor: colour('surface-overlay') }]}>
      <Button id="leave-full-screen" onPress={leave}>{t('screen.leave')}</Button>
    </View>
  );
}
