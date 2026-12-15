#!/bin/sh
# Açılış: veri klasörlerini hazırla, birimleri denetle, bekleyen migration'ları uygula, sunucuyu başlat.
set -e
mkdir -p /app/data/storage /app/data/backups
# Her birimin kurumu ve türü olmalı; yoksa migration başlamadan durur ve veritabanı değişmez (DEPLOY.md, bölüm 11)
node scripts/check-institution-types.mjs
node prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma
exec node server.js
