# 001: Padrão outbox para enfileirar entregas

## Contexto

O hub recebe eventos via HTTP e precisa entregá-los de forma assíncrona para URLs externas. Se enfileirarmos diretamente na requisição de ingestão, corremos riscos:

1. Se o Redis cair entre o commit do banco e o envio para a fila, o evento é perdido ou fica pendente para sempre.
2. Se o envio para a fila for lento, a resposta HTTP fica presa.
3. Se houver duas instâncias, uma mesma delivery pode ser enfileirada duas vezes.

## Decisão

Adotar o padrão **outbox**:

- A ingestão grava o `Event`, as `Delivery` e as `OutboxMessage` **na mesma transação do PostgreSQL**.
- Um dispatcher separado lê a tabela `OutboxMessage` periodicamente, enfileira no BullMQ e apaga as mensagens na mesma transação.
- O `jobId` do BullMQ é o `id` da `Delivery`, garantindo que uma delivery só tenha um job ativo por vez.

## Consequências

- A ingestão responde rápido, sem depender do Redis.
- Se o Redis cair após o commit do Postgres, nenhuma entrega é perdida: elas ficam no outbox até o dispatcher conseguir enfileirar.
- Se dois dispatchers rodarem juntos, `FOR UPDATE SKIP LOCKED` impede que leiam a mesma mensagem.
- Adiciona uma tabela e um processo extra, mas elimina a perda de eventos e duplicatas.
