# The computer that container.sh gives to check.sh: Debian 13 for x64 with Wine 11 from WineHQ's own repository.
# Wine is NOT Windows: nothing that passes here is proven on Windows. There is no Windows image, licence or Microsoft
# program in it. Digests and checksums read on 2026-12-24 from Docker Hub, dl.winehq.org and nodejs.org.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS node

FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
COPY --from=node /usr/local/ /usr/local/
ADD --checksum=sha256:d965d646defe94b3dfba6d5b4406900ac6c81065428bf9d9303ad7a72ee8d1b8 --chmod=644 \
  https://dl.winehq.org/wine-builds/winehq.key /etc/apt/keyrings/winehq-archive.key
ADD --checksum=sha256:97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc --chmod=644 \
  https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip /tmp/node-win.zip
# WineHQ's package of the server needs its 32-bit half too, so i386 is added; only x64 programs are run.
RUN dpkg --add-architecture i386 \
  && apt-get update -qq \
  && apt-get install -y --no-install-recommends ca-certificates \
  && echo 'deb [arch=amd64,i386 signed-by=/etc/apt/keyrings/winehq-archive.key] https://dl.winehq.org/wine-builds/debian trixie main' > /etc/apt/sources.list.d/winehq.list \
  && apt-get update -qq \
  && apt-get install -y --no-install-recommends git unzip xvfb xauth x11-utils x11-apps imagemagick \
       libatomic1 libfontconfig1 libfreetype6 libgnutls30t64 libxcomposite1 libxcursor1 libxfixes3 libxi6 \
       libxinerama1 libxrandr2 libxrender1 libdbus-1-3 fonts-dejavu-core \
       winehq-stable=11.0.0.0~trixie-1 wine-stable=11.0.0.0~trixie-1 wine-stable-amd64=11.0.0.0~trixie-1 wine-stable-i386=11.0.0.0~trixie-1 \
  && unzip -q /tmp/node-win.zip -d /opt && mv /opt/node-v24.24.0-win-x64 /opt/node-win && rm /tmp/node-win.zip \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --shell /bin/bash person
USER person
WORKDIR /home/person
# mscoree and mshtml off: Wine would otherwise offer to download .NET and a browser engine.
ENV PATH=/opt/wine-stable/bin:$PATH WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= WINEPREFIX=/home/person/.wine
