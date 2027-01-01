# A Linux computer with the app installed from its .deb, the real Claude Code and the plugins of the public
# marketplace. For a trial by hand and for filming (demo.sh). No login, no credential: nothing of the host goes in.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS node

FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl git locales procps python3 xdg-utils \
     xvfb xauth openbox xdotool wmctrl x11-utils imagemagick dbus-x11 ffmpeg tesseract-ocr tesseract-ocr-eng fonts-dejavu \
     libatomic1 > /dev/null \
  && locale-gen it_IT.UTF-8 en_US.UTF-8 > /dev/null \
  && useradd --create-home --uid 10001 --shell /bin/bash demo
# Node.js, which the checks of the plugin run on.
COPY --from=node /usr/local/ /usr/local/
COPY *.deb /tmp/deb/
RUN apt-get install -y -qq /tmp/deb/*.deb > /dev/null
USER demo
WORKDIR /home/demo
ENV HOME=/home/demo USER=demo LOGNAME=demo SHELL=/bin/bash LANG=it_IT.UTF-8 LANGUAGE=it DISPLAY=:99
# Claude Code by its own installer (https://code.claude.com/docs/en/setup).
RUN curl -fsSL https://claude.ai/install.sh -o /tmp/claude-install.sh && bash /tmp/claude-install.sh < /dev/null
# The lines of the README, by the command of the same name (the /plugin form needs a signed-in session).
# PLUGIN_VERSION is what the public marketplace is expected to give: a new value installs again.
ARG PLUGIN_VERSION
RUN set -e; export PATH="$HOME/.local/bin:$PATH"; \
  claude plugin marketplace add fedcal/emberdoor < /dev/null; \
  claude plugin install emberdoor-core@emberdoor < /dev/null; \
  claude plugin install emberdoor-dev@emberdoor < /dev/null; \
  claude plugin enable emberdoor-dev@emberdoor < /dev/null || echo 'enable: already on'; \
  claude --version; claude plugin list; \
  claude plugin list --json | python3 -c 'import json,sys; want=sys.argv[1]; got={p["id"]: p["version"] for p in json.load(sys.stdin)}; print(got); sys.exit(0 if got.get("emberdoor-core@emberdoor") == want else f"the marketplace gives another version than {want}")' "$PLUGIN_VERSION"
RUN git init -q "$HOME/progetto-di-esempio"
COPY --chmod=755 session.sh press.sh /usr/local/bin/
COPY find.py /usr/local/lib/find.py
CMD ["session.sh"]
