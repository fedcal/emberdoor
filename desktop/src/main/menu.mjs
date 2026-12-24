/** Zoom stays reachable from the keyboard (WCAG 2.2 SC 1.4.4). No entry opens a web page. */
export function menuTemplate(t, { platform, developerTools }) {
  const separator = { type: 'separator' };
  const view = [
    { role: 'resetZoom', label: t('menu.zoomReset') }, { role: 'zoomIn', label: t('menu.zoomIn') }, { role: 'zoomOut', label: t('menu.zoomOut') },
    separator, { role: 'togglefullscreen', label: t('menu.fullScreen') },
    ...(developerTools ? [separator, { role: 'reload' }, { role: 'toggleDevTools' }] : []),
  ];
  const edit = ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map((role) => ({ role, label: t(`menu.${role}`) }));
  return [
    platform === 'darwin' ? { role: 'appMenu' } : { label: t('menu.file'), submenu: [{ role: 'quit', label: t('menu.quit') }] },
    { label: t('menu.edit'), submenu: edit },
    { label: t('menu.view'), submenu: view },
    ...(platform === 'darwin' ? [{ role: 'windowMenu', label: t('menu.window') }] : []),
  ];
}
