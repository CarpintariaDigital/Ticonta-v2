import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as ed from '@noble/ed25519';
import { syncLicenseFromServer } from '@/services/licenseSync';
import { useLicenseStore } from '@/store/licenseStore';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function b64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signTestToken(payload: object, privHex: string): Promise<string> {
  const privBytes = new Uint8Array(privHex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)));
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const pB64 = b64Url(payloadBytes);
  const sig = await ed.signAsync(payloadBytes, privBytes);
  return `TIC2.${pB64}.${b64Url(sig)}`;
}

describe('FASE 2 — Sincronização de Licenças no Cliente', () => {
  let privHex: string;
  let pubHex: string;

  beforeEach(async () => {
    vi.restoreAllMocks();
    localStorage.clear();
    const priv = ed.utils.randomPrivateKey();
    const pub = await ed.getPublicKeyAsync(priv);
    privHex = bytesToHex(priv);
    pubHex = bytesToHex(pub);
    process.env.NEXT_PUBLIC_LICENSE_PUBLIC_KEY = pubHex;
    process.env.NEXT_PUBLIC_API_URL = 'https://ticonta-api.carpintariadigital.com';
    process.env.NEXT_PUBLIC_LICENSE_SYNC_ENABLED = 'false';
  });

  it('1. Com NEXT_PUBLIC_LICENSE_SYNC_ENABLED=false não faz chamadas de rede', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await syncLicenseFromServer({
      customerCode: 'CL-ABC1234567',
      installationId: 'K7M2-9QXA',
      onValidToken: async (t) => useLicenseStore.getState().activateLicense(t),
    });

    expect(res.synced).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('2. Token com assinatura inválida vindo do servidor é descartado', async () => {
    process.env.NEXT_PUBLIC_LICENSE_SYNC_ENABLED = 'true';
    const otherPriv = bytesToHex(ed.utils.randomPrivateKey());
    const badToken = await signTestToken(
      {
        v: 2,
        licence_id: 'LIC-FAKE',
        customer: { name: 'Falso' },
        issued_at: new Date().toISOString(),
        modules: [{ id: 'restaurant', until: '2029-12-31T23:59:59Z' }],
      },
      otherPriv
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, license: { token: badToken } }), { status: 200 })
    );

    const onValid = vi.fn();
    const res = await syncLicenseFromServer({
      customerCode: 'CL-ABC1234567',
      installationId: 'K7M2-9QXA',
      onValidToken: onValid,
    });

    expect(res.synced).toBe(false);
    expect(res.error).toBeTruthy();
    expect(onValid).not.toHaveBeenCalled();
  });

  it('3. Renovação válida recebida do servidor atualiza os módulos na Store', async () => {
    process.env.NEXT_PUBLIC_LICENSE_SYNC_ENABLED = 'true';
    const validToken = await signTestToken(
      {
        v: 2,
        licence_id: 'LIC-OK-01',
        customer: { name: 'Restaurante Teste' },
        issued_at: new Date().toISOString(),
        modules: [{ id: 'restaurant', until: '2029-12-31T23:59:59Z' }],
      },
      privHex
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, license: { token: validToken } }), { status: 200 })
    );

    const res = await syncLicenseFromServer({
      customerCode: 'CL-ABC1234567',
      installationId: 'K7M2-9QXA',
      onValidToken: async (t) => useLicenseStore.getState().activateLicense(t),
    });

    expect(res.synced).toBe(true);
    expect(res.updated).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed('restaurant')).toBe(true);
  });
});
