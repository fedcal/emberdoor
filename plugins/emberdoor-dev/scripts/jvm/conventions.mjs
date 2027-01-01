#!/usr/bin/env node
/**
 * The coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE that the jvm pack checks, each for
 * the versions its source was read for. Node standard library only, no network, and no program is started.
 *
 *   node conventions.mjs kotlin-until-range | kotlin-package-name | quarkus-private-observer | quarkus-javax
 *                        | micronaut-private-injection | micronaut-nullability | jakarta-empty-beans
 *
 * EXIT CODES  0 nothing found, 1 a finding, 2 something could not be told (a version included).
 */

import { found, lineAt, merge, nothing, nothingSeen, run, unknown } from '../shared/answer.mjs';
import { sources } from '../shared/files.mjs';
import { code, declaredEE, nearest } from './declared.mjs';
import { FRAMEWORKS, declaredVersions, versionFor } from './versions.mjs';

const KOTLIN_SOURCE = /\.kt$/;
const JVM_SOURCE = /\.(java|kt)$/;
const before = (v, major, minor = 0) => v.major < major || (v.major === major && v.minor < minor);

/** The matches of a pattern in the code of a source, as findings. */
const matches = (file, pattern, text) => {
  const plain = code(file.text);
  return [...plain.matchAll(pattern)].map((m) => ({ file: file.rel, line: lineAt(plain, m.index), text: text(m) }));
};

/**
 * Ask each source with the version its build declares. `holds` says 'yes', 'no' or the reason the rule cannot
 * be judged for that version. A source with no build above it that names the framework gets no guidance.
 */
function versioned(dir, framework, wanted, pattern, holds, text, { required = false } = {}) {
  const declared = declaredVersions(dir, framework);
  const { files, problems } = sources(dir, (name) => wanted.test(name));
  const answers = files.map((file) => {
    const version = versionFor(declared, file.rel);
    const hits = matches(file, pattern, (m) => m);
    // Without a hit the version decides nothing, so a version that cannot be told is not asked about.
    if (!hits.length) return nothing;
    if (!version) return required ? unknown(`${file.rel}: no build file above it declares a ${FRAMEWORKS[framework].name} version`) : nothing;
    if (version.problem) return unknown(version.problem);
    const said = holds(version);
    if (said === 'no') return nothing;
    if (said !== 'yes') return unknown(`${FRAMEWORKS[framework].name} ${version.major}.${version.minor}: ${said}`);
    return found(...hits.map((h) => ({ ...h, text: text(h.text, version) })));
  });
  return merge([unknown(...problems), ...answers, nothingSeen]);
}

/* ---------------------------------------------------------------- Kotlin */

