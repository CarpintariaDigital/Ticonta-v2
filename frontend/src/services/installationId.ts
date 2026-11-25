/**
 * GESTÃO DO CÓDIGO DE INSTALAÇÃO DO DISPOSITIVO
 * 
 * Formato legível: K7M2-9QXA (alfanumérico sem ambiguidades).
 * Gerado no primeiro arranque e persistido no IndexedDB (tabela systemMeta).
 */

import { db } from './db';

const INSTALLATION_ID_KEY = 'ticonta_installation_id';
const CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Sem 0, 1, I, O para evitar confusão

export function generateRandomInstallationId(): string {
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
    part2 += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  }
  return `${part1}-${part2}`;
}

export async function getOrCreateInstallationId(): Promise<string> {
  try {
    const existing = await db.systemMeta.get(INSTALLATION_ID_KEY);
    if (existing && typeof existing.value === 'string' && existing.value.trim().length > 0) {
      return existing.value.trim();
    }

    // Se ainda não existir no IndexedDB, tenta localStorage como fallback/migração
    if (typeof window !== 'undefined') {
      const local = localStorage.getItem(INSTALLATION_ID_KEY);
      if (local && local.trim().length > 0) {
        await db.systemMeta.put({
          key: INSTALLATION_ID_KEY,
          value: local.trim(),
          updated_at: new Date().toISOString(),
        });
        return local.trim();
      }
    }

    const newId = generateRandomInstallationId();
    await db.systemMeta.put({
      key: INSTALLATION_ID_KEY,
      value: newId,
      updated_at: new Date().toISOString(),
    });
    if (typeof window !== 'undefined') {
      localStorage.setItem(INSTALLATION_ID_KEY, newId);
    }
    return newId;
  } catch (err) {
    // Fallback se IndexedDB falhar temporariamente
    if (typeof window !== 'undefined') {
      let local = localStorage.getItem(INSTALLATION_ID_KEY);
      if (!local) {
        local = generateRandomInstallationId();
        localStorage.setItem(INSTALLATION_ID_KEY, local);
      }
      return local;
    }
    return 'LOCL-NODE';
  }
}
