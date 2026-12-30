#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN must be set (in env or .env)}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID must be set (in env or .env)}"

if [ ! -f dist/index.html ] || [ ! -f dist/campus/manifest.json ]; then
  echo "dist/ is missing index.html or campus/manifest.json — run npm run build first" >&2
  exit 1
fi

if [ -f public/_headers ]; then
  cp public/_headers dist/_headers
fi

npx --yes wrangler pages deploy dist \
  --project-name="${CF_PAGES_PROJECT:-nus-simulator}" \
  --branch="${CF_PAGES_BRANCH:-main}" \
  --commit-dirty=true
