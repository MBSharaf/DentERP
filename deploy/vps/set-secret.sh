#!/usr/bin/env bash
# Set one secret in /opt/denttag/deploy/.env without it showing on screen or in shell history.
#   ssh -t root@<server> /opt/denttag/deploy/vps/set-secret.sh BACKUP_SMTP_APP_PASSWORD
set -Eeuo pipefail
umask 077
KEY="${1:?Name of the setting, e.g. BACKUP_SMTP_APP_PASSWORD}"
ENV_FILE="${ENV_FILE:-/opt/denttag/deploy/.env}"
[[ "$KEY" =~ ^[A-Z0-9_]+$ ]] || { echo "Invalid name: $KEY"; exit 1; }
read -r -s -p "Paste the value for $KEY and press Enter (nothing will show): " VALUE; echo
VALUE="${VALUE// /}"   # Google shows app passwords in groups of four with spaces.
[ -n "$VALUE" ] || { echo "Empty value, nothing changed."; exit 1; }
TMP="$(mktemp)"
grep -v "^$KEY=" "$ENV_FILE" > "$TMP" || true
printf '%s=%s\n' "$KEY" "$VALUE" >> "$TMP"
cat "$TMP" > "$ENV_FILE"; rm -f "$TMP"
echo "$KEY saved."
