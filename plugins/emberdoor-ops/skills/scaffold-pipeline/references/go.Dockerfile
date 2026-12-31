# syntax=docker/dockerfile:1
# Go service: a static binary on a base with no shell and no package manager.
# Image digests: golang read on 2026-12-25 with docker buildx imagetools inspect <image:tag>, distroless on
# 2026-12-31 from the registry's Docker-Content-Digest. The distroless README lists the debian13 images as
# supported and its other tags as no longer updated: https://github.com/GoogleContainerTools/distroless
# golang 1.27.5 is the toolchain of this build; move it together with the toolchain line of go.mod.
FROM golang:1.27.5@sha256:3e9fdd830830e9c6005d172aefd8a14aa1fd193c9975c6cb244b7810173f6d1a AS build
WORKDIR /src
# The modules are their own layer, so a change of code does not download them again. go.su[m] copies
# go.sum when there is one: a module with no dependency has none.
COPY go.mod go.su[m] ./
RUN go mod download
COPY . .
# <MAIN-PACKAGE> is the directory of package main, for example ./cmd/api
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app <MAIN-PACKAGE>

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=build /out/app /app
USER nonroot:nonroot
ENTRYPOINT ["/app"]
