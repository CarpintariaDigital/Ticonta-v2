#!/usr/bin/env node
/**
 * Gerador de Par de Chaves Criptográficas Ed25519 — TiConta ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Este script gera um par de chaves assimétricas Ed25519:
 * - Chave Privada (32 bytes): Guardada estritamente fora do repositório em ~/.config/ticonta/ed25519_private.key
 * - Chave Pública (32 bytes): Exibida no terminal para ser colocada em frontend/src/config/licensePublicKey.ts
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import * as ed from '@noble/ed25519';

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function main() {
  console.log('================================================================');
  console.log(' 🔐 TiConta v2 — Gerador Oficial de Chaves de Licença Ed25519');
  console.log(' Carpintaria Digital • Maputo, Moçambique');
  console.log('================================================================\n');

  const configDir = path.join(os.homedir(), '.config', 'ticonta');
  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
  }

  const privateKeyPath = path.join(configDir, 'ed25519_private.key');

  if (fs.existsSync(privateKeyPath)) {
    console.log(`⚠️  Já existe uma chave privada em: ${privateKeyPath}`);
    console.log('👉 Se gerar uma nova chave, todas as licenças emitidas anteriormente deixarão de validar.');
    console.log('👉 Para forçar nova geração, apague manualmente o ficheiro acima.\n');

    const existingPrivHex = fs.readFileSync(privateKeyPath, 'utf-8').trim();
    const cleanHex = existingPrivHex.replace(/^0x/, '');
    const privBytes = new Uint8Array(cleanHex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
    const pubBytes = await ed.getPublicKeyAsync(privBytes);
    const pubHex = bytesToHex(pubBytes);

    console.log('📋 CHAVE PÚBLICA ATUAL (pronta para colar em licensePublicKey.ts):');
    console.log('----------------------------------------------------------------');
    console.log(pubHex);
    console.log('----------------------------------------------------------------\n');
    return;
  }

  const privBytes = ed.utils.randomPrivateKey();
  const pubBytes = await ed.getPublicKeyAsync(privBytes);

  const privHex = bytesToHex(privBytes);
  const pubHex = bytesToHex(pubBytes);

  fs.writeFileSync(privateKeyPath, privHex, { mode: 0o600 });

  console.log('✅ Chave Privada gerada com sucesso e protegida com permissões 600!');
  console.log(`📁 Localização segura (FORA do repositório):`);
  console.log(`   ${privateKeyPath}\n`);

  console.log('📋 CHAVE PÚBLICA GERADA (Copie e cole em frontend/src/config/licensePublicKey.ts):');
  console.log('----------------------------------------------------------------');
  console.log(pubHex);
  console.log('----------------------------------------------------------------\n');
  console.log('💡 DICA DE SEGURANÇA:');
  console.log('1. Faça um backup físico da chave privada numa pendrive encriptada e guardada em cofre.');
  console.log('2. NUNCA envie a chave privada por email, WhatsApp ou commits no Git.');
}

main().catch((err) => {
  console.error('❌ Erro ao gerar chaves:', err);
  process.exit(1);
});
