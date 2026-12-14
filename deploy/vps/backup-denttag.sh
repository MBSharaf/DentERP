#!/usr/bin/env bash
# Nightly Denttag backup on the shared server.
#   1. SQL Server backup (checksummed, verified) -> gzip -> encrypted with AES-256 (openssl, PBKDF2).
#   2. Uploaded files (/data/storage in denttag-api) -> tar.gz -> encrypted.
#   3. The encrypted database backup is emailed off the server (Gmail SMTP, app password).
#   4. Encrypted copies older than RETENTION_DAYS are deleted from the server.
# Nothing unencrypted is left on disk. Touches only denttag-* containers and /opt/denttag.
# Cron: 30 2 * * * /opt/denttag/deploy/vps/backup-denttag.sh >> /var/log/denttag-backup.log 2>&1
set -Eeuo pipefail
umask 077

DEPLOY_DIR="${DEPLOY_DIR:-/opt/denttag/deploy}"
ENV_FILE="${ENV_FILE:-$DEPLOY_DIR/.env}"
BACKUP_DIR="$DEPLOY_DIR/backups"
DB_NAME="DenttagProdDb"
RETENTION_DAYS="${RETENTION_DAYS:-35}"
# Gmail rejects messages over 25 MB; base64 adds about a third.
MAX_EMAIL_BYTES=$((17 * 1024 * 1024))

read_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2-; }
SQL_SA_PASSWORD="$(read_env SQL_SA_PASSWORD)"
BACKUP_PASSPHRASE="$(read_env BACKUP_PASSPHRASE)"
BACKUP_EMAIL_TO="$(read_env BACKUP_EMAIL_TO)"
BACKUP_SMTP_USER="$(read_env BACKUP_SMTP_USER)"
BACKUP_SMTP_APP_PASSWORD="$(read_env BACKUP_SMTP_APP_PASSWORD)"
export BACKUP_PASSPHRASE BACKUP_EMAIL_TO BACKUP_SMTP_USER BACKUP_SMTP_APP_PASSWORD

: "${SQL_SA_PASSWORD:?SQL_SA_PASSWORD missing in .env}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE missing in .env}"

STAMP="$(date -u +%Y%m%d_%H%M%S)"
BAK="${DB_NAME}_${STAMP}.bak"
mkdir -p "$BACKUP_DIR"

send_mail() { # subject, body, [attachment]
  [ -n "$BACKUP_SMTP_USER" ] && [ -n "$BACKUP_SMTP_APP_PASSWORD" ] && [ -n "$BACKUP_EMAIL_TO" ] || {
    echo "Email not configured (BACKUP_SMTP_USER / BACKUP_SMTP_APP_PASSWORD / BACKUP_EMAIL_TO); skipping mail."
    return 0
  }
  python3 - "$1" "$2" "${3:-}" <<'PY'
import os, smtplib, ssl, sys
from email.message import EmailMessage
subject, body, attachment = sys.argv[1], sys.argv[2], sys.argv[3]
msg = EmailMessage()
msg["Subject"] = subject
msg["From"] = os.environ["BACKUP_SMTP_USER"]
msg["To"] = os.environ["BACKUP_EMAIL_TO"]
msg.set_content(body)
if attachment:
    with open(attachment, "rb") as f:
        msg.add_attachment(f.read(), maintype="application", subtype="octet-stream",
                           filename=os.path.basename(attachment))
with smtplib.SMTP("smtp.gmail.com", 587, timeout=60) as s:
    s.starttls(context=ssl.create_default_context())
    s.login(os.environ["BACKUP_SMTP_USER"], os.environ["BACKUP_SMTP_APP_PASSWORD"])
    s.send_message(msg)
PY
}

on_error() {
  echo "Backup FAILED at line $1"
  send_mail "Denttag backup FAILED $(date -u +%F)" "The nightly backup failed at line $1 of backup-denttag.sh. See /var/log/denttag-backup.log on the server." || true
}
trap 'on_error $LINENO' ERR

encrypt() { # in, out
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$1" -out "$2"
}

echo "[$(date -u +%FT%TZ)] 1/4 SQL backup"
docker exec denttag-sql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$SQL_SA_PASSWORD" -C -b \
  -Q "BACKUP DATABASE [$DB_NAME] TO DISK = N'/var/opt/mssql/backups/$BAK' WITH CHECKSUM, INIT; RESTORE VERIFYONLY FROM DISK = N'/var/opt/mssql/backups/$BAK' WITH CHECKSUM;" >/dev/null
# Express edition cannot compress backups itself, so gzip before encrypting.
gzip -9 "$BACKUP_DIR/$BAK"
encrypt "$BACKUP_DIR/$BAK.gz" "$BACKUP_DIR/$BAK.gz.enc"
rm -f "$BACKUP_DIR/$BAK.gz"

echo "2/4 Uploaded files"
FILES="files_${STAMP}.tar.gz"
docker exec denttag-api tar czf - -C /data/storage --exclude=./backups . > "$BACKUP_DIR/$FILES"
encrypt "$BACKUP_DIR/$FILES" "$BACKUP_DIR/$FILES.enc"
rm -f "$BACKUP_DIR/$FILES"

DB_SIZE=$(stat -c%s "$BACKUP_DIR/$BAK.gz.enc")
FILES_SIZE=$(stat -c%s "$BACKUP_DIR/$FILES.enc")
cat > "$BACKUP_DIR/last-backup.json" <<JSON
{
  "timestampUtc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "database": "$DB_NAME",
  "fileName": "$BAK.gz.enc",
  "sizeBytes": $DB_SIZE,
  "verifiedChecksum": true
}
JSON
chmod 644 "$BACKUP_DIR/last-backup.json"

echo "3/4 Email"
SUMMARY="Database: $BAK.gz.enc ($DB_SIZE bytes)
Files: $FILES.enc ($FILES_SIZE bytes, kept on the server only)
Both are AES-256 encrypted with the backup passphrase. Restore steps: docs/deployment-and-backups.md."
if [ "$DB_SIZE" -le "$MAX_EMAIL_BYTES" ]; then
  send_mail "Denttag backup $(date -u +%F)" "$SUMMARY" "$BACKUP_DIR/$BAK.gz.enc"
else
  send_mail "Denttag backup $(date -u +%F) - too large to attach" "$SUMMARY

The database backup is larger than Gmail allows, so it stays on the server only. Time to move off-server backups to cloud storage."
fi

echo "4/4 Prune older than $RETENTION_DAYS days"
find "$BACKUP_DIR" -type f -name "*.enc" -mtime +"$RETENTION_DAYS" -delete
echo "Done: $BAK.gz.enc, $FILES.enc"
