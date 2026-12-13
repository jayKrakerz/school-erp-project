#!/usr/bin/env bash
# Refuse to deploy a frontend whose backend is down: nobody could log in.
# server.py answers 401 to this request when no token is sent.
set -euo pipefail
url="https://JarzyWav.pythonanywhere.com/api/auth/check"
status=$(curl -s -m 30 -o /dev/null -w '%{http_code}' "$url" || true)
if [[ "$status" != 401 ]]; then
  echo "Backend check failed: $url returned $status, expected 401. See DEPLOY_RUNBOOK.md." >&2
  exit 1
fi
npm run build
