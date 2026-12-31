/**
 * The packages of a robot workspace, the platform release they target and the quality level each declares
 * (REQ-CONS-IND-051, -054). Node standard library only. Dates come from data/ros-releases.json, never from memory.
 */
import { full, own, read, under, withoutComments } from './common.mjs';

const tagText = (xml, tag) => new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1].trim() ?? '';
const DEPENDS = /<(depend|build_depend|exec_depend|build_export_depend|buildtool_depend|run_depend)\b[^>]*>\s*([\w.-]+)\s*<\/\1>/g;
export const packageOf = (raw, file) => {
  const xml = raw.replace(/<!--[\s\S]*?-->/g, '');
  return { file, dir: file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '', name: tagText(xml, 'name'), version: tagText(xml, 'version'), licence: tagText(xml, 'license'), maintainer: tagText(xml, 'maintainer'), depends: [...new Set([...xml.matchAll(DEPENDS)].map((m) => m[2]))] };
};

/** Where a project says which distribution it builds on. */
const SAYS = [
  ['**/{Dockerfile,Containerfile}*', /\b(?:ros|osrf\/ros|ros-core|ros-base|ghcr\.io\/[\w./-]*ros[\w./-]*):([a-z]+)\b/g],
  ['**/{docker-compose,compose}*.{yml,yaml}', /\b(?:ros|osrf\/ros):([a-z]+)\b/g],
  ['.github/workflows/*.{yml,yaml}', /\b(?:ros[_-]distro(?:ribution)?|required-ros-distributions|target-ros2-distro|ROS_DISTRO)["']?\s*:\s*\[?\s*["']?([a-z]+)/gi],
  ...['**/.devcontainer/*.json', '**/*.sh', '**/*.env', '**/.env', '**/pixi.toml', '**/.gitlab-ci.yml'].map((g) => [g, /(?:\/opt\/ros\/|\bROS_DISTRO["']?\s*[=:]\s*["']?|\bros:)([a-z]+)\b/g]),
];

export function distributions(project, base = '') {
  const { kit } = project;
  const found = new Map();
  const searched = [];
  for (const [glob, re] of SAYS) {
    for (const f of own(under(kit.files(project.root, [glob]).files, base))) {
      searched.push(f);
      const text = withoutComments(read(project, f) ?? '', /\.json$/.test(f) ? f : 'x.py');
      for (const m of text.matchAll(re)) if (!found.has(m[1].toLowerCase())) found.set(m[1].toLowerCase(), f);
    }
  }
  return { found: [...found].map(([id, file]) => ({ id, file })), searched: [...new Set(searched)] };
}

const lastDay = (d) => (/^\d{4}-\d{2}$/.test(d) ? new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10) : d);
export function releaseStatus(id, data, today) {
  const row = data.distributions.find((d) => d.id === id);
  if (!row) return { state: 'undetermined' };
  return { state: lastDay(row.endOfLife) < today ? 'ended' : 'maintained', name: row.name, endOfLife: row.endOfLife };
}

const LEVEL = /\bquality\s+(?:level|category)\s*:?\s*\**\s*([1-5])\b/i;
function quality(project, pkg) {
  const prefix = pkg.dir ? `${pkg.dir}/` : '';
  for (const f of project.kit.files(project.root, [`${prefix}{QUALITY_DECLARATION,Quality_Declaration,quality_declaration}.{md,rst}`, `${prefix}README.{md,rst}`]).files) {
    const level = LEVEL.exec(read(project, f) ?? '')?.[1];
    if (level) return { level, file: f };
  }
  return null;
}

export function checkWorkspace(project, data, base = '') {
  const { kit, root, cfg, today } = project;
  const found = kit.files(root, ['**/package.xml']);
  const files = own(under(found.files, base));
  if (!files.length) return { unmeasured: [`no package.xml was found${base ? ` under ${base}` : ''}`] };
  const packages = files.map((f) => ({ ...packageOf(read(project, f) ?? '', f) }));
  const findings = [];
  const unmeasured = found.partial ? ['some folders could not be read'] : [];
  const names = new Map();
  for (const p of packages) {
    const say = (text) => findings.push({ file: p.file, text });
    if (!p.name) { say('has no name'); continue; }
    if (names.has(p.name)) say(`the package "${p.name}" is also in ${names.get(p.name)}`);
    names.set(p.name, p.file);
    if (!/^\d+\.\d+\.\d+$/.test(p.version)) say('its version is not three numbers');
    if (!p.licence || /^todo\b/i.test(p.licence)) say('declares no licence');
    if (!p.maintainer || /^todo\b/i.test(p.maintainer)) say('names no maintainer');
    p.quality = quality(project, p);
    if (!p.quality && cfg.robotics?.requireQualityDeclaration === true) say('declares no quality level (robotics.requireQualityDeclaration is true)');
  }
  const d = distributions(project, base);
  const platforms = d.found.map((x) => ({ ...x, ...releaseStatus(x.id, data, today) }));
  for (const p of platforms) {
    if (p.state === 'ended') findings.push({ file: p.file, text: `${p.name} reached its end of life (${p.endOfLife}): ${data.source}, read ${data.checkedOn}` });
    if (p.state === 'undetermined') unmeasured.push(`${p.file} names the distribution "${p.id}", which is not in the release data: undetermined. Searched: ${data.source}, read ${data.checkedOn}`);
  }
  if (platforms.length > 1) findings.push({ text: `the project names ${platforms.length} distributions: ${platforms.map((p) => `${p.id} (${p.file})`).join(', ')}` });
  if (!platforms.length) unmeasured.push(`no file says which distribution this targets. Searched: ${d.searched.slice(0, 6).join(', ') || 'no Dockerfile, workflow or environment file exists'}`);
  const external = [...new Set(packages.flatMap((p) => p.depends))].filter((n) => !names.has(n)).sort();
  return { packages, platforms, findings, unmeasured, external };
}

export function printWorkspace(r, data, out) {
  if (r.packages) {
    for (const p of r.packages) out(`${(p.name || '?').padEnd(28)} ${full(p.version) ? p.version : 'no version'}  quality: ${p.quality ? `level ${p.quality.level}, declared in ${p.quality.file}` : 'undeclared'}`);
    for (const p of r.platforms.filter((x) => x.state === 'maintained')) out(`${p.name}: end of life ${p.endOfLife} (${data.source}, read ${data.checkedOn}), named in ${p.file}`);
    if (r.external.length) out(`${r.external.length} packages of others: ${r.external.slice(0, 12).join(', ')}${r.external.length > 12 ? '...' : ''}. Their quality level is not in this project: ask their maintainers.`);
    for (const f of r.findings) out(`${f.file ? `${f.file}  ` : ''}${f.text}`);
    out(`${r.packages.length} packages, ${r.findings.length} to settle. A level is what the maintainer declares (${data.quality.title}); nothing here confirms it.`);
  }
}
