/**
 * Where each entry of plugins/emberdoor-core/data/stack-lifecycle.json comes from, and how its page is
 * read (ROADMAP M44). Every source is the vendor's own page or feed. A third-party aggregator is never
 * used: it would be quicker, and nobody could check it against the vendor.
 *
 * SOURCES[id] = { name, type, means, urls: [...], unlisted?, endDates?, rule, note?, read(bodies, today) }
 *   urls[0] is the page a person should open; the others are read with it.
 *   read returns { lines } or { floors }, with optional newest and note. It throws ShapeError when the
 *   page no longer says what it said. `today` is the day of reading.
 *
 * No end date is computed from a rule: Next.js 15 was extended past the vendor's own "two years". The one
 * derived date is the end of a Go release, which is the published day of the release that ended it.
 */

import { shape, must, plain, rowsOf, json, vendorDate } from './lifecycle-parse.mjs';

const ended = (end, today) => end < (end.length === 7 ? today.slice(0, 7) : today);
const byLine = (a, b) => b.line.localeCompare(a.line, 'en', { numeric: true });
const atLeast = (lines, n, what) => { shape(lines.length >= n, `${what}: found ${lines.length} rows, expected at least ${n}`); return lines.sort(byLine); };
const minorOf = (version) => version.split('.').slice(0, 2).join('.');

/* ------------------------------------------------------- vendors with a feed */

function readNode([body], today) {
  const lines = Object.entries(json(body, 'schedule.json')).map(([key, v]) => {
    shape(/^v\d+(\.\d+)?$/.test(key) && v.start && v.end, `schedule.json: "${key}" has no start and end`);
    const state = v.start > today ? 'planned' : ended(v.end, today) ? 'ended' : 'supported';
    return { line: key.slice(1), state, ...(v.codename ? { codename: v.codename } : {}), released: v.start, end: v.end };
  });
  return { lines: atLeast(lines, 15, 'schedule.json') };
}

function readPython([html, body]) {
  must(plain(html), /Five years after a release, support ends/i, 'how long a Python version is supported');
  const states = { feature: 'planned', prerelease: 'planned', bugfix: 'supported', security: 'supported', 'end-of-life': 'ended' };
  const lines = Object.entries(json(body, 'release-cycle.json')).map(([line, v]) => {
    shape(states[v.status], `release-cycle.json: ${line} has the unknown status "${v.status}"`);
    return { line, state: states[v.status], phase: v.status, released: v.first_release, end: vendorDate(v.end_of_life, line) };
  });
  return { lines: atLeast(lines, 10, 'release-cycle.json') };
}

function readPhp([html, body], today) {
  must(plain(html), /fully supported for two years from its initial stable release.*supported for two additional years for critical security issues only/, 'how long a PHP branch is supported');
  const states = { stable: 'supported', security: 'supported', eol: 'ended' };
  const lines = Object.values(json(body, 'states.php')).flatMap(Object.entries).map(([line, v]) => {
    const day = (d) => vendorDate(String(d).slice(0, 10), line);
    const end = day(v.security_support_end);
    // PHP 3.0 has no state and no release day, only an end in 2000. A missing state is accepted for nothing newer.
    const state = v.state === null && ended(end, today) ? 'eol' : v.state;
    shape(states[state], `states.php: ${line} has the unknown state "${String(state).slice(0, 40)}"`);
    return { line, state: states[state], phase: state, ...(v.initial_release ? { released: day(v.initial_release) } : {}), end };
  });
  return { lines: atLeast(lines, 10, 'states.php') };
}

function readDotnet([html, body]) {
  must(plain(html), /LTS releases are supported for three years after the initial release/, 'how long an LTS version is supported');
  const states = { preview: 'planned', 'go-live': 'planned', active: 'supported', maintenance: 'supported', eol: 'ended' };
  const index = json(body, 'releases-index.json')['releases-index'];
  shape(Array.isArray(index), 'releases-index.json has no "releases-index" list');
  const lines = index.map((r) => {
    shape(states[r['support-phase']], `releases-index.json: ${r['channel-version']} has the unknown phase "${r['support-phase']}"`);
    return { line: r['channel-version'], state: states[r['support-phase']], phase: `${r['release-type']}, ${r['support-phase']}`, end: r['eol-date'] ?? null };
  });
  return { lines: atLeast(lines, 10, 'releases-index.json') };
}

