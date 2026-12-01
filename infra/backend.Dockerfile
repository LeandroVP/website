# Back-end image (ASP.NET Core, .NET 10).
# Build context: the repo root (see infra/docker-compose.yml).

# --- Stage 1: publish ---
# Runs on the builder's own architecture: a framework-dependent publish is plain IL, identical for amd64 and arm64
# (the runtime stage below is what gets pulled for the target architecture).
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
WORKDIR /src
# Restore first, on its own layer, so it is cached until the project file changes.
COPY backend/src/Website.Api/Website.Api.csproj backend/src/Website.Api/
RUN dotnet restore backend/src/Website.Api/Website.Api.csproj
COPY backend/src/Website.Api/ backend/src/Website.Api/
RUN dotnet publish backend/src/Website.Api/Website.Api.csproj \
    -c Release -o /app --no-restore --no-self-contained

# --- Stage 2: runtime ---
FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine
WORKDIR /app
COPY --from=build /app ./

# The aspnet image listens on 8080 by default; Caddy proxies to 3000 (see infra/Caddyfile).
ENV ASPNETCORE_HTTP_PORTS=3000
# Unprivileged user (the official image ships one; APP_UID is its numeric id).
USER $APP_UID
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["dotnet", "Website.Api.dll"]
