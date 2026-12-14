# 002: Fila de mortos — separar listagem de reprocessamento

## Contexto

A tela "Fila de mortos" do dashboard precisa exibir as entregas que atingiram o status `dead` e permitir reprocessá-las em lote. Inicialmente, tanto a carga da tela quanto o botão "Reprocessar todos" chamavam o mesmo endpoint:

- `POST /admin/deliveries/retry-dead`

Esse endpoint faz duas coisas ao mesmo tempo: **lista** as entregas mortas e **reprocessa** todas elas, alterando o status para `pending` e criando mensagens no outbox. Como retorno, ele devolve `{ scheduled: number }`, enquanto a tela esperava `{ data: DeadDelivery[] }`. O resultado era uma tela que parecia não carregar e, pior, a cada atualização reprocessava as entregas sem aviso.

## Decisão

Separar as responsabilidades em dois endpoints distintos:

- `GET /admin/deliveries/dead` — lista entregas mortas com filtros (`sourceId`, `destinationId`, `from`, `to`). Retorna `{ data: DeadDelivery[] }` e não altera estado.
- `POST /admin/deliveries/retry-dead` — permanece como ação de reprocessamento em lote. Retorna `{ scheduled: number }` e só é chamado pelo botão "Reprocessar todos".

## Consequências

- A tela carrega corretamente sem efeitos colaterais.
- O botão de reprocessar tem uma semântica clara: é uma mutação explícita, desabilitada quando a lista está vazia.
- Duplicação leve na query de filtro, mas mantém cada endpoint com uma única responsabilidade.