const readSpring = ([, body], today) => {
  const generations = json(body, 'the generations feed')?._embedded?.generations;
  shape(Array.isArray(generations), 'the generations feed has no "_embedded.generations" list');
  const lines = generations.map((g) => {
    shape(/\.x$/.test(g.name ?? '') && g.ossSupportEndDate, `the generations feed: "${g.name}" has no ossSupportEndDate`);
    const state = g.initialReleaseDate > today ? 'planned' : ended(g.ossSupportEndDate, today) ? 'ended' : 'supported';
    return {
      line: g.name.slice(0, -2), state, released: g.initialReleaseDate, end: g.ossSupportEndDate,
      ...(g.commercialSupportEndDate ? { paidEnd: g.commercialSupportEndDate } : {}),
    };
  });
  return { lines: atLeast(lines, 5, 'the generations feed') };
};

function readPostgres([html, body]) {
  must(plain(html), /supports a major version for 5 years after its initial release/, 'how long a major version is supported');
  const list = json(body, 'versions.json');
  shape(Array.isArray(list), 'versions.json is not a list');
  const lines = list.map((v) => {
    shape(typeof v.supported === 'boolean' && v.eolDate && v.major, `versions.json: "${v.major}" has no supported flag or eolDate`);
    return { line: v.major, state: v.supported ? 'supported' : 'ended', released: v.firstRelDate, end: v.eolDate };
  });
  return { lines: atLeast(lines, 10, 'versions.json') };
}

/* ------------------------------------------------------- vendors with a table */

function readJava([html]) {
  const lines = rowsOf(html).filter((c) => /^Java \d+( \(LTS\))?$/.test(c[0] ?? '')).map((c) => {
    shape(c.length === 5, `the row of ${c[0]} has ${c.length} cells, not 5`);
    const lts = c[0].endsWith('(LTS)');
    const base = { line: /\d+/.exec(c[0])[0], state: c[3].startsWith('EOSL') ? 'ended' : 'supported', ...(lts ? { phase: 'LTS' } : {}), released: vendorDate(c[1], c[0]) };
    const lower = /^At least (.+)$/.exec(c[4]);
    return lower ? { ...base, end: null, notBefore: vendorDate(lower[1], c[0]) } : { ...base, end: vendorDate(c[4], c[0]) };
  });
  return { lines: atLeast(lines, 6, 'the Temurin table') };
}

function readAngular([, md]) {
  const lines = [...md.matchAll(/^\| \^(\d+)\.0\.0 +\| (\w+) +\| ([\d-]+) +\| ([\d-]+) +\| ([\d-]+) +\|$/gm)].map((m) => {
    shape(['Active', 'LTS'].includes(m[2]), `releases.md: v${m[1]} has the unknown status "${m[2]}"`);
    return { line: m[1], state: 'supported', phase: m[2], released: vendorDate(m[3], m[1]), end: vendorDate(m[5], m[1]) };
  });
  const last = must(md, /Angular versions v2 to v(\d+) are no longer supported/, 'the unsupported Angular versions')[1];
  shape(lines.length > 0 && lines.every((l) => Number(l.line) > Number(last)), 'releases.md: the table and the unsupported range disagree');
  return { lines: [...lines.sort(byLine), { line: last, state: 'ended', end: null }] };
}

function readNext([html]) {
  const text = plain(html);
  must(text, /Each major version will remain in Maintenance LTS for two years/, 'how long a major version is maintained');
  const dated = /security releases for Next\.js (\d+) through ([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})/.exec(text);
  const lines = rowsOf(html).filter((c) => /^\d+\.x/.test(c[0] ?? '')).map((c) => {
    const m = /^(\d+)\.x(?: ?\( ?(Active|Maintenance) LTS ?\))?$/.exec(c[0]);
    shape(m, `the support table: cannot read "${c[0].slice(0, 60)}"`);
    const end = dated?.[1] === m[1] ? vendorDate(dated[2], `Next.js ${m[1]}`) : null;
    return { line: m[1], state: m[2] ? 'supported' : 'ended', ...(m[2] ? { phase: `${m[2]} LTS` } : {}), released: vendorDate(c[1], c[0]), end };
  });
  shape(lines.some((l) => l.state === 'supported'), 'the support table lists no supported version');
  return { lines: atLeast(lines, 8, 'the support table') };
}

