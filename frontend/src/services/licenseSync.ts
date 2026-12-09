/**
 * SERVIÇO DE SINCRONIZAÇÃO DE LICENÇAS (FASE 2) — TICONTA ERP v2
 *
 * Regras de Segurança e Soberania:
 * - Controlado por NEXT_PUBLIC_LICENSE_SYNC_ENABLED (omissão: false).
 * - Quando false, NUNCA realiza chamadas de rede para licenças.
 * - O app NUNCA confia no servidor: todo token recebido passa por verifyLicenseTokenV2()
 *   com a chave pública Ed25519 antes de ser aceite ou guardado.
 */

import { verifyLicenseTokenV2 } from './licenseVerifier';

export const CUSTOMER_CODE_STORAGE_KEY = 'ticonta_customer_code';
export const CATALOG_CACHE_STORAGE_KEY = 'ticonta_catalog_cache';

export interface RemoteCatalogItem {
  module_id: string;
  name: string;
  description: string;
  price_month_cents: number;
  active: number;
  updated_at: string;
}

export function isLicenseSyncEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_LICENSE_SYNC_ENABLED === 'true';
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').trim();
  return flag && apiUrl.length > 0;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
}

export function getSavedCustomerCode(): string {
  if (typeof window === 'undefined') return '';
  return (localStorage.getItem(CUSTOMER_CODE_STORAGE_KEY) || '').trim().toUpperCase();
}

export function saveCustomerCode(code: string): string {
  const clean = code.trim().toUpperCase();
  if (typeof window !== 'undefined') {
    if (clean) {
      localStorage.setItem(CUSTOMER_CODE_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(CUSTOMER_CODE_STORAGE_KEY);
    }
  }
  return clean;
}

export interface SyncLicenseResult {
  synced: boolean;
  updated: boolean;
  token?: string;
  message: string;
  error?: string;
}

export async function syncLicenseFromServer(params: {
  customerCode: string;
  installationId: string;
  onValidToken: (token: string) => Promise<{ success: boolean; message: string }>;
}): Promise<SyncLicenseResult> {
  if (!isLicenseSyncEnabled()) {
    return {
      synced: false,
      updated: false,
      message: 'Sincronização automática de licenças desativada (modo offline).',
    };
  }

  if (!params.installationId) {
    return {
      synced: false,
      updated: false,
      message: 'Código de instalação ainda não inicializado.',
    };
  }

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/v1/licenses/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_code: params.customerCode.trim().toUpperCase(),
        installation_id: params.installationId,
        platform: 'web',
        app_version: process.env.NEXT_PUBLIC_VERSION || '2.4.0',
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        synced: false,
        updated: false,
        message: data.error || `Erro ao sincronizar licença (HTTP ${res.status}).`,
        error: data.error,
      };
    }

    const token = data?.license?.token;
    if (!token || typeof token !== 'string') {
      return {
        synced: true,
        updated: false,
        message: 'Nenhuma licença nova disponível para este código.',
      };
    }

    // Regra de ouro: NUNCA confiar no servidor sem validar Ed25519 localmente
    const verified = await verifyLicenseTokenV2(token);
    if (!verified.valid) {
      return {
        synced: false,
        updated: false,
        message: `Token recebido do servidor foi descartado: ${verified.error || 'assinatura inválida'}.`,
        error: verified.error || 'Assinatura inválida',
      };
    }

    const activation = await params.onValidToken(token);
    return {
      synced: true,
      updated: activation.success,
      token,
      message: activation.message,
    };
  } catch (err) {
    return {
      synced: false,
      updated: false,
      message: 'Sem ligação ao servidor de licenças. A licença local continua ativa.',
      error: err instanceof Error ? err.message : 'Erro de rede',
    };
  }
}

export async function fetchRemoteCatalog(): Promise<RemoteCatalogItem[] | null> {
  const readCache = (): RemoteCatalogItem[] | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(CATALOG_CACHE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as RemoteCatalogItem[]) : null;
    } catch {
      return null;
    }
  };

  if (!isLicenseSyncEnabled()) {
    return readCache();
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/catalog`);
    if (!res.ok) return readCache();
    const data = await res.json();
    if (Array.isArray(data?.modules)) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(CATALOG_CACHE_STORAGE_KEY, JSON.stringify(data.modules));
      }
      return data.modules as RemoteCatalogItem[];
    }
    return readCache();
  } catch {
    return readCache();
  }
}

export async function requestModuleOnline(params: {
  installationId: string;
  customerCode?: string;
  modules: string[];
  message?: string;
}): Promise<{ sentOnline: boolean; error?: string }> {
  if (!isLicenseSyncEnabled()) {
    return { sentOnline: false };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { sentOnline: false };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/module-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        installation_id: params.installationId,
        customer_code: params.customerCode || '',
        modules: params.modules,
        message: params.message || '',
      }),
    });
    if (!res.ok) {
      return { sentOnline: false, error: `HTTP ${res.status}` };
    }
    return { sentOnline: true };
  } catch {
    return { sentOnline: false };
  }
}
