# Relatório de Implementação — Fase 1: Licenciamento Assinado Offline (Ed25519)

**Data:** 25 de Novembro de 2026  
**Branch:** `feat/licenca-assinada`  
**Commit:** `cfe8e5f`  
**Autor:** Agente de Engenharia Sénior / Carpintaria Digital  

---

## 1. Resumo Executivo

Foi implementada com sucesso a **Fase 1 — Licença Assinada (sem dependência de backend)** no TiConta ERP v2.
O sistema anterior dependia de atalhos vulneráveis (validação ingénua de prefixos `TC-` com 15+ caracteres, fallbacks que desbloqueavam planos completos e módulos `*` em falha de rede, e estados padrão hardcoded com data de validade em 2027).

Com a nova implementação:
1. **Segurança Criptográfica Forte:** Adopção de assinaturas Ed25519 (`@noble/ed25519` v2.2.3) com tokens estruturados `TIC1.<payload_base64url>.<signature_base64url>`.
2. **Offline-First & Desacoplamento:** O frontend valida a licença localmente no browser usando a chave pública do emissor (`NEXT_PUBLIC_LICENSE_PUBLIC_KEY`). Nenhuma chamada de rede é necessária para validar ou manter a licença ativa.
3. **Proteção Anti-Rollback:** O Dexie IndexedDB mantém na tabela `systemMeta` o carimbo temporal do último acesso legítimo. Recuos de relógio do sistema superiores a 24 horas invalidam a verificação.
4. **Isolamento de Segredos:** A chave privada nunca reside no repositório. O gerador CLI armazena a chave em `~/.config/ticonta/ed25519_private.key` com permissões `0600` (`chmod 600`), fora da árvore git.
5. **Portaria / Guards de Módulo:** Todas as 19 rotas especializadas do dashboard estão agora protegidas por `<ModuleGuard>`. Módulos não autorizados na licença são desativados visualmente na Sidebar com ícone `<Lock />` e indicação clara de bloqueio.
6. **Integridade de Produção:** O backend FastAPI permaneceu 100% intocado. Não foram realizados deploys nem pushes para o repositório remoto.

---

## 2. Ficheiros Criados e Modificados

### 2.1 Novos Ficheiros Criados
- `tools/licencas/gerar-chaves.mjs`: Script CLI standalone para gerar par de chaves Ed25519 e guardar chave privada em `~/.config/ticonta/` (fora do repo).
- `tools/licencas/emitir-licenca.mjs`: CLI para emissão de licenças assinadas com argumentos (`--nuit`, `--plano`, `--modulos`, `--valido-ate`, `--dispositivos`).
- `tools/licencas/README.md`: Documentação operacional para emissão, backup e rotação de chaves.
- `frontend/src/config/licensePublicKey.ts`: Configuração e getter dinâmico da chave pública Ed25519.
- `frontend/src/services/licenseVerifier.ts`: Validador criptográfico com Ed25519, verificação anti-rollback e decodificação Base64URL segura.
- `frontend/src/__tests__/services/signed-license.test.ts`: Suite de testes automatizados com cobertura integral dos cenários de validação e ataque.

### 2.2 Ficheiros Modificados
- `.gitignore`: Adicionadas regras de proteção contra chaves privadas (`*.key`, `*.pem`, `tools/licencas/*.key`, `.ticonta_keys/`).
- `frontend/package.json` & `frontend/package-lock.json`: Instalação de dependência directa `@noble/ed25519@2.2.3`.
- `frontend/src/services/db.ts`: Adicionada tabela `systemMeta` à schema do Dexie com tipos TypeScript estritos.
- `frontend/src/store/licenseStore.ts`: Estado inicial limpo ("Sem licença", apenas core modules e `FREE_MODULES = []`). Validação assíncrona por Ed25519.
- `frontend/src/services/licensing.ts`: Remoção do fallback falso que concedia plano "complete" e módulos `*`. Validação estrita do formato `TIC1`.
- `frontend/src/store/admin_license.store.ts`: Remoção de `Math.random()`. Emissão bloqueada no cliente com aviso direcionando para a ferramenta CLI do emissor.
- `frontend/src/components/layout/Sidebar.tsx`: Itens bloqueados passam a `div` não clicável com `cursor-not-allowed`, `<Lock />` e tag `Bloqueado`.
- `frontend/src/app/dashboard/page.tsx`: Métricas e badges de restaurante/takeaway condicionados a `isModuleAllowed()`.
- `frontend/src/app/dashboard/license/page.tsx`: Ativação ajustada para async/await contra o validador Ed25519.
- `frontend/src/app/dashboard/*/page.tsx`: Todas as 19 páginas de módulos envolvidas pelo componente `<ModuleGuard>`.
- `ticonta-api/src/fiscal.js`: Remoção de masterKey default insegura; lança erro explícito se a variável de ambiente não estiver configurada.
- `frontend/src/__tests__/hooks/useLicense.test.ts`: Ajuste do teste de formato para o padrão `TIC1`.