function readReactNative([html]) {
  must(plain(html), /maintain the latest 3 minor series/, 'how many React Native releases are maintained');
  const states = { Future: 'planned', Active: 'supported', 'End of Cycle': 'supported', Unsupported: 'ended' };
  const lines = rowsOf(html).filter((c) => /^\d+\.\d+\.x$/.test(c[0] ?? '')).map((c) => {
    shape(states[c[3]], `the releases table: ${c[0]} has the unknown support level "${c[3]}"`);
    return { line: c[0].slice(0, -2), state: states[c[3]], phase: c[3], released: vendorDate(c[2], c[0]), end: null };
  });
  return { lines: atLeast(lines, 8, 'the releases table') };
}

function readKotlin([html]) {
  must(plain(html), /the Kotlin standard library for the JVM has an 18.month support window/, 'the Kotlin support window');
  const lines = rowsOf(html).filter((c) => /^\d+\.\d+$/.test(c[0] ?? '') && c.length === 4)
    .map((c) => ({ line: c[0], state: 'supported', released: vendorDate(c[1], c[0]), end: vendorDate(c[2], c[0]) }));
  return { lines: atLeast(lines, 2, 'the table of support windows') };
}

function readQuarkus([html], today) {
  // The dates are in the titles of a chart, which plain() drops with the rest of the drawing.
  const found = [...html.matchAll(/<title>Quarkus (\d+\.\d+): Released (\d{1,2} [A-Z][a-z]{2} \d{4}); Community maintenance until (\d{1,2} [A-Z][a-z]{2} \d{4})/g)];
  const lines = [...new Map(found.map((m) => [m[1], m])).values()].map((m) => {
    const end = vendorDate(m[3], m[1]);
    return { line: m[1], state: ended(end, today) ? 'ended' : 'supported', released: vendorDate(m[2], m[1]), end };
  });
  return { lines: atLeast(lines, 10, 'the release overview') };
}

/* ---------------------------------------------- vendors that only state a rule */

function readGo([html]) {
  const text = plain(html);
  must(text, /Each major Go release is supported until there are two newer major releases/, 'the Go release policy');
  const found = [...text.matchAll(/go1\.(\d+)(?:\.0)? \(released (\d{4}-\d{2}-\d{2})\)/g)].map((m) => ({ minor: Number(m[1]), day: m[2] }));
  const days = new Map(found.map((r) => [r.minor, r.day]));
  const newest = Math.max(...days.keys());
  const lines = [...days].filter(([minor]) => minor >= newest - 9).map(([minor, released]) => {
    const by = minor + 2;
    if (by > newest) return { line: `1.${minor}`, state: 'supported', released, end: null };
    shape(days.has(by), `the release history has no date for go1.${by}`);
    return { line: `1.${minor}`, state: 'ended', released, end: days.get(by), endBy: `the day Go 1.${by} was released` };
  });
  return { lines: atLeast(lines, 8, 'the release history') };
}

function readReact([policy, versions]) {
  must(plain(policy), /we release a backported fix for all major versions that are affected/, 'security fixes for older React versions');
  must(plain(policy), /Both Latest and Canary channels are officially supported/, 'the supported React channels');
  const latest = must(plain(versions), /Latest version: (\d+)\.\d+/, 'the latest React version')[1];
  return { lines: [{ line: latest, state: 'supported', phase: 'Latest channel', end: null }] };
}

function readFlutter([html, body]) {
  must(plain(html), /We commit to publishing security updates for the version of Flutter currently on the stable branch/, 'the supported Flutter version');
  const feed = json(body, 'releases_linux.json');
  const stable = (feed.releases ?? []).filter((r) => r.channel === 'stable');
  const current = stable.find((r) => r.hash === feed.current_release?.stable);
  shape(/^\d+\.\d+\.\d+/.test(current?.version ?? ''), 'releases_linux.json names no current stable release');
  return { lines: [{ line: minorOf(current.version), state: 'supported', phase: 'stable channel', end: null }] };
}

function readDart([html, body]) {
  must(plain(html), /We commit to publishing security updates for the version of Dart currently for the most recent stable Dart release/, 'the supported Dart version');
  const version = json(body, 'VERSION').version;
  shape(/^\d+\.\d+\.\d+$/.test(version ?? ''), 'VERSION names no stable release');
  return { lines: [{ line: minorOf(version), state: 'supported', phase: 'stable channel', end: null }] };
}

