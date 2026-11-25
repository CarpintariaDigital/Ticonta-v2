/**
 * SERVIÇO DE LICENCIAMENTO — TICONTA ERP v2
 * Adaptado para validação offline TIC2 com assinatura Ed25519
 */

import { verifyLicenseTokenV2 } from './licenseVerifier';
import { useLicenseStore, LicenseInfoV2 } from '@/store/licenseStore';

export type LicenseInfo = LicenseInfoV2;

export const licensingService = {
  /**
   * Valida o formato estrutural de uma licença (agora TIC2)
   */
  validateLicenseFormat(key: string): boolean {
    if (!key || typeof key !== 'string') return false;
    const parts = key.trim().split('.');
    return parts.length === 3 && parts[0] === 'TIC2';
  },

  /**
   * Ativa a licença localmente através da store
   */
  async activateLicense(key: string): Promise<{ success: boolean; message: string }> {
    return useLicenseStore.getState().activateLicense(key);
  },

  /**
   * Obtém as informações da licença ativa
   */
  getLicenseInfo() {
    return useLicenseStore.getState().license;
  },
};
