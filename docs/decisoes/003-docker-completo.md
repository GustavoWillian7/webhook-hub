# 003: Docker completo com imagens de produção

## Contexto

O projeto já rodava localmente com `npm install` e `docker compose up -d` apenas para banco e Redis. Para portfólio e para um deploy eventual em plataformas gratuitas, precisamos de um ambiente que funcione só com Docker, sem exigir Node na máquina.

## Decisão

1. **Um Dockerfile multi-target** na raiz gera as imagens de `api`, `worker`, `web`, `destination-simulator` e `partner-simulator`. Cada target copia apenas os artefatos necessários e instala apenas dependências de produção na imagem final.
2. **Build com `tsc`**: cada app TypeScript passa a ter scripts `build` e `start`. O pacote `@webhook-hub/shared` é compilado para `dist/` e seus caminhos de exportação apontam para lá.
3. **`RUN_MODE=api|worker|all`**: o entrypoint de produção da API (`apps/api/src/start.ts`) inicia a API sozinha (`api`), a API junto com o worker como processo filho (`all`) ou, no container `worker`, roda só o worker. O modo `all` é a saída para deploys gratuitos onde worker separado custa caro.
4. **Frontend servido pelo nginx**: o build do Vite vira arquivos estáticos. O nginx faz proxy de `/api` para o serviço `api` no compose.
5. **`docker compose --profile full up`**: sobe banco, fila, API, worker, web e simuladores em uma única stack, com `depends_on` e healthchecks.
6. **OpenSSL nas imagens Node**: a imagem `node:22-slim` não vem com o pacote `openssl`. Sem ele, o Prisma detecta a versão errada da libssl e falha em runtime. Por isso, `openssl` é instalado em todos os targets que usam Prisma (api/worker) e também nos simuladores para consistência.
7. **Seed aponta para um único simulador de destino**: o `seed.ts` criava três destinos nas portas `4001`, `4002` e `4003`, mas a stack Docker sobe apenas um simulador na porta `4001`. O seed foi ajustado para usar `DESTINATION_HOST` e a porta `4001` para todos os destinos, diferenciando-os pelo path.

## Consequências

- Imagens finais não contêm devDependencies nem código-fonte TypeScript.
- O processo de build adiciona um passo a mais no desenvolvimento (`npm run build --workspace shared` é executado automaticamente no `postinstall`).
- O modo `all` sacrifica um pouco de elegância no desligamento (worker roda como filho) em troca de poder rodar tudo num único container em plataformas gratuitas.
- A separação por targets mantém o Dockerfile único e evita duplicar lógica de instalação entre imagens.
