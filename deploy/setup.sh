#!/usr/bin/env bash
# First start on a server:  ./deploy/setup.sh recruiter.example.com
# Closed test behind one login and password:  PRIVATE=1 ./deploy/setup.sh recruiter.example.com
# Creates .env with random secrets (never overwrites an existing one), builds and starts everything.
set -euo pipefail
cd "$(dirname "$0")/.."

domain="${1:-}"
command -v docker >/dev/null || { echo "Docker is not installed: https://docs.docker.com/engine/install/ubuntu/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "The docker compose plugin is missing."; exit 1; }

if [ ! -f .env ]; then
  [ -n "$domain" ] || { echo "Usage: ./deploy/setup.sh <domain>"; exit 1; }
  secret() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
  (umask 077; sed \
    -e "s|^DOMAIN=.*|DOMAIN=$domain|" \
    -e "s|^APP_URL=.*|APP_URL=https://$domain|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(secret)|" \
    -e "s|^SESSION_SECRET=.*|SESSION_SECRET=$(secret)|" \
    -e "s|^TELEGRAM_LINK_SECRET=.*|TELEGRAM_LINK_SECRET=$(secret)|" \
    .env.example > .env)
  [ -z "${PRIVATE:-}" ] || sed -i "s|^SITE_LOGIN=.*|SITE_LOGIN=dforce:$(secret | cut -c1-20)|" .env
  echo "Created .env with random secrets."
else
  echo "Using the existing .env."
fi
value() { sed -n "s/^$1=//p" .env | head -1; }

# A server that already serves other sites keeps its own web server; ours then stays on 127.0.0.1.
args=()
if [ -z "$(docker compose ps -q caddy 2>/dev/null)" ] && ss -ltnH 2>/dev/null | awk '{print $4}' | grep -qE ':(80|443)$'; then
  args+=(--scale caddy=0)
  port="$(value WEB_PORT)"
  echo "Ports 80/443 are taken: starting without Caddy. Proxy $(value DOMAIN) to 127.0.0.1:${port:-3000}."
fi
[ -z "$(value TELEGRAM_BOT_TOKEN)" ] || export COMPOSE_PROFILES=bot

docker compose build
docker compose up -d "${args[@]}"
docker compose ps
[ -n "$(value ANTHROPIC_API_KEY)$(value CLAUDE_CODE_OAUTH_TOKEN)" ] || \
  echo "No model access yet: add CLAUDE_CODE_OAUTH_TOKEN (claude setup-token) to .env and run this script again."
[ -z "$(value SITE_LOGIN)" ] || echo "The site is closed: login and password are in SITE_LOGIN in .env."
echo "Make yourself an admin:  docker compose exec web pnpm -s tsx scripts/admin.ts you@example.com"
