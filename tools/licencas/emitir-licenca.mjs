#!/usr/bin/env node
/**
 * Emissor CLI Oficial de Licenças Criptográficas TIC2 — TiConta ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Uso:
 *   node emitir-licenca.mjs --cliente "Padaria Central" [--nuit 100482914] [--instalacao K7M2-9QXA] --modulos "pos,restaurant,quotes" --meses 12
 * 
 * Argumentos:
 *   --cliente        Nome do cliente ou empresa (obrigatório)
 *   --nuit           NUIT fiscal (opcional, 9 dígitos)
 *   --instalacao     Código do dispositivo (opcional, ex: K7M2-9QXA)
 *   --modulos        Lista de módulos separados por vírgula (ou "all")
 *   --meses          Meses de validade para os módulos (por omissão: 1)
 *   --dias           Dias de validade (alternativa a --meses, ex: 15 para testes)
 *   --valido-ate     Data fixa ISO para os módulos (YYYY-MM-DD)
 * 
 * Saída: Token TIC2.<payload_base64url>.<signature_base64url>
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import * as ed from '../../frontend/node_modules/@noble/ed25519/index.js';

function base64UrlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function hexToBytes(hex) {
  const cleanHex = hex.trim().replace(/^0x/, '');
  if (cleanHex.length % 2 !== 0) {
    throw new Error('Hexadecimal inválido.');
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
  }
  return bytes;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const params = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const val = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
      params[key] = val;
    }
  }

  return params;
}

function generateLicenceId() {
  const prefix = 'LIC';
  const year = new Date().getFullYear();
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${year}-${rand}`;
}

async function main() {
  const params = parseArgs();

  if (params.help || !params.cliente) {
    console.log(`
Uso do Emissor de Licenças TIC2 (TiConta v2):
  node emitir-licenca.mjs [opções]

Opções Obrigatórias:
  --cliente <nome>         Nome da empresa ou cliente

Opções de Validade:
  --modulos <lista>        Módulos separados por vírgula (ex: quotes,inventory,restaurant)
  --meses <num>            Número de meses de validade (omissão: 1)
  --dias <num>             Número de dias de validade (ex: 7 ou 15 para teste)
  --valido-ate <data>      Data de término específica (YYYY-MM-DD)

Opções Opcionais de Controlo:
  --nuit <nuit>            NUIT moçambicano (opcional)
  --instalacao <codigo>    Código de instalação do dispositivo (opcional, ex: K7M2-9QXA)
  --id <licence_id>        Identificador da licença (opcional)

Exemplo:
  node emitir-licenca.mjs --cliente "Supermercado Zimpeto" --modulos "inventory,quotes" --meses 6 --instalacao "A4K9-2P9Z"
`);
    process.exit(params.help ? 0 : 1);
  }

  const configDir = path.join(os.homedir(), '.config', 'ticonta');
  const privateKeyPath = path.join(configDir, 'ed25519_private.key');

  if (!fs.existsSync(privateKeyPath)) {
    console.error(`❌ Chave privada não encontrada em: ${privateKeyPath}`);
    console.error('Execute primeiro: node tools/licencas/gerar-chaves.mjs');
    process.exit(1);
  }

  const privHex = fs.readFileSync(privateKeyPath, 'utf-8').trim();
  const privBytes = hexToBytes(privHex);

  const cliente = String(params.cliente).trim();
  const nuit = params.nuit ? String(params.nuit).trim() : undefined;
  const installationId = params.instalacao ? String(params.instalacao).trim().toUpperCase() : undefined;
  const licenceId = params.id ? String(params.id).trim() : generateLicenceId();

  // Calcular data de expiração
  let untilDate;
  if (params['valido-ate']) {
    untilDate = new Date(`${params['valido-ate']}T23:59:59.000Z`);
  } else if (params.dias) {
    const days = parseInt(params.dias, 10);
    untilDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  } else {
    const months = parseInt(params.meses || '1', 10);
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    untilDate = d;
  }

  const untilIso = untilDate.toISOString();

  // Módulos
  const modulosRaw = params.modulos ? String(params.modulos).split(',') : ['pos', 'quotes'];
  const modulesList = modulosRaw
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
    .map((id) => ({
      id,
      until: untilIso,
    }));

  const maxUsers = params['max-usuarios'] ? Number(params['max-usuarios']) : undefined;
  const payload = {
    v: 2,
    licence_id: licenceId,
    customer: {
      name: cliente,
      ...(nuit ? { nuit } : {}),
    },
    ...(installationId ? { installation_id: installationId } : {}),
    ...(maxUsers && maxUsers > 0 ? { max_users: Math.trunc(maxUsers) } : {}),
    issued_at: new Date().toISOString(),
    modules: modulesList,
  };

  const jsonStr = JSON.stringify(payload);
  const payloadBytes = new TextEncoder().encode(jsonStr);
  const payloadB64 = base64UrlEncode(payloadBytes);

  const sigBytes = await ed.signAsync(payloadBytes, privBytes);
  const sigB64 = base64UrlEncode(sigBytes);

  const token = `TIC2.${payloadB64}.${sigB64}`;

  console.log('\n================================================================');
  console.log(' 🎉 LICENÇA CRIPTOGRÁFICA TIC2 EMITIDA COM SUCESSO');
  console.log('================================================================\n');
  console.log(`Titular:          ${cliente}`);
  if (nuit) console.log(`NUIT:             ${nuit}`);
  if (installationId) console.log(`Dispositivo:      ${installationId}`);
  console.log(`ID da Licença:    ${licenceId}`);
  console.log(`Válido até:       ${untilIso.substring(0, 10)} (+ 7 dias de tolerância)`);
  console.log(`Módulos:          ${modulesList.map((m) => m.id).join(', ')}`);
  console.log('\n🔑 CHAVE OFICIAL DE ATIVAÇÃO TIC2 (COPIE E ENVIE AO CLIENTE):');
  console.log('----------------------------------------------------------------');
  console.log(token);
  console.log('----------------------------------------------------------------\n');
}

main().catch((err) => {
  console.error('Erro na emissão da licença:', err);
  process.exit(1);
});
