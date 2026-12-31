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

## What follows for the pack

- Check: the Maven release (C10), Gradle compatibility without a toolchain (C11), pooled virtual threads,
  a `javax` import where the build names Jakarta EE 9 or later.
- Support dates, including the base image of a Dockerfile (C20 for Java): `emberdoor eol check`, from the
  dated table of the kernel. No date is copied into the pack.
- Licence: the pack gives no verdict and points to `emberdoor-legal`. Whether the OTN terms apply to a given
  use is a legal question that was not assessed.

## Not established

- Coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE: none was read, so there is no rule.
- Micronaut support dates: no dated policy was found.
- Kotlin and Quarkus dates in the kernel table were not compared with the pages above.
- How Java teams lay out multi-module projects.
