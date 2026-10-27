#!/bin/bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

cd "$PROJECT_DIR"

trap 'if [ $? -ne 0 ]; then echo "Refresh failed. Read the error above; your saved session is still on this Mac."; read -r -p "Press Enter to close..."; fi' EXIT
RAILWAY=(npx --yes @railway/cli@5.71.0)
echo "Checking Railway login before opening OneAssembly..."
if ! "${RAILWAY[@]}" whoami >/dev/null 2>&1; then
  "${RAILWAY[@]}" login
  "${RAILWAY[@]}" whoami >/dev/null
fi
"${RAILWAY[@]}" link --project 2c226a5d-eb7d-432e-a754-73f764d5eed3 --environment production --service oneassembly-telegram-bot
echo "OneAssembly bot session refresh"
echo "1. Log in in the browser and complete CAPTCHA if requested."
echo "2. Wait for Marketplace to load."
echo "3. Return to this window and press Enter."
echo

npm run auth

echo
echo "Uploading the new session to Railway..."
export REFRESH_STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
node src/print-session-env.mjs \
  | "${RAILWAY[@]}" variable set ONEASSEMBLY_STORAGE_STATE_BASE64 \
      --stdin \
      --service oneassembly-telegram-bot \
      --environment production

echo
echo "Session uploaded. Waiting for a successful marketplace check..."
node scripts/verify-railway.mjs
read -r -p "Press Enter to close..."
