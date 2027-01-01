# JVM beyond Spring: research brief (M49)

Written 2026-12-31. It answers claim B14 of the stack research of 2026-11-29, which was "not researched",
and records what each rule of the `jvm` pack rests on. Desk research on vendor pages; no practitioner was
asked, so nothing here says how teams work.

## What was read

| Subject | What the page says | Source | Read |
|---|---|---|---|
| Maven release | The value is written `8` and not `1.8`; `maven.compiler.release` or `<release>`; JDK 8 has no `--release`; `source` and `target` do not stop the use of newer APIs | <https://maven.apache.org/plugins/maven-compiler-plugin/examples/set-compiler-release.html> | 2026-12-31 |
| Gradle toolchains (manual 9.9.4) | `sourceCompatibility` and `targetCompatibility` do not choose the JDK; toolchains are recommended; `--release` stops newer APIs and does not choose the JDK | <https://docs.gradle.org/current/userguide/toolchains.html> | 2026-12-31 |
| Virtual threads, JDK 25 | They are never pooled; a `Semaphore` limits concurrency; the pinning causes listed are native methods and foreign functions | <https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html> | 2026-12-31 |
| Virtual threads, JDK 21 | A blocking call inside `synchronized` pins the carrier; `jdk.tracePinnedThreads` and the JFR event `jdk.VirtualThreadPinned` find it | <https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html> | 2026-12-31 |
| Jakarta EE releases | 11 is the last released platform; 12 is under development | <https://jakarta.ee/specifications/platform/> | 2026-12-31 |
| Jakarta namespace | `javax.*` became `jakarta.*` with Jakarta EE 9 | <https://jakarta.ee/blogs/javax-jakartaee-namespace-ecosystem-progress/> | 2026-12-31 |
| Quarkus | LTS 3.40 until 2027-09-30 and 3.33 until 2027-03-25 (community); 3.27 ended 2026-09-24; 4.0 is not LTS | <https://quarkus.io/releases/> | 2026-12-31 |
| Micronaut | Security releases 4.10.28 and 5.2.11 on 2026-12-21; the announcement page gives no support dates | <https://micronaut.io/category/release-announcements/> | 2026-12-31 |
| Kotlin | A language release every six months; from 2.4.0 the JVM standard library has an 18-month support window per release line | <https://kotlinlang.org/docs/releases.html> | 2026-12-31 |
| Oracle JDK licence | Oracle JDK 21 updates from 2026-10-20 are under the OTN licence | <https://www.oracle.com/java/technologies/java-se-support-roadmap.html> | 2026-11-29, by the stack research. **Not read again**: the site refused the fetch on 2026-12-31 |

`openjdk.org` also refused the fetch on 2026-12-31, so JEP 444 and JEP 491 were not read again; the two
virtual thread pages above are what the pack cites.

## Coding conventions, read on 2027-01-01

| Rule of the pack | What the page says | Versions it holds for | Source |
|---|---|---|---|
| `kotlin-until-range` | The conventions page: a loop with an exclusive upper bound uses `..<`, no version named. The 1.9.0 release notes: the operator became stable in 1.8.0, its standard library API in 1.9.0 | 1.9 or later | <https://kotlinlang.org/docs/coding-conventions.html>, <https://kotlinlang.org/docs/whatsnew19.html> |
| `kotlin-package-name` | Package names are lowercase and have no underscores | the page names none | <https://kotlinlang.org/docs/coding-conventions.html> |
| `quarkus-private-observer` | Users are encouraged not to use private members in beans, which need reflection. Private injected fields are rewritten by default, so the rule leaves them out | the guides of 2.16, 3.2, 3.33, 3.40 and 4.0 say it | <https://quarkus.io/version/3.40/guides/cdi-reference> |
| `quarkus-javax` | Quarkus 3.0 is based on Jakarta EE 10: `javax.*` packages became `jakarta.*` | 3.0 or later | <https://github.com/quarkusio/quarkus/wiki/Migration-Guide-3.0> |
| `micronaut-private-injection` | A private injected field is set with reflection, which is not recommended | the guides of 4.10 and 5.2 say it | <https://docs.micronaut.io/5.2.x/core/>, <https://docs.micronaut.io/4.10.x/core/> |
| `micronaut-nullability` | Since Micronaut 5 the guide recommends JSpecify over Micronaut's own nullability annotations | 5 or later | <https://docs.micronaut.io/5.2.x/core/> |
| `jakarta-empty-beans` | CDI 4.0 made an empty `beans.xml` mean discovery mode `annotated`; Jakarta EE 10 holds CDI 4.0. A CDI Full product has an option for the old meaning | 10 or later | <https://jakarta.ee/specifications/cdi/4.0/jakarta-cdi-spec-4.0.html> |

## Micronaut support

Read on 2027-01-01: the support page (<https://micronaut.io/support/>) names commercial providers and links the
project's policies. The [versioning](https://github.com/micronaut-projects/micronaut-policies/blob/main/VERSIONS_POLICY.md)
and [release cadence](https://github.com/micronaut-projects/micronaut-policies/blob/main/RELEASE_CADENCE.md) pages give
no support period and no end date. The security policy of `micronaut-core`
(<https://github.com/micronaut-projects/micronaut-core/blob/HEAD/SECURITY.md>) says that fixes for a CVSS score of 9.0
or more go to the releases of the previous three months, and for 4.0 to 8.9 to the most recent release; it dates no
release line. Release posts still ship security releases for lines 3, 4 and 5. So the kernel table has no Micronaut
entry. Oracle publishes a support roadmap for its Graal Development Kit (<https://graal.cloud/gdk/about/>): those are
the dates of Oracle's build, not of Micronaut, and they are not used.

## What follows for the pack

- Check: the Maven release (C10), Gradle compatibility without a toolchain (C11), pooled virtual threads,
  a `javax` import where the build names Jakarta EE 9 or later.
- Support dates, including the base image of a Dockerfile (C20 for Java): `emberdoor eol check`, from the
  dated table of the kernel. No date is copied into the pack.
- Licence: the pack gives no verdict and points to `emberdoor-legal`. Whether the OTN terms apply to a given
  use is a legal question that was not assessed.

## Not established

- Coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE beyond the rules of the table above.
- Micronaut support dates: no dated policy was found, see below.
- Kotlin and Quarkus dates in the kernel table were not compared with the pages above.
- How Java teams lay out multi-module projects.
