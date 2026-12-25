/** What the reading of a project asks: the answers of the unit tests, as a `gh` gives them. */
import { ANSWERS } from '../../github.mjs';

export default Object.fromEntries(Object.entries(ANSWERS).map(([asked, body]) => [asked, { body }]));
