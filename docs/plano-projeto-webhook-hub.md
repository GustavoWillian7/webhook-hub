# Plano: Hub de webhooks com reenvio e idempotência

Criado em 11/12/2026. Status: **PLANEJADO, não iniciado.**

Nome provisório do repositório: `webhook-hub` (trocar à vontade).

## 1. O que é

Um serviço intermediário entre quem **envia** eventos (parceiros: marketplace, gateway de pagamento,
transportadora) e quem **recebe** (os sistemas internos). Ele garante que:

- nenhum evento seja perdido, mesmo se o destino estiver fora do ar;
- nenhum evento seja processado duas vezes, mesmo se o parceiro reenviar;
- só eventos autênticos (assinados) sejam aceitos;
- seja possível ver o que aconteceu com cada evento e reenviar manualmente.

Exemplos reais do mesmo tipo de serviço: Svix, Hookdeck. A ideia é construir uma versão de estudo.

## 2. Custo zero (requisito)

**Todo o projeto roda localmente com Docker, sem custo e sem cartão.** O deploy público é opcional.

| Item | Solução gratuita | Precisa de cartão? |
|---|---|---|
| Desenvolvimento | Docker Desktop + Node 22 local | Não |
| Repositório | GitHub público | Não |
| CI | GitHub Actions (gratuito em repositório público) | Não |
| Imagens Docker | GitHub Container Registry (ghcr.io), público | Não |
| Demo para recrutador | GIF/vídeo no README, gravado localmente | Não |

**Deploy público (opcional, só se continuar gratuito e sem cartão):**

| Peça | Opção | Observação |
|---|---|---|
| Dashboard (frontend) | Vercel | Já usado no portfólio. |
| Postgres | Neon (plano free) | Banco dorme quando ocioso; acorda na primeira consulta. |
| Redis | Upstash (plano free) | Tem limite de comandos por mês. O BullMQ consome comandos mesmo parado; ver item 9. |
| API + worker | Render (plano free) | Dorme após um tempo sem acesso. Worker separado é pago, então no deploy a API e o worker rodam **no mesmo processo** (variável `RUN_MODE=all`). |

> As condições de planos gratuitos mudam com frequência. **Conferir na época do deploy** se ainda são
> gratuitas e sem cartão. Se algum exigir cartão, não fazer deploy: o GIF no README basta para portfólio.
> Evitar Fly.io e Railway, que costumam exigir cartão ou ter só período de teste.

## 3. Stack

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | TypeScript (strict) + Node 22 LTS | Foco do perfil (backend Node). |
| HTTP | Express + zod | Já conhecido; o foco do estudo é fila, Docker e testes, não um framework novo. |
| Banco | PostgreSQL 16 | `FOR UPDATE SKIP LOCKED` para o outbox; `jsonb` para payload. |
| ORM | Prisma | Migrations e tipos; `$queryRaw` onde precisar de SQL específico. |
| Fila | BullMQ + Redis 7 | Reenvio com atraso, concorrência, jobs repetidos. |
| Frontend | React + Vite + TypeScript | Dashboard simples. |
| Testes | Vitest + Supertest | Rápido e compatível com TypeScript sem configuração extra. |
| Logs | pino | JSON estruturado, com id de correlação. |
| Monorepo | npm workspaces | Sem ferramenta extra. |

## 4. Conceitos e modelo de dados

- **Source (origem):** um parceiro que envia eventos. Tem `slug` (usado na URL) e um `signingSecret`
  para validar a assinatura.
- **Destination (destino):** uma URL que recebe eventos. Tem filtro de tipos de evento (ex.: `order.*`),
  o próprio `signingSecret` (o hub também assina o que envia) e um `active`.
- **Event (evento):** o que chegou de uma Source. Guarda `externalId` (id do parceiro), `type`,
  `payload` (jsonb), `headers` e `receivedAt`. **Único por (sourceId, externalId)**: é a idempotência.
- **Delivery (entrega):** um evento × um destino. Status: `pending`, `succeeded`, `failed` (falha
  permanente) ou `dead` (esgotou as tentativas). Guarda `attemptCount` e `nextAttemptAt`.
- **DeliveryAttempt (tentativa):** cada tentativa: `statusCode`, `durationMs`, trecho da resposta, erro e data.
- **OutboxMessage:** entregas a enfileirar, gravadas na mesma transação do evento (ver item 5).

```mermaid
erDiagram
  Source ||--o{ Event : envia
  Event ||--o{ Delivery : gera
  Destination ||--o{ Delivery : recebe
  Delivery ||--o{ DeliveryAttempt : tem
  Delivery ||--o| OutboxMessage : enfileira
```

