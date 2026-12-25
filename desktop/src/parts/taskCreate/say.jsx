/** The texts of this part name the platform that they are about. Here its name is a value of each of them, so that none can forget it. */
import { PLATFORM_NAMES } from '../../core/tasks/write-dialog.mjs';
import { useInterface } from '../../ui/platform.mjs';

export function useSay(provider) {
  const all = useInterface();
  const platform = PLATFORM_NAMES[provider] ?? '';
  return { ...all, t: (key, values) => all.t(key, { platform, ...values }) };
}
