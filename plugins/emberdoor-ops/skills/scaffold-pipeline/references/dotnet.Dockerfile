# syntax=docker/dockerfile:1
# ASP.NET service on a chiseled runtime image: no shell, no package manager, not root.
# Image digests were read on 2026-12-25 with: docker buildx imagetools inspect <image:tag>
# The tags are .NET 10: move both together with the TargetFramework of the project.
FROM mcr.microsoft.com/dotnet/sdk:10.0@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS build
WORKDIR /src
# A global.json that pins an SDK outside the feature band of this image stops the build: move both.
COPY . .
# <PROJECT> is the path of the project to publish, for example src/Api/Api.csproj
RUN dotnet publish <PROJECT> --configuration Release --output /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled@sha256:b0d2fb5222beaf8dd6501192a8cafbef42a04fcfcc72602ecd4c4e756aacc2fb
WORKDIR /app
COPY --from=build /out .
USER $APP_UID
# <ASSEMBLY> is the name of the published assembly, without .dll
ENTRYPOINT ["dotnet", "<ASSEMBLY>.dll"]
