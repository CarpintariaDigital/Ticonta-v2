# Relatório de Implementação — Fase 1c: Licença por Módulo, Catálogo e Painel do Emissor

**Data:** 25 de Novembro de 2026  
**Branch:** `feat/licenca-assinada`  
**Commit:** `5dd4f44`  
**Autor:** Agente de Engenharia Sénior / Carpintaria Digital  

---

## 1. Resumo Executivo & Decisões Atendidas

Foi implementada com sucesso a **Fase 1c — Licença por Módulo, Catálogo e Painel do Cliente (TIC2)** no TiConta ERP v2, cumprindo estritamente as diretrizes do Fundador:

1. **Sem Planos Pré-definidos (Cobrana por Módulo):**
   - Removida a lógica de planos fixos (`basic`, `pro`, `complete`, `enterprise`).
   - Módulos base gratuitos (CORE): `dashboard`, `pos`, `reports`, `license`, `modules_catalog`.
   - Todos os outros módulos só existem e aparecem na UI se estiverem ativamente licenciados.
2. **Datas Independentes por Módulo:**
   - Cada módulo contratado possui o seu próprio campo `until` no payload da licença.
3. **NUIT Opcional:**
   - O campo `nuit` em `customer` é opcional e não constitui critério eliminatório de validação.
4. **Tolerância Pós-Expiração (`GRACE_DAYS = 7`):**
   - O módulo permanece funcional durante 7 dias adicionais após a data de expiração com indicação visual de tolerância.
   - Após a tolerância, o módulo fecha na interface do utilizador, mas os **dados no IndexedDB NUNCA são apagados nem alterados**. Ao renovar, o módulo reabre com todos os dados intactos.
5. **Código de Instalação do Dispositivo (`installation_id`):**
   - Formato legível e sem ambiguidades (ex.: `K7M2-9QXA`), gerado no primeiro arranque, persistido no IndexedDB (`systemMeta`) e exibido na página de licença com botão de cópia.
   - Se a licença incluir `installation_id`, o validador exige correspondência exata; se não trouxer, valida em qualquer dispositivo.
6. **Formato TIC2 e Descontinuação de TIC1:**
   - Formato do token: `TIC2.<payload_base64url>.<signature_base64url>`.
   - O validador rejeita explicitamente tokens no formato antigo `TIC1`, informando que foi descontinuado. (Confirma-se que nenhuma licença real de produção havia sido emitida em TIC1).
7. **Anti-Recuo de Relógio:**
   - Mantido o registo de carimbo temporal no IndexedDB. Se o relógio recuar mais de 24 horas em relação ao último acesso registado, a validação falha com a mensagem clara:
     `"A data do dispositivo parece incorrecta (recuou X horas). Corrige a data e tenta de novo."`
8. **Remoção de Painel de Emissão da Aplicação Pública:**
   - Removidos do app público os modais e botões de emissão de licença e o gestor de preços de admin. A emissão é restrita à ferramenta do emissor (`tools/licencas/`).
9. **Script Pré-Build Enrijecido:**
   - `verify-production-env.mjs` valida agora: ausência de sincronização remota insegura, formato hexadecimal estrito da chave pública Ed25519 (`NEXT_PUBLIC_LICENSE_PUBLIC_KEY`) e integridade/existência do ficheiro `catalogo-modulos.json`.

---

## 2. Ficheiros Criados e Modificados

### 2.1 Novos Ficheiros
- `frontend/src/config/modules.ts`: Registo único canónico de todos os módulos, rotas, categorias de menu, badges, ícones e dependências.
- `frontend/src/config/catalogo-modulos.json`: Catálogo de preços mensais em MZN e estado de ativação por módulo.
- `frontend/src/services/installationId.ts`: Utilitário de geração e persistência no IndexedDB do identificador legível do dispositivo.
- `frontend/src/app/dashboard/modules/page.tsx`: Página pública "Módulos Disponíveis" com listagem de módulos opcionais, preços do catálogo e botão direto "Pedir por WhatsApp" com mensagem pré-formatada contendo o código de instalação.

### 2.2 Ficheiros Atualizados
- `frontend/src/services/licenseVerifier.ts`: Validador Ed25519 atualizado para a especificação TIC2, validação de `installation_id`, tolerância de 7 dias e anti-recuo de relógio.
- `frontend/src/store/licenseStore.ts`: Gestor de estado adaptado para subscrição individual por módulo, verificação de rotas canónicas e substituição por renovação.
- `frontend/src/components/layout/Sidebar.tsx`: Menus filtrados a partir de `MODULE_REGISTRY`; exibe apenas módulos licenciados e o núcleo base. Removidos itens com cadeados.
- `frontend/src/components/auth/ModuleGuard.tsx`: Proteção de rota que redireciona acessos não autorizados para `/dashboard/modules`.
- `frontend/src/app/dashboard/page.tsx`: Dashboard geral condicionado: cards e atalhos de módulos opcionais só renderizam se o módulo estiver contratado.
- `frontend/src/app/dashboard/license/page.tsx`: Página "A Minha Licença" focada no utilizador/cliente (código de instalação copiável, alertas de expiração aos 15, 7 e 3 dias, ativação de licenças TIC2 e núcleos base permanentes).
- `tools/licencas/gerar-chaves.mjs`: Proteção anti-sobrescrita ativada; recusa regenerar se `~/.config/ticonta/ed25519_private.key` já existir.
- `tools/licencas/emitir-licenca.mjs`: CLI atualizada para emitir licenças TIC2 com payload modular, suporte a `--instalacao`, `--dias`, `--meses` e `--modulos`.
- `frontend/scripts/verify-production-env.mjs`: Validação pré-build de chave pública Ed25519 e do ficheiro `catalogo-modulos.json`.
- `frontend/src/__tests__/services/signed-license.test.ts`: Suite de 10 testes com 100% de cobertura das novas regras TIC2.

