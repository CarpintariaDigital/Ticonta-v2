import * as ed from '@noble/ed25519';
import { getLicensePublicKeyHex } from '@/config/licensePublicKey';
import { db } from './db';

export interface LicensePayload {
  nuit: string;
  company_id: string;
  plan: 'Comunitário' | 'Starter' | 'Profissional' | 'Industrial Enterprise' | 'Personalizado' | 'Básico' | 'Completo' | string;
  modules: string[];
  valid_until: string; // ISO string (ex: '2027-12-31T23:59:59.000Z' ou '2027-12-31')
  issued_at: string;
  max_devices: number;
}

export interface VerifiedLicenseResult {
  valid: boolean;
  error?: string;
  payload?: LicensePayload;
  rawToken?: string;
  daysRemaining?: number;
}

/**
 * Utilitários de codificação Base64URL seguros para navegador / WebView
 */
export function base64UrlDecode(str: string): Uint8Array {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function hexToBytes(hex: string): Uint8Array {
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

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const LAST_SEEN_TIMESTAMP_KEY = 'license_last_seen_timestamp';
const DEFAULT_CLOCK_TOLERANCE_MS = 24 * 60 * 60 * 1000; // 24h tolerância por omissão

/**
 * Verifica a assinatura Ed25519 e a validade de uma licença TIC1
 */
export async function verifyLicenseToken(
  token: string,
  publicKeyHex?: string,
  clockToleranceMs: number = DEFAULT_CLOCK_TOLERANCE_MS
): Promise<VerifiedLicenseResult> {
  const effectivePublicKeyHex = publicKeyHex || getLicensePublicKeyHex();
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token de licença vazio ou inválido.' };
  }

  const cleanToken = token.trim();
  const parts = cleanToken.split('.');
  if (parts.length !== 3 || parts[0] !== 'TIC1') {
    return { valid: false, error: 'Formato de licença inválido (esperado: TIC1.<payload>.<assinatura>).' };
  }

  const [, payloadB64, signatureB64] = parts;

  let payloadBytes: Uint8Array;
  let signatureBytes: Uint8Array;
  let payload: LicensePayload;

  try {
    payloadBytes = base64UrlDecode(payloadB64);
    signatureBytes = base64UrlDecode(signatureB64);
    const jsonStr = new TextDecoder().decode(payloadBytes);
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, error: 'Estrutura da licença corrompida ou ilegível.' };
  }

  // 1. Validar campos essenciais
  if (!payload.valid_until || !Array.isArray(payload.modules)) {
    return { valid: false, error: 'Payload de licença incompleto.' };
  }

  // 2. Verificar Assinatura Criptográfica Ed25519
  try {
    const pubKeyBytes = hexToBytes(effectivePublicKeyHex);
    if (pubKeyBytes.length !== 32) {
      return { valid: false, error: 'Chave pública do sistema inválida.' };
    }

    const isVerified = await ed.verifyAsync(signatureBytes, payloadBytes, pubKeyBytes);
    if (!isVerified) {
      return { valid: false, error: 'Assinatura digital da licença inválida ou adulterada.' };
    }
  } catch (err: any) {
    return { valid: false, error: `Falha na verificação criptográfica: ${err?.message || 'Erro desconhecido'}` };
  }

  // 3. Validação Temporal e Anti-Tampering de Relógio
  const now = Date.now();
  const validUntilMs = new Date(payload.valid_until).getTime();

  if (isNaN(validUntilMs)) {
    return { valid: false, error: 'Data de expiração da licença inválida.' };
  }

  if (now > validUntilMs) {
    return { valid: false, error: 'Licença expirada.', payload };
  }

  // 4. Detetar Recuo de Relógio (Anti-Rollback)
  try {
    const metaItem = await db.systemMeta.get(LAST_SEEN_TIMESTAMP_KEY);
    const lastSeen = metaItem ? Number(metaItem.value) : 0;

    if (lastSeen > 0 && now < lastSeen - clockToleranceMs) {
      return {
        valid: false,
        error: 'Recuo de relógio do sistema detetado! Ajuste a hora correta do dispositivo.',
        payload,
      };
    }

    // Atualizar maior timestamp visto
    if (now > lastSeen) {
      await db.systemMeta.put({
        key: LAST_SEEN_TIMESTAMP_KEY,
        value: now,
        updated_at: new Date().toISOString(),
      });
    }
  } catch {
    // Se Dexie estiver inacessível, não bloqueia o arranque básico
  }

  const daysRemaining = Math.max(0, Math.ceil((validUntilMs - now) / (1000 * 60 * 60 * 24)));

  return {
    valid: true,
    payload,
    rawToken: cleanToken,
    daysRemaining,
  };
}