const UNTIL = /\bfor\s*\(\s*\w+\s+in\s+[^()\n]*?(?<!\.)\.\.(?![<.])\s*[\w.]+(?:\(\))?\s*-\s*1\s*\)/g;
// An older language or API version makes the declared Kotlin version say too much. A Java toolchain is not one.
const LOWERED = /KotlinVersion\s*\.\s*KOTLIN_|\b(?:languageVersion|apiVersion)\s*=\s*["']\d|<(?:languageVersion|apiVersion)>|-(?:language|api)-version\b/;

function untilRange(dir) {
  const builds = sources(dir, (name) => name === 'pom.xml' || /\.gradle(\.kts)?$/.test(name)).files;
  const lowered = builds.find((f) => LOWERED.test(f.text));
  return versioned(dir, 'kotlin', KOTLIN_SOURCE, UNTIL,
    (v) => (before(v, 1, 9) ? 'no' : lowered ? `${lowered.rel} sets a language version or an API version, and which one applies to a source is not read` : 'yes'),
    (_, v) => `a range that ends at "- 1": write ..< for an exclusive upper bound (Kotlin ${v.major}.${v.minor} here, stable from 1.9)`,
    { required: true });
}

const PACKAGE = /^[ \t]*package[ \t]+([\w.]*_[\w.]*)/gm;

function packageName(dir) {
  const { files, problems } = sources(dir, (name) => KOTLIN_SOURCE.test(name));
  return merge([unknown(...problems), ...files.map((f) => found(...matches(f, PACKAGE, (m) => `the package ${m[1]} has an underscore: Kotlin package names are lowercase and without underscores`))), nothingSeen]);
}

/* --------------------------------------------------------------- Quarkus */

// A private method with an observed parameter, or a CDI producer: @Produces with arguments is JAX-RS.
const OBSERVER = /\bprivate\b[^;{}()=]*\([^;{}]*?@Observes(?:Async)?\b|@Produces\b(?!\s*\()(?:\s*@[\w.]+(?:\([^()]*\))?)*\s*\bprivate\b|\bprivate\b(?:\s+(?:static|final))*\s+@Produces\b(?!\s*\()/g;
const QUARKUS_READ = 'the rule was read for Quarkus 2.16 to 4.0';

const privateObserver = (dir) => versioned(dir, 'quarkus', JVM_SOURCE, OBSERVER,
  (v) => (before(v, 2, 16) || v.major > 4 ? QUARKUS_READ : 'yes'),
  () => 'a private observer or producer in a bean: Quarkus has to use reflection for it. Make it package-private');

const JAVAX = /^import\s+(?:static\s+)?javax\.(inject|persistence|ws\.rs|validation|enterprise|servlet|jms|websocket)\./gm;

const quarkusJavax = (dir) => versioned(dir, 'quarkus', JVM_SOURCE, JAVAX,
  (v) => (v.major < 3 ? 'no' : 'yes'),
  (m, v) => `javax.${m[1]} is imported and the build declares Quarkus ${v.major}.${v.minor}: from Quarkus 3.0 the package is jakarta.${m[1]}`);

/* ------------------------------------------------------------- Micronaut */

// A field only: a method has "(" after its name, and a Kotlin constructor parameter is not lateinit.
const PRIVATE_FIELD = /(?=(?:@[\w.:]+(?:\([^()]*\))?\s*|\b(?:private|final|transient|volatile)\s+)*?@(?:field:)?(?:Inject|Value|Property)\b|\bprivate\s)(?:(?:@[\w.:]+(?:\([^()]*\))?|\b(?:private|final|transient|volatile))\s+)+(?:lateinit\s+var\s+\w+\s*:|(?!(?:var|val|fun|class)\b)[\w.]+(?:<[^;=(){}]*>)?(?:\[\])*\s+\w+\s*[;=])/g;
const INJECTED = /@(?:field:)?(?:Inject|Value|Property)\b/;

function privateInjection(dir) {
  const declared = declaredVersions(dir, 'micronaut');
  const { files, problems } = sources(dir, (name) => JVM_SOURCE.test(name));
  const answers = files.map((file) => {
    const version = versionFor(declared, file.rel);
    const plain = code(file.text);
    const hits = [...plain.matchAll(PRIVATE_FIELD)].filter((m) => INJECTED.test(m[0]) && /\bprivate\b/.test(m[0]));
    if (!hits.length || !version) return nothing;
    if (version.problem) return unknown(version.problem);
    if (version.major < 4 || version.major > 5) return unknown(`Micronaut ${version.major}.${version.minor}: the rule was read for Micronaut 4 and 5`);
    return found(...hits.map((m) => ({ file: file.rel, line: lineAt(plain, m.index), text: 'a private injected field: Micronaut injects it with reflection. Use the constructor, or a field that is not private' })));
  });
  return merge([unknown(...problems), ...answers, nothingSeen]);
}

const NULLABILITY = /^import\s+io\.micronaut\.core\.annotation\.(Nullable|NonNull)\b/gm;

const nullability = (dir) => versioned(dir, 'micronaut', JVM_SOURCE, NULLABILITY,
  (v) => (v.major < 5 ? 'no' : 'yes'),
  (m, v) => `io.micronaut.core.annotation.${m[1]} is imported under Micronaut ${v.major}.${v.minor}: from Micronaut 5 the guide recommends org.jspecify.annotations.${m[1]}`);

/* ------------------------------------------------------------ Jakarta EE */

function emptyBeans(dir) {
  const declared = declaredEE(dir);
  const { files, problems } = sources(dir, (name, rel) => name === 'beans.xml' && /(^|\/)(META-INF|WEB-INF)\/beans\.xml$/.test(rel));
  const answers = files.filter((f) => !f.text.trim()).map((file) => {
    const said = nearest(declared, file.rel);
    if (!said) return nothing;
    if (said.problem) return unknown(said.problem);
    if (said.major < 10) return nothing;
    return found({ file: file.rel, text: `an empty beans.xml under Jakarta EE ${said.major}: since CDI 4.0 it means bean-discovery-mode annotated, so a class with no bean-defining annotation is not a bean` });
  });
  return merge([unknown(...problems), ...answers]);
}

run({
  'kotlin-until-range': untilRange,
  'kotlin-package-name': packageName,
  'quarkus-private-observer': privateObserver,
  'quarkus-javax': quarkusJavax,
  'micronaut-private-injection': privateInjection,
  'micronaut-nullability': nullability,
  'jakarta-empty-beans': emptyBeans,
});
