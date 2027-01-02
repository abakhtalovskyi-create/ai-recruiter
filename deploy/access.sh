#!/usr/bin/env bash
# Everything a person needs to get in, shown only in this terminal:  ./deploy/access.sh you@example.com [partner@example.com ...]
# Each address becomes an administrator with a password of its own; the shared login stays as it is.
# Prints the site login and a one-time link to the admin panel.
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

[ -n "$(value CLAUDE_CODE_OAUTH_TOKEN)$(value ANTHROPIC_API_KEY)" ] || echo "Claude is not connected yet: run ./deploy/claude.sh"
