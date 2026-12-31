export const allowed: Record<State, State[]> = {
  open: ['authorised', 'failed'],
  authorised: ['captured', 'failed'],
  captured: [],
  failed: ['open'],
};
