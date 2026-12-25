# The computer that container.sh gives to check.sh: Ubuntu 24.04, a person who is not root, and nothing the app
# needs. What it needs has to come from its own package. Digests read from Docker Hub on 2026-12-24.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS node

FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
COPY --from=node /usr/local/ /usr/local/
RUN apt-get update -qq \
  && apt-get install -y --no-install-recommends ca-certificates libatomic1 libstdc++6 sudo \
  && useradd --create-home --shell /bin/bash person \
  && echo 'person ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/person \
  && node --version && npm --version
USER person
WORKDIR /home/person