function readGradle([html, body]) {
  const text = plain(html);
  must(text, /each minor Gradle release causes the previous minor releases in the same major version to become end-of-life/, 'older Gradle minor versions');
  must(text, /Gradle will backport critical fixes and security fixes to the last minor in the previous major version/, 'the previous Gradle major version');
  const all = json(body, 'versions/all');
  shape(Array.isArray(all), 'versions/all is not a list');
  const final = all.filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v.version ?? '') && !v.snapshot && !v.nightly && !v.broken && !v.rcFor && !v.milestoneFor);
  const minors = [...new Set(final.map((v) => minorOf(v.version)))].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  const major = Number(minors[0]?.split('.')[0]);
  const previous = minors.find((m) => Number(m.split('.')[0]) === major - 1);
  shape(previous, 'versions/all has no previous major version');
  return { lines: [
    { line: minors[0], state: 'supported', phase: 'latest version', end: null },
    { line: previous, state: 'supported', phase: 'critical and security fixes only', end: null },
  ] };
}

function readMaven([html]) {
  const m = must(plain(html), /maintains the last version of the last two series of GA releases\. These are currently (\d+\.\d+)\.\d+ and (\d+\.\d+)\.\d+/, 'the maintained Maven series');
  must(plain(html), /Older versions have reached their end of life/, 'older Maven versions');
  return { lines: [m[1], m[2]].map((line) => ({ line, state: 'supported', end: null })) };
}

/* ------------------------------------------------- minimums, not end dates */

function readAgp([html]) {
  // The first row is the newest Studio. If its name reads oddly, stop: the next row would be an older one.
  const row = rowsOf(html).find((c) => / \| \d{4}\.\d/.test(c[0] ?? '') && /^\d+\.\d+-\d+\.\d+$/.test(c[1] ?? ''));
  shape(row, 'the table of Android Studio and plugin versions is no longer there');
  shape(/^[A-Z][a-z]{2,20}( Feature Drop)?( \d{1,2})? \| \d{4}\.\d{1,2}\.\d{1,2}$/.test(row[0]), 'the first Android Studio name is not a name and a version');
  must(plain(html), /Each Android Studio version will support AGP versions released within the previous 3 years/, 'the Android Studio compatibility policy');
  const [min, newest] = row[1].split('-');
  return { newest, floors: [{ min, since: null, applies: `for the project to open in Android Studio ${row[0].replace(' | ', ' ')}` }] };
}

function readTargetSdk([html]) {
  const text = plain(html);
  const apps = must(text, /Starting ([A-Z][a-z]{2,8} \d{1,2},? \d{4}): New apps and app updates must target Android \d+ \(API level (\d+)\) or higher/, 'the target API level for new apps and updates');
  const existing = must(text, /Existing apps must target Android \d+ \(API level (\d+)\) or higher to remain/, 'the target API level for existing apps');
  const since = vendorDate(apps[1], 'the target API level');
  return { floors: [
    { min: apps[2], since, applies: 'to submit a new app or an update to Google Play' },
    { min: existing[1], since, applies: 'for an existing app to stay available to new users on newer Android versions' },
  ] };
}

const xcodeRow = (html) => {
  const text = plain(html);
  return { newest: must(text, /Xcode (\d+(?:\.\d+)?)/, 'the newest Xcode')[1], targets: must(text, /iOS (\d+)–(\d+)/, 'the deployment targets Xcode supports') };
};

function readXcode([requirements, systems]) {
  const found = [...plain(requirements).matchAll(/([A-Z][a-z]{2,8} \d{1,2}, \d{4}) Apps uploaded to App Store Connect must be built with Xcode (\d+) or later/g)];
  shape(found.length > 0, 'the statement about the Xcode version for uploads is no longer there');
  const newest = [...plain(systems).matchAll(/Xcode (\d+(?:\.\d+)?)/g)].map((m) => m[1]).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
  shape(newest, 'the list of Xcode versions is no longer there');
  return { newest, floors: found.map((m) => ({ min: m[2], since: vendorDate(m[1], 'the Xcode requirement'), applies: 'to upload an app to App Store Connect' })) };
}

function readDeploymentTarget([requirements, systems]) {
  const m = must(plain(requirements), /([A-Z][a-z]{2,8} \d{1,2}, \d{4}) iOS and iPadOS apps uploaded to App Store Connect must target iOS (\d+) or later/, 'the minimum iOS version for uploads');
  const { newest, targets } = xcodeRow(systems);
  return {
    note: `Xcode ${newest} lists deployment targets iOS ${targets[1]} to ${targets[2]}`,
    floors: [{ min: m[2], since: vendorDate(m[1], 'the iOS requirement'), applies: 'to upload an iOS or iPadOS app to App Store Connect' }],
  };
}

