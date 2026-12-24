/**
 * `{ zoom, zooms, fullScreen, widthClass }`, for the screens to follow. `widthClass` is `narrow`, `medium` or
 * `wide`, and counts the zoom: a wide window at 200% has room for less.
 */
import { useWindowDimensions } from 'react-native';
import { widthClassOf } from '../core/window-rules.mjs';
import { useInterface } from './platform.mjs';

export function useWindow() {
  const { platform } = useInterface();
  const { width } = useWindowDimensions();
  return { ...platform.useWindowState(), widthClass: widthClassOf(width) };
}
