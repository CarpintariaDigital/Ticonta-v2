#!/usr/bin/env node
/**
 * Gerador de Par de Chaves Criptográficas Ed25519 — TiConta ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Este script gera um par de chaves assimétricas Ed25519:
 * - Chave Privada (32 bytes): Guardada estritamente fora do repositório em ~/.config/ticonta/ed25519_private.key
 * - Chave Pública (32 bytes): Exibida no terminal para ser colocada em NEXT_PUBLIC_LICENSE_PUBLIC_KEY
 * 
 * REGRA ESTRITA: NUNCA substitui uma chave existente. Se já existir, recusa e explica porquê.
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import * as ed from '../../frontend/node_modules/@noble/ed25519/index.js';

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
    console.error('⛔ OPERAÇÃO RECUSADA: JÁ EXISTE UMA CHAVE PRIVADA CONFIGURADA!');
    console.error(`Localização: ${privateKeyPath}\n`);
    console.error('MOTIVO DA RECUSA:');
    console.error('Substituir uma chave privada em uso invalidaria instantaneamente TODAS as licenças');
    console.error('já emitidas para clientes no mercado, impossibilitando a validação nos seus dispositivos.\n');

    try {
      const existingPrivHex = fs.readFileSync(privateKeyPath, 'utf-8').trim();
      const cleanHex = existingPrivHex.replace(/^0x/, '');
      const privBytes = new Uint8Array(cleanHex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
      const pubBytes = await ed.getPublicKeyAsync(privBytes);
      const pubHex = bytesToHex(pubBytes);

      console.log('📋 A SUA CHAVE PÚBLICA ATUAL É:');
      console.log('----------------------------------------------------------------');
      console.log(pubHex);
      console.log('----------------------------------------------------------------');
      console.log('👉 Use este valor na variável NEXT_PUBLIC_LICENSE_PUBLIC_KEY.\n');
    } catch (e) {
      console.error('Erro ao ler a chave pública existente:', e.message);
    }
    process.exit(1);
  }

  const privBytes = ed.utils.randomPrivateKey();
  const pubBytes = await ed.getPublicKeyAsync(privBytes);

  const privHex = bytesToHex(privBytes);
  const pubHex = bytesToHex(pubBytes);

  fs.writeFileSync(privateKeyPath, privHex, { mode: 0o600 });

  console.log('✅ NOVO PAR DE CHAVES GERADO COM SUCESSO!\n');
  console.log(`📁 Chave Privada salva fora do repo em: ${privateKeyPath} (chmod 0600)`);
  console.log('⚠️  ATENÇÃO: Faça backup deste ficheiro num local seguro e NUNCA o envie a clientes.\n');

  console.log('📋 CHAVE PÚBLICA (Coloque na variável de ambiente NEXT_PUBLIC_LICENSE_PUBLIC_KEY):');
  console.log('----------------------------------------------------------------');
  console.log(pubHex);
  console.log('----------------------------------------------------------------\n');
}

main().catch((err) => {
  console.error('Erro ao gerar chaves:', err);
  process.exit(1);
});
