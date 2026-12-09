/**
 * GESTOR DE ESTADO DE LICENÇA (ZUSTAND) — TICONTA ERP v2
 * Carpintaria Digital (Moçambique)
 * 
 * Arquitetura TIC2:
 * - Sem planos pré-definidos; módulos contratados individualmente.
 * - Núcleo sempre ativo: CORE_MODULE_IDS ('dashboard', 'pos', 'reports', 'license', 'modules_catalog').
 * - Tolerância de 7 dias após o término de validade do módulo.
 * - Os dados no IndexedDB NUNCA são apagados quando o módulo expira.
 */

import { create } from 'zustand';
import {
  verifyLicenseTokenV2,
  VerifiedModuleStatus,
  LicensePayloadV2,
  GRACE_DAYS,
} from '@/services/licenseVerifier';
import { CORE_MODULE_IDS, getModuleById } from '@/config/modules';
import { getOrCreateInstallationId } from '@/services/installationId';
import {
  getSavedCustomerCode,
  isLicenseSyncEnabled,
  saveCustomerCode,
  syncLicenseFromServer,
  type SyncLicenseResult,
} from '@/services/licenseSync';

export const RAW_TOKEN_STORAGE_KEY = 'ticonta_license_token_raw';

export interface ModuleActiveInfo {
  id: string;
  name: string;
  until: string;
  isValid: boolean;
  isGracePeriod: boolean;
  daysRemaining: number;
  expiresAtFormatted: string;
}

export interface LicenseInfoV2 {
  key: string;
  licenceId: string;
  status: 'Ativa' | 'Expirada' | 'Sem licença';
  customerName: string;
  nuit?: string;
  installationId?: string;
  maxUsers: number | null; // null = ilimitado
  issuedAt: string;
  modules: Record<string, ModuleActiveInfo>;
  activeModulesCount: number;
  minDaysRemaining: number;
}

interface LicenseState {
  license: LicenseInfoV2;
  rawToken: string | null;
  installationId: string;
  customerCode: string;
  isLoading: boolean;
  isSyncing: boolean;
  error: string | null;
  activateLicense: (token: string) => Promise<{ success: boolean; message: string }>;
  isModuleAllowed: (moduleIdOrPath: string) => boolean;
  getModuleStatus: (moduleIdOrPath: string) => ModuleActiveInfo | undefined;
  loadAndVerifySavedLicense: () => Promise<void>;
  initInstallationId: () => Promise<string>;
  setCustomerCode: (code: string) => void;
  syncLicenseWithServer: (explicitCode?: string) => Promise<SyncLicenseResult>;
}

const INITIAL_UNLICENSED_STATE: LicenseInfoV2 = {
  key: '',
  licenceId: '',
  status: 'Sem licença',
  customerName: 'Modo Comunitário / Sem Licença',
  maxUsers: 2,
  issuedAt: '',
  modules: {},
  activeModulesCount: 0,
  minDaysRemaining: 0,
};

// Mapeamento de rotas para IDs canónicos do catálogo
const ROUTE_TO_ID_MAP: Record<string, string> = {
  '': 'dashboard',
  'dashboard': 'dashboard',
  'pos': 'pos',
  'reports': 'reports',
  'license': 'license',
  'modules': 'modules_catalog',
  'users': 'users',
  'quotes': 'quotes',
  'inventory': 'inventory',
  'suppliers': 'suppliers',
  'informal-sales': 'informal_sales',
  'informal_sales': 'informal_sales',
  'crm': 'crm',
  'restaurant': 'restaurant',
  'auto-services': 'auto_services',
  'auto_services': 'auto_services',
  'takeaway': 'takeaway',
  'manufacturing': 'manufacturing',
  'poultry': 'poultry',
  'projects': 'projects',
  'accounting': 'accounting',
  'hr': 'hr',
  'xitique': 'xitique',
  'savings': 'savings',
};

export function resolveModuleId(moduleIdOrPath: string): string {
  const clean = moduleIdOrPath
    .toLowerCase()
    .trim()
    .replace(/^\/dashboard\/?/, '')
    .replace(/\/$/, '');
  return ROUTE_TO_ID_MAP[clean] || clean;
}

