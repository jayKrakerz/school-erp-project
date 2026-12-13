#!/usr/bin/env bash
# Build and deploy to PythonAnywhere. Reads PA_USERNAME, PA_API_TOKEN and (first
# time only) SUPERADMIN_DEFAULT_PASSWORD from .env or the environment.
set -euo pipefail
cd "$(dirname "$0")"
if [[ -f .env ]]; then set -a; source .env; set +a; fi
npm ci
npm run build
python3 scripts/deploy_pythonanywhere.py
