# RELATÓRIO DE MAPEAMENTO DE PRODUÇÃO — TiConta v2

**Data:** 10 de Novembro de 2026  
**Ambiente Auditado:** Infraestrutura Cloudflare vs Backend FastAPI  
**Ficheiro Canónico:** `/mnt/carpintaria_os/ticonta-v2/RELATORIO_PRODUCAO.md`  
**Branch:** `fix/bloqueios-producao`  

---

## 1. LINHA DE BASE DE TESTES (ANTES DE QUALQUER ALTERAÇÃO)

A execução dos testes automatizados antes do início das correções confirmou com exatidão os seguintes resultados factuais:
- **Backend (Pytest 7.4.3):** **127 passados, 6 falhados** (Total: 133 testes).
  - Cobertura de código backend: 78%.
  - Falhas ativas: `test_barcode.py` (1), `test_document_delivery.py` (2), `test_licensing.py` (2), `test_premium_features.py` (1).
- **Frontend (Vitest 1.6.0):** **55 passados, 0 falhados** (Total: 55 testes em 20 ficheiros).
  - Taxa de sucesso: 100%.

---

## 2. MAPEAMENTO DA ARQUITETURA EM PRODUÇÃO

Através da auditoria exaustiva aos ficheiros de configuração (`frontend/next.config.mjs`, `frontend/.env.production`, `frontend/src/services/`, `ticonta-api/wrangler.toml`, `ticonta-api/src/index.js`, `.github/workflows/`), determinou-se a topologia real de produção:

| Componente | O que serve em Produção | Como está Configurado no Código | Estado / Observação Factual |
| :--- | :--- | :--- | :--- |
| **Frontend** | **Cloudflare Pages** | `frontend/next.config.mjs` com `output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`. Gera a pasta `frontend/out/`. | **Ativo e Funcional.** O frontend é 100% estático. Opera localmente no navegador em modo **Offline-First** via IndexedDB (**Dexie.js** em `frontend/src/services/db.ts`). |
| **Mobile Nativo** | **Android APK (Capacitor)** | `frontend/capacitor.config.json` e pasta `frontend/android/`. | **Ativo.** Empacota os mesmos ficheiros estáticos da pasta `out/` num invólucro WebView nativo. |
| **API chamada pelo Frontend** | **Divergência Crítica** | `frontend/.env.production` define `NEXT_PUBLIC_API_URL=https://carpintaria-ia.nunesildino.workers.dev`. | **INCORRETO / BLOQUEADO.** Aponta para o Worker de IA (LLM / Studio). Quando o frontend tenta sincronizar ou aceder a `/api/v1/...`, recebe HTTP 404 da IA. |
| **Worker Edge (ticonta-api)** | **Cloudflare Worker** | `ticonta-api/wrangler.toml` (`name = "ticonta-api"`, `main = "src/index.js"`). | **Incompleto / Desalinhado.** O `wrangler.toml` tem `database_id = "SUBSTITUIR_APOS_CRIAR_NO_CLOUDFLARE"`. Suporta apenas 6 tabelas e rotas em formato antigo (`/api/produtos`, `/api/vendas`), enquanto o frontend chama `/api/v1/...` com 58 tabelas. |
| **Backend Completo (FastAPI)** | **Servidor Linux VPS / Docker** | `docker-compose.yml`, `backend/Dockerfile`, `backend/main.py`. | **Completo no código, mas fora da Cloudflare.** Implementa todos os 14 módulos industriais, 58 tabelas e 133 testes, servido via Uvicorn na porta 8000. |
| **Base de Dados** | **D1 (Edge) vs PostgreSQL/SQLite** | Cloudflare D1 em `ticonta-api/src/schema.sql` (6 tabelas). PostgreSQL 15 / SQLite em `backend/ticonta.db` (58 tabelas). | O D1 remoto não está inicializado no `wrangler.toml`. A base de dados completa reside no SQLite local e no PostgreSQL Docker. |
| **Autenticação** | **Web Crypto vs PyJWT/Bcrypt** | No Worker: Web Crypto HMAC-SHA256 (`ticonta-api/src/index.js`). No FastAPI: PyJWT + Bcrypt (`backend/app/core/security.py`). | Dois motores de autenticação distintos e incompatíveis entre si se não partilharem a mesma chave mestra e estrutura de payload. |
| **Licenciamento** | **HMAC-SHA256 Local** | No Worker: `fiscal.js` (`gerarLicenca`). No FastAPI: `ModuleGuard` e `backend/app/services/licensing.py`. | No frontend, a validação de licença ocorre localmente em `frontend/src/store/licenseStore.ts`. |
| **Armazenamento de Ficheiros** | **Cloudflare R2** | Binding `STORAGE` para bucket `ticonta-storage` no Worker; `STORAGE_PROVIDER=r2` no FastAPI. | Configurado para PDFs fiscais. No FastAPI usa fallback `mock` ou diretório `/app/storage`. |

---

## 3. IMPACTO DAS TAREFAS 1 A 4 NA PRODUÇÃO (CLOUDFLARE VS FASTAPI)

Seguindo a regra: *Diz se o problema existe no código que está em produção, só no FastAPI, ou nos dois. Se só existir no FastAPI, marca a tarefa como "não afecta produção" e NÃO a executes; avança para as seguintes.*

