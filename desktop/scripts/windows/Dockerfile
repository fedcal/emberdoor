# The computer that container.sh gives to check.sh: Debian 13 for x64 with the Wine 10 of Debian itself.
# Wine is NOT Windows: nothing that passes here is proven on Windows. There is no Windows image, licence or Microsoft
# program in it. Digests and checksums read on 2026-12-24 from Docker Hub and nodejs.org.
# WineHQ's Wine 11.0 was tried first: on an Apple processor it stops at once (ntdll virtual.c:267, anon_mmap_fixed).
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS node

FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
COPY --from=node /usr/local/ /usr/local/
ADD --checksum=sha256:97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc --chmod=644 \
  https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip /tmp/node-win.zip
# Only the 64-bit Wine: everything that is run here is x64. The links give it the usual names.
RUN apt-get update -qq \
  && apt-get install -y --no-install-recommends ca-certificates git unzip xvfb xauth x11-utils x11-apps imagemagick \
       libatomic1 libfontconfig1 libfreetype6 libgnutls30t64 libxcomposite1 libxcursor1 libxfixes3 libxi6 \
       libxinerama1 libxrandr2 libxrender1 libdbus-1-3 fonts-dejavu-core wine64=10.0~repack-6 libwine=10.0~repack-6 \
  && printf '#!/bin/sh\nexec /usr/lib/wine/wine64 "$@"\n' > /usr/local/bin/wine && chmod 755 /usr/local/bin/wine \
  && ln -s /usr/lib/wine/wineserver64 /usr/local/bin/wineserver \
  && printf '#!/bin/sh\nexec wine wineboot "$@"\n' > /usr/local/bin/wineboot && chmod 755 /usr/local/bin/wineboot \
  && test -x /usr/local/bin/wine && test -x /usr/local/bin/wineserver \
  && unzip -q /tmp/node-win.zip -d /opt && mv /opt/node-v24.24.0-win-x64 /opt/node-win && rm /tmp/node-win.zip \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --shell /bin/bash person
USER person
WORKDIR /home/person
# mscoree and mshtml off: Wine would otherwise offer to download .NET and a browser engine.
ENV WINEDEBUG=-all WINEDLLOVERRIDES=mscoree,mshtml= WINEPREFIX=/home/person/.wine
