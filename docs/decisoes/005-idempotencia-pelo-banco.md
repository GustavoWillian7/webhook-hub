# 005: Idempotência pela constraint única do banco

## Contexto

Parceiros podem reenviar o mesmo evento por falha de rede, retry deles ou duplicação no transporte. O hub precisa garantir que um evento com o mesmo identificador externo de uma mesma origem seja processado uma única vez.

## Decisão

A unicidade é garantida por uma **constraint de banco** `(sourceId, externalId)` na tabela `Event`, não por um `if` na aplicação.

O fluxo é:

1. A ingestão valida assinatura e extrai `externalId`.
2. Faz `findUnique` pela constraint composta.
3. Se já existe, devolve `200` com `{ id, status: "already_received" }`.
4. Se não existe, cria o evento, as entregas e as mensagens de outbox **dentro de uma transação**.

## Alternativas descartadas

- **Verificação em memória/cache**: não funciona com múltiplas instâncias da API.
- **`INSERT ... ON CONFLICT` sem leitura prévia**: possível, mas dificulta retornar o id existente de forma amigável na API.

## Consequências

- Duas requisições simultâneas com o mesmo `externalId` não criam eventos duplicados, porque o banco serializa o conflito.
- A aplicação precisa tratar o erro de violação de unicidade como resposta idempotente (hoje a leitura prévia cobre o caminho comum; em alta concorrência o tratamento de exceção seria o próximo passo).
- O parceiro pode repetir o envio à vontade: a resposta sempre será 200 (já recebido) ou 202 (aceito).
