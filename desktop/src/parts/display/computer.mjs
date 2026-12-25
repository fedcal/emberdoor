import { CommandError } from '../../core/command-error.mjs';

/** What is asked is checked by the control of the window (src/main/window.mjs), the only one that changes it. */
export const commands = ({ appWindow }) => ({
  'display.read': async () => appWindow.read(),
  'display.change': async (request) => {
    const state = appWindow.change(request);
    if (!state) throw new CommandError('unexpected');
    return state;
  },
});
