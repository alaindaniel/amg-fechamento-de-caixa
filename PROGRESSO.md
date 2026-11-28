# PROGRESSO — SaaS Fechamento de Caixa Multiloja (Database-per-Tenant)

Atualizado em: 2026-11-28 — **100% CONCLUÍDO E EM PRODUÇÃO**

## Status Geral das Etapas
- [x] **Etapa 1:** Leitura completa da `PLANILHA DE FECHAMENTO 2026.ods`, auditoria do código React e mapeamento/acesso SSH do `servidor1` (`192.168.1.11`, Debian 13, preservando `/opt/qr-intercom` e demais containers).
- [x] **Etapa 2:** Back-end NestJS (`/backend`) + PostgreSQL 16 em Docker com:
  - Banco de controle (`amg_control`) separado, sem dados financeiros das lojas e credenciais criptografadas com AES-256-GCM.
  - Um banco físico PostgreSQL (`loja_<id>`) + usuário exclusivo (`usr_loja_<id>`) por loja, sem permissão de conectar em nenhum outro banco.
  - Pool dinâmico por loja (`max=3` conexões, fechamento ocioso e reaper automático).
  - Migrações aplicadas automaticamente em todas as lojas com tolerância a falhas e registro individual.
  - Autenticação JWT (curta duração + refresh), bcrypt, bloqueio por tentativas, validação matemática de CNPJ, perfis Dono e Operador, e Admin Master em rota separada (`#/admin`) com troca obrigatória de senha no 1º acesso.
  - Suíte automatizada de 7 testes cobrindo os 4 cenários obrigatórios de isolamento, paridade 100% com a planilha ODS e bloqueio por vencimento (`7 passed, 7 total`).
- [x] **Etapa 3:** Importação integral da `PLANILHA DE FECHAMENTO 2026.ods` na loja demonstração *Via Taqualito* (`loja_viataqualito`) com diferença `R$ 0,00` comprovada em centavos inteiros (Junho `R$ 82.354,96`, Julho `R$ 150.999,94`, Anual `R$ 233.354,90`).
- [x] **Etapa 4:** Front-end React + Vite + Tailwind + HashRouter estilo planilha (`#004586`), navegação por teclado (`Enter`, `Tab`, setas), números brasileiros (`1.234,56`), auto-save (`Salvo ✓` + `Desfazer`), responsivo em `360px`/`768px`/desktop (visão por dia + rolagem horizontal com coluna `Dia` fixa), fila offline com reenvio automático e páginas LGPD/Termos. Credenciais antigas e `localStorage` financeiro removidos do repositório.
- [x] **Etapa 5:** Painel Admin completo (`#/admin`), controle de assinatura (vencimento, tolerância, marcar pagamento recebido, aviso prévio na loja, "Entrar como a loja" auditado nos dois bancos, redefinir senha sem exibir senhas, exclusão com dupla confirmação + backup de 30 dias) e módulo isolado pronto para Asaas/Mercado Pago.
- [x] **Etapa 6:** Deploy em `/opt/fechamento-caixa` no `servidor1` com `restart: always`, backup diário separado via `/etc/cron.daily/amg-fechamento-backup`, script `/opt/fechamento-caixa/atualizar.sh`, túnel público HTTPS systemd (`amg-fechamento-tunnel.service`), CORS restrito a `https://alaindaniel.github.io` e front-end publicado no GitHub Pages com GitHub Actions.
- [x] **Etapa 7:** Teste ponta a ponta em produção concluído no ar (`https://alaindaniel.github.io/amg-fechamento-de-caixa/`): criação de loja teste, lançamento de dia, validação em tela de celular `360px`, bloqueio por vencimento e exclusão definitiva da loja teste preservando a loja de demonstração intacta.
