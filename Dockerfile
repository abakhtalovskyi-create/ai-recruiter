# One image for web, worker and bot; docker-compose.yml picks the command.
FROM node:22-slim AS base
# pnpm is installed into the image (shared cache), so containers never download it at start.
ENV COREPACK_HOME=/usr/local/share/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate && chmod -R a+rX /usr/local/share/corepack
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
# The heap limit keeps the build from pushing out other sites on a shared server.
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1536
# The web build reads no secrets; the database is only needed at runtime.
RUN DATABASE_URL=postgres://build@localhost/build pnpm --filter @air/web build

FROM base
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 CV_DIR=/data/cv
# Claude Code CLI: lets testing run on a Claude subscription (CLAUDE_CODE_OAUTH_TOKEN) instead of an API key.
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /data/cv && chown -R node:node /data
USER node
VOLUME /data/cv
EXPOSE 3000
CMD ["pnpm", "--filter", "@air/web", "start"]
