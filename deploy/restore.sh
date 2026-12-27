#!/usr/bin/env bash
# Put the database back from a dump:  ./deploy/restore.sh backups/db-2026-12-27T0300.dump
# The dump goes into a new database first; the current one is only renamed, never dropped.
set -euo pipefail
dump="$(realpath "${1:?Usage: ./deploy/restore.sh <dump file>}")"
cd "$(dirname "$0")/.."
export COMPOSE_PROFILES=bot
sql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -q -U air -d postgres -c "$1"; }
stamp=$(date -u +%Y%m%d%H%M%S)

sql "create database air_new_$stamp"
docker compose exec -T db pg_restore -U air -d "air_new_$stamp" --no-owner --exit-on-error < "$dump"

running=$(docker compose ps --services --status running | grep -E '^(web|worker|bot)$' || true)
[ -z "$running" ] || docker compose stop $running
sql "alter database air rename to air_old_$stamp"
sql "alter database air_new_$stamp rename to air"
[ -z "$running" ] || docker compose start $running
echo "Restored. The previous database is kept as air_old_$stamp."