## 5. Fluxo principal

```mermaid
sequenceDiagram
  participant P as Parceiro
  participant API as API (ingestão)
  participant DB as Postgres
  participant D as Dispatcher (outbox)
  participant Q as Redis/BullMQ
  participant W as Worker
  participant Dest as Destino

  P->>API: POST /ingest/:sourceSlug (assinado)
  API->>API: valida assinatura + timestamp
  API->>DB: transação: Event + Deliveries + Outbox
  API-->>P: 202 Accepted (ou 200 se já recebido)
  D->>DB: lê Outbox (SKIP LOCKED)
  D->>Q: enfileira entregas
  W->>Q: consome job
  W->>Dest: POST assinado (timeout 10s)
  alt 2xx
    W->>DB: Delivery = succeeded
  else 5xx / timeout / 429
    W->>Q: reenfileira com atraso crescente
  else outro 4xx
    W->>DB: Delivery = failed
  end
```

### Regras importantes

1. **Assinatura de entrada:** header `X-Signature: t=<timestamp>,v1=<hmac>`, com HMAC-SHA256 sobre
   `timestamp + "." + corpoBruto`. Comparação com `crypto.timingSafeEqual`. Recusar se o timestamp
   tiver mais de 5 minutos (evita ataque de repetição). **Usar o corpo bruto**, não o JSON reparseado.
2. **Idempotência:** constraint única (sourceId, externalId). Evento repetido devolve `200` com o id
   já existente e não gera entregas novas. A unicidade fica no banco, não num `if` antes do insert
   (senão duas requisições simultâneas passam juntas).
3. **Padrão outbox:** evento, entregas e mensagens de outbox são gravados **na mesma transação**. Um
   dispatcher lê o outbox e enfileira no BullMQ. Se o Redis cair logo depois do commit, nada se perde.
   O id do job no BullMQ é o id da Delivery, para que reenfileirar duas vezes não duplique.
4. **Resposta rápida:** a ingestão só grava e responde. Nunca chama o destino dentro da requisição.
5. **Reenvio:** atraso exponencial com jitter (ex.: 10s, 30s, 2min, 10min, 30min, 1h, 3h, 6h), no máximo
   8 tentativas. Depois disso, a Delivery vira `dead`. Respeitar o header `Retry-After` em respostas 429.
6. **Classificação da resposta:**
   - 2xx = sucesso;
   - 408, 429, 5xx, timeout ou erro de rede = tentar de novo;
   - outros 4xx = falha permanente (o destino rejeitou o conteúdo).
7. **Assinatura de saída:** o hub assina o que envia com o segredo do destino, no mesmo formato. Envia
   também `X-Webhook-Id` (id do evento) para que o destino possa ser idempotente.
8. **Proteção contra SSRF:** ao cadastrar um destino, recusar URLs que apontem para IPs privados,
   localhost ou metadados de nuvem (169.254.169.254). Exceção configurável só em desenvolvimento.
9. **Limites:** corpo de no máximo 256 KB na ingestão; resposta do destino guardada até 2 KB.

## 6. Estrutura do repositório

```
webhook-hub/
├── apps/
│   ├── api/            # ingestão + API administrativa + dispatcher do outbox
│   ├── worker/         # consumidor do BullMQ (entregas)
│   ├── web/            # dashboard React
│   └── simulators/     # parceiro falso e destino instável (para demo e testes)
├── packages/
│   └── shared/         # assinatura HMAC, cálculo de atraso, tipos compartilhados
├── docs/
│   └── decisoes/       # 001-outbox.md, 002-bullmq.md ...
├── docker-compose.yml
├── .env.example
├── CLAUDE.md           # copiar do modelo-CLAUDE.md e ajustar
└── README.md
```

## 7. Fases

Cada fase é pequena de propósito, para o Kimi conseguir executar e você conseguir revisar.
**Só passar para a próxima quando os critérios de aceite estiverem cumpridos e o `/code-review` no Claude
não apontar problema importante.**

Sugestão de prompt para o Kimi em cada fase:
> Leia o CLAUDE.md e o docs/plano.md. Execute somente a Fase N. Siga o processo de trabalho do
> CLAUDE.md. Ao terminar, rode a verificação da fase e relate o resultado.

(Copie este plano para `docs/plano.md` dentro do repositório.)

---

### Fase 0: Fundação

