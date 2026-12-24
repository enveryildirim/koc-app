# DersTakip üretim imajı (Dokploy). Ayrıntı: DEPLOY.md
# Debian tabanlı: Prisma motoru (OpenSSL) ve sharp için.
ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- Bağımlılıklar ----------
FROM ${NODE_IMAGE} AS deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci --no-audit --no-fund

# ---------- Derleme ----------
FROM ${NODE_IMAGE} AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build
# Aktarım CLI'ları çalışma imajında standalone'un node_modules'u ile çalışır. Orada zod gibi paketler yoktur
# (Next.js onları kendi parçalarına gömer), bu yüzden JavaScript bağımlılıkları CLI'ın içine paketlenir.
# Dışarıda kalanlar standalone'da bulunur: @prisma/client, sharp, read-excel-file, react.
# Standalone'daki next paketinde next/headers ve next/navigation giriş dosyaları yoktur; yerlerine scripts/next-cli-stub.ts geçer.
RUN ./node_modules/.bin/esbuild scripts/import-aol-history.ts --bundle --platform=node \
    --external:@prisma/client --outfile=scripts/import-aol-history.cjs
RUN ./node_modules/.bin/esbuild scripts/import-aol-exam-archive.ts --bundle --platform=node \
    --external:@prisma/client --external:sharp --external:read-excel-file --external:react \
    --alias:server-only=./src/mcp/server-only-stub.ts \
    --alias:next/headers=./scripts/next-cli-stub.ts --alias:next/navigation=./scripts/next-cli-stub.ts \
    --outfile=scripts/import-aol-exam-archive.cjs

# ---------- Prisma CLI (açılışta migrate deploy için) ----------
# Standalone çıktısı CLI'ı içermez; yalnızca CLI ve motorları ayrı bir klasöre kurulur.
FROM ${NODE_IMAGE} AS prisma-cli
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /cli
COPY package.json ./app-package.json
RUN PRISMA_VERSION=$(node -p "require('./app-package.json').dependencies.prisma.replace(/^[^0-9]*/, '')") \
 && npm init -y >/dev/null && npm install --no-audit --no-fund "prisma@${PRISMA_VERSION}"

# ---------- Soru bulucu (services/question-crop, Python) ----------
# Kesme ekranına soru kutusu önerir; Node sunucusu ayrı süreç olarak çağırır (QUESTION_CROP_CMD).
# Sanal ortam çalışma imajıyla aynı tabanda kurulur: /usr/bin/python3 yolu iki aşamada aynıdır.
FROM ${NODE_IMAGE} AS question-crop
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv && rm -rf /var/lib/apt/lists/*
COPY services/question-crop /src/question-crop
RUN python3 -m venv /opt/question-crop && /opt/question-crop/bin/pip install --no-cache-dir /src/question-crop

# ---------- Çalışma ----------
FROM ${NODE_IMAGE} AS runner
# python3 + tesseract: soru bulucu (taranmış PDF için Türkçe ve Arapça OCR; osd tesseract-ocr ile gelir).
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    python3 tesseract-ocr tesseract-ocr-tur tesseract-ocr-ara && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/app/data/app.db \
    STORAGE_DIR=/app/data/storage \
    QUESTION_CROP_CMD=/opt/question-crop/bin/question-crop

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build --chown=node:node /app/prisma/migrations ./prisma/migrations
COPY --from=build --chown=node:node /app/scripts ./scripts
# Yönetici kurulum betiği, Next.js paketinin dışından bcryptjs kullanır.
COPY --from=build --chown=node:node /app/node_modules/bcryptjs ./node_modules/bcryptjs
COPY --from=prisma-cli --chown=node:node /cli/node_modules ./prisma-cli/node_modules
COPY --from=question-crop /opt/question-crop /opt/question-crop
COPY --chown=node:node docker-entrypoint.sh ./docker-entrypoint.sh

# Kalıcı veri: Dokploy'da adlandırılmış volume buraya bağlanır (derstakip-data → /app/data).
# Klasör imajda node kullanıcısına ait olduğu için yeni volume da bu sahiplikle oluşur.
RUN mkdir -p /app/data/storage /app/data/backups && chown -R node:node /app/data && chmod +x docker-entrypoint.sh

USER node
EXPOSE 3000
# Sağlık kontrolü: Dokploy'da ayrıca ayar girilmese de çalışır; orada girilen ayar bunun yerine geçer.
# start-period açılıştaki migration'lar içindir; bu sürede başarısız denemeler sayılmaz.
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD ["node", "-e", "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["./docker-entrypoint.sh"]