/* ----------------------------------------------------------------- table */

const APPLE = ['https://developer.apple.com/support/upcoming-requirements/', 'https://developer.apple.com/xcode/system-requirements'];

export const SOURCES = Object.freeze({
  node: {
    name: 'Node.js', type: 'support', endDates: 'published', unlisted: 'unknown', read: readNode,
    means: 'the release line still gets fixes from the Node.js project',
    rule: 'The Node.js release schedule gives every line its end-of-life date.',
    urls: ['https://raw.githubusercontent.com/nodejs/Release/main/schedule.json'],
  },
  java: {
    name: 'Java (Eclipse Temurin)', type: 'support', endDates: 'some', unlisted: 'unknown', read: readJava,
    means: 'Adoptium still builds Temurin for this Java version',
    rule: 'LTS versions carry a lower bound ("At least Sep 2033"), not an end date; the other versions end when the next one ships.',
    note: 'Other vendors publish other dates: this entry says nothing about Oracle JDK or any other build.',
    urls: ['https://adoptium.net/support/'],
  },
  springBoot: {
    name: 'Spring Boot', type: 'support', endDates: 'published', unlisted: 'unknown', read: readSpring,
    means: 'the generation still gets open source releases; paidEnd is the end of commercial support',
    rule: 'Each generation has an end date for open source support and one for commercial support.',
    urls: ['https://spring.io/projects/spring-boot', 'https://api.spring.io/projects/spring-boot/generations'],
  },
  springCloud: {
    name: 'Spring Cloud', type: 'support', endDates: 'published', unlisted: 'unknown', read: readSpring,
    means: 'the release train still gets open source releases; paidEnd is the end of commercial support',
    rule: 'Each release train has an end date for open source support and one for commercial support.',
    urls: ['https://spring.io/projects/spring-cloud', 'https://api.spring.io/projects/spring-cloud/generations'],
  },
  php: {
    name: 'PHP', type: 'support', endDates: 'published', unlisted: 'unknown', read: readPhp,
    means: 'the branch still gets fixes, at least for critical security issues',
    rule: 'Two years of active support, then two more for critical security issues only. The end here is the end of security support.',
    urls: ['https://www.php.net/supported-versions.php', 'https://www.php.net/releases/states.php'],
  },
  postgresql: {
    name: 'PostgreSQL', type: 'support', endDates: 'published', unlisted: 'unknown', read: readPostgres,
    means: 'the major version still gets minor releases',
    rule: 'Each major version is supported for five years after its first release.',
    urls: ['https://www.postgresql.org/support/versioning/', 'https://www.postgresql.org/versions.json'],
  },
  angular: {
    name: 'Angular', type: 'support', endDates: 'some', unlisted: 'ended', read: readAngular,
    means: 'the major version is in active or long-term support',
    rule: 'Each major version is typically supported for 24 months; the page lists dates only for versions still supported.',
    urls: ['https://angular.dev/reference/releases', 'https://raw.githubusercontent.com/angular/angular/main/adev/src/content/reference/releases.md'],
  },
  react: {
    name: 'React', type: 'support', endDates: 'none', unlisted: 'unknown', read: readReact,
    means: 'the version is the one on the Latest channel, which React calls officially supported',
    rule: 'React publishes no end of support. For a security vulnerability it says it releases "a backported fix for all major versions that are affected".',
    urls: ['https://react.dev/community/versioning-policy', 'https://react.dev/versions'],
  },
  nextjs: {
    name: 'Next.js', type: 'support', endDates: 'some', unlisted: 'unknown', read: readNext,
    means: 'the major version is in Active or Maintenance LTS',
    rule: 'A major version stays in Maintenance LTS for two years after its first release. The page names a day only when it announces one, and has extended the period before.',
    urls: ['https://nextjs.org/support-policy'],
  },
  reactNative: {
    name: 'React Native', type: 'support', endDates: 'none', unlisted: 'ended', read: readReactNative,
    means: 'the release line is Active or End of Cycle in the releases table',
    rule: 'The latest three minor series are maintained; no end date is published.',
    urls: ['https://reactnative.dev/releases/overview'],
  },
  flutter: {
    name: 'Flutter', type: 'support', endDates: 'none', unlisted: 'ended', read: readFlutter,
    means: 'the version is the one on the stable channel, the only one promised security updates',
    rule: 'Security updates are published for the version currently on the stable branch; no end date is published.',
    urls: ['https://docs.flutter.dev/security', 'https://storage.googleapis.com/flutter_infra_release/releases/releases_linux.json'],
  },
  dart: {
    name: 'Dart SDK', type: 'support', endDates: 'none', unlisted: 'ended', read: readDart,
    means: 'the version is the most recent stable release, the only one promised security updates',
    rule: 'Security updates are published for the most recent stable release; no end date is published.',
    urls: ['https://dart.dev/security', 'https://storage.googleapis.com/dart-archive/channels/stable/release/latest/VERSION'],
  },
  go: {
    name: 'Go', type: 'support', endDates: 'some', unlisted: 'ended', read: readGo,
    means: 'the release still gets fixes for critical problems, security included',
    rule: 'Each major Go release is supported until there are two newer major releases, so a supported release has no end date yet.',
    urls: ['https://go.dev/doc/devel/release'],
  },
  dotnet: {
    name: '.NET', type: 'support', endDates: 'published', unlisted: 'unknown', read: readDotnet,
    means: 'the version still gets patches from Microsoft; .NET Framework is not covered',
    rule: 'LTS versions are supported for three years and STS versions for two.',
    urls: ['https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core', 'https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json'],
  },
  python: {
    name: 'Python (CPython)', type: 'support', endDates: 'published', unlisted: 'unknown', read: readPython,
    means: 'the version still gets bug or security fixes from the CPython project',
    rule: 'Support ends five years after a release. Future ends are published as a month.',
    urls: ['https://devguide.python.org/versions/', 'https://peps.python.org/api/release-cycle.json'],
  },
  kotlin: {
    name: 'Kotlin', type: 'support', endDates: 'some', unlisted: 'unknown', read: readKotlin,
    means: 'the standard library for the JVM still gets security fixes; nothing is promised for the compiler or other platforms',
    rule: 'Support windows of 18 months are published from Kotlin 2.4.0 onwards; none is published for older versions.',
    urls: ['https://kotlinlang.org/docs/releases.html'],
  },
  gradle: {
    name: 'Gradle', type: 'support', endDates: 'none', unlisted: 'ended', read: readGradle,
    means: 'the version is the latest one, or the last minor of the previous major, which gets critical and security fixes only',
    rule: 'Each minor release ends the one before it; no end date is published.',
    urls: ['https://docs.gradle.org/current/userguide/feature_lifecycle.html', 'https://services.gradle.org/versions/all'],
  },
  maven: {
    name: 'Apache Maven', type: 'support', endDates: 'none', unlisted: 'ended', read: readMaven,
    means: 'the series is one of the two the Maven team maintains',
    rule: 'The last version of the last two series is maintained; older ones are at end of life and no end date is published.',
    urls: ['https://maven.apache.org/docs/history.html'],
  },
  quarkus: {
    name: 'Quarkus', type: 'support', endDates: 'published', unlisted: 'unknown', read: readQuarkus,
    means: 'the community still maintains the release stream; the paid builds have other dates',
    rule: 'Each stream has a date until which the community maintains it, 12 months for an LTS stream.',
    urls: ['https://quarkus.io/releases/'],
  },
  agp: {
    name: 'Android Gradle plugin', type: 'floor', read: readAgp,
    means: 'the newest Android Studio in the table accepts the version; no end of fixes is published',
    rule: 'Each Android Studio version supports the plugin versions released within the previous 3 years.',
    urls: ['https://developer.android.com/build/releases/about-agp'],
  },
  androidTargetSdk: {
    name: 'Android targetSdk', type: 'floor', read: readTargetSdk,
    means: 'Google Play accepts the target API level',
    rule: 'Google Play sets a minimum target API level, with the date it starts.',
    note: 'Wear OS, Android Automotive OS, Android TV and Android XR have lower minimums, on the same page',
    urls: ['https://developer.android.com/google/play/requirements/target-sdk'],
  },
  xcode: {
    name: 'Xcode', type: 'floor', read: readXcode,
    means: 'App Store Connect accepts uploads built with the version; Apple publishes no end of support',
    rule: 'Apple sets a minimum Xcode version for uploads, with the date it starts.',
    urls: APPLE,
  },
  iosDeploymentTarget: {
    name: 'iOS deployment target', type: 'floor', read: readDeploymentTarget,
    means: 'App Store Connect accepts uploads with the deployment target',
    rule: 'Apple sets a minimum iOS version for uploads, with the date it starts.',
    urls: APPLE,
  },
});
