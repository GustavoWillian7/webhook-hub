# Webhook Hub

Hub de webhooks com reenvio, idempotência e observabilidade.

Recebe eventos assinados de parceiros, garante que nenhum evento seja perdido ou processado duas vezes e entrega em URLs de destino com retentativas automáticas.

## O que é e por que existe

Quando um parceiro envia webhooks para o seu sistema, três problemas aparecem:

1. **O destino pode estar fora do ar** — e o evento se perde se você só repassar a requisição.
2. **O parceiro pode reenviar o mesmo evento** — e seu sistema processa duas vezes.
3. **Você precisa rastrear o que aconteceu** — e reenviar manualmente quando necessário.

Este projeto é uma versão de estudo de serviços como Svix e Hookdeck. Ele guarda cada evento no PostgreSQL, grava uma fila de entregas (outbox) na mesma transação, e um worker consome essa fila tentando entregar para cada destino com backoff exponencial e jitter. O dashboard mostra eventos, tentativas, falhas e a fila de mortos.

## Arquitetura

```mermaid
flowchart LR
    Partner["Parceiro"] -->|POST /ingest/:sourceSlug| API["API (Express)"]
    API -->|valida assinatura + idempotência| DB["PostgreSQL"]
    API -->|grava Outbox| DB
    API -->|dispatcher| Redis["Redis / BullMQ"]
    Worker["Worker"] -->|consome jobs| Redis
    Worker -->|POST assinado| Dest["Destinos"]
    Web["Dashboard React"] -->|/api/*| API

    subgraph "Outbox pattern"
        DB
        Redis
    end
```

### Fluxo principal

1. O parceiro envia um evento assinado com HMAC-SHA256.
2. A API valida assinatura, timestamp e idempotência `(sourceId, externalId)`.
3. O evento, as entregas (`Delivery`) e as mensagens de outbox são gravados **na mesma transação**.
4. Um dispatcher lê o outbox e enfileira jobs no BullMQ com `jobId = deliveryId`.
5. O worker tenta entregar para cada destino; em caso de falha transitória, reagenda com backoff. Após o máximo de tentativas, a entrega vai para a fila de mortos.

## Stack

- Node.js 22 LTS + TypeScript (strict)
- Express + Zod
- PostgreSQL 16
- Redis 7 + BullMQ
- React + Vite (dashboard)
- Vitest + Supertest (testes)
- Docker Compose (stack completa)

## Como rodar com Docker (sem Node instalado)

A cada tag `v*`, as imagens são construídas e publicadas no `ghcr.io` pelo workflow [`.github/workflows/docker.yml`](./.github/workflows/docker.yml). Localmente, você pode buildar com `docker compose`:

```bash
# 1. Copie as variáveis de ambiente
cp .env.example .env

# 2. Suba toda a stack (banco, fila, API, worker, dashboard e simuladores)
docker compose --profile full up -d
```

Acesse:

- Dashboard: `http://localhost:8080`
- API: `http://localhost:3001`
- Simulador de destino: `http://localhost:4001`

Para enviar eventos de teste pelo simulador de parceiro:

```bash
docker run --rm --network webhook-hub_default \
  webhook-hub/partner-simulator:latest \
  node apps/simulators/partner/dist/index.js \
  --url http://api:3001 \
  --source storefront \
  --secret storefront-secret-development-only \
  --type order.created \
  --count 10 \
  --rate 5
```

Para subir só banco e Redis (modo dev local):

```bash
docker compose up -d
npm install
npm run dev --workspace api
npm run dev --workspace web
```

A API estará em `http://localhost:3001` e o dashboard em `http://localhost:5173`.

## Variáveis de ambiente

Principais (veja `.env.example` para a lista completa):

- `DATABASE_URL` — PostgreSQL
- `REDIS_URL` — Redis/BullMQ
- `ADMIN_API_KEY` — chave para endpoints administrativos
- `RUN_MODE` — `api`, `worker` ou `all` (modo `all` roda API e worker no mesmo container)
- `DESTINATION_HOST` — hostname do simulador de destino (`destination-simulator` no Docker)
- `DESTINATION_FAILURE_RATE` / `DESTINATION_LATENCY_MS` / `DESTINATION_STATUS_CODE` — comportamento do simulador de destino

## Verificação

```bash
npm run lint
npm run typecheck
npm test
```

## Decisões e trade-offs

As decisões de arquitetura estão registradas em [`docs/decisoes/`](./docs/decisoes/):

- [001 — Padrão outbox para enfileirar entregas](./docs/decisoes/001-outbox.md)
- [002 — Fila de mortos: listagem vs reprocessamento](./docs/decisoes/002-fila-de-mortos-listagem-vs-reprocessamento.md)
- [003 — Docker completo com imagens de produção](./docs/decisoes/003-docker-completo.md)
- [004 — Fila de execução: BullMQ vs pg-boss](./docs/decisoes/004-bullmq-vs-pg-boss.md)
- [005 — Idempotência pela constraint única do banco](./docs/decisoes/005-idempotencia-pelo-banco.md)
- [006 — Classificação das respostas de entrega](./docs/decisoes/006-classificacao-de-respostas.md)
- [007 — Proteção contra SSRF nos destinos](./docs/decisoes/007-ssrf.md)

## O que eu faria em produção

- **Criptografar segredos no banco**: hoje `signingSecret` é texto plano. Em produção usaria criptografia determinística com chave separada.
- **Rate limit por source**: evitar que um parceiro mal configurado sobrecarregue a fila.
- **Particionar tabelas de tentativas**: `DeliveryAttempt` cresce rápido; particionamento por mês ou por `createdAt` ajuda retenção.
- **Métricas e alertas**: expor contadores para Prometheus (taxa de sucesso, tamanho da fila, idade da entrega mais antiga) e alertar quando crescer a fila de mortos.
- **Revisão de BullMQ vs pg-boss**: se o custo do Redis for proibitivo, a fila de execução pode migrar para pg-boss usando o mesmo Postgres.
- **Validação de SSRF mais rígida**: resolver DNS na hora da entrega e recusar IPs dinâmicos privados.

## Demo

> TODO: gravar GIF mostrando o dashboard em ação — envio de eventos pelo simulador de parceiro, entregas bem-sucedidas, retentativas e reprocessamento da fila de mortos.

## Estrutura

- `apps/api/` — ingestão e API administrativa
- `apps/worker/` — consumidor da fila de entregas
- `apps/web/` — dashboard React
- `apps/simulators/` — parceiro e destino falsos para testes
- `packages/shared/` — utilitários compartilhados (HMAC, backoff etc.)
- `docs/decisoes/` — registros de decisões de arquitetura

## Documentação

Veja o plano completo em [`docs/plano-projeto-webhook-hub.md`](./docs/plano-projeto-webhook-hub.md).
