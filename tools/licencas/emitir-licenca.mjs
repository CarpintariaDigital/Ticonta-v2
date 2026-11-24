#!/usr/bin/env node
/**
 * Emissor Oficial de Licenças Criptográficas TIC1 — TiConta ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Uso:
 *   node emitir-licenca.mjs --nuit 100482914 --plano complete --modulos "pos,restaurant,accounting" --valido-ate 2027-12-31 --dispositivos 3
 * 
 * Saída: Token TIC1.<payload_base64url>.<signature_base64url>
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import * as ed from '@noble/ed25519';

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

async function main() {
  const params = parseArgs();

  if (params.help || (!params.nuit && !params.plano)) {
    console.log(`
Uso do Emissor de Licenças TiConta v2:
  node emitir-licenca.mjs [opções]

Opções Obrigatórias:
  --nuit           NUIT da empresa cliente (ex: 100482914)
  --plano          Nome do plano ('Básico', 'Profissional', 'Completo', 'Industrial Enterprise')
  --valido-ate     Data de expiração ISO AAAA-MM-DD (ex: 2027-12-31)

Opções Opcionais:
  --modulos        Lista de módulos separados por vírgula (ex: "pos,restaurant,accounting" ou "*")
  --dispositivos   Número máximo de dispositivos (padrão: 1)
  --empresa-id     Identificador interno da empresa (padrão: derivado do NUIT)
  --chave-privada  Caminho alternativo para o ficheiro da chave privada
`);
    process.exit(0);
  }

  const nuit = String(params.nuit || '').trim();
  if (!nuit || nuit.length !== 9 || !/^\d{9}$/.test(nuit)) {
    console.error('❌ ERRO: O NUIT deve conter exatamente 9 dígitos numéricos moçambicanos!');
    process.exit(1);
  }

  const plano = String(params.plano || 'Profissional').trim();
  const validUntilStr = String(params['valido-ate'] || '').trim();
  if (!validUntilStr) {
    console.error('❌ ERRO: Parâmetro --valido-ate é obrigatório (ex: --valido-ate 2027-12-31)!');
    process.exit(1);
  }

  const validUntil = new Date(validUntilStr.includes('T') ? validUntilStr : `${validUntilStr}T23:59:59.000Z`);
  if (isNaN(validUntil.getTime())) {
    console.error('❌ ERRO: Data de expiração inválida!');
    process.exit(1);
  }

  const modulesRaw = String(params.modulos || (plano.toLowerCase().includes('completo') ? '*' : 'pos,quotes,inventory')).trim();
  const modules = modulesRaw.includes('*') ? ['*'] : modulesRaw.split(',').map((m) => m.trim().toLowerCase()).filter(Boolean);

  const maxDevices = parseInt(params.dispositivos || '1', 10);
  const companyId = String(params['empresa-id'] || nuit).trim();

  // Localizar a chave privada (fora do repositório)
  const defaultPrivPath = path.join(os.homedir(), '.config', 'ticonta', 'ed25519_private.key');
  const privPath = params['chave-privada'] || defaultPrivPath;

  if (!fs.existsSync(privPath)) {
    console.error(`❌ ERRO: Chave privada não encontrada em: ${privPath}`);
    console.error('👉 Execute primeiro: node tools/licencas/gerar-chaves.mjs para gerar as chaves oficiais.');
    process.exit(1);
  }

  const privHex = fs.readFileSync(privPath, 'utf-8').trim();
  const privBytes = hexToBytes(privHex);

  const payload = {
    nuit,
    company_id: companyId,
    plan: plano,
    modules,
    valid_until: validUntil.toISOString(),
    issued_at: new Date().toISOString(),
    max_devices: maxDevices,
  };

  const payloadJson = JSON.stringify(payload);
  const payloadBytes = new TextEncoder().encode(payloadJson);
  const payloadB64 = base64UrlEncode(payloadBytes);

  const signatureBytes = await ed.signAsync(payloadBytes, privBytes);
  const signatureB64 = base64UrlEncode(signatureBytes);

  const token = `TIC1.${payloadB64}.${signatureB64}`;

  console.log('\n================================================================');
  console.log(' 🎟️ LICENÇA CRIPTOGRÁFICA EMITIDA COM SUCESSO');
  console.log('================================================================');
  console.log(`Empresa / NUIT:  ${nuit}`);
  console.log(`Plano Oficial:   ${plano}`);
  console.log(`Módulos Ativos:  ${modules.join(', ')}`);
  console.log(`Dispositivos:    ${maxDevices}`);
  console.log(`Validade:        ${validUntil.toLocaleDateString('pt-MZ')}`);
  console.log('----------------------------------------------------------------');
  console.log('CHAVE DE ATIVAÇÃO TIC1 (Copie toda a linha para o cliente):');
  console.log('----------------------------------------------------------------');
  console.log(token);
  console.log('----------------------------------------------------------------\n');
}

main().catch((err) => {
  console.error('❌ Falha na emissão da licença:', err);
  process.exit(1);
});
