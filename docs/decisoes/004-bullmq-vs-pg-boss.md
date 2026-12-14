# 004: Fila de execução — BullMQ vs pg-boss

## Contexto

As entregas precisam ser executadas fora da requisição de ingestão, com retentativa agendada, concorrência e visibilidade de status. Duas opções naturais no ecossistema Node/Postgres são:

- **pg-boss**: fila no próprio Postgres, usando `FOR UPDATE SKIP LOCKED`. Elimina a dependência do Redis.
- **BullMQ**: fila no Redis, com agendamento, concorrência, UI e métricas maduras.

## Decisão

Usar **BullMQ + Redis**.

A tabela `OutboxMessage` continua sendo a fonte de verdade imediata: a ingestão grava nela, e um dispatcher enfileira no BullMQ. O `jobId` de cada job é o `id` da `Delivery`, evitando duplicatas.

## Alternativas descartadas

- **pg-boss**: reduziria infraestrutura (só Postgres), mas adicionaria mais carga no banco de transações, e o ecossistema de observabilidade e retentativa do BullMQ é mais maduro. Foi deixado como alternativa caso o limite gratuito do Redis seja um problema no deploy (ver plano, risco 9).
- **Enfileirar direto na ingestão**: descartado pelo risco de perder eventos se o Redis cair entre o commit do banco e o envio para a fila (resolvido pelo outbox).

## Consequências

- A stack precisa do Redis, mas a confiabilidade não depende dele: eventos ficam no outbox até serem enfileirados.
- Em deploys gratuitos com Redis limitado, pode ser necessário ajustar intervalos de polling do BullMQ (`drainDelay`, `stalledInterval`) ou migrar para pg-boss.
