/** How large everything is, and full screen. The window decides them (src/parts/display); these only ask and show. */
import { View } from 'react-native';
import { USUAL_ZOOM } from '../core/zoom.mjs';
import { FootButton } from './controls.jsx';
import { useInterface } from './platform.mjs';
import { Words } from './text.jsx';

/** `usual` adds the way back to the usual size, when it is another one. */
export function ZoomControl({ id, usual }) {
  const { t, platform, styles } = useInterface();
  const { zoom, zooms } = platform.useWindowState();
  const button = (change, name, sign, last) => <FootButton id={`${id}-${change}`} name={t(name)} unavailable={zoom === last} onPress={() => platform.changeWindow({ zoom: change })}>{sign}</FootButton>;
  return (
    <>
      <View role="group" aria-label={t('display.group')} style={styles.zoom}>
        {button('out', 'display.smaller', '−', zooms[0])}
        <View aria-live="polite"><Words small strong style={styles.zoomNow}>{`${zoom}%`}</Words></View>
        {button('in', 'display.larger', '+', zooms.at(-1))}
      </View>
      {usual && <FootButton id={`${id}-reset`} edged unavailable={zoom === USUAL_ZOOM} onPress={() => platform.changeWindow({ zoom: 'reset' })}>{t('display.usual')}</FootButton>}
    </>
  );
}

/** The same button goes in and comes out, and stays in the foot, which never scrolls away. */
export function FullScreenButton({ id, edged = false }) {
  const { t, platform } = useInterface();
  const { fullScreen } = platform.useWindowState();
  return <FootButton id={id} edged={edged || fullScreen} onPress={() => platform.changeWindow({ fullScreen: !fullScreen })}>{t(fullScreen ? 'display.leave' : 'display.full')}</FootButton>;
}
