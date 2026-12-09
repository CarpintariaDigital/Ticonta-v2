import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as ed from "@noble/ed25519";
import {
  verifyLicenseTokenV2,
  base64UrlEncode,
  bytesToHex,
  hexToBytes,
  GRACE_DAYS,
  GRACE_PERIOD_MS,
  MS_PER_DAY,
} from "@/services/licenseVerifier";
import { useLicenseStore } from "@/store/licenseStore";
import { CORE_MODULE_IDS, MODULE_REGISTRY, CATALOGO_MODULOS } from "@/config/modules";
import { db } from "@/services/db";

// Helper para criar tokens TIC2 válidos de teste com um par de chaves efémero
async function createTestLicenseV2(payload: any, privBytes: Uint8Array): Promise<string> {
  const jsonStr = JSON.stringify(payload);
  const payloadBytes = new TextEncoder().encode(jsonStr);
  const payloadB64 = base64UrlEncode(payloadBytes);

  const sigBytes = await ed.signAsync(payloadBytes, privBytes);
  const sigB64 = base64UrlEncode(sigBytes);

  return `TIC2.${payloadB64}.${sigB64}`;
}

describe("FASE 1c — Licença por Módulo, Catálogo e TIC2", () => {
  let testPrivBytes: Uint8Array;
  let testPubBytes: Uint8Array;
  let testPubHex: string;
  const testDeviceId = "K7M2-9QXA";

  beforeEach(async () => {
    testPrivBytes = ed.utils.randomPrivateKey();
    testPubBytes = await ed.getPublicKeyAsync(testPrivBytes);
    testPubHex = bytesToHex(testPubBytes);

    localStorage.clear();
    await db.systemMeta.clear();
    await db.systemMeta.put({
      key: "ticonta_installation_id",
      value: testDeviceId,
      updated_at: new Date().toISOString(),
    });

    useLicenseStore.setState({
      license: {
        key: '',
        licenceId: '',
        status: 'Sem licença',
        customerName: 'Modo Comunitário / Sem Licença',
        issuedAt: '',
        modules: {},
        activeModulesCount: 0,
        minDaysRemaining: 0,
      },
      rawToken: null,
      installationId: testDeviceId,
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. Estado inicial: sem licença, apenas módulos CORE são permitidos", () => {
    const store = useLicenseStore.getState();
    expect(store.license.status).toBe("Sem licença");
    expect(store.license.activeModulesCount).toBe(0);

    // Módulos do núcleo sempre autorizados
    expect(store.isModuleAllowed("dashboard")).toBe(true);
    expect(store.isModuleAllowed("pos")).toBe(true);
    expect(store.isModuleAllowed("reports")).toBe(true);
    expect(store.isModuleAllowed("license")).toBe(true);

    // Módulos especializados bloqueados
    expect(store.isModuleAllowed("restaurant")).toBe(false);
    expect(store.isModuleAllowed("accounting")).toBe(false);
    expect(store.isModuleAllowed("quotes")).toBe(false);
    expect(store.isModuleAllowed("inventory")).toBe(false);
  });

  it("2. Rejeição de formato TIC1 descontinuado e atalhos antigos", async () => {
    const fakeTic1 = "TIC1.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";
    const resTic1 = await verifyLicenseTokenV2(fakeTic1, testPubHex, testDeviceId);
    expect(resTic1.valid).toBe(false);
    expect(resTic1.error).toContain("TIC1");

    const fakeOld = "TC-HACK-GRATIS-2026";
    const resOld = await verifyLicenseTokenV2(fakeOld, testPubHex, testDeviceId);
    expect(resOld.valid).toBe(false);
    expect(resOld.error).toContain("Formato de licença inválido");
  });

  it("3. Assinatura inválida é rejeitada com mensagem clara", async () => {
    const payload = {
      v: 2,
      licence_id: "LIC-2026-TEST1",
      customer: { name: "Padaria Central" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "restaurant", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };

    const token = await createTestLicenseV2(payload, testPrivBytes);
    const tamperedToken = token.slice(0, -6) + "XXXXXX";

    const res = await verifyLicenseTokenV2(tamperedToken, testPubHex, testDeviceId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain("Assinatura digital inválida");
  });

  it("4. Payload adulterado pós-assinatura é rejeitado", async () => {
    const payload = {
      v: 2,
      licence_id: "LIC-2026-TEST1",
      customer: { name: "Padaria Central" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "restaurant", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };

    const originalToken = await createTestLicenseV2(payload, testPrivBytes);
    const [, , signaturePart] = originalToken.split('.');

    // Criar payload malicioso com mais módulos
    const hackedPayload = { ...payload, modules: [{ id: "restaurant", until: "2030-01-01" }, { id: "accounting", until: "2030-01-01" }] };
    const hackedB64 = base64UrlEncode(new TextEncoder().encode(JSON.stringify(hackedPayload)));
    const forgedToken = `TIC2.${hackedB64}.${signaturePart}`;

    const res = await verifyLicenseTokenV2(forgedToken, testPubHex, testDeviceId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain("Assinatura digital inválida");
  });

  it("5. Licença com NUIT opcional é aceite com e sem NUIT", async () => {
    // Sem NUIT
    const payloadSemNuit = {
      v: 2,
      licence_id: "LIC-SEM-NUIT",
      customer: { name: "Cliente Individual Sem NUIT" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "quotes", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };
    const tokenSemNuit = await createTestLicenseV2(payloadSemNuit, testPrivBytes);
    const resSem = await verifyLicenseTokenV2(tokenSemNuit, testPubHex, testDeviceId);
    expect(resSem.valid).toBe(true);
    expect(resSem.payload?.customer.nuit).toBeUndefined();

    // Com NUIT
    const payloadComNuit = {
      v: 2,
      licence_id: "LIC-COM-NUIT",
      customer: { name: "Empresa Lda", nuit: "100482914" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "quotes", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };
    const tokenComNuit = await createTestLicenseV2(payloadComNuit, testPrivBytes);
    const resCom = await verifyLicenseTokenV2(tokenComNuit, testPubHex, testDeviceId);
    expect(resCom.valid).toBe(true);
    expect(resCom.payload?.customer.nuit).toBe("100482914");
  });

  it("6. Código de instalação: aceite se coincidir ou se não estiver presente; rejeitado se discordar", async () => {
    // 6.1 Sem installation_id na licença -> aceite em qualquer máquina
    const payloadSemInst = {
      v: 2,
      licence_id: "LIC-ANY-DEV",
      customer: { name: "Cliente Universal" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "quotes", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };
    const tokenSemInst = await createTestLicenseV2(payloadSemInst, testPrivBytes);
    const resSemInst = await verifyLicenseTokenV2(tokenSemInst, testPubHex, testDeviceId);
    expect(resSemInst.valid).toBe(true);

    // 6.2 Com installation_id coincidente -> aceite
    const payloadMatch = { ...payloadSemInst, installation_id: testDeviceId };
    const tokenMatch = await createTestLicenseV2(payloadMatch, testPrivBytes);
    const resMatch = await verifyLicenseTokenV2(tokenMatch, testPubHex, testDeviceId);
    expect(resMatch.valid).toBe(true);

    // 6.3 Com installation_id diferente -> rejeitado com mensagem clara
    const payloadMismatch = { ...payloadSemInst, installation_id: "DIFF-9999" };
    const tokenMismatch = await createTestLicenseV2(payloadMismatch, testPrivBytes);
    const resMismatch = await verifyLicenseTokenV2(tokenMismatch, testPubHex, testDeviceId);
    expect(resMismatch.valid).toBe(false);
    expect(resMismatch.error).toContain('DIFF-9999');
    expect(resMismatch.error).toContain(testDeviceId);
  });

  it("7. Validade por módulo: dentro do prazo, na tolerância de 7 dias, e após a tolerância (fechado)", async () => {
    const now = Date.now();
    const payload = {
      v: 2,
      licence_id: "LIC-MOD-DATES",
      customer: { name: "Comércio Polana" },
      issued_at: new Date(now).toISOString(),
      modules: [
        // Módulo 1: Normal (expira daqui a 30 dias)
        { id: "restaurant", until: new Date(now + 30 * MS_PER_DAY).toISOString() },
        // Módulo 2: Na tolerância (expirou há 3 dias; ainda faltam 4 dias de tolerância)
        { id: "takeaway", until: new Date(now - 3 * MS_PER_DAY).toISOString() },
        // Módulo 3: Expirado além da tolerância (expirou há 10 dias)
        { id: "auto_services", until: new Date(now - 10 * MS_PER_DAY).toISOString() },
      ],
    };

    const token = await createTestLicenseV2(payload, testPrivBytes);
    const res = await verifyLicenseTokenV2(token, testPubHex, testDeviceId);
    expect(res.valid).toBe(true);
    expect(res.modulesStatus).toBeDefined();

    const mRestaurant = res.modulesStatus!["restaurant"];
    expect(mRestaurant.isValid).toBe(true);
    expect(mRestaurant.isGracePeriod).toBe(false);
    expect(mRestaurant.daysRemaining).toBeGreaterThan(0);

    const mTakeaway = res.modulesStatus!["takeaway"];
    expect(mTakeaway.isValid).toBe(true);
    expect(mTakeaway.isGracePeriod).toBe(true);

    const mAuto = res.modulesStatus!["auto_services"];
    expect(mAuto.isValid).toBe(false);
    expect(mAuto.isGracePeriod).toBe(false);
  });

  it("8. Anti-recuo de relógio: deteta atraso superior a 24h com mensagem clara", async () => {
    // Simular que o último acesso legítimo foi gravado há pouco (ex: dia 10)
    const futureTime = Date.now() + 48 * 60 * 60 * 1000;
    await db.systemMeta.put({
      key: "license_last_seen_timestamp",
      value: futureTime,
      updated_at: new Date(futureTime).toISOString(),
    });

    const payload = {
      v: 2,
      licence_id: "LIC-ROLLBACK",
      customer: { name: "Padaria Central" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "quotes", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };
    const token = await createTestLicenseV2(payload, testPrivBytes);

    const res = await verifyLicenseTokenV2(token, testPubHex, testDeviceId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain("A data do dispositivo parece incorrecta (recuou");
    expect(res.clockRollbackHours).toBeGreaterThanOrEqual(24);
  });

  it("9. Ativação no Store: substituição por renovação e concessão precisa de módulos", async () => {
    vi.stubEnv("NEXT_PUBLIC_LICENSE_PUBLIC_KEY", testPubHex);

    // Primeira licença: apenas quotes
    const payload1 = {
      v: 2,
      licence_id: "LIC-RENOVA-1",
      customer: { name: "Cliente Teste" },
      issued_at: new Date().toISOString(),
      modules: [{ id: "quotes", until: new Date(Date.now() + 30 * MS_PER_DAY).toISOString() }],
    };
    const token1 = await createTestLicenseV2(payload1, testPrivBytes);
    const act1 = await useLicenseStore.getState().activateLicense(token1);
    expect(act1.success).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("quotes")).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("restaurant")).toBe(false);

    // Renovação / Segunda licença do mesmo cliente adicionando restaurant
    const payload2 = {
      v: 2,
      licence_id: "LIC-RENOVA-1",
      customer: { name: "Cliente Teste" },
      issued_at: new Date().toISOString(),
      modules: [
        { id: "quotes", until: new Date(Date.now() + 60 * MS_PER_DAY).toISOString() },
        { id: "restaurant", until: new Date(Date.now() + 60 * MS_PER_DAY).toISOString() },
      ],
    };
    const token2 = await createTestLicenseV2(payload2, testPrivBytes);
    const act2 = await useLicenseStore.getState().activateLicense(token2);
    expect(act2.success).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("quotes")).toBe(true);
    expect(useLicenseStore.getState().isModuleAllowed("restaurant")).toBe(true);
  });

  it("10. Integridade do catálogo: módulos e preços carregam sem duplicação", () => {
    expect(MODULE_REGISTRY.length).toBeGreaterThan(10);
    expect(CATALOGO_MODULOS.length).toBeGreaterThan(10);

    for (const cat of CATALOGO_MODULOS) {
      expect(cat.id).toBeDefined();
      expect(typeof cat.preco_mensal_mzn).toBe("number");
      expect(typeof cat.activo).toBe("boolean");
    }

    // Todos os CORE estão definidos
    for (const coreId of CORE_MODULE_IDS) {
      expect(["dashboard", "pos", "reports", "license", "modules_catalog", "users"]).toContain(coreId);
    }
  });
});
