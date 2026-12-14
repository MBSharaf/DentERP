#!/usr/bin/env bash
# Restore a Denttag database backup produced by backup-denttag.sh.
#   restore-denttag.sh /opt/denttag/deploy/backups/DenttagProdDb_YYYYMMDD_HHMMSS.bak.gz.enc
# Stops the API, restores over DenttagProdDb, starts the API. Asks for confirmation first.
set -Eeuo pipefail
umask 077
ENC="${1:?Path to .bak.enc file}"
DEPLOY_DIR="${DEPLOY_DIR:-/opt/denttag/deploy}"
read_env() { grep -E "^$1=" "$DEPLOY_DIR/.env" | tail -1 | cut -d= -f2-; }
SQL_SA_PASSWORD="$(read_env SQL_SA_PASSWORD)"
BACKUP_PASSPHRASE="${BACKUP_PASSPHRASE:-$(read_env BACKUP_PASSPHRASE)}"
export BACKUP_PASSPHRASE

read -r -p "This REPLACES the live Denttag database with $(basename "$ENC"). Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

BAK="$(basename "$ENC" .gz.enc)"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$ENC" | gunzip > "$DEPLOY_DIR/backups/$BAK"
chown 10001 "$DEPLOY_DIR/backups/$BAK"
docker stop denttag-api
docker exec denttag-sql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$SQL_SA_PASSWORD" -C -b -Q \
  "ALTER DATABASE [DenttagProdDb] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE [DenttagProdDb] FROM DISK = N'/var/opt/mssql/backups/$BAK' WITH REPLACE, CHECKSUM; ALTER DATABASE [DenttagProdDb] SET MULTI_USER;"
rm -f "$DEPLOY_DIR/backups/$BAK"
docker start denttag-api
echo "Restored $BAK."