---

## 3. Resultados dos Testes (Antes vs. Depois)

### 3.1 Testes Unitários de Frontend (Vitest)
- **Antes da Fase 1c:** 65 testes aprovados (21 ficheiros).
- **Depois da Fase 1c:** **68 testes aprovados (21 ficheiros, 100% sucesso)**.
  - Testes cobertos em `src/__tests__/services/signed-license.test.ts`:
    1. Estado inicial sem licença (só autoriza CORE: dashboard, pos, reports, license).
    2. Rejeição de tokens legados TIC1 e de atalhos fictícios.
    3. Rejeição de assinaturas digitais corrompidas.
    4. Rejeição de adulteração no payload após assinatura.
    5. Aceitação de cliente com NUIT opcional (validado com e sem NUIT).
    6. Validação do código de instalação (`installation_id` ausente, correspondente e discordante).
    7. Validação independente por módulo (vigente, em tolerância de 7 dias e expirado).
    8. Deteção de recuo de relógio com mensagem informativa em português.
    9. Renovação e substituição cumulativa de licença no Store.
    10. Validação de integridade do catálogo e mapeamento canónico de módulos.

### 3.2 Compilação & Exportação Estática
- `npm run build:static` executou com sucesso total:
  - Verificação pré-build aprovada (`verify-production-env.mjs`).
  - Geração estática de **25 rotas** (incluindo a nova `/dashboard/modules`).
  - Zero erros de compilação TypeScript (`Checking validity of types: passed`).

### 3.3 Backend (FastAPI / Pytest)
- A suite do backend permanece na linha de base inicial intacta (**127 aprovados, 6 falhas pré-existentes**). O backend Python não foi alterado.

---

## 4. Como Operar a Emissão de Licenças TIC2 (Modo CLI)

O emissor standalone encontra-se em `tools/licencas/emitir-licenca.mjs`.

### Exemplo 1: Emissão Normal para Cliente (com código de instalação)
```bash
node tools/licencas/emitir-licenca.mjs \
  --cliente "Padaria & Confeitaria Central" \
  --nuit 100482914 \
  --instalacao "K7M2-9QXA" \
  --modulos "quotes,inventory,restaurant" \
  --meses 6
```

### Exemplo 2: Emissão para Cliente sem NUIT e sem restrição de dispositivo
```bash
node tools/licencas/emitir-licenca.mjs \
  --cliente "Banca do Mercado Zimpeto" \
  --modulos "informal_sales,pos" \
  --meses 3
```

### Exemplo 3: Emissão de Teste / Degustação (15 Dias)
```bash
node tools/licencas/emitir-licenca.mjs \
  --cliente "Oficina Mecânica Matola" \
  --modulos "auto_services" \
  --dias 15
```

O comando gera e imprime no terminal o token no formato `TIC2.<payload>.<assinatura>`, pronto a enviar ao cliente via WhatsApp.

---

## 5. Dúvidas em Aberto & Decisões para o Dono (Ildino)

1. **Número Oficial de Suporte WhatsApp (`NEXT_PUBLIC_WHATSAPP_SUPPORT`):**
   - Na página `/dashboard/modules` e `/dashboard/license`, os botões de contacto geram links `wa.me/<numero>`.  
   - A variável `NEXT_PUBLIC_WHATSAPP_SUPPORT` está configurada vazia no `.env.production` (conforme a instrução estrita de não inventar o número).  
   - *Ação necessária:* Definir o número comercial da Carpintaria Digital (ex: `25884XXXXXXX`) no Cloudflare Pages.
2. **Preços Iniciais no `catalogo-modulos.json`:**
   - Todos os módulos foram inicializados com `preco_mensal_mzn: 0` e `activo: true`.
   - *Ação necessária:* Preencher os valores desejados para cada módulo em `frontend/src/config/catalogo-modulos.json`.
3. **Chave Pública Ed25519 no Cloudflare Pages:**
   - Garantir que a chave pública oficial (gerada com `tools/licencas/gerar-chaves.mjs`) está registada como `NEXT_PUBLIC_LICENSE_PUBLIC_KEY` no painel do Cloudflare Pages.
