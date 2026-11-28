#!/usr/bin/env bash
set -euo pipefail

echo "=== Atualizando AMG Fechamento de Caixa no servidor1 ==="
cd /opt/fechamento-caixa
git pull origin main
docker compose --env-file /opt/fechamento-caixa/.env -f deploy/docker-compose.prod.yml up -d --build
echo "=== Aguardando verificação de saúde da API ==="
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3333/api/health >/dev/null 2>&1; then
    echo "API online e saudável!"
    exit 0
  fi
  sleep 2
done
echo "ERRO: API não respondeu dentro do tempo esperado."
docker compose --env-file /opt/fechamento-caixa/.env -f deploy/docker-compose.prod.yml logs --tail=50 backend
exit 1