**Entregas**
- Monorepo com npm workspaces (`apps/*`, `packages/*`).
- TypeScript strict, ESLint, Prettier, Vitest configurados na raiz.
- `docker-compose.yml` com `postgres:16-alpine` e `redis:7-alpine`, com healthcheck e volume nomeado.
- `.env.example` com todas as variáveis.
- `apps/api` com `GET /health` que confere banco e Redis.
- GitHub Actions: instalar, `lint`, `typecheck`, `test`, usando Postgres e Redis como service containers.
- `CLAUDE.md` (do modelo) ajustado para este projeto.

**Aceite**
- [ ] `docker compose up -d` e `npm run dev --workspace api` → `/health` responde `{ db: "ok", redis: "ok" }`.
- [ ] CI verde no primeiro push.

**Verificação:** `npm run lint && npm run typecheck && npm test`

---

### Fase 1: Modelo de dados

**Entregas**
- Schema Prisma com Source, Destination, Event, Delivery, DeliveryAttempt e OutboxMessage (item 4).
- Constraint única (sourceId, externalId); índices em `Delivery(status, nextAttemptAt)` e `OutboxMessage(createdAt)`.
- Seed: 2 sources, 3 destinations.

**Aceite**
- [ ] `npx prisma migrate dev` aplica sem erro num banco limpo.
- [ ] Seed roda duas vezes sem duplicar (upsert).

---

### Fase 2: Ingestão com assinatura e idempotência

**Entregas**
- `packages/shared`: `sign(secret, timestamp, body)` e `verify(...)` com `timingSafeEqual`.
- `POST /ingest/:sourceSlug`: corpo bruto, limite de 256 KB, valida assinatura e timestamp, extrai
  `externalId` e `type` (header ou corpo, a definir e registrar em `docs/decisoes/`).
- Transação: Event + Deliveries (destinos ativos cujo filtro casa com o tipo) + OutboxMessages.
- Respostas: 202 (novo), 200 (repetido), 401 (assinatura inválida ou expirada), 404 (source inexistente), 413 (muito grande).

**Aceite**
- [ ] Testes unitários de `sign`/`verify` (válida, inválida, expirada, corpo alterado).
- [ ] Teste de integração: **10 requisições simultâneas** com o mesmo `externalId` geram 1 evento só.
- [ ] Teste de integração: evento sem destino compatível é gravado com 0 entregas.

---

### Fase 3: Outbox e fila

**Entregas**
- Dispatcher (dentro da `api`, em laço com intervalo de 1s): lê até 100 mensagens com
  `FOR UPDATE SKIP LOCKED`, enfileira no BullMQ com `jobId = deliveryId` e apaga as mensagens na mesma transação.
- `docs/decisoes/001-outbox.md`: por que outbox, e não enfileirar direto na requisição.

**Aceite**
- [ ] Teste: com o Redis parado, a ingestão continua respondendo 202; ao religar o Redis, os jobs aparecem.
- [ ] Teste: dois dispatchers rodando juntos não enfileiram a mesma entrega duas vezes.

---

### Fase 4: Worker de entrega

**Entregas**
- `apps/worker`: consome a fila, faz o POST com timeout de 10s, assina a saída, envia `X-Webhook-Id`.
- `packages/shared`: `computeBackoff(attempt)` com jitter e `classifyResponse(status, error)`.
- Grava cada DeliveryAttempt; atualiza o status da Delivery; reenfileira com atraso; marca `dead` após 8 tentativas.
- Respeita `Retry-After`.
- `apps/simulators/destination`: servidor com taxa de falha, latência e status configuráveis por variável de ambiente.

**Aceite**
- [ ] Testes unitários de `computeBackoff` e `classifyResponse` (tabela de casos).
- [ ] Teste de integração com o destino simulado: 500 duas vezes e depois 200 → `succeeded` com 3 tentativas.
- [ ] Teste: 400 → `failed` com 1 tentativa, sem reenvio.

---

### Fase 5: Desligamento seguro e observabilidade

**Entregas**
- SIGTERM/SIGINT: API para de aceitar conexões; worker termina o job atual e para de pegar novos;
  dispatcher termina o lote; conexões fechadas na ordem certa. **Sem `process.exit()` forçado.**
- Logs pino com `eventId`/`deliveryId` em todas as linhas do fluxo.
- `GET /metrics` simples (JSON): contagem por status, tamanho da fila, entregas na última hora.

**Aceite**
- [ ] Teste manual documentado: `docker compose stop worker` durante uma entrega não perde nem duplica o evento.

---

