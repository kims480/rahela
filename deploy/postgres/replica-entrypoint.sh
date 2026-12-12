#!/bin/bash
# Hot standby: on first start, copy the primary with pg_basebackup (-R writes the
# standby settings), then follow it by streaming replication. Read-only until promoted:
#   (standby settings must be >= the primary's: max_connections, max_wal_senders, ...)
#   docker compose -p rahela -f docker-compose.prod.yml exec -T db-replica psql -U wasl -d wasl -c "select pg_promote()"
set -euo pipefail
export PGDATA=/var/lib/postgresql/data
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "standby: cloning primary…"
  mkdir -p "$PGDATA" && chown postgres:postgres "$PGDATA" && chmod 700 "$PGDATA"
  until gosu postgres pg_basebackup -d "host=db port=5432 user=replicator password=$REPL_PASSWORD application_name=db_replica" -D "$PGDATA" -R -X stream; do
    echo "standby: primary not ready (or replicator role missing), retrying in 10 s"; rm -rf "${PGDATA:?}"/*; sleep 10
  done
fi
exec docker-entrypoint.sh postgres -c hot_standby=on -c hba_file=/etc/postgresql/pg_hba.conf \
  -c max_connections=200 -c max_wal_senders=5 -c wal_level=replica -c shared_buffers=512MB
