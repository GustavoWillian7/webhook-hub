#!/bin/sh
set -e

echo "Running database migrations..."
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma

echo "Seeding database..."
node apps/api/dist/prisma/seed.js

echo "Starting API..."
exec node apps/api/dist/start.js
