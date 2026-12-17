#!/bin/sh
set -e

# Migrasi hanya untuk build Production (preview tidak menyentuh DB production).
# Seed demo dijalankan sekali secara manual, tidak setiap deploy.
if [ "$VERCEL_ENV" = "production" ] && [ -n "$DATABASE_URL" ]; then
  npx prisma migrate deploy
  node scripts/one-time-lapaku-production.mjs
fi

npm run build
