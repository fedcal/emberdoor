export const commands = ({ about, settings, onSettings, project }) => ({
  'app.state': async () => ({ ...about, settings: settings.get(), project: project.describe() }),
  'settings.change': async (change) => {
    const next = await settings.change(change);
    onSettings(next);
    return next;
  },
});
