import { create } from 'zustand';
import { verifyLicenseToken, LicensePayload } from '@/services/licenseVerifier';

export interface LicenseInfo {
  key: string;
  plan: string;
  status: 'Ativa' | 'Expirada' | 'Pendente' | 'Sem licença';
  nuit: string;
  companyName: string;
  maxDevices: number;
  activeDevices: number;
  expiresAt: string;
  daysRemaining: number;
  offlineGraceDays: number;
  signature: string;
  allowed_modules: string[];
}

export const FREE_MODULES: string[] = []; // Por omissão vazio; o dono definirá módulos grátis adicionais

export const CORE_MODULES: string[] = ['dashboard', 'pos', 'license', 'reports'];

const RAW_TOKEN_STORAGE_KEY = 'ticonta_license_token_raw';

interface LicenseState {
  license: LicenseInfo;
  rawToken: string | null;
  isLoading: boolean;
  error: string | null;
  activateLicense: (key: string) => Promise<{ success: boolean; message: string }>;
  isModuleAllowed: (moduleIdOrPath: string) => boolean;
  setAllowedModules: (modules: string[]) => void;
  loadAndVerifySavedLicense: () => Promise<void>;
}

const INITIAL_UNLICENSED_STATE: LicenseInfo = {
  key: '',
  plan: 'Sem licença',
  status: 'Sem licença',
  nuit: '',
  companyName: 'Modo Comunitário / Sem Licença',
  maxDevices: 1,
  activeDevices: 1,
  expiresAt: '',
  daysRemaining: 0,
  offlineGraceDays: 0,
  signature: '',
  allowed_modules: [...FREE_MODULES],
};

export const useLicenseStore = create<LicenseState>((set, get) => ({
  license: { ...INITIAL_UNLICENSED_STATE },
  rawToken: null,
  isLoading: false,
  error: null,

  isModuleAllowed: (moduleIdOrPath: string) => {
    const { license } = get();

    const path = moduleIdOrPath.toLowerCase().replace(/^\/dashboard\/?/, '').replace(/\/$/, '');

    // Módulos do núcleo sempre autorizados:
    if (!path || CORE_MODULES.includes(path)) {
      return true;
    }

    // Módulos gratuitos globais configurados
    if (FREE_MODULES.includes(path)) {
      return true;
    }

    // Se não há licença ativa verificada
    if (!license || license.status !== 'Ativa') {
      return false;
    }

    // Se possui plano com acesso total wildcard
    if (license.allowed_modules.includes('*')) {
      return true;
    }

    // Mapeamento de rotas para IDs de módulos
    const routeToModuleMap: Record<string, string> = {
      'informal-sales': 'informal_sales',
      'quotes': 'quotes',
      'inventory': 'inventory',
      'suppliers': 'suppliers',
      'crm': 'crm',
      'restaurant': 'restaurant',
      'auto-services': 'auto_services',
      'takeaway': 'takeaway',
      'manufacturing': 'manufacturing',
      'poultry': 'poultry',
      'projects': 'projects',
      'accounting': 'accounting',
      'hr': 'hr',
      'xitique': 'xitique',
      'savings': 'savings',
    };

    const targetModuleId = routeToModuleMap[path] || path;

    return license.allowed_modules.includes(targetModuleId);
  },

  setAllowedModules: (modules: string[]) => {
    set((state) => ({
      license: {
        ...state.license,
        allowed_modules: modules,
      },
    }));
  },

  activateLicense: async (token: string) => {
    set({ isLoading: true, error: null });
    const result = await verifyLicenseToken(token);

    if (!result.valid || !result.payload) {
      set({
        isLoading: false,
        error: result.error || 'Licença inválida.',
      });
      return {
        success: false,
        message: result.error || 'Chave de licença inválida ou com assinatura adulterada.',
      };
    }

    const payload: LicensePayload = result.payload;
    const cleanToken = token.trim();

    if (typeof window !== 'undefined') {
      localStorage.setItem(RAW_TOKEN_STORAGE_KEY, cleanToken);
    }

    const updatedInfo: LicenseInfo = {
      key: cleanToken.slice(0, 15) + '...',
      plan: payload.plan,
      status: 'Ativa',
      nuit: payload.nuit,
      companyName: payload.company_id ? `Empresa ${payload.company_id}` : 'Empresa Licenciada',
      maxDevices: payload.max_devices || 1,
      activeDevices: 1,
      expiresAt: payload.valid_until,
      daysRemaining: result.daysRemaining ?? 0,
      offlineGraceDays: 0,
      signature: cleanToken.split('.')[2]?.slice(0, 16) || '',
      allowed_modules: [...payload.modules, ...FREE_MODULES],
    };

    set({
      license: updatedInfo,
      rawToken: cleanToken,
      isLoading: false,
      error: null,
    });

    return {
      success: true,
      message: `Licença ativada com sucesso! Plano: ${payload.plan}. Válido até ${new Date(payload.valid_until).toLocaleDateString('pt-MZ')}.`,
    };
  },

  loadAndVerifySavedLicense: async () => {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem(RAW_TOKEN_STORAGE_KEY);
    if (!savedToken) {
      set({ license: { ...INITIAL_UNLICENSED_STATE }, rawToken: null });
      return;
    }

    const result = await verifyLicenseToken(savedToken);
    if (!result.valid || !result.payload) {
      // Token adulterado ou expirado
      set({
        license: {
          ...INITIAL_UNLICENSED_STATE,
          status: result.error?.includes('expirada') ? 'Expirada' : 'Sem licença',
        },
        rawToken: null,
        error: result.error || 'Licença inválida.',
      });
      return;
    }

    const payload = result.payload;
    set({
      license: {
        key: savedToken.slice(0, 15) + '...',
        plan: payload.plan,
        status: 'Ativa',
        nuit: payload.nuit,
        companyName: payload.company_id ? `Empresa ${payload.company_id}` : 'Empresa Licenciada',
        maxDevices: payload.max_devices || 1,
        activeDevices: 1,
        expiresAt: payload.valid_until,
        daysRemaining: result.daysRemaining ?? 0,
        offlineGraceDays: 0,
        signature: savedToken.split('.')[2]?.slice(0, 16) || '',
        allowed_modules: [...payload.modules, ...FREE_MODULES],
      },
      rawToken: savedToken,
      error: null,
    });
  },
}));
