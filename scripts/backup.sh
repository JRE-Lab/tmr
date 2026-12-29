#!/usr/bin/env sh
# TMR Postgres backup — pg_dump the durable data (runs, leads, outcome labels)
# to a timestamped, gzipped file OUTSIDE the container volume. Run from the project folder:
#   sh scripts/backup.sh
# Restore with:
#   gunzip -c backups/tmr-YYYYMMDD-HHMMSS.sql.gz | docker compose exec -T tmr-db psql -U tmr -d tmr
#
# A single-VPS volume is a single point of failure for the entire calibration /
# label thesis — schedule this (e.g. a daily cron appended to the host crontab,
# or copy the dump off-box with scp/rclone) before any real data lands.
set -e
cd "$(dirname "$0")/.."
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p backups
docker compose exec -T tmr-db pg_dump -U tmr -d tmr | gzip > "backups/tmr-${STAMP}.sql.gz"
echo "wrote backups/tmr-${STAMP}.sql.gz"
