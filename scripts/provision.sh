#!/usr/bin/env bash
# One-time local provisioning for SplitEasy.
#
#   bash scripts/provision.sh            # install from the npm registry
#   OFFLINE=1 bash scripts/provision.sh  # install only from the local npm cache
#
# After this has run once, development, tests, the production build and the
# running application need no network access. See README.md ("Offline use").
set -euo pipefail
cd "$(dirname "$0")/.."

export CHECKPOINT_DISABLE=1 NEXT_TELEMETRY_DISABLED=1

node -e 'const [maj,min]=process.versions.node.split(".").map(Number); if (maj<20||(maj===20&&min<19)) { console.error("Node.js >= 20.19 is required, found "+process.version); process.exit(1); }'

echo "==> Installing dependencies from package-lock.json"
if [[ "${OFFLINE:-0}" == "1" ]]; then
  npm ci --offline --no-audit --no-fund
else
  npm ci --no-audit --no-fund
fi

if [[ ! -f .env ]]; then
  echo "==> Creating .env with a random local session secret"
  secret="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64url"))')"
  sed "s|^NEXTAUTH_SECRET=.*|NEXTAUTH_SECRET=\"${secret}\"|" .env.example > .env
else
  echo "==> Keeping existing .env"
fi

echo "==> Generating Prisma client (uses the query engine installed by npm ci)"
npx prisma generate

echo "==> Applying migrations and loading synthetic demo data"
npm run db:setup

echo
echo "Done. Start the app with 'npm run dev' and sign in as ava@example.com / demo-password."
