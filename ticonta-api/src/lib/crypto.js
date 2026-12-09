import * as ed from '../vendor/ed25519.js';

const BASE32_SAFE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function hexToBytes(hex) {
  const cleanHex = String(hex || '').trim().replace(/^0x/, '');
  if (!/^[0-9a-fA-F]{64}$/.test(cleanHex)) {
    throw new Error('Chave Ed25519 deve ter 64 caracteres hexadecimais.');
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function generateId(prefix) {
  const raw = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
  return prefix ? `${prefix}_${raw}` : raw;
}

export function generateCustomerCode() {
  const randomBytes = new Uint8Array(10);
  crypto.getRandomValues(randomBytes);
  let code = '';
  for (let i = 0; i < 10; i++) {
    code += BASE32_SAFE[randomBytes[i] % BASE32_SAFE.length];
  }
  return `CL-${code}`;
}

export async function signTic2Token(payload, privateKeyHex) {
  const privBytes = hexToBytes(privateKeyHex);
  const payloadJson = JSON.stringify(payload);
  const payloadBytes = new TextEncoder().encode(payloadJson);
  const payloadB64 = bytesToBase64Url(payloadBytes);
  const sigBytes = await ed.signAsync(payloadBytes, privBytes);
  const sigB64 = bytesToBase64Url(sigBytes);
  return `TIC2.${payloadB64}.${sigB64}`;
}

export async function verifyTic2Token(token, publicKeyHex) {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'TIC2') {
    return { valid: false, error: 'Formato de token inválido.' };
  }
  try {
    const pubBytes = hexToBytes(publicKeyHex);
    const payloadBytes = base64UrlToBytes(parts[1]);
    const sigBytes = base64UrlToBytes(parts[2]);
    const ok = await ed.verifyAsync(sigBytes, payloadBytes, pubBytes);
    if (!ok) {
      return { valid: false, error: 'Assinatura inválida.' };
    }
    const payloadJson = new TextDecoder().decode(payloadBytes);
    return { valid: true, payload: JSON.parse(payloadJson) };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}
