#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envProdPath = path.resolve(__dirname, '../.env.production');

let envConfig = {};

if (fs.existsSync(envProdPath)) {
  const content = fs.readFileSync(envProdPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      let val = match[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      envConfig[key] = val;
    }
  }
}

const syncEnabledStr = process.env.NEXT_PUBLIC_SYNC_ENABLED ?? envConfig['NEXT_PUBLIC_SYNC_ENABLED'] ?? 'false';
const syncEnabled = syncEnabledStr === 'true';

const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? envConfig['NEXT_PUBLIC_API_URL'] ?? '').trim();

console.log('[TiConta:BuildCheck] A verificar configuração de produção...');
console.log(`[TiConta:BuildCheck] NEXT_PUBLIC_SYNC_ENABLED: ${syncEnabled}`);

if (syncEnabled) {
  if (!apiUrl) {
    console.error('❌ ERRO CRÍTICO DE BUILD: A sincronização remota está ativa (NEXT_PUBLIC_SYNC_ENABLED=true), mas NEXT_PUBLIC_API_URL está vazia!');
    console.error('👉 Defina uma URL válida para a API de produção ou desative a sincronização (NEXT_PUBLIC_SYNC_ENABLED=false).');
    process.exit(1);
  }

  if (apiUrl === 'REPLACE_ME') {
    console.error('❌ ERRO CRÍTICO DE BUILD: NEXT_PUBLIC_API_URL contém o valor de placeholder "REPLACE_ME"!');
    console.error('👉 Substitua "REPLACE_ME" pelo endpoint oficial do Cloudflare Worker da API antes do build de produção.');
    process.exit(1);
  }

  if (apiUrl.includes('carpintaria-ia')) {
    console.error('❌ ERRO CRÍTICO DE BUILD: NEXT_PUBLIC_API_URL aponta para o worker "carpintaria-ia" (Worker de IA/Studio), que é o destino incorreto para o ERP TiConta!');
    console.error('👉 Aponte para o worker de API do TiConta (ex.: ticonta-api) ou desative a sincronização.');
    process.exit(1);
  }

  console.log(`✅ [TiConta:BuildCheck] Configuração válida com sincronização ativa para: ${apiUrl}`);
} else {
  console.log('✅ [TiConta:BuildCheck] Sincronização remota desativada (Modo Local Offline-First estrito). Build permitido.');
}

process.exit(0);
