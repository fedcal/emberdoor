# Two computers for run.sh, for the Ubuntu that BASE names (run.sh pins it by digest; read on 2026-12-31).
#   build: makes the .deb, as .github/workflows/desktop-release.yml does.
#   clean: has never had the app, nor Node.js, nor a display. What the app needs comes from its own package.
# The apt indexes stay in the images: they are thrown away after the trial and never published.
ARG BASE
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS node

FROM ${BASE} AS clean
RUN apt-get update -qq \
  && apt-get install -y --no-install-recommends ca-certificates sudo \
  && useradd --create-home --uid 10001 --shell /bin/bash person \
  && echo 'person ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/person
USER 10001
WORKDIR /home/person

FROM clean AS build
COPY --from=node /usr/local/ /usr/local/
USER 0
RUN apt-get update -qq \
  && apt-get install -y --no-install-recommends git libatomic1 libstdc++6
USER 10001