### Fase 6: API administrativa

**Entregas**
- Autenticação simples por API key no header (`X-Admin-Key`), comparada em tempo constante.
- CRUD de Sources e Destinations (com a validação de SSRF do item 5.8). O segredo é exibido **só na criação**.
- Listagem de eventos com filtros (source, tipo, status, período) e paginação por cursor.
- Detalhe do evento com entregas e tentativas.
- `POST /deliveries/:id/retry` (reenvio manual) e `POST /deliveries/retry-dead` (reprocessar mortas, com filtro).

**Aceite**
- [ ] Testes de integração das rotas, incluindo 401 sem a chave.
- [ ] Reenvio manual chamado duas vezes seguidas gera um único job.
- [ ] Listagens nunca devolvem `signingSecret`.

---

### Fase 7: Dashboard

**Entregas**
- `apps/web`: login com a API key (guardada em memória ou `sessionStorage`).
- Telas: eventos (lista + filtros), detalhe (linha do tempo das tentativas, payload formatado), destinos,
  fila de mortos com botão de reprocessar.
- Botões de gravação desabilitados durante a requisição.

**Aceite**
- [ ] Fluxo completo pelo navegador: cadastrar destino → enviar evento pelo simulador → ver a entrega → reenviar.

---

### Fase 8: Simulador de parceiro e roteiro de demo

**Entregas**
- `apps/simulators/partner`: CLI que envia eventos assinados, com opções `--duplicates`,
  `--bad-signature`, `--rate 50/s`.
- `scripts/demo.sh`: sobe tudo, envia um lote com duplicados e assinaturas inválidas, deixa o destino
  instável e mostra o resultado no dashboard.

**Aceite**
- [ ] Demo roda do zero com dois comandos: `docker compose up -d` e `npm run demo`.

---

### Fase 9: Docker completo

**Entregas**
- Dockerfile multi-stage para api, worker, web e simulators (imagem final sem devDependencies, usuário não root).
- `docker-compose.yml` com perfil `full`: tudo em containers, com healthchecks e `depends_on: condition: service_healthy`.
- CI: build das imagens e publicação no ghcr.io a cada tag.
- Variável `RUN_MODE=api|worker|all` (o modo `all` é para o deploy gratuito, item 2).

**Aceite**
- [ ] Clone limpo + `docker compose --profile full up` → sistema funcionando sem Node instalado.

---

### Fase 10: Documentação de portfólio

**Entregas**
- README: o que é, por que existe, diagrama de arquitetura (Mermaid), como rodar, GIF da demo,
  seção **"Decisões e trade-offs"** com link para `docs/decisoes/`.
- Decisões mínimas: outbox; BullMQ x pg-boss; idempotência pelo banco; classificação de respostas; SSRF.
- Seção "O que eu faria em produção": criptografar segredos no banco, rate limit por source,
  particionar tabelas de tentativas, métricas em Prometheus.
- (Opcional) Deploy gratuito seguindo o item 2.

**Aceite**
- [ ] Alguém sem contexto consegue rodar a demo só lendo o README.
- [ ] Repositório fixado no perfil do GitHub.

## 8. Fora do escopo (para não inchar)

- Multiusuário, organizações, planos de assinatura.
- Transformação de payload por script.
- Entrega em ordem garantida por chave (anotar como evolução possível).
- Kubernetes.

## 9. Riscos e cuidados

- **Upstash x BullMQ no deploy:** o worker e o agendador do BullMQ fazem comandos ao Redis mesmo sem
  jobs, o que pode estourar o limite gratuito. Se acontecer: aumentar intervalos (`drainDelay`,
  `stalledInterval`) ou registrar em `docs/decisoes/` a troca para pg-boss (fila no próprio Postgres).
- **Testes flaky com fila:** nos testes de integração, esperar por condição (status no banco) com
  tempo limite, nunca `sleep` fixo.
- **Kimi e o escopo:** se ele começar a adiantar fases ou refatorar o que não foi pedido, reforçar
  "execute somente a Fase N" e reverter o que estiver fora.
- **Entender o código:** antes de fechar cada fase, conseguir explicar com as próprias palavras por que
  cada peça existe. É isso que conta em entrevista.

## 10. Conceitos que você vai praticar

Idempotência · HMAC e comparação em tempo constante · ataque de repetição · padrão outbox ·
`SKIP LOCKED` · reenvio exponencial com jitter · fila de mortos · desligamento seguro · SSRF ·
Docker multi-stage · healthchecks · CI com service containers · ADRs (registros de decisão).
