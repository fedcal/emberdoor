/** The way from any page to a field of the configuration of the project. */
import { useInterface } from './platform.mjs';

/** `(field)` opens the configuration at that field. The difference takes the place of the form, so it is closed first: what was typed stays. */
export function useConfigField() {
  const { session, state: { form } } = useInterface();
  return async (field) => {
    if (form?.review) session.closeReview();
    await session.show('config');
    session.moveTo(field);
  };
}
