# PROGRESSO — SaaS Fechamento de Caixa Multiloja (Database-per-Tenant)

Atualizado em: 2026-11-28

## Status Geral das Etapas
- [x] **Etapa 1:** Leitura completa da `PLANILHA DE FECHAMENTO 2026.ods`, auditoria do código React atual e descoberta/validação SSH do `servidor1` (`192.168.1.11`, Debian 13, 3.7 GiB RAM, 418 GB livres, preservando `/opt/qr-intercom`).
- [ ] **Etapa 2:** Back-end NestJS (`/backend`) + PostgreSQL 16 em Docker local com:
  - Banco de controle (`amg_control`) separado, sem dados financeiros das lojas, com credenciais de conexão AES-256-GCM criptografadas.
  - Um banco PostgreSQL (`loja_<id>`) + role exclusivo (`usr_loja_<id>`) por loja, sem acesso cruzado.
  - Pool dinâmico por loja com limite de conexões e fechamento automático de ociosas.
  - Runner automático de migrações em todas as lojas com tolerância a falhas e log individual.
  - Autenticação JWT (curta duração + refresh token), bcrypt, bloqueio temporário por tentativas, validação de CNPJ, papéis `OWNER` e `OPERATOR` na loja e `ADMIN` separado com troca obrigatória de senha no 1º login.
  - Rotinas de backup/restauração por loja (14 dias) + backup final de 30 dias antes da exclusão com dupla confirmação + exportação JSON/Excel (XLSX/CSV).
  - Suíte automatizada de testes obrigatórios de isolamento (4 cenários + cálculos da planilha + bloqueio por vencimento).
- [ ] **Etapa 3:** Importação integral da `PLANILHA DE FECHAMENTO 2026.ods` (todos os dias de Junho e Julho, entradas, Redução Z, cartões, despesas CMV/DIV) na loja demonstração *Via Taqualito* e validação matemática 100% em centavos inteiros.
- [ ] **Etapa 4:** Front-end React + HashRouter estilo planilha (grade mensal dias x formas de pagamento na ordem da ODS, navegação Enter/Tab/setas, formato `1.234,56`, auto-save com `Salvo ✓`, modo celular por dia + coluna fixa, fila offline com reenvio automático, páginas LGPD/Termos, remoção total de credenciais antigas e de `localStorage` financeiro).
- [ ] **Etapa 5:** Painel Admin completo (MRR, lojas, status, vencimento com tolerância configurável, registrar pagamento manual, redefinir senha sem exibir senhas, "Entrar como a loja" auditado nos dois bancos, excluir loja com dupla confirmação, módulo isolado pronto para Asaas/Mercado Pago).
- [ ] **Etapa 6:** Deploy em `/opt/fechamento-caixa` no `servidor1` com restart automático, backups diários via cron, HTTPS público para a API, CORS restrito e deploy automático do front-end no GitHub Pages via GitHub Actions.
- [ ] **Etapa 7:** Teste ponta a ponta em produção (criar loja teste, lançar dia, testar mobile 360px/768px/desktop, bloquear por vencimento, excluir loja teste) e relatório final em linguagem simples.
