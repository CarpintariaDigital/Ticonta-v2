/**
 * VALIDADOR CRIPTOGRÁFICO DE LICENÇAS TIC2 — TICONTA ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Especificação TIC2:
 * Token: TIC2.<payload_base64url>.<signature_base64url>
 * Payload: {
 *   v: 2,
 *   licence_id: string,
 *   customer: { name: string, nuit?: string },
 *   installation_id?: string,
 *   issued_at: string,
 *   modules: Array<{ id: string, until: string }>
 * }
 * 
 * Regras:
 * - Tolerância de 7 dias (GRACE_DAYS = 7) após 'until'.
 * - NUIT é opcional.
 * - installation_id é opcional; se presente, tem de coincidir com o id do dispositivo.
 * - Anti-rollback: se a data do dispositivo recuar > 24h em relação à última vista,
 *   rejeita com mensagem informativa em português e regista o evento.
 * - Os dados no IndexedDB NUNCA são apagados quando o módulo expira.
 */

import * as ed from '@noble/ed25519';
import { getLicensePublicKeyHex } from '@/config/licensePublicKey';
import { db } from './db';
import { getOrCreateInstallationId } from './installationId';

export const GRACE_DAYS = 7;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const GRACE_PERIOD_MS = GRACE_DAYS * MS_PER_DAY;

export interface ModuleLicenseItem {
  id: string;
  until: string; // ISO String (ex: '2027-12-31' ou '2027-12-31T23:59:59.000Z')
}

export interface LicenseCustomer {
  name: string;
  nuit?: string;
}

export interface LicensePayloadV2 {
  v: 2;
  licence_id: string;
  customer: LicenseCustomer;
  installation_id?: string;
  max_users?: number;
  issued_at: string;
  modules: ModuleLicenseItem[];
}

export interface VerifiedModuleStatus {
  id: string;
  until: string;
  isValid: boolean;
  isGracePeriod: boolean;
  daysRemaining: number;
  expiresAtFormatted: string;
}

export interface VerifiedLicenseResultV2 {
  valid: boolean;
  error?: string;
  clockRollbackHours?: number;
  payload?: LicensePayloadV2;
  rawToken?: string;
  modulesStatus?: Record<string, VerifiedModuleStatus>;
}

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
const DEFAULT_CLOCK_TOLERANCE_MS = 24 * 60 * 60 * 1000; // 24h tolerância

/**
 * Validador principal da licença TIC2
 */
