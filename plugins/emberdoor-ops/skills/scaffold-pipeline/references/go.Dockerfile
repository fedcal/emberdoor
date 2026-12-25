# syntax=docker/dockerfile:1
# Go service: a static binary on a base with no shell and no package manager.
# Image digests were read on 2026-12-25 with: docker buildx imagetools inspect <image:tag>
# golang 1.27.5 is the toolchain of this build; move it together with the toolchain line of go.mod.
FROM golang:1.27.5@sha256:3e9fdd830830e9c6005d172aefd8a14aa1fd193c9975c6cb244b7810173f6d1a AS build
WORKDIR /src
# The modules are their own layer, so a change of code does not download them again.
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# <MAIN-PACKAGE> is the directory of package main, for example ./cmd/api
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app <MAIN-PACKAGE>

FROM gcr.io/distroless/static-debian12:nonroot@sha256:afa5c872c891853ca7fcf1f12c3edb23f7eeef36189728842dd51042ff57f7ab
COPY --from=build /out/app /app
USER nonroot:nonroot
ENTRYPOINT ["/app"]
