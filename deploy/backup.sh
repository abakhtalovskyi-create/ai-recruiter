#!/bin/sh
# Runs inside the "backup" container: one database dump and one CV archive a day, old ones removed.
set -eu
KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"

backup() {
  stamp=$(date -u +%Y-%m-%dT%H%M)
  pg_dump -Fc -f "/backups/db-$stamp.dump.part" && mv "/backups/db-$stamp.dump.part" "/backups/db-$stamp.dump"
  tar czf "/backups/cv-$stamp.tgz.part" -C /data/cv . && mv "/backups/cv-$stamp.tgz.part" "/backups/cv-$stamp.tgz"
  find /backups -maxdepth 1 -type f \( -name 'db-*' -o -name 'cv-*' \) -mtime "+$((KEEP_DAYS - 1))" -delete
  # Shown on the admin status page. Not worth failing the backup for.
  psql -qc "insert into system_status (key) values ('backup') on conflict (key) do update set at = now()" || true
  echo "$(date -u +%FT%TZ) backup $stamp done"
}

umask 077
if [ "${1:-}" = now ]; then backup; exit; fi
while true; do
  # A failed run is logged and retried in an hour instead of stopping the container.
  if (backup); then sleep 86400; else echo "$(date -u +%FT%TZ) backup FAILED, retry in 1h"; sleep 3600; fi
done
