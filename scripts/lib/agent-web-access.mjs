/**
 * Web access of an Emberdoor agent (AUTHORING.md section 1.3): every agent can search the web and
 * open a source, so that what it states can be cited. Pure; Node standard library only.
 */
export const WEB_TOOLS = Object.freeze(['WebSearch', 'WebFetch']);

const names = (value) => (Array.isArray(value) ? value.map(String) : String(value ?? '').split(','))
  .map((t) => t.trim())
  .filter(Boolean);

/** The web tools an agent with this frontmatter cannot use; an empty list means it has both. */
export function missingWebTools({ tools, disallowedTools } = {}) {
  const allowed = names(tools);
  const denied = names(disallowedTools);
  const inherits = allowed.length === 0 || allowed.includes('*');
  return WEB_TOOLS.filter((t) => denied.includes(t) || !(inherits || allowed.includes(t)));
}
