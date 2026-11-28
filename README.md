# AMG Fechamento de Caixa — Arquitetura Multiloja (1 Banco por Loja) & Capacidade do `servidor1`

## 1. Isolamento Físico por Loja (Database-per-Tenant)
- **Zero tabelas compartilhadas (`tenant_id` proibido):** Cada empresa cadastrada recebe automaticamente:
  1. Um banco PostgreSQL 16 exclusivo (`loja_<identificador>`);
  2. Um usuário PostgreSQL exclusivo (`usr_loja_<identificador>`) com `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT` e `REVOKE ALL ON DATABASE ... FROM PUBLIC`;
  3. Credenciais criptografadas com **AES-256-GCM** (`DB_CREDENTIALS_MASTER_KEY`) no banco separado `amg_control`.
- **Banco de Controle (`amg_control`):** Guarda apenas cadastro comercial, plano, mensalidade, vencimento, status, nome do banco, credencial criptografada e logs administrativos. **Nenhum dado financeiro das lojas fica no banco de controle.**
- **Autenticação:** O login consulta `amg_control` apenas para localizar qual é o banco da loja, verifica se a assinatura está em dia e valida o hash `bcrypt` da senha **dentro do banco individual da loja**. O JWT assinado carrega o identificador interno e nenhuma rota aceita ID de loja vindo do navegador.

---

## 2. Gerenciamento de Conexões e Limite Real do `servidor1`

### Hardware atual verificado no `servidor1`
- **CPU:** 2 núcleos x86_64 (Debian 13)
- **RAM:** 3,7 GiB totais (~3,1 GiB livres antes da subida)
- **Disco SSD:** 453 GB totais (~418 GB livres)
- **Serviço coexistente:** `/opt/qr-intercom` (~180 MB RAM)

### Configuração dos Pools
- PostgreSQL configurado com `max_connections = 200` e `shared_buffers = 256MB`.
- Banco de controle: até `8` conexões.
- Cada loja **em uso ativo naquele instante**: pool limitado a `STORE_POOL_MAX_CONNECTIONS = 3` conexões, fechando conexões ociosas em `30s` e desmontando o pool completo após `3 minutos` sem requisições (`MAX_ACTIVE_STORE_POOLS = 40` com substituição LRU).
- **Lojas cadastradas porém sem ninguém digitando no momento consomem ZERO conexões no PostgreSQL.**

### Quantas lojas o `servidor1` aguenta com folga?
| Métrica | Limite Seguro no `servidor1` atual (3,7 GiB RAM) |
|---|---|
| **Lojas usando ao mesmo tempo (simultâneas)** | **40 a 55 lojas simultâneas** (40 pools × 3 conexões = 120 conexões < 200; consumo ~650 MB RAM total) |
| **Total de lojas cadastradas (assinantes)** | **300 a 500 lojas cadastradas** (bancos inativos ocupam apenas disco: ~15 a 40 MB por loja/ano; em 418 GB cabem milhares de bancos e backups) |

### Como crescer quando ultrapassar 300–500 lojas?
1. **Até ~1.500 lojas:** Subir a RAM da máquina para **8 GB ou 16 GB** e colocar **PgBouncer** em modo `transaction pooling` na frente do PostgreSQL (permite centenas de lojas simultâneas usando poucas conexões físicas).
2. **Acima de 1.500 lojas:** Como cada loja já tem seu próprio banco independente (`loja_<id>`) e o `amg_control` guarda o endereço de conexão de cada loja, basta adicionar um `servidor2` PostgreSQL e apontar novas lojas para ele sem mudar uma única linha das lojas existentes (sharding nativo por loja).

---

## 3. Comandos Operacionais (Migrações, Backups e Restauração)

### Rodar migrações em todas as lojas
```bash
docker exec amg_fechamento_backend node dist/scripts/migrate-all-stores.js
```

### Rodar backup imediato (banco de controle + cada loja separada)
```bash
docker exec amg_fechamento_backend node dist/scripts/backup-all.js
```

### Restaurar UMA loja específica sem afetar nenhuma outra
```bash
docker exec amg_fechamento_backend node dist/scripts/restore-store.js <UUID_DA_LOJA> <ARQUIVO.backup.json.gz>
```
