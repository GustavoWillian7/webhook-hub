# Webhook Hub

Hub de webhooks com reenvio, idempotência e observabilidade.

Recebe eventos assinados de parceiros, garante que nenhum evento seja perdido ou processado duas vezes e entrega em URLs de destino com retentativas automáticas.

## Stack

- Node.js 22 LTS + TypeScript (strict)
- Express + Zod
- PostgreSQL 16
- Redis 7 + BullMQ
- React + Vite (dashboard)
- Vitest + Supertest (testes)
- Docker Compose (banco e fila)

## Como rodar

```bash
# 1. Copie as variáveis de ambiente
cp .env.example .env

# 2. Suba o banco e o Redis
docker compose up -d

# 3. Instale as dependências
npm install

# 4. Rode a API em modo dev
npm run dev --workspace api
```

A API estará disponível em `http://localhost:3001`.

## Verificação

```bash
npm run lint
npm run typecheck
npm test
```

## Estrutura

- `apps/api/` — ingestão e API administrativa
- `apps/worker/` — consumidor da fila de entregas
- `apps/web/` — dashboard React
- `apps/simulators/` — parceiro e destino falsos para testes
- `packages/shared/` — utilitários compartilhados (HMAC, backoff etc.)
- `docs/decisoes/` — registros de decisões de arquitetura

## Documentação

Veja o plano completo em [`docs/plano-projeto-webhook-hub.md`](./docs/plano-projeto-webhook-hub.md).
