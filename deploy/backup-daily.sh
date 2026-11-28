#!/usr/bin/env bash
set -euo pipefail

# Rotina diária de backup individual por loja + banco de controle (retenção 14 dias; lojas excluídas 30 dias)
cd /opt/fechamento-caixa
docker exec amg_fechamento_backend node dist/scripts/backup-all.js >> /var/log/amg-fechamento-backup.log 2>&1
