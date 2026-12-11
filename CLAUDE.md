# CLAUDE.md

Instruções para assistentes de código (Claude Code, Kimi via Ollama ou outro) neste repositório.
Responda sempre em português.

## Projeto

<!-- Preencha em 3-5 linhas: o que é, para quem é, qual problema resolve. -->

- **O que é:** Hub de webhooks com reenvio, idempotência e observabilidade. Recebe eventos assinados de parceiros, garante que nenhum evento seja perdido ou processado duas vezes e entrega em URLs de destino com retentativas automáticas.
- **Stack:** Node.js + TypeScript + Express | PostgreSQL + Prisma | React + Vite | Docker Compose
- **Estrutura:**
  - `api/`: backend (porta 3001)
  - `web/`: frontend (porta 5173)
  - `docs/decisoes/`: decisões de arquitetura (uma por arquivo)

## Comandos

```bash
docker compose up -d          # sobe banco e serviços auxiliares
npm run dev --workspace api   # backend em modo dev
npm run dev --workspace web   # frontend em modo dev
npm test --workspace api      # testes do backend
npm run lint                  # lint em tudo
npm run typecheck             # tsc --noEmit em tudo
```

## Processo de trabalho (OBRIGATÓRIO, em toda tarefa)

Siga os passos em ordem. Não pule para a edição.

1. **Entender.** Reformule o pedido em 1-2 frases. Se algo for ambíguo e mudar o resultado, pergunte antes.
2. **Investigar.** Leia os arquivos envolvidos **inteiros**, não só o trecho. Siga o fluxo de ponta a ponta
   (rota → controller → service → repository → banco; ou tela → hook → chamada da API).
3. **Levantar o impacto.** Antes de alterar uma função, tipo ou coluna, use Grep para listar **todos** os usos
   e diga quais serão afetados.
4. **Procurar o padrão existente.** Ache o código mais parecido no projeto e siga o mesmo estilo e a mesma
   estrutura. Não invente um padrão novo se já existe um.
5. **Planejar.** Antes de editar, liste os arquivos que vai criar ou alterar e o motivo de cada um.
6. **Implementar.** Faça a menor mudança que resolve o pedido. Não refatore o que não foi pedido.
7. **Verificar.** Rode `npm run typecheck`, `npm run lint` e `npm test`. Se algo falhar, corrija e rode de novo.
   Nunca diga "pronto" sem ter rodado.
8. **Relatar.** Diga o que mudou, o que foi verificado e o que **não** foi verificado.

## Checklists por tipo de tarefa

### Alterar um campo existente (tela, relatório, API)

- [ ] Encontrei a origem do valor (coluna, cálculo ou campo derivado)?
- [ ] Listei todos os lugares que leem ou escrevem esse campo?
- [ ] Muda o contrato da API? Se sim, atualizei os tipos compartilhados e o frontend.
- [ ] Muda o banco? Se sim, criei uma **migration nova** (nunca edito uma já aplicada).
- [ ] Os testes que cobrem esse campo foram atualizados?

### Novo endpoint

- [ ] Validação da entrada com schema (zod) no controller.
- [ ] Lógica no service, acesso ao banco no repository.
- [ ] Transação quando a operação toca mais de uma tabela.
- [ ] Autenticação e autorização conferidas (quem pode chamar?).
- [ ] Resposta sem campos sensíveis (senha, token, hash).
- [ ] Teste do service (caminho feliz + erro) e teste de integração da rota.

### Nova tela

- [ ] Copiei a estrutura da tela existente mais parecida.
- [ ] Chamadas à API passam pelo cliente HTTP único do projeto (`web/src/lib/api.ts`).
- [ ] Estados de carregando, vazio e erro tratados.
- [ ] Botões de gravação ficam desabilitados durante a requisição (evita registro duplicado).
- [ ] Rota registrada e protegida, se exigir login.

### Corrigir bug

- [ ] Reproduzi o bug (ou escrevi um teste que falha) **antes** de corrigir.
- [ ] Achei a causa raiz, não só o sintoma.
- [ ] Procurei o mesmo erro em outros lugares parecidos.
- [ ] O teste que falhava agora passa.

## Regras de código

- TypeScript em modo `strict`. Não use `any`; se não tiver jeito, explique o motivo em um comentário curto.
- Camadas: Router → Controller → Service → Repository. Regra de negócio fica no service.
- Comentários só para o "porquê" (restrição escondida, contorno), no máximo 2 linhas. Nada de changelog no código.
- Não crie abstração antes da terceira repetição.
- Não instale pacote novo sem avisar. Nunca instale pacote publicado há menos de 7 dias.
- Variáveis de ambiente novas: adicione no `.env.example` e no README.

## Testes

- Ficam em `__tests__/`, na mesma pasta do código testado.
- Service: teste unitário com o repository mockado.
- Rota: teste de integração contra o banco do `docker compose` (nunca contra dados reais).
- Todo bug corrigido ganha um teste que o reproduz.

## Docker

- `docker-compose.yml` sobe tudo que o projeto precisa para rodar localmente, sem nada instalado na máquina
  além do Docker e do Node.
- Imagens com versão fixa (`postgres:16-alpine`, não `postgres:latest`).
- Nada de segredo em Dockerfile ou compose: use `.env`.

## Definição de pronto

Uma tarefa só está pronta quando:

1. `typecheck`, `lint` e `test` passam;
2. o checklist do tipo de tarefa foi conferido;
3. o README ou `docs/` foi atualizado, se mudou comando, variável de ambiente, rota ou arquitetura;
4. decisões não óbvias foram registradas em `docs/decisoes/NNN-titulo.md` (contexto, decisão, alternativas descartadas).
