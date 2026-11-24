import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as ed from "@noble/ed25519";
import {
  verifyLicenseToken,
  base64UrlEncode,
  bytesToHex,
  hexToBytes,
} from "@/services/licenseVerifier";
import { useLicenseStore, FREE_MODULES, CORE_MODULES } from "@/store/licenseStore";
import { licensingService } from "@/services/licensing";
import { db } from "@/services/db";

// Helper para criar tokens válidos de teste com um par de chaves efémero
async function createTestLicense(payload: any, privBytes: Uint8Array): Promise<string> {
  const jsonStr = JSON.stringify(payload);
  const payloadBytes = new TextEncoder().encode(jsonStr);
  const payloadB64 = base64UrlEncode(payloadBytes);

  const sigBytes = await ed.signAsync(payloadBytes, privBytes);
  const sigB64 = base64UrlEncode(sigBytes);

  return `TIC1.${payloadB64}.${sigB64}`;
}

describe("FASE 1 — Licença Assinada Criptograficamente (Ed25519)", () => {
  let testPrivBytes: Uint8Array;
  let testPubBytes: Uint8Array;
  let testPubHex: string;

  beforeEach(async () => {
    // Gerar par de chaves temporário em memória para o teste
    testPrivBytes = ed.utils.randomPrivateKey();
    testPubBytes = await ed.getPublicKeyAsync(testPrivBytes);
    testPubHex = bytesToHex(testPubBytes);

    // Reset da store e da BD
    localStorage.clear();
    await db.systemMeta.clear();
    useLicenseStore.setState({
      license: {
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
      },
      rawToken: null,
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. Estado inicial: sem licença, autoriza apenas núcleo e FREE_MODULES", () => {
    const store = useLicenseStore.getState();
    expect(store.license.status).toBe("Sem licença");
    expect(store.license.plan).toBe("Sem licença");
    expect(store.license.daysRemaining).toBe(0);
    expect(store.license.expiresAt).toBe("");

    // Núcleo autorizado
    expect(store.isModuleAllowed("pos")).toBe(true);
    expect(store.isModuleAllowed("dashboard")).toBe(true);
    expect(store.isModuleAllowed("reports")).toBe(true);

    // Módulos especializados BLOQUEADOS por defeito
    expect(store.isModuleAllowed("restaurant")).toBe(false);
    expect(store.isModuleAllowed("accounting")).toBe(false);
    expect(store.isModuleAllowed("poultry")).toBe(false);
    expect(store.isModuleAllowed("manufacturing")).toBe(false);
  });

  it("2. Rejeita imediatamente atalho hack antigo TC-HACK-GRATIS-2026", async () => {
    const fakeKey = "TC-HACK-GRATIS-2026";
    const result = await verifyLicenseToken(fakeKey, testPubHex);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Formato de licença inválido");

    const activation = await useLicenseStore.getState().activateLicense(fakeKey);
    expect(activation.success).toBe(false);
    expect(useLicenseStore.getState().license.status).toBe("Sem licença");
  });

  it("3. Licença válida: ativa com sucesso e desbloqueia módulos especificados", async () => {
    const futureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const payload = {
      nuit: "100482914",
      company_id: "00042",
      plan: "Profissional",
      modules: ["restaurant", "accounting"],
      valid_until: futureDate,
      issued_at: new Date().toISOString(),
      max_devices: 3,
    };

    const token = await createTestLicense(payload, testPrivBytes);

    const verification = await verifyLicenseToken(token, testPubHex);
    expect(verification.valid).toBe(true);
    expect(verification.payload?.plan).toBe("Profissional");
    expect(verification.daysRemaining).toBeGreaterThan(300);

    // Mockar chave pública global temporariamente para a ativação da store
    vi.stubEnv("NEXT_PUBLIC_LICENSE_PUBLIC_KEY", testPubHex);

    const res = await useLicenseStore.getState().activateLicense(token);
    expect(res.success).toBe(true);
    expect(useLicenseStore.getState().license.status).toBe("Ativa");
    expect(useLicenseStore.getState().isModuleAllowed("restaurant")).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("accounting")).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("poultry")).toBe(false);
  });

  it("4. Assinatura inválida (chave privada diferente): rejeita e bloqueia", async () => {
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const payload = {
      nuit: "100482914",
      company_id: "00042",
      plan: "Completo",
      modules: ["*"],
      valid_until: futureDate,
      issued_at: new Date().toISOString(),
      max_devices: 1,
    };

    // Assinar com outra chave privada arbitrária
    const otherPrivBytes = ed.utils.randomPrivateKey();
    const forgedToken = await createTestLicense(payload, otherPrivBytes);

    // Validar com a chave pública do sistema
    const result = await verifyLicenseToken(forgedToken, testPubHex);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Assinatura digital da licença inválida");
  });

  it("5. Payload adulterado: rejeita após alteração de módulos no Base64", async () => {
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const legitPayload = {
      nuit: "100482914",
      company_id: "00042",
      plan: "Básico",
      modules: ["pos"],
      valid_until: futureDate,
      issued_at: new Date().toISOString(),
      max_devices: 1,
    };

    const token = await createTestLicense(legitPayload, testPrivBytes);
    const parts = token.split(".");

    // Adulterar o payload alterando 'Básico' para 'Completo' e modules para '*'
    const tamperedPayload = { ...legitPayload, plan: "Completo", modules: ["*"] };
    const tamperedPayloadB64 = base64UrlEncode(
      new TextEncoder().encode(JSON.stringify(tamperedPayload))
    );

    const forgedToken = `TIC1.${tamperedPayloadB64}.${parts[2]}`;

    const result = await verifyLicenseToken(forgedToken, testPubHex);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Assinatura digital da licença inválida");
  });

  it("6. Licença expirada: rejeita quando valid_until está no passado", async () => {
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const expiredPayload = {
      nuit: "100482914",
      company_id: "00042",
      plan: "Profissional",
      modules: ["restaurant"],
      valid_until: pastDate,
      issued_at: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(),
      max_devices: 1,
    };

    const token = await createTestLicense(expiredPayload, testPrivBytes);
    const result = await verifyLicenseToken(token, testPubHex);

    expect(result.valid).toBe(false);
    expect(result.error).toContain("Licença expirada");
  });

  it("7. Anti-rollback: deteta recuo de relógio no sistema operativo", async () => {
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    const payload = {
      nuit: "100482914",
      company_id: "00042",
      plan: "Profissional",
      modules: ["restaurant"],
      valid_until: futureDate,
      issued_at: new Date().toISOString(),
      max_devices: 1,
    };

    const token = await createTestLicense(payload, testPrivBytes);

    // 1. Simular execução legítima no presente
    const res1 = await verifyLicenseToken(token, testPubHex);
    expect(res1.valid).toBe(true);

    // 2. Gravar timestamp no futuro no IndexedDB (simula que a app já correu no dia 30 de Novembro)
    const futureTimestamp = Date.now() + 5 * 24 * 60 * 60 * 1000;
    await db.systemMeta.put({
      key: "license_last_seen_timestamp",
      value: futureTimestamp,
      updated_at: new Date().toISOString(),
    });

    // 3. Simular que o utilizador atrasou o relógio do telemóvel para hoje (diferença > tolerância de 24h)
    const res2 = await verifyLicenseToken(token, testPubHex);
    expect(res2.valid).toBe(false);
    expect(res2.error).toContain("Recuo de relógio");
  });
});
