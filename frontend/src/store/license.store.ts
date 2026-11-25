import { create } from 'zustand';
import { licensingService } from '../services/licensing';
import { useLicenseStore as useMainLicenseStore, LicenseInfoV2 } from './licenseStore';

export type LicenseStatus = 'licensed' | 'unlicensed' | 'expired';

export interface LicenseLegacyState {
  license: LicenseInfoV2 | null;
  status: LicenseStatus;
  plan: string | null;
  activeModules: string[];
  licenseKey: string | null;
  expiresAt: string | null;
  daysRemaining: number;
  daysUntilExpiry: number;
  isValid: boolean;
  isLoading: boolean;
  error: string | null;

  hasModule: (moduleName: string) => boolean;
  setLicenseData: (data: Partial<LicenseLegacyState>) => void;
  loadLicense: () => Promise<void>;
  activateLicense: (key: string) => Promise<boolean>;
  checkExpiry: () => void;
}

export const useLicenseStore = create<LicenseLegacyState>((set, get) => ({
  license: null,
  status: 'unlicensed',
  plan: null,
  activeModules: [],
  licenseKey: null,
  expiresAt: null,
  daysRemaining: 0,
  daysUntilExpiry: 0,
  isValid: false,
  isLoading: false,
  error: null,

  hasModule: (moduleName: string) => {
    const modules = get().activeModules || [];
    return modules.includes('*') || modules.includes(moduleName);
  },

  setLicenseData: (data) => set((state) => ({ ...state, ...data })),

  loadLicense: async () => {
    set({ isLoading: true, error: null });
    try {
      const mainStore = useMainLicenseStore.getState();
      await mainStore.loadAndVerifySavedLicense();
      const info = mainStore.license;
      const valid = info.status === 'Ativa';
      set({
        license: info,
        licenseKey: info.key,
        plan: info.licenceId || null,
        activeModules: Object.keys(info.modules).filter((m) => info.modules[m].isValid),
        expiresAt: info.issuedAt || null,
        daysRemaining: info.minDaysRemaining,
        daysUntilExpiry: info.minDaysRemaining,
        isValid: valid,
        status: valid ? 'licensed' : 'unlicensed',
        isLoading: false,
      });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  activateLicense: async (key: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await licensingService.activateLicense(key);
      if (res.success) {
        const info = useMainLicenseStore.getState().license;
        const valid = info.status === 'Ativa';
        set({
          license: info,
          licenseKey: key,
          plan: info.licenceId || null,
          activeModules: Object.keys(info.modules).filter((m) => info.modules[m].isValid),
          expiresAt: info.issuedAt || null,
          daysRemaining: info.minDaysRemaining,
          daysUntilExpiry: info.minDaysRemaining,
          isValid: true,
          status: 'licensed',
          isLoading: false,
        });
        return true;
      } else {
        set({ error: res.message, isLoading: false });
        return false;
      }
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
      return false;
    }
  },

  checkExpiry: () => {
    const info = useMainLicenseStore.getState().license;
    const isValid = info.status === 'Ativa';
    set({
      daysRemaining: info.minDaysRemaining,
      daysUntilExpiry: info.minDaysRemaining,
      isValid,
      status: isValid ? 'licensed' : 'expired',
    });
  },
}));
