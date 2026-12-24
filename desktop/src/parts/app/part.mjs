import { definePart } from '../../core/part.mjs';

/** What every page needs. It draws nothing, and its texts are the shared ones of src/locales. */
export default definePart({ id: 'app', commands: ['app.state', 'settings.change'] });
