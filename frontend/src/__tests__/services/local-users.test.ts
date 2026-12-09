import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/services/db';
import {
  authenticateLocalUser,
  canUserAccessModule,
  createFirstAdmin,
  createLocalUser,
  updateLocalUser,
} from '@/services/localUsers';

describe('CAMADA 1 & 2 — Utilizadores Locais, PIN e Permissões', () => {
  beforeEach(async () => {
    await db.localUsers.clear();
  });

  it('1. Cria o primeiro Admin (OP-01) e autentica com PIN real', async () => {
    const admin = await createFirstAdmin({
      name: 'Ildino Dono',
      email: 'ildino@loja.co.mz',
      pin: '4589',
    });

    expect(admin.operatorCode).toBe('OP-01');
    expect(admin.role).toBe('Admin');
    expect(admin.pinHash).not.toBe('4589');

    const badLogin = await authenticateLocalUser('OP-01', '0000');
    expect(badLogin.ok).toBe(false);

    const okLogin = await authenticateLocalUser('OP-01', '4589');
    expect(okLogin.ok).toBe(true);
  });

  it('2. Camada 1: Bloqueia criação acima do limite max_users da licença', async () => {
    await createFirstAdmin({ name: 'Dono', email: 'dono@loja.co.mz', pin: '1234' });

    await createLocalUser({
      name: 'Maria Caixa',
      operatorCode: 'OP-02',
      role: 'Operador',
      pin: '2222',
      maxUsersAllowed: 2,
    });

    await expect(
      createLocalUser({
        name: 'João Extra',
        operatorCode: 'OP-03',
        role: 'Garçom',
        pin: '3333',
        maxUsersAllowed: 2,
      })
    ).rejects.toThrow(/Limite de utilizadores/);
  });

  it('3. Camada 2: Aplica permissões por perfil e bloqueia utilizador desativado', async () => {
    const admin = await createFirstAdmin({ name: 'Dono', email: 'dono@loja.co.mz', pin: '1234' });
    const caixa = await createLocalUser({
      name: 'Maria Caixa',
      operatorCode: 'OP-02',
      role: 'Operador',
      pin: '2222',
      allowedModules: ['dashboard', 'pos'],
      maxUsersAllowed: null,
    });

    expect(canUserAccessModule(admin, 'users')).toBe(true);
    expect(canUserAccessModule(admin, 'accounting')).toBe(true);

    expect(canUserAccessModule(caixa, 'pos')).toBe(true);
    expect(canUserAccessModule(caixa, 'accounting')).toBe(false);
    expect(canUserAccessModule(caixa, 'users')).toBe(false);

    await updateLocalUser(caixa.id!, { active: false });
    const blocked = await authenticateLocalUser('OP-02', '2222');
    expect(blocked.ok).toBe(false);
  });
});
