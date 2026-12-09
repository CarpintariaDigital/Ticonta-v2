# Relatório de Implementação — Fase 2: Backend de Licenças & Painel Web Admin

**Data:** 09 de Dezembro de 2026  
**Branch:** `feat/backend-licencas` (criada a partir da `main`)  
**Autor:** Agente de Engenharia Sénior / Carpintaria Digital  

---

## 1. Resumo Executivo

Foi implementada localmente toda a **Fase 2 — Backend de Licenças + Painel Web Admin** do TiConta ERP v2, mantendo o backend Python FastAPI 100% intocado, sem deploys nem escritas na base remota:

1. **Base de Dados D1 (`ticonta-api/migrations/`):**
   - Criadas as migrações `0001_initial_licensing.sql` (7 tabelas: `customers`, `installations`, `modules_catalog`, `licenses`, `payments`, `module_requests`, `audit_log`) e `0002_seed_catalog.sql` (15 módulos iniciais com preços de 500 a 1.200 MT em centavos inteiros).
   - Validadas localmente com `wrangler d1 migrations apply ticonta-db --local`.
2. **Worker Unificado com 2 Hostnames (`ticonta-api/src/`):**
   - `ticonta-api.carpintariadigital.com`: expõe apenas as 4 rotas públicas (`/api/v1/health`, `/api/v1/catalog`, `/api/v1/licenses/sync`, `/api/v1/module-requests`), com CORS restrito a `ALLOWED_ORIGINS`, rate limiting e resposta anti-enumeração.
   - `licencas.carpintariadigital.com`: serve o painel estático (`env.ASSETS`) e as rotas `/api/v1/admin/*`, exigindo assinatura RS256 válida do Cloudflare Access (`Cf-Access-Jwt-Assertion`) e presença em `ADMIN_EMAILS`. Se faltar qualquer variável/segredo, devolve `503`.
   - Qualquer outro host (incluindo `*.workers.dev`) devolve `404`.
   - Assinatura `TIC2` alinhada byte-a-byte (`payloadBytes`) com o validador do cliente (`licenseVerifier.ts`).
3. **Painel Web Admin PWA (`admin/` → `ticonta-api/painel/`):**
   - Interface mobile-first em português simples com os 7 ecrãs pedidos, resumo de total e datas antes de confirmar emissão, diálogos nativos (`<dialog>`), botões de copiar licença e enviar por WhatsApp, e exportação CSV de pagamentos.
4. **App do Cliente (`frontend/`):**
   - Adicionada a variável `NEXT_PUBLIC_LICENSE_SYNC_ENABLED` (`false` por omissão), independente de `NEXT_PUBLIC_SYNC_ENABLED`.
   - Criado `frontend/src/services/licenseSync.ts`, integrado em `licenseStore.ts`, `/dashboard/license` (campo de Código de Cliente `CL-XXXXXXXXXX`, botão "Sincronizar licença", auto-sync ao arrancar) e `/dashboard/modules` (catálogo remoto com fallback local e pedido online com fallback para WhatsApp).
   - O cliente **nunca** confia cegamente no servidor: valida a assinatura Ed25519 localmente antes de aceitar qualquer token recebido.

---

## 2. Ficheiros Criados e Modificados

### 2.1 Base de Dados e Worker (`ticonta-api/`)
- `ticonta-api/wrangler.toml` (configuração de 2 custom domains, `[assets]`, `ticonta-db`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_ORIGINS`)
- `ticonta-api/migrations/0001_initial_licensing.sql`
- `ticonta-api/migrations/0002_seed_catalog.sql`
- `ticonta-api/src/index.js`
- `ticonta-api/src/lib/access.js`, `crypto.js`, `http.js`
- `ticonta-api/src/routes/public.js`, `admin.js`
- `ticonta-api/src/vendor/ed25519.js`
- `ticonta-api/tests/worker.test.mjs`
- `ticonta-api/README.md`

### 2.2 Painel Web Admin (`admin/` + `ticonta-api/painel/`)
- `admin/index.html`, `admin/styles.css`, `admin/app.js`, `admin/manifest.webmanifest`, `admin/sw.js`, `admin/build.mjs`, `admin/README.md`
- `ticonta-api/painel/*` (compilado por `admin/build.mjs`)

### 2.3 App do Cliente (`frontend/`)
- `frontend/src/services/licenseSync.ts` (NOVO)
- `frontend/src/store/licenseStore.ts`
- `frontend/src/app/dashboard/license/page.tsx`
- `frontend/src/app/dashboard/modules/page.tsx`
- `frontend/.env.production` & `frontend/.env.example`
- `frontend/src/__tests__/services/license-sync.test.ts` (NOVO)

---

## 3. Resultados dos Testes

- **Worker (`node --test ticonta-api/tests/worker.test.mjs`):** **2/2 suites aprovadas (100%)** — cobrindo `401`, `403`, `404`, `503`, emissão `TIC2`, renovação, revogação, anti-enumeração, isolamento entre clientes, validação de entrada maliciosa e `audit_log`.
- **Frontend (`npm --prefix frontend test`):**
  - Antes da Fase 2: 68 testes aprovados (21 ficheiros).
  - Depois da Fase 2: **71 testes aprovados (22 ficheiros, 100%)**.
- **Compilação Estática (`npm --prefix frontend run build:static`):** **25/25 páginas geradas sem erros**.
- **Backend FastAPI:** Intocado (conforme regra).

---

## 4. Próximos Passos para o Dono (Parte B)

Seguir o guia em `ticonta-api/README.md`:
1. Aplicar as migrações na `ticonta-db` remota (`npx wrangler d1 migrations apply ticonta-db --remote`).
2. Configurar os segredos (`LICENSE_PRIVATE_KEY` e `ADMIN_EMAILS`).
3. Publicar o Worker (`npx wrangler deploy`) e testar com `curl`.
4. Activar `NEXT_PUBLIC_API_URL=https://ticonta-api.carpintariadigital.com` e `NEXT_PUBLIC_LICENSE_SYNC_ENABLED=true` no Cloudflare Pages e publicar o frontend.
