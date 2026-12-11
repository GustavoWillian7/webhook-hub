#!/usr/bin/env bash
set -euo pipefail

# Roteiro de demo local do Webhook Hub.
# Uso: npm run demo

cd "$(dirname "$0")/.."

echo "==> Subindo banco e fila..."
docker compose up -d

echo "==> Aguardando Postgres e Redis..."
sleep 5

echo "==> Instalando dependências..."
npm install

echo "==> Aplicando migration e seed..."
npx --workspace api prisma migrate dev --name init
npm run db:seed --workspace api

echo "==> Iniciando API..."
npm run dev --workspace api &
API_PID=$!

echo "==> Iniciando worker..."
npm run dev --workspace worker &
WORKER_PID=$!

echo "==> Iniciando simulador de destino instável (2x falha, depois sucesso)..."
FAILURE_RATE=67 LATENCY_MS=200 STATUS_CODE=500 npm run dev --workspace destination-simulator &
DESTINATION_PID=$!

echo "==> Aguardando API ficar pronta..."
until curl -s http://localhost:3001/health | grep -q '"db": "ok"'; do
  sleep 1
done

echo "==> Enviando eventos pelo simulador de parceiro..."
npm run dev --workspace partner-simulator -- --source storefront --count 10 --duplicates 1 --bad-signature 2 --rate 5

echo ""
echo "==> Demo em execução!"
echo "  Dashboard: http://localhost:5173"
echo "  API:       http://localhost:3001"
echo "  Admin key: change-me-in-production-use-a-random-string-of-at-least-32-chars"
echo ""
echo "Para parar, rode: kill $API_PID $WORKER_PID $DESTINATION_PID"
echo "Ou execute: docker compose down"
