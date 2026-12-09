# TiConta API & Painel de Licenças (`ticonta-api`)

Worker Cloudflare responsável pela API pública de licenciamento (`ticonta-api.carpintariadigital.com`) e pelo painel privado de administração (`licencas.carpintariadigital.com`), usando Cloudflare D1 (`ticonta-db`) e Workers Static Assets.

> **Nota:** Este guia é uma proposta operacional para o dono executar no terminal após rever o código.

---

## 1. Estrutura do Worker

- `migrations/`: Migrações D1 (`0001_initial_licensing.sql` e `0002_seed_catalog.sql`).
- `src/index.js`: Roteador por `Host` (`ticonta-api.carpintariadigital.com` vs `licencas.carpintariadigital.com`; qualquer outro host devolve `404`).
- `src/routes/public.js`: `/api/v1/health`, `/api/v1/catalog`, `/api/v1/licenses/sync`, `/api/v1/module-requests`.
- `src/routes/admin.js`: `/api/v1/admin/*` (protegidas por JWT do Cloudflare Access + `ADMIN_EMAILS` + `audit_log`).
- `src/lib/access.js`: Verificação criptográfica RS256 do cabeçalho `Cf-Access-Jwt-Assertion`.
- `src/lib/crypto.js`: Assinatura e verificação `TIC2` (Ed25519).
- `painel/`: Ficheiros estáticos compilados a partir de `../admin/`.

---

## 2. Passo a Passo para Publicar em Produção

### 2.1 Confirmar a base de dados `ticonta-db`
```bash
cd /mnt/carpintaria_os/ticonta-v2/ticonta-api
npx wrangler whoami
npx wrangler d1 list
```
Confirme que o `database_id` em `wrangler.toml` é o da **`ticonta-db`** (`1ba31cc3-9bd5-43d9-96a8-834067e505d6`) e **nunca** o da `ticontarh-db`.

### 2.2 Aplicar as migrações na base D1 remota
```bash
npx wrangler d1 migrations list ticonta-db --remote
npx wrangler d1 migrations apply ticonta-db --remote
npx wrangler d1 execute ticonta-db --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```

### 2.3 Configurar os Segredos (nunca no Git)
```bash
cat ~/.config/ticonta/ed25519_private.key | npx wrangler secret put LICENSE_PRIVATE_KEY
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret list
```
*(Em `ADMIN_EMAILS`, escreva: `nunesildino@gmail.com`)*.

### 2.4 Compilar o painel e publicar o Worker
```bash
node ../admin/build.mjs
npx wrangler deploy --dry-run
npx wrangler deploy
```

### 2.5 Testes pós-deploy
```bash
# 1. API pública deve responder 200
curl -s https://ticonta-api.carpintariadigital.com/api/v1/health
curl -s https://ticonta-api.carpintariadigital.com/api/v1/catalog

# 2. Admin no endereço público deve dar 404
curl -i https://ticonta-api.carpintariadigital.com/api/v1/admin/customers

# 3. Admin sem login deve redirecionar para o Access ou recusar
curl -i https://licencas.carpintariadigital.com/api/v1/admin/customers
```

### 2.6 Ligar o Frontend (Cloudflare Pages)
No painel do Cloudflare Pages (`ticonta.carpintariadigital.com`), adicione/actualize:
- `NEXT_PUBLIC_API_URL` = `https://ticonta-api.carpintariadigital.com`
- `NEXT_PUBLIC_LICENSE_SYNC_ENABLED` = `true`
- `NEXT_PUBLIC_SYNC_ENABLED` = `false` *(até à Fase 3)*

---

## 3. Testes Locais do Worker
```bash
node --test ticonta-api/tests/worker.test.mjs
```