export const useLicenseStore = create<LicenseState>((set, get) => ({
  license: { ...INITIAL_UNLICENSED_STATE },
  rawToken: null,
  installationId: '',
  customerCode: getSavedCustomerCode(),
  isLoading: false,
  isSyncing: false,
  error: null,

  setCustomerCode: (code: string) => {
    const clean = saveCustomerCode(code);
    set({ customerCode: clean });
  },

  syncLicenseWithServer: async (explicitCode?: string) => {
    const state = get();
    const currentInstId = state.installationId || (await getOrCreateInstallationId());
    const codeToUse = (explicitCode !== undefined ? saveCustomerCode(explicitCode) : state.customerCode || getSavedCustomerCode()).trim();
    if (explicitCode !== undefined) {
      set({ customerCode: codeToUse });
    }
    set({ isSyncing: true });
    try {
      const res = await syncLicenseFromServer({
        customerCode: codeToUse,
        installationId: currentInstId,
        onValidToken: (token) => get().activateLicense(token),
      });
      set({ isSyncing: false });
      return res;
    } catch (err: any) {
      set({ isSyncing: false });
      return {
        synced: false,
        updated: false,
        message: err?.message || 'Erro ao sincronizar licença.',
      };
    }
  },

  initInstallationId: async () => {
    const id = await getOrCreateInstallationId();
    set({ installationId: id });
    return id;
  },

  isModuleAllowed: (moduleIdOrPath: string) => {
    const canonicalId = resolveModuleId(moduleIdOrPath);

    // Módulos do núcleo sempre autorizados:
    if (CORE_MODULE_IDS.includes(canonicalId)) {
      return true;
    }

    const { license } = get();

    // Se não há licença ativa ou o módulo não está na licença
    const mod = license.modules[canonicalId];
    if (!mod) {
      return false;
    }

    // O módulo é permitido enquanto for válido (período normal ou tolerância de 7 dias)
    return mod.isValid;
  },

  getModuleStatus: (moduleIdOrPath: string) => {
    const canonicalId = resolveModuleId(moduleIdOrPath);
    const { license } = get();
    return license.modules[canonicalId];
  },

  activateLicense: async (token: string) => {
    set({ isLoading: true, error: null });
    try {
      const currentInstId = get().installationId || (await getOrCreateInstallationId());
      const result = await verifyLicenseTokenV2(token, undefined, currentInstId);

      if (!result.valid || !result.payload || !result.modulesStatus) {
        set({ isLoading: false, error: result.error || 'Licença inválida' });
        return { success: false, message: result.error || 'Falha ao validar a licença.' };
      }

      const payload = result.payload;
      const modulesMap: Record<string, ModuleActiveInfo> = {};
      let activeCount = 0;
      let minDays = Infinity;

      for (const [modId, status] of Object.entries(result.modulesStatus)) {
        const def = getModuleById(modId);
        modulesMap[modId] = {
          id: modId,
          name: def?.name || modId,
          until: status.until,
          isValid: status.isValid,
          isGracePeriod: status.isGracePeriod,
          daysRemaining: status.daysRemaining,
          expiresAtFormatted: status.expiresAtFormatted,
        };
        if (status.isValid) {
          activeCount++;
          if (status.daysRemaining < minDays) {
            minDays = status.daysRemaining;
          }
        }
      }

      const newLicense: LicenseInfoV2 = {
        key: token,
        licenceId: payload.licence_id,
        status: activeCount > 0 ? 'Ativa' : 'Expirada',
        customerName: payload.customer.name,
        nuit: payload.customer.nuit,
        installationId: payload.installation_id,
        maxUsers: typeof payload.max_users === 'number' && payload.max_users > 0 ? payload.max_users : null,
        issuedAt: payload.issued_at,
        modules: modulesMap,
        activeModulesCount: activeCount,
        minDaysRemaining: minDays === Infinity ? 0 : minDays,
      };

      if (typeof window !== 'undefined') {
        localStorage.setItem(RAW_TOKEN_STORAGE_KEY, token);
      }

      set({
        license: newLicense,
        rawToken: token,
        installationId: currentInstId,
        isLoading: false,
        error: null,
      });

      return {
        success: true,
        message: `Licença TIC2 ativada com sucesso para "${payload.customer.name}" (${activeCount} módulo(s) ativo(s)).`,
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Erro inesperado ao ativar a licença.';
      set({ isLoading: false, error: errMsg });
      return { success: false, message: errMsg };
    }
  },

  loadAndVerifySavedLicense: async () => {
    if (typeof window === 'undefined') return;
    const currentInstId = await getOrCreateInstallationId();
    set({ installationId: currentInstId });

    const savedToken = localStorage.getItem(RAW_TOKEN_STORAGE_KEY);
    if (!savedToken) {
      set({ license: { ...INITIAL_UNLICENSED_STATE }, rawToken: null });
      return;
    }

    try {
      const result = await verifyLicenseTokenV2(savedToken, undefined, currentInstId);
      if (!result.valid || !result.payload || !result.modulesStatus) {
        console.warn('[TiConta:License] Licença guardada é inválida ou expirou:', result.error);
        set({
          license: { ...INITIAL_UNLICENSED_STATE },
          rawToken: null,
          error: result.error || null,
        });
        return;
      }

      const payload = result.payload;
      const modulesMap: Record<string, ModuleActiveInfo> = {};
      let activeCount = 0;
      let minDays = Infinity;

      for (const [modId, status] of Object.entries(result.modulesStatus)) {
        const def = getModuleById(modId);
        modulesMap[modId] = {
          id: modId,
          name: def?.name || modId,
          until: status.until,
          isValid: status.isValid,
          isGracePeriod: status.isGracePeriod,
          daysRemaining: status.daysRemaining,
          expiresAtFormatted: status.expiresAtFormatted,
        };
        if (status.isValid) {
          activeCount++;
          if (status.daysRemaining < minDays) {
            minDays = status.daysRemaining;
          }
        }
      }

      set({
        license: {
          key: savedToken,
          licenceId: payload.licence_id,
          status: activeCount > 0 ? 'Ativa' : 'Expirada',
          customerName: payload.customer.name,
          nuit: payload.customer.nuit,
          installationId: payload.installation_id,
          maxUsers: typeof payload.max_users === 'number' && payload.max_users > 0 ? payload.max_users : null,
          issuedAt: payload.issued_at,
          modules: modulesMap,
          activeModulesCount: activeCount,
          minDaysRemaining: minDays === Infinity ? 0 : minDays,
        },
        rawToken: savedToken,
        installationId: currentInstId,
        error: null,
      });
    } catch (err) {
      console.error('[TiConta:License] Falha ao verificar licença salva:', err);
    }

    // Sincronização automática ao arrancar apenas se NEXT_PUBLIC_LICENSE_SYNC_ENABLED === 'true'
    if (isLicenseSyncEnabled() && getSavedCustomerCode()) {
      void get().syncLicenseWithServer();
    }
  },
}));

// Exportações de compatibilidade para código legado que importava constantes
export const CORE_MODULES = CORE_MODULE_IDS;
export const FREE_MODULES: string[] = [];
