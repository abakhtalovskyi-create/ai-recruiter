#!/usr/bin/env bash
# Connects the site to a Claude subscription, all in this terminal:  ./deploy/claude.sh
# 1. prints a link: open it, allow access, copy the code back here;  2. prints a token: paste it at the question.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose exec -e CLAUDE_CODE_OAUTH_TOKEN= worker claude setup-token || { echo "Sign-in did not finish, nothing changed."; exit 1; }

echo
read -rsp "Paste the token that starts with sk-ant-oat (hidden), then Enter: " token; echo
token="$(printf %s "$token" | tr -d '[:space:]')"
[[ "$token" =~ ^sk-ant-oat[A-Za-z0-9_-]{20,}$ ]] || { echo "This is not the token: it starts with sk-ant-oat. Nothing changed, run ./deploy/claude.sh again."; exit 1; }

echo "Checking that Claude answers..."
if ! out="$(echo "Say ok" | CLAUDE_CODE_OAUTH_TOKEN="$token" docker compose exec -T -e CLAUDE_CODE_OAUTH_TOKEN -w /tmp worker timeout 90 claude -p --tools "" 2>&1)"; then
  echo "Claude refused the token, nothing changed: ${out:0:300}"; exit 1
fi
sed -i "s|^CLAUDE_CODE_OAUTH_TOKEN=.*|CLAUDE_CODE_OAUTH_TOKEN=$token|" .env
docker compose up -d
docker compose exec -T db psql -qU air -c "update cv_uploads set status = 'parsed', attempts = 0, tried_at = null, error = null where status in ('failed', 'parsed') and text is not null"
echo "Done: Claude answers, waiting CVs are being read."
