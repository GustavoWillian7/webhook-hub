# syntax=docker/dockerfile:1
FROM node:22-slim AS base

# Instala dependências mínimas do sistema para o Prisma e healthchecks.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    dumb-init \
    curl \
    openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copia apenas os package.json/workspace locks para cachear o npm ci.
COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/worker/package*.json ./apps/worker/
COPY apps/web/package*.json ./apps/web/
COPY apps/simulators/destination/package*.json ./apps/simulators/destination/
COPY apps/simulators/partner/package*.json ./apps/simulators/partner/
COPY packages/shared/package*.json ./packages/shared/

# Remove o package-lock do host para que `npm install` gere um novo com as
# dependências opcionais nativas da plataforma Linux (ex.: Rollup do Vite).
RUN rm -f package-lock.json

# Instala todas as dependências (dev + prod) para compilar.
# --ignore-scripts evita que o postinstall da raiz tente compilar antes do código estar presente.
RUN npm install --include-workspace-root --workspaces --ignore-scripts

# Copia o restante do código.
COPY . .

# Gera o cliente Prisma e compila todos os workspaces (incluindo o seed da API).
RUN npm run db:generate --workspace api && \
    npm run build --workspace @webhook-hub/shared && \
    npm run build --workspace api && \
    npm run build --workspace worker && \
    npm run build --workspace web && \
    npm run build --workspace destination-simulator && \
    npm run build --workspace partner-simulator && \
    npx tsc --project apps/api/tsconfig.seed.json

# -----------------------------------------------------------------------------
# Target: api
# -----------------------------------------------------------------------------
FROM node:22-slim AS api

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init curl openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

# Copia os package.json para instalar apenas dependências de produção.
COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/worker/package*.json ./apps/worker/
COPY apps/web/package*.json ./apps/web/
COPY apps/simulators/destination/package*.json ./apps/simulators/destination/
COPY apps/simulators/partner/package*.json ./apps/simulators/partner/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --include-workspace-root --workspaces --omit=dev --ignore-scripts

# Faz o Prisma CLI baixar o engine binário enquanto ainda somos root;
# assim o entrypoint pode rodar migrations como usuário não-root.
RUN npx prisma --version

# Copia os artefatos de build e os arquivos necessários em runtime.
COPY --from=base /app/apps/api/dist ./apps/api/dist
COPY --from=base /app/apps/api/prisma ./apps/api/prisma
COPY --from=base /app/apps/worker/dist ./apps/worker/dist
COPY --from=base /app/packages/shared/dist ./packages/shared/dist
# O cliente Prisma é gerado em node_modules/.prisma durante o build.
COPY --from=base /app/node_modules/.prisma ./node_modules/.prisma

RUN groupadd -r webhook && useradd -r -g webhook webhook
USER webhook

EXPOSE 3001

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -fsS http://localhost:3001/health > /dev/null || exit 1

COPY apps/api/docker-entrypoint.sh ./docker-entrypoint.sh

ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "./docker-entrypoint.sh"]

# -----------------------------------------------------------------------------
# Target: worker
# -----------------------------------------------------------------------------
FROM node:22-slim AS worker

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/worker/package*.json ./apps/worker/
COPY apps/web/package*.json ./apps/web/
COPY apps/simulators/destination/package*.json ./apps/simulators/destination/
COPY apps/simulators/partner/package*.json ./apps/simulators/partner/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --include-workspace-root --workspaces --omit=dev --ignore-scripts

COPY --from=base /app/apps/worker/dist ./apps/worker/dist
COPY --from=base /app/apps/api/prisma ./apps/api/prisma
COPY --from=base /app/packages/shared/dist ./packages/shared/dist
# O cliente Prisma é gerado em node_modules/.prisma durante o build.
COPY --from=base /app/node_modules/.prisma ./node_modules/.prisma

RUN groupadd -r webhook && useradd -r -g webhook webhook
USER webhook

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "apps/worker/dist/index.js"]

# -----------------------------------------------------------------------------
# Target: web
# -----------------------------------------------------------------------------
FROM nginx:1.27-alpine AS web

COPY --from=base /app/apps/web/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

RUN adduser -D -H -u 1000 webhook || true
# Nginx no Alpine já roda como nobody por padrão; mantemos o usuário não-root.

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ > /dev/null || exit 1

# -----------------------------------------------------------------------------
# Target: destination-simulator
# -----------------------------------------------------------------------------
FROM node:22-slim AS destination-simulator

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/worker/package*.json ./apps/worker/
COPY apps/web/package*.json ./apps/web/
COPY apps/simulators/destination/package*.json ./apps/simulators/destination/
COPY apps/simulators/partner/package*.json ./apps/simulators/partner/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --include-workspace-root --workspaces --omit=dev --ignore-scripts

COPY --from=base /app/apps/simulators/destination/dist ./apps/simulators/destination/dist
COPY --from=base /app/packages/shared/dist ./packages/shared/dist

RUN groupadd -r webhook && useradd -r -g webhook webhook
USER webhook

EXPOSE 4001

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "apps/simulators/destination/dist/index.js"]

# -----------------------------------------------------------------------------
# Target: partner-simulator
# -----------------------------------------------------------------------------
FROM node:22-slim AS partner-simulator

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/worker/package*.json ./apps/worker/
COPY apps/web/package*.json ./apps/web/
COPY apps/simulators/destination/package*.json ./apps/simulators/destination/
COPY apps/simulators/partner/package*.json ./apps/simulators/partner/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --include-workspace-root --workspaces --omit=dev --ignore-scripts

COPY --from=base /app/apps/simulators/partner/dist ./apps/simulators/partner/dist
COPY --from=base /app/packages/shared/dist ./packages/shared/dist

RUN groupadd -r webhook && useradd -r -g webhook webhook
USER webhook

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "apps/simulators/partner/dist/index.js"]
