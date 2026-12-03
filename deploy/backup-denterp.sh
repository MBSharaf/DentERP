#!/usr/bin/env bash
set -euo pipefail

# Automated Daily Backup for Dent ERP Docker Production Stack
# Add to crontab: 0 2 * * * /opt/denterp/deploy/backup-denterp.sh >> /var/log/denterp-backup.log 2>&1

BACKUP_DIR="${BACKUP_DIR:-/opt/denterp/deploy/backups}"
DB_NAME="${DB_NAME:-DentErpProdDb}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
BAK_NAME="${DB_NAME}_${STAMP}.bak"

mkdir -p "$BACKUP_DIR"

echo "[1/3] Running SQL Server compressed CHECKSUM backup inside denterp-sql..."
docker exec denterp-sql /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "${SQL_SA_PASSWORD:?SQL_SA_PASSWORD is required}" -C -b \
  -Q "BACKUP DATABASE [${DB_NAME}] TO DISK = N'/var/opt/mssql/backups/${BAK_NAME}' WITH COMPRESSION, CHECKSUM, INIT; RESTORE VERIFYONLY FROM DISK = N'/var/opt/mssql/backups/${BAK_NAME}' WITH CHECKSUM;"

echo "[2/3] Writing last-backup.json for CEO System Health dashboard..."
SIZE_BYTES=$(stat -c%s "${BACKUP_DIR}/${BAK_NAME}" 2>/dev/null || echo 0)
cat > "${BACKUP_DIR}/last-backup.json" <<EOF
{
  "timestampUtc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "database": "${DB_NAME}",
  "fileName": "${BAK_NAME}",
  "sizeBytes": ${SIZE_BYTES},
  "verifiedChecksum": true
}
EOF

echo "[3/3] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f \( -name "*.bak" -o -name "*.tar.gz" \) -mtime +"$RETENTION_DAYS" -delete
echo "Backup verified: ${BACKUP_DIR}/${BAK_NAME}"
