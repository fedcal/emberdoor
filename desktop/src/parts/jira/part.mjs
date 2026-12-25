import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/**
 * Under which name the person keeps the key for Jira, and with which email. No screen of the approved drawings asks for them yet, so
 * there is none here: the page of the connections only uses this part to know that the app can read Jira.
 */
export default definePart({ id: 'jira', words, commands: ['jira.read', 'jira.save', 'jira.forget'] });
