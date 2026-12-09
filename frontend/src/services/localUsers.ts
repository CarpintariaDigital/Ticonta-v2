import { db, type LocalUserItem } from './db';

export type LocalUserRole = LocalUserItem['role'];

export const DEFAULT_ROLE_MODULES: Record<LocalUserRole, string[]> = {
  Admin: ['*'],
  Gerente: [
    'dashboard',
    'pos',
    'reports',
    'quotes',
    'inventory',
    'suppliers',
    'informal_sales',
    'crm',
    'restaurant',
    'auto_services',
    'takeaway',
    'manufacturing',
    'poultry',
    'projects',
    'accounting',
    'hr',
    'xitique',
    'savings',
  ],
  Operador: ['dashboard', 'pos', 'informal_sales', 'quotes', 'crm', 'inventory'],
  Garçom: ['dashboard', 'restaurant', 'takeaway'],
  Mecânico: ['dashboard', 'auto_services', 'inventory'],
};

export async function hashPin(pin: string, operatorCode: string): Promise<string> {
  const input = `${operatorCode.trim().toUpperCase()}::${pin.trim()}::TICONTA_LOCAL_PIN_V1`;
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback determinístico caso crypto.subtle não esteja disponível
  let acc = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    acc ^= bytes[i];
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16).padStart(8, '0');
}

export function canUserAccessModule(
  user: { role: LocalUserRole; allowedModules?: string[] } | null,
  moduleId: string
): boolean {
  if (!user) return false;
  if (moduleId === 'users') return user.role === 'Admin';
  if (user.role === 'Admin') return true;
  const list = user.allowedModules || DEFAULT_ROLE_MODULES[user.role] || ['dashboard'];
  return list.includes('*') || list.includes(moduleId);
}

export async function hasAnyLocalUser(): Promise<boolean> {
  const count = await db.localUsers.count();
  return count > 0;
}

export async function listLocalUsers(): Promise<LocalUserItem[]> {
  return db.localUsers.orderBy('id').toArray();
}

export async function countActiveLocalUsers(): Promise<number> {
  const all = await db.localUsers.toArray();
  return all.filter((u) => u.active).length;
}

export async function createFirstAdmin(params: {
  name: string;
  email: string;
  pin: string;
}): Promise<LocalUserItem> {
  const existingCount = await db.localUsers.count();
  if (existingCount > 0) {
    throw new Error('Já existe um administrador configurado neste dispositivo.');
  }
  const cleanPin = params.pin.trim();
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    throw new Error('O PIN deve ter entre 4 e 6 dígitos.');
  }

  const operatorCode = 'OP-01';
  const pinHash = await hashPin(cleanPin, operatorCode);
  const item: LocalUserItem = {
    operatorCode,
    name: params.name.trim() || 'Administrador',
    email: params.email.trim().toLowerCase() || 'admin@ticonta.local',
    role: 'Admin',
    pinHash,
    allowedModules: ['*'],
    active: true,
    createdAt: new Date().toISOString(),
  };

  const id = await db.localUsers.add(item);
  return { ...item, id };
}

export async function createLocalUser(params: {
  name: string;
  email?: string;
  operatorCode: string;
  role: LocalUserRole;
  pin: string;
  allowedModules?: string[];
  maxUsersAllowed: number | null;
}): Promise<LocalUserItem> {
  const activeCount = await countActiveLocalUsers();
  if (params.maxUsersAllowed !== null && activeCount >= params.maxUsersAllowed) {
    throw new Error(
      `Limite de utilizadores da licença atingido (${activeCount}/${params.maxUsersAllowed}). Peça um upgrade de licença.`
    );
  }

  const cleanCode = params.operatorCode.trim().toUpperCase();
  if (!cleanCode) throw new Error('Código de operador obrigatório (ex: OP-02).');

  const duplicate = await db.localUsers.where('operatorCode').equals(cleanCode).first();
  if (duplicate) {
    throw new Error(`Já existe um operador com o código ${cleanCode}.`);
  }

  const cleanPin = params.pin.trim();
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    throw new Error('O PIN deve ter entre 4 e 6 dígitos.');
  }

  const pinHash = await hashPin(cleanPin, cleanCode);
  const modules =
    params.role === 'Admin'
      ? ['*']
      : params.allowedModules && params.allowedModules.length > 0
        ? params.allowedModules
        : DEFAULT_ROLE_MODULES[params.role];

  const item: LocalUserItem = {
    operatorCode: cleanCode,
    name: params.name.trim(),
    email: (params.email || `${cleanCode.toLowerCase()}@ticonta.local`).trim().toLowerCase(),
    role: params.role,
    pinHash,
    allowedModules: modules,
    active: true,
    createdAt: new Date().toISOString(),
  };

  const id = await db.localUsers.add(item);
  return { ...item, id };
}

export async function authenticateLocalUser(
  identifier: string,
  pin: string
): Promise<{ ok: true; user: LocalUserItem } | { ok: false; error: string }> {
  const cleanId = identifier.trim();
  const cleanPin = pin.trim();
  if (!cleanId || !cleanPin) {
    return { ok: false, error: 'Informe o código/email e o PIN.' };
  }

  const all = await db.localUsers.toArray();
  const found = all.find(
    (u) =>
      u.operatorCode.toUpperCase() === cleanId.toUpperCase() ||
      u.email.toLowerCase() === cleanId.toLowerCase()
  );

  if (!found) {
    return { ok: false, error: 'Operador não encontrado neste dispositivo.' };
  }
  if (!found.active) {
    return { ok: false, error: 'Este utilizador está desativado. Contacte o Administrador.' };
  }

  const candidateHash = await hashPin(cleanPin, found.operatorCode);
  if (candidateHash !== found.pinHash) {
    return { ok: false, error: 'PIN incorreto.' };
  }

  return { ok: true, user: found };
}

export async function updateLocalUser(
  id: number,
  patch: {
    role?: LocalUserRole;
    allowedModules?: string[];
    active?: boolean;
    newPin?: string;
    maxUsersAllowed?: number | null;
  }
): Promise<void> {
  const existing = await db.localUsers.get(id);
  if (!existing) throw new Error('Utilizador não encontrado.');

  if (patch.active === true && !existing.active && patch.maxUsersAllowed !== undefined && patch.maxUsersAllowed !== null) {
    const activeCount = await countActiveLocalUsers();
    if (activeCount >= patch.maxUsersAllowed) {
      throw new Error(`Limite de utilizadores da licença atingido (${activeCount}/${patch.maxUsersAllowed}).`);
    }
  }

  const nextRole = patch.role ?? existing.role;
  const nextModules =
    nextRole === 'Admin'
      ? ['*']
      : patch.allowedModules ?? existing.allowedModules;

  const updates: Partial<LocalUserItem> = {
    role: nextRole,
    allowedModules: nextModules,
    active: patch.active ?? existing.active,
  };

  if (patch.newPin && patch.newPin.trim().length >= 4) {
    updates.pinHash = await hashPin(patch.newPin.trim(), existing.operatorCode);
  }

  await db.localUsers.update(id, updates);
}
