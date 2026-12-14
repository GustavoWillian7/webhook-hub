# 006: Classificação das respostas de entrega

## Contexto

O destino pode responder de várias formas a uma entrega. O worker precisa decidir, para cada resposta, se a entrega foi bem-sucedida, se deve tentar de novo ou se deve desistir.

## Decisão

Classificar as respostas em três categorias, implementadas em `packages/shared/src/response.ts`:

- **`success`**: qualquer 2xx. A `Delivery` vira `succeeded`.
- **`retry`**: `408` (timeout), `429` (rate limit), `5xx` ou erro de rede (status `null`). A `Delivery` permanece `pending` e é reagendada.
- **`fail`**: outros 4xx. A `Delivery` vira `failed` (rejeição permanente do destino).

Se o destino enviar `Retry-After`, ele é respeitado em vez do backoff padrão.

## Alternativas descartadas

- **Repetir em qualquer erro**: desperdiçaria recursos com requisições que nunca vão dar certo (ex.: 400 por payload inválido).
- **Marcar `dead` só em 5xx**: um 4xx também é definitivo; por isso, `failed` e `dead` são distintos: `failed` é rejeição do destino, `dead` é esgotamento das tentativas permitidas.

## Consequências

- O destino tem controle sobre retries via `429` + `Retry-After`.
- Erros transitivos de rede ou instabilidade do destino não contaminam o log de falhas permanentes.
- A separação `failed`/`dead` deixa claro, no dashboard, se o problema é configuração do destino ou indisponibilidade prolongada.
