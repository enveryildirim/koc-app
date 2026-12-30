#!/bin/sh
# Açılış: veri klasörünü hazırla, bekleyen migration'ları uygula, sunucuyu başlat.
set -e
mkdir -p /app/data/storage
node prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma
exec node server.js
