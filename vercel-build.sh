#!/bin/sh
set -e

# Migrasi + seed hanya untuk build Production (preview tidak menyentuh DB production).
if [ "$VERCEL_ENV" = "production" ] && [ -n "$DATABASE_URL" ]; then
  npx prisma migrate deploy
  npx prisma db seed
fi

npm run build
