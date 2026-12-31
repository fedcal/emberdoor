/**
 * What a set of pom.xml files says about the Java release they compile for. Node standard library only.
 * Maven is not started, so this reads what is declared: a parent that is not among the files, or a
 * profile, can change what is effective, and that is said and not guessed.
 *
 *   readPom(file)          { rel, id, parent, properties, config, profiles } or { rel, problem }.
 *   chainOf(pom, all)      { chain: [pom, its parents found among all], unread: parent id or null }.
 */

const KEYS = ['release', 'source', 'target'];

/** The elements of a document as { name, text, children }, or null when the tags do not close. */
export function tree(text) {
  const plain = text.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const root = { name: '', text: '', children: [] };
  const open = [root];
  let at = 0;
  for (const m of plain.matchAll(/<(\/?)([\w.:-]+)(?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*(\/?)>/g)) {
    const [tag, closing, name, selfClosed] = m;
    open.at(-1).text += plain.slice(at, m.index);
    at = m.index + tag.length;
    if (closing) {
      if (open.pop()?.name !== name || !open.length) return null;
    } else {
      const node = { name, text: '', children: [] };
      open.at(-1).children.push(node);
      if (!selfClosed) open.push(node);
    }
  }
  return open.length === 1 && root.children.length ? root : null;
}

export const child = (node, ...names) => names.reduce((n, name) => n?.children.find((c) => c.name === name), node);
export const value = (node) => node?.text.trim() || undefined;
const id = (node, inherited) => `${value(child(node, 'groupId')) ?? inherited ?? ''}:${value(child(node, 'artifactId')) ?? ''}`;

/** The compiler plugin settings of one <build> element. */
function compiler(build) {
  const plugins = [child(build, 'pluginManagement', 'plugins'), child(build, 'plugins')].flatMap((p) => p?.children ?? []);
  const configs = plugins.filter((p) => value(child(p, 'artifactId')) === 'maven-compiler-plugin')
    .flatMap((p) => [child(p, 'configuration'), ...(child(p, 'executions')?.children ?? []).map((e) => child(e, 'configuration'))]);
  return Object.fromEntries(configs.flatMap((c) => KEYS.map((k) => [k, value(child(c, k))]).filter(([, v]) => v)));
}

export function readPom({ rel, text }) {
  const project = child(tree(text) ?? { children: [] }, 'project');
  if (!project) return { rel, problem: `${rel} is not a POM it can read` };
  const parent = child(project, 'parent');
  const properties = Object.fromEntries((child(project, 'properties')?.children ?? []).map((p) => [p.name, p.text.trim()]));
  const inProfiles = (child(project, 'profiles')?.children ?? []).some((p) => Object.keys(compiler(child(p, 'build'))).length
    || (child(p, 'properties')?.children ?? []).some((x) => /^maven\.compiler\.(release|source|target)$/.test(x.name)));
  return {
    rel,
    project,
    id: id(project, value(child(parent, 'groupId'))),
    parent: parent ? id(parent) : null,
    properties,
    config: compiler(child(project, 'build')),
    profiles: inProfiles,
  };
}

export function chainOf(pom, all) {
  const chain = [pom];
  let at = pom;
  while (at.parent) {
    const next = all.find((p) => p.id === at.parent && !chain.includes(p));
    if (!next) return { chain, unread: at.parent };
    chain.push(next);
    at = next;
  }
  return { chain, unread: null };
}
