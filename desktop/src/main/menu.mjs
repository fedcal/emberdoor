/**
 * Zoom stays reachable from the keyboard (WCAG 2.2 SC 1.4.4). No entry opens a web page.
 *
 * The keys of the zoom are only shown here: `zoomKey` in src/core/zoom.mjs reads them, for every keyboard.
 */
export function menuTemplate(t, { platform, developerTools, zoom }) {
  const step = (request, key, accelerator) => ({ id: `zoom-${request}`, label: t(key), accelerator, registerAccelerator: false, click: (_item, _window, event) => { if (!event?.triggeredByAccelerator) zoom(request); } });
  const separator = { type: 'separator' };
  const view = [
    step('reset', 'menu.zoomReset', 'CmdOrCtrl+0'), step('in', 'menu.zoomIn', 'CmdOrCtrl+Plus'), step('out', 'menu.zoomOut', 'CmdOrCtrl+-'),
    separator, { role: 'togglefullscreen', label: t('menu.fullScreen'), accelerator: platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11' },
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
