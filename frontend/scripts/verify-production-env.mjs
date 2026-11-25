#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envProdPath = path.resolve(__dirname, '../.env.production');
const catalogoPath = path.resolve(__dirname, '../src/config/catalogo-modulos.json');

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

// 1. Verificação da Sincronização Remota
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
  console.log('✅ [TiConta:BuildCheck] Sincronização remota desativada (Modo Local Offline-First estrito).');
}

// 2. Verificação da Chave Pública de Licenciamento Ed25519
const licensePubKey = (process.env.NEXT_PUBLIC_LICENSE_PUBLIC_KEY ?? envConfig['NEXT_PUBLIC_LICENSE_PUBLIC_KEY'] ?? '').trim();
console.log('[TiConta:BuildCheck] A validar chave pública de licenciamento Ed25519...');

if (!licensePubKey) {
  console.error('❌ ERRO CRÍTICO DE BUILD: NEXT_PUBLIC_LICENSE_PUBLIC_KEY está em falta ou vazia no ambiente de produção!');
  console.error('👉 Defina a chave pública Ed25519 (64 caracteres hexadecimais) em .env.production ou nas variáveis do Cloudflare Pages.');
  process.exit(1);
}

const cleanHex = licensePubKey.replace(/^0x/, '');
const hexRegex = /^[0-9a-fA-F]{64}$/;
if (!hexRegex.test(cleanHex)) {
  console.error(`❌ ERRO CRÍTICO DE BUILD: NEXT_PUBLIC_LICENSE_PUBLIC_KEY possui formato inválido ("${licensePubKey}")!`);
  console.error('👉 A chave pública Ed25519 tem de ser uma sequência hexadecimal exata de 32 bytes (64 caracteres hexadecimais).');
  process.exit(1);
}
console.log('✅ [TiConta:BuildCheck] Chave pública Ed25519 válida.');

// 3. Verificação do Catálogo de Módulos (catalogo-modulos.json)
console.log('[TiConta:BuildCheck] A validar ficheiro catalogo-modulos.json...');
if (!fs.existsSync(catalogoPath)) {
  console.error(`❌ ERRO CRÍTICO DE BUILD: O ficheiro do catálogo de módulos não existe em: ${catalogoPath}`);
  process.exit(1);
}

try {
  const catalogoRaw = fs.readFileSync(catalogoPath, 'utf-8');
  const catalogo = JSON.parse(catalogoRaw);
  if (!Array.isArray(catalogo) || catalogo.length === 0) {
    console.error('❌ ERRO CRÍTICO DE BUILD: catalogo-modulos.json tem de ser um array JSON não vazio!');
    process.exit(1);
  }
  for (const item of catalogo) {
    if (!item.id || typeof item.preco_mensal_mzn !== 'number' || typeof item.activo !== 'boolean') {
      console.error(`❌ ERRO CRÍTICO DE BUILD: Item inválido encontrado em catalogo-modulos.json:`, item);
      process.exit(1);
    }
  }
  console.log(`✅ [TiConta:BuildCheck] Catálogo de módulos válido (${catalogo.length} módulos definidos).`);
} catch (err) {
  console.error('❌ ERRO CRÍTICO DE BUILD: Falha ao ler ou analisar catalogo-modulos.json:', err.message);
  process.exit(1);
}

console.log('🚀 [TiConta:BuildCheck] Todas as verificações de integridade foram aprovadas com sucesso!\n');
