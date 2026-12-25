# One image for web, worker and bot; Fly picks the process (see fly.toml).
FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
ENV NEXT_TELEMETRY_DISABLED=1
# The web build reads no secrets; DATABASE_URL is only needed at runtime.
RUN DATABASE_URL=postgres://build@localhost/build pnpm --filter @air/web build

FROM base
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app /app
EXPOSE 3000
CMD ["pnpm", "--filter", "@air/web", "start"]
