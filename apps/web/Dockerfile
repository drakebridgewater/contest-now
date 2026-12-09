# Build from the repository root:  docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# No --include-workspace-root: the build never needs the repo's lint/test tooling.
RUN npm ci --workspace apps/web --workspace packages/shared
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w apps/web

FROM nginx:alpine
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
# Built-in themes; THEME picks one at start-up, and files mounted at /themes add more.
COPY apps/web/themes /usr/share/contest/themes
COPY --chmod=755 apps/web/docker/40-theme.sh /docker-entrypoint.d/40-theme.sh
# API_UPSTREAM (host:port) picks the API nginx proxies to; see docker/30-api-upstream.sh.
COPY --chmod=755 apps/web/docker/30-api-upstream.sh /docker-entrypoint.d/30-api-upstream.sh
ENV THEME=christmas
ENV API_UPSTREAM=api:3001
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost/ || exit 1
