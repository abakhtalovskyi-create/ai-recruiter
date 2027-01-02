#!/usr/bin/env bash
# Everything a person needs to get in, shown only in this terminal:  ./deploy/access.sh you@example.com [partner@example.com ...]
# Each address becomes an administrator with a password of its own; the shared login and the token stay as they are.
# Prints the site login, a one-time link to the admin panel, and asks for the Claude token if there is none.
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -gt 0 ] || { echo "Usage: ./deploy/access.sh <email> [<email> ...]"; exit 1; }
value() { sed -n "s/^$1=//p" .env | head -1; }

login="$(value SITE_LOGIN)"
echo
echo "Site:      $(value APP_URL)"
[ -z "$login" ] || { echo "Login:     ${login%%:*}"; echo "Password:  ${login#*:}"; }
for email in "$@"; do
  echo
  docker compose exec -T web pnpm -s tsx scripts/admin.ts "$email" --lang "${ADMIN_LANG:-uk}" < /dev/null
done
echo

if [ -z "$(value CLAUDE_CODE_OAUTH_TOKEN)$(value ANTHROPIC_API_KEY)" ]; then
  read -rsp "Paste the token from 'claude setup-token' (hidden; Enter to skip): " token; echo
  token="$(printf %s "$token" | tr -d '[:space:]')"
  [ -n "$token" ] || exit 0
  [[ "$token" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "This does not look like a token, nothing changed."; exit 1; }
  sed -i "s|^CLAUDE_CODE_OAUTH_TOKEN=.*|CLAUDE_CODE_OAUTH_TOKEN=$token|" .env
  docker compose up -d
  echo "Saved. CVs are parsed from now on."
fi