export async function verifyLicenseTokenV2(
  token: string,
  publicKeyHex?: string,
  currentDeviceInstallationId?: string,
  clockToleranceMs: number = DEFAULT_CLOCK_TOLERANCE_MS
): Promise<VerifiedLicenseResultV2> {
  const effectivePublicKeyHex = publicKeyHex || getLicensePublicKeyHex();
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token de licença vazio ou inválido.' };
  }

  const cleanToken = token.trim();
  const parts = cleanToken.split('.');

  // Rejeição explícita de TIC1 ou outros formatos
  if (parts.length === 3 && parts[0] === 'TIC1') {
    return {
      valid: false,
      error: 'Esta versão de licença (TIC1) foi descontinuada. Solicite uma nova licença no formato TIC2.',
    };
  }

  if (parts.length !== 3 || parts[0] !== 'TIC2') {
    return {
      valid: false,
      error: 'Formato de licença inválido (esperado: TIC2.<payload>.<assinatura>).',
    };
  }

  const [, payloadB64, signatureB64] = parts;

  let payloadBytes: Uint8Array;
  let signatureBytes: Uint8Array;
  let payload: LicensePayloadV2;

  try {
    payloadBytes = base64UrlDecode(payloadB64);
    signatureBytes = base64UrlDecode(signatureB64);
    const jsonStr = new TextDecoder().decode(payloadBytes);
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, error: 'Estrutura da licença corrompida ou ilegível.' };
  }

  // Validação dos campos obrigatórios da especificação v2
  if (payload.v !== 2 || !payload.licence_id || !payload.customer?.name || !Array.isArray(payload.modules)) {
    return { valid: false, error: 'Especificação do payload TIC2 inválida ou incompleta.' };
  }

  // 1. Validação Criptográfica da Assinatura Ed25519
  try {
    const pubKeyBytes = hexToBytes(effectivePublicKeyHex);
    const isSignatureValid = await ed.verifyAsync(signatureBytes, payloadBytes, pubKeyBytes);
    if (!isSignatureValid) {
      return { valid: false, error: 'Assinatura digital inválida. O ficheiro da licença foi adulterado ou a chave pública é incorreta.' };
    }
  } catch (err: any) {
    return { valid: false, error: `Erro na verificação da assinatura criptográfica: ${err?.message || 'Chave pública inválida'}` };
  }

  // 2. Validação do Código de Instalação (se fornecido na licença)
  if (payload.installation_id && payload.installation_id.trim().length > 0) {
    const actualDeviceId = currentDeviceInstallationId || (await getOrCreateInstallationId());
    const expectedId = payload.installation_id.trim().toUpperCase();
    const actualId = actualDeviceId.trim().toUpperCase();

    if (expectedId !== actualId) {
      return {
        valid: false,
        error: `Esta licença foi emitida exclusivamente para o dispositivo com código de instalação "${expectedId}", mas este dispositivo possui o código "${actualId}".`,
      };
    }
  }

  // 3. Validação Anti-Recuo de Relógio (Clock Rollback Check)
  const now = Date.now();
  try {
    const lastSeenRecord = await db.systemMeta.get(LAST_SEEN_TIMESTAMP_KEY);
    if (lastSeenRecord && typeof lastSeenRecord.value === 'number') {
      const lastSeen = lastSeenRecord.value;
      if (now < lastSeen - clockToleranceMs) {
        const diffHours = Math.round((lastSeen - now) / (1000 * 60 * 60));
        console.warn(`[TiConta:License] Recuo do relógio detetado: ${diffHours} horas.`);
        return {
          valid: false,
          clockRollbackHours: diffHours,
          error: `A data do dispositivo parece incorrecta (recuou ${diffHours} horas). Corrige a data e tenta de novo.`,
        };
      }
    }
    // Atualiza o carimbo de tempo válido
    await db.systemMeta.put({
      key: LAST_SEEN_TIMESTAMP_KEY,
      value: now,
      updated_at: new Date(now).toISOString(),
    });
  } catch (storageErr) {
    console.warn('[TiConta:License] Não foi possível verificar o carimbo temporal no IndexedDB:', storageErr);
  }

  // 4. Avaliação de estado por módulo (data de fim individual + tolerância de 7 dias)
  const modulesStatus: Record<string, VerifiedModuleStatus> = {};

  for (const m of payload.modules) {
    const untilTimestamp = new Date(m.until).getTime();
    if (isNaN(untilTimestamp)) {
      continue;
    }

    const graceLimit = untilTimestamp + GRACE_PERIOD_MS;
    const isValid = now <= graceLimit;
    const isGracePeriod = now > untilTimestamp && now <= graceLimit;

    // Dias restantes até ao fim do período normal (ou até ao fim da tolerância se já expirado)
    const diffMs = untilTimestamp - now;
    const daysRemaining = Math.ceil(diffMs / MS_PER_DAY);

    modulesStatus[m.id] = {
      id: m.id,
      until: m.until,
      isValid,
      isGracePeriod,
      daysRemaining,
      expiresAtFormatted: new Date(m.until).toLocaleDateString('pt-MZ'),
    };
  }

  return {
    valid: true,
    payload,
    rawToken: cleanToken,
    modulesStatus,
  };
}

// Compatibilidade transitória: export do nome antigo apontando para o validador v2
export const verifyLicenseToken = verifyLicenseTokenV2;
export type LicensePayload = LicensePayloadV2;
