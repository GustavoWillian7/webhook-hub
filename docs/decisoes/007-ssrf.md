# 007: Proteção contra SSRF nos destinos

## Contexto

O hub faz `POST` para URLs cadastradas pelos usuários/administradores. Se não houver restrição, um destino malicioso pode apontar para serviços internos (localhost, IPs privados, metadata de nuvem) e explorar a infraestrutura.

## Decisão

Validar toda URL de destino no cadastro (`POST /admin/destinations`) e na atualização (`PATCH /admin/destinations/:id`) usando `packages/shared/src/ssrf.ts`:

- Rejeita protocolos diferentes de `http:`/`https:`.
- Rejeita `localhost`, `metadata.google.internal`, `169.254.169.254` e TLDs `.internal`/`.local`.
- Rejeita IPs privados (10/8, 172.16/12, 192.168/16), loopback, link-local, multicast e reservados.
- Em desenvolvimento, a verificação pode ser relaxada via `ALLOW_PRIVATE_DESTINATIONS=true`.

## Alternativas descartadas

- **Validar só na hora da entrega**: a URL já estaria salva no banco; é mais seguro e claro rejeitar no cadastro.
- **Resolver DNS antes de cada request**: eficaz, mas adiciona latência e complexidade. A validação sintática + ranges de IP cobre os casos mais comuns; em produção, combinar com DNS dinâmico seria o próximo passo.

## Consequências

- URLs internas não podem ser cadastradas acidentalmente em produção.
- O simulador de destino no Docker (`destination-simulator`) usa um hostname de rede Docker, não um IP privado, então passa pela validação quando cadastrado via seed.
