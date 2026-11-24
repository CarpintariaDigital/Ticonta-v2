import { verifyLicenseToken, LicensePayload } from "@/services/licenseVerifier";
import { useLicenseStore, FREE_MODULES, CORE_MODULES } from "@/store/licenseStore";

export interface LicenseInfo {
  license_key: string;
  plan: string;
  status: "licensed" | "unlicensed" | "expired";
  active_modules: string[];
  expires_at?: string;
  days_remaining?: number;
}

const RAW_TOKEN_STORAGE_KEY = "ticonta_license_token_raw";

export const licensingService = {
  validateLicenseFormat(key: string): boolean {
    if (!key || typeof key !== "string") return false;
    const parts = key.trim().split(".");
    return parts.length === 3 && parts[0] === "TIC1";
  },

  validateLicense(key: string): boolean {
    return this.validateLicenseFormat(key);
  },

  async activateLicense(token: string): Promise<LicenseInfo> {
    const result = await verifyLicenseToken(token);
    if (!result.valid || !result.payload) {
      throw new Error(result.error || "Chave de licença inválida.");
    }

    const payload: LicensePayload = result.payload;
    if (typeof window !== "undefined") {
      localStorage.setItem(RAW_TOKEN_STORAGE_KEY, token.trim());
    }

    // Sincronizar store principal
    await useLicenseStore.getState().activateLicense(token);

    return {
      license_key: token.slice(0, 15) + "...",
      plan: payload.plan,
      status: "licensed",
      active_modules: [...payload.modules, ...FREE_MODULES],
      expires_at: payload.valid_until,
      days_remaining: result.daysRemaining ?? 0,
    };
  },

  async getLicenseInfoAsync(): Promise<LicenseInfo | null> {
    if (typeof window === "undefined") return null;
    const rawToken = localStorage.getItem(RAW_TOKEN_STORAGE_KEY);
    if (!rawToken) return null;

    const result = await verifyLicenseToken(rawToken);
    if (!result.valid || !result.payload) {
      return {
        license_key: rawToken.slice(0, 15) + "...",
        plan: "unlicensed",
        status: result.error?.includes("expirada") ? "expired" : "unlicensed",
        active_modules: [...FREE_MODULES],
        days_remaining: 0,
      };
    }

    return {
      license_key: rawToken.slice(0, 15) + "...",
      plan: result.payload.plan,
      status: "licensed",
      active_modules: [...result.payload.modules, ...FREE_MODULES],
      expires_at: result.payload.valid_until,
      days_remaining: result.daysRemaining ?? 0,
    };
  },

  getLicenseInfo(): LicenseInfo | null {
    // Síncrono: lê do estado verificado na store Zustand
    const state = useLicenseStore.getState().license;
    if (!state || state.status !== "Ativa") {
      return null;
    }
    return {
      license_key: state.key,
      plan: state.plan,
      status: "licensed",
      active_modules: state.allowed_modules,
      expires_at: state.expiresAt,
      days_remaining: state.daysRemaining,
    };
  },

  isFeatureEnabled(feature: string): boolean {
    if (CORE_MODULES.includes(feature) || FREE_MODULES.includes(feature)) {
      return true;
    }
    const info = this.getLicenseInfo();
    if (!info || info.status !== "licensed") return false;
    if (info.active_modules.includes("*")) return true;
    return info.active_modules.includes(feature);
  },

  getDaysUntilExpiry(): number {
    const info = this.getLicenseInfo();
    return info?.days_remaining ?? 0;
  },
};