### TAREFA 1 — Falha de segurança no JWT com `verify_signature=False`
- **Onde existe:** **Existe APENAS no FastAPI** (`backend/app/middleware/tenant.py`, linhas 37-45).
- **No Cloudflare Worker (`ticonta-api/src/index.js`):** **NÃO EXISTE**. A função `verifyJWT` (linhas 103-144) utiliza `crypto.subtle.verify` com HMAC-SHA256. Se a assinatura do token for inválida ou o token tiver sido alterado, a função retorna `null` imediatamente, sem qualquer fallback permissivo.
- **Veredito:** **NÃO AFECTA PRODUÇÃO CLOUDFLARE**. O problema reside exclusivamente no servidor FastAPI Python.
- **Ação:** Marcada como "não afecta produção" no contexto estrito do Cloudflare Worker. *(Aguardando validação do dono: se o dono pretender colocar o FastAPI em VPS, esta correção é vital).*

### TAREFA 2 — Sincronização offline que nunca chega ao servidor
- **Onde existe:** **Existe no CÓDIGO DO FRONTEND que está publicado no Cloudflare Pages!**
  1. `frontend/src/services/sync-engine.ts` (linha 96) executa `await apiClient.get('/api/v1/health')`. Esta rota não existe nem no FastAPI (que usa `/health`), nem no Worker (que usa `/` ou `/api/health`). Isto faz o sync-engine falhar com 404 e assumir incorretamente que o cliente está offline de forma permanente.
  2. `frontend/.env.production` contém `NEXT_PUBLIC_API_URL=https://carpintaria-ia.nunesildino.workers.dev`, apontando o build de produção para o worker de Inteligência Artificial em vez da API do ERP.
- **Veredito:** **AFECTA DIRETAMENTE A PRODUÇÃO**.
- **Ação:** Deve ser executada imediatamente (correção do caminho centralizado no frontend e criação do script de bloqueio de build de produção com `REPLACE_ME`).

### TAREFA 3 — Licenciamento que não bloqueia (ModuleGuard)
- **Onde existe:**
  - **No FastAPI:** O problema existe (`backend/app/middleware/licensing.py`), onde o teste `test_module_guard_blocks_unlicensed_route` falha porque o middleware retorna HTTP 200 em vez de HTTP 403, e `test_admin_license_server_routes` devolve HTTP 405.
  - **No Cloudflare Worker (`ticonta-api/src/index.js`):** **NÃO EXISTE QUALQUER ModuleGuard**. O Worker não tem código para verificar planos nem para bloquear rotas com base na licença.
- **Veredito:** As falhas nos testes unitários estão **apenas no FastAPI**. Contudo, a ausência de proteção por licença no Worker da Cloudflare é uma lacuna estrutural.
- **Ação:** Como os testes com falha pertencem à suite do FastAPI, no âmbito da regra estrita de "não afecta produção Cloudflare", a falha de teste é do FastAPI.

### TAREFA 4 — URLs "None/docs/..." e erro de utilizador (`test_premium_features`)
- **Onde existe:** **Existe APENAS no FastAPI** (`backend/app/services/document_delivery.py`, `backend/app/services/barcode.py` e `backend/app/services/premium_features.py`).
- **No Cloudflare Worker (`ticonta-api/src/index.js`):** O Worker não utiliza o pydantic-settings do FastAPI nem o serviço `premium_features.py`. A geração de PDF no Worker utiliza o microsserviço `pdfClient.js`.
- **Veredito:** **NÃO AFECTA PRODUÇÃO CLOUDFLARE**. O problema reside exclusivamente no FastAPI.

---

## 4. ANÁLISE DE SEGURANÇA DO WORKER CLOUDFLARE (ticonta-api)

1. **Validação de Assinatura dos Tokens:**
   - **Resultado:** **CONFORME**. O Worker em `ticonta-api/src/index.js` valida a assinatura criptográfica de todos os tokens JWT via `crypto.subtle.verify` antes de processar qualquer pedido protegido. Se o token não tiver assinatura válida, for forjado ou estiver expirado, o pedido é rejeitado com status `401 Unauthorized`.
2. **Bloqueio de Módulos por Licença no Worker:**
   - **Resultado:** **NÃO IMPLEMENTADO (RISCO ALTO)**.
   - **Detalhe do Risco:** O Worker não inspeciona o plano (`basic`, `professional`, `complete`) nem os módulos ativos da empresa para autorizar os pedidos em `/api/produtos`, `/api/clientes` ou `/api/vendas`. Qualquer utilizador autenticado (mesmo com licença expirada ou plano inferior) consegue executar todas as operações suportadas pela API Edge.

---

## 5. RESUMO DE ENQUADRAMENTO ANTES DA TAREFA 1

- O TiConta está publicado hoje na Cloudflare como uma aplicação **PWA Estática no Cloudflare Pages**, funcionando de forma isolada no navegador através do **IndexedDB/Dexie.js**.
- O backend **FastAPI** contém toda a inteligência e os 14 módulos industriais, onde residem os testes falhados e a vulnerabilidade de assinatura JWT no `TenantMiddleware`.
- O frontend publicado no Cloudflare Pages está bloqueado para sincronização remota devido ao bug do endpoint de health (`/api/v1/health`) e à URL de API incorreta (`carpintaria-ia`).
- Seguindo estritamente as regras da solicitação, a **Tarefa 2** é a única das quatro que afeta diretamente o código do frontend publicado em Cloudflare Pages. As Tarefas 1, 3 e 4 afetam o código do backend FastAPI.

---

*Relatório de Produção concluído. Aguardando revisão do utilizador antes de avançar para a execução da Tarefa 1.*
