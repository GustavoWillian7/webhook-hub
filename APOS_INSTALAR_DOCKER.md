# Checklist: depois de instalar o Docker

> Arquivo temporário. Após executar os comandos abaixo com sucesso, pode excluir este arquivo.

## 1. Subir o Docker Desktop

- Abra o Docker Desktop no menu Iniciar.
- Aguarde até aparecer "Docker Desktop is running".

## 2. Verificar se o Docker está funcionando

Abra o PowerShell ou Git Bash e rode:

```bash
docker --version
docker compose version
docker run hello-world
```

## 3. Subir banco e fila do projeto

Na pasta raiz do projeto (`C:\Users\Win10\Documents\Webhook-hub`):

```bash
docker compose up -d
```

## 4. Instalar dependências (se ainda não fez)

```bash
npm install
```

## 5. Copiar variáveis de ambiente

```bash
cp .env.example .env
```

No Windows (PowerShell), se `cp` não funcionar:

```powershell
Copy-Item .env.example .env
```

## 6. Aplicar a migration do Prisma

```bash
npx --workspace api prisma migrate dev
```

Quando perguntar pelo nome da migration, confirme ou digite `init`.

## 7. Rodar o seed (duas vezes para testar idempotência)

```bash
npm run db:seed --workspace api
npm run db:seed --workspace api
```

A segunda vez não deve duplicar os registros.

## 8. Rodar a API

```bash
npm run dev --workspace api
```

## 9. Testar o healthcheck

Em outro terminal:

```bash
curl http://localhost:3001/health
```

Esperado (com banco e Redis no ar):

```json
{ "db": "ok", "redis": "ok" }
```

## 10. Rodar as verificações

```bash
npm run lint
npm run typecheck
npm test
```

## 11. Após validar tudo

Delete este arquivo:

```bash
rm APOS_INSTALAR_DOCKER.md
```