---

## 3. Resultados dos Testes (Antes vs. Depois)

### 3.1 Frontend (Vitest)
- **Antes da Fase 1:** 58 testes aprovados (19 test suites).
- **Depois da Fase 1:** **65 testes aprovados (21 test suites, 100% sucesso)**.
  - Testes novos adicionados em `src/__tests__/services/signed-license.test.ts`:
    1. Rejeição de assinatura corrompida / adulterada.
    2. Rejeição de payload adulterado pós-assinatura.
    3. Rejeição de licença expirada (`valid_until` ultrapassado).
    4. Deteção de recuo de relógio (anti-rollback check).
    5. Ativação e verificação bem-sucedida de licença autêntica.
    6. Rejeição explícita do atalho de bypass anterior (`TC-HACK-GRATIS-2026`).
    7. Estado inicial seguro sem licença e concessão estrita de módulos permitidos.

### 3.2 Backend (FastAPI / Pytest)
- **Linha de base mantida:** **127 aprovados, 6 falhas pré-existentes** (mesmo resultado registado antes do início da tarefa).
- O backend FastAPI não sofreu quaisquer alterações de código.

### 3.3 Verificação de Compilação & Exportação Estática
- `npm run build:static` executou com sucesso: **24 páginas estáticas geradas** sem erros de compilação ou de linting em `out/`.

---

## 4. Como Operar a Emissão de Licenças

### 4.1 Gerar Par de Chaves (Apenas uma vez pelo Ildino)
```bash
node tools/licencas/gerar-chaves.mjs
```
A chave privada fica guardada em `~/.config/ticonta/ed25519_private.key` com permissão restrita `0600`.  
A chave pública hexadecimal exibida deve ser colocada no ficheiro `.env.production`:
```bash
NEXT_PUBLIC_LICENSE_PUBLIC_KEY=<chave_publica_hex>
```

### 4.2 Emitir Licença para Cliente
```bash
node tools/licencas/emitir-licenca.mjs \
  --nuit 123456789 \
  --empresa "Padaria Central, Lda" \
  --plano professional \
  --modulos pos,quotes,inventory,restaurant \
  --valido-ate 2027-12-31 \
  --dispositivos 3
```

O comando imprime no terminal a chave completa `TIC1.<payload_b64>.<signature_b64>`, pronta para enviar ao cliente via WhatsApp ou email.

---

## 5. Perguntas Abertas & Recomendações para o Dono (Ildino)

1. **Definição de `FREE_MODULES`:**  
   Atualmente `FREE_MODULES` em `src/store/licenseStore.ts` está configurado como array vazio (`[]`), com os módulos vitais `['dashboard', 'pos', 'license', 'reports']` no núcleo fixo (`CORE_MODULES`).  
   *Questão:* Quais módulos adicionais devem ser gratuitos por padrão para demonstração a novos utilizadores (ex: `quotes`, `crm` ou `savings`)?

2. **Chave Pública em Produção:**  
   Para as licenças emitidas serem reconhecidas na build oficial do Cloudflare Pages, o Ildino deve adicionar a variável de ambiente `NEXT_PUBLIC_LICENSE_PUBLIC_KEY` no painel da Cloudflare Pages com a chave pública gerada na máquina de emissão.
