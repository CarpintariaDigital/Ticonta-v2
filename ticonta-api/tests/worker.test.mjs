import test from 'node:test';
import assert from 'node:assert/strict';
import * as ed from '../src/vendor/ed25519.js';
import { createWorkerHandler } from '../src/index.js';
import { bytesToBase64Url, verifyTic2Token } from '../src/lib/crypto.js';
import { clearJwksCache } from '../src/lib/access.js';
import { resetRateLimits } from '../src/lib/http.js';

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Mini D1 em memória para testar todas as queries SQL da Fase 2
function createMockD1() {
  const tables = {
    customers: [],
    installations: [],
    modules_catalog: [
      { module_id: 'restaurant', name: 'Restaurante', description: '', price_month_cents: 100000, active: 1, updated_at: '2026-12-09T00:00:00Z' },
      { module_id: 'quotes', name: 'Cotações', description: '', price_month_cents: 50000, active: 1, updated_at: '2026-12-09T00:00:00Z' },
    ],
    licenses: [],
    payments: [],
    module_requests: [],
    audit_log: [],
  };

  function makeStmt(sql, bound = []) {
    const execFirst = async () => {
      const s = sql.trim();
      if (s.startsWith('SELECT 1')) return { ok: 1 };
      if (s.includes('FROM customers WHERE code = ?')) {
        return tables.customers.find((c) => c.code === bound[0]) || null;
      }
      if (s.includes('FROM customers WHERE id = ?')) {
        return tables.customers.find((c) => c.id === bound[0]) || null;
      }
      if (s.includes('FROM installations WHERE installation_id = ?')) {
        return tables.installations.find((i) => i.installation_id === bound[0]) || null;
      }
      if (s.includes('FROM installations WHERE id = ?')) {
        return tables.installations.find((i) => i.id === bound[0]) || null;
      }
      if (s.includes('FROM licenses') && s.includes('WHERE customer_id = ?')) {
        const [custId, instId] = bound;
        return (
          tables.licenses
            .filter(
              (l) =>
                l.customer_id === custId &&
                (l.status === 'paid' || l.status === 'trial') &&
                (!l.installation_id || l.installation_id === instId)
            )
            .sort((a, b) => b.issued_at.localeCompare(a.issued_at))[0] || null
        );
      }
      if (s.includes('FROM licenses WHERE id = ?')) {
        return tables.licenses.find((l) => l.id === bound[0]) || null;
      }
      if (s.includes('FROM modules_catalog WHERE module_id = ?')) {
        return tables.modules_catalog.find((m) => m.module_id === bound[0]) || null;
      }
      if (s.includes('SELECT COUNT(*) AS total FROM customers')) return { total: tables.customers.length };
      if (s.includes("SELECT COUNT(*) AS total FROM module_requests WHERE status = 'pending'")) {
        return { total: tables.module_requests.filter((r) => r.status === 'pending').length };
      }
      if (s.includes('SELECT COUNT(*) AS total FROM installations WHERE customer_id IS NULL')) {
        return { total: tables.installations.filter((i) => !i.customer_id).length };
      }
      if (s.includes('SUM(amount_cents)')) {
        return { total: tables.payments.reduce((acc, p) => acc + p.amount_cents, 0) };
      }
      return null;
    };

    const execAll = async () => {
      const s = sql.trim();
      if (s.includes('FROM modules_catalog WHERE active = 1')) {
        return { results: tables.modules_catalog.filter((m) => m.active === 1) };
      }
      if (s.includes('FROM modules_catalog')) {
        return { results: tables.modules_catalog };
      }
      if (s.includes('FROM customers')) {
        return { results: [...tables.customers] };
      }
      if (s.includes('FROM licenses l')) {
        return {
          results: tables.licenses.map((l) => {
            const c = tables.customers.find((x) => x.id === l.customer_id);
            return { ...l, customer_name: c?.name || '', customer_code: c?.code || '' };
          }),
        };
      }
      if (s.includes('FROM audit_log')) {
        return { results: [...tables.audit_log] };
      }
      return { results: [] };
    };

    const execRun = async () => {
      const s = sql.trim();
      if (s.startsWith('INSERT INTO customers')) {
        const [id, code, name, nuit, phone, notes, created_at] = bound;
        tables.customers.push({ id, code, name, nuit, phone, notes, created_at });
      } else if (s.startsWith('INSERT INTO installations')) {
        const [id, installation_id, customer_id, platform, app_version, first_seen, last_seen, status] = bound;
        tables.installations.push({ id, installation_id, customer_id, platform, app_version, first_seen, last_seen, status });
      } else if (s.startsWith('UPDATE installations SET customer_id = ?, platform = ?')) {
        const [customer_id, platform, app_version, last_seen, id] = bound;
        const row = tables.installations.find((i) => i.id === id);
        if (row) Object.assign(row, { customer_id, platform, app_version, last_seen });
      } else if (s.startsWith("UPDATE licenses SET status = 'superseded' WHERE customer_id = ?")) {
        const [custId, instId] = bound;
        for (const l of tables.licenses) {
          if (l.customer_id === custId && (l.status === 'paid' || l.status === 'trial') && (l.installation_id || '') === (instId || '')) {
            l.status = 'superseded';
          }
        }
      } else if (s.startsWith("UPDATE licenses SET status = 'superseded' WHERE id = ?")) {
        const l = tables.licenses.find((x) => x.id === bound[0]);
        if (l) l.status = 'superseded';
      } else if (s.startsWith("UPDATE licenses SET status = 'revoked' WHERE id = ?")) {
        const l = tables.licenses.find((x) => x.id === bound[0]);
        if (l) l.status = 'revoked';
      } else if (s.startsWith('INSERT INTO licenses')) {
        const [id, customer_id, issued_at, status, token, modules_json, installation_id, note] = bound;
        tables.licenses.push({ id, customer_id, issued_at, status, token, modules_json, installation_id, note });
      } else if (s.startsWith('INSERT INTO payments')) {
        const [id, customer_id, license_id, amount_cents, currency, method, reference, paid_at, months, note] = bound;
        tables.payments.push({ id, customer_id, license_id, amount_cents, currency, method, reference, paid_at, months, note });
      } else if (s.startsWith('INSERT INTO module_requests')) {
        const [id, customer_id, installation_id, modules_json, message, status, created_at] = bound;
        tables.module_requests.push({ id, customer_id, installation_id, modules_json, message, status, created_at });
      } else if (s.startsWith('INSERT INTO audit_log')) {
        const [id, at, actor_email, action, entity, entity_id, details_json] = bound;
        tables.audit_log.push({ id, at, actor_email, action, entity, entity_id, details_json });
      }
      return { success: true };
    };

    return {
      bind: (...args) => makeStmt(sql, args),
      first: execFirst,
      all: execAll,
      run: execRun,
    };
  }

  return {
    tables,
    prepare: (sql) => makeStmt(sql),
    batch: async (stmts) => {
      const out = [];
      for (const st of stmts) out.push(await st.run());
      return out;
    },
  };
}

async function setupKeysAndJwt(email = 'admin@carpintariadigital.com', overrideAud = null) {
  const rsaPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', rsaPair.publicKey);
  pubJwk.kid = 'test-key-1';
  pubJwk.use = 'sig';

  const headerB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', kid: 'test-key-1' })));
  const payloadB64 = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: [overrideAud || 'test-aud-64'],
        iss: 'https://carpintaria.cloudflareaccess.com',
        email,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    )
  );
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    rsaPair.privateKey,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  );
  const jwt = `${headerB64}.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;

  const edPriv = ed.utils.randomPrivateKey();
  const edPub = await ed.getPublicKeyAsync(edPriv);

  return {
    jwt,
    jwk: pubJwk,
    edPrivHex: bytesToHex(edPriv),
    edPubHex: bytesToHex(edPub),
  };
}

function makeEnv(db, edPrivHex, overrides = {}) {
  return {
    DB: db,
    ASSETS: { fetch: async () => new Response('<html>Admin</html>', { status: 200 }) },
    ACCESS_TEAM_DOMAIN: 'carpintaria.cloudflareaccess.com',
    ACCESS_AUD: 'test-aud-64',
    ADMIN_EMAILS: 'admin@carpintariadigital.com',
    ALLOWED_ORIGINS: 'https://ticonta.carpintariadigital.com',
    LICENSE_PRIVATE_KEY: edPrivHex,
    ...overrides,
  };
}

test('Segurança de Hostnames e Access (401, 403, 404, 503)', async () => {
  clearJwksCache();
  resetRateLimits();
  const db = createMockD1();
  const { jwt, jwk, edPrivHex } = await setupKeysAndJwt('admin@carpintariadigital.com');
  const handler = createWorkerHandler({ jwksKeys: [jwk] });
  const env = makeEnv(db, edPrivHex);

  // Host desconhecido / workers.dev -> 404
  const rUnknown = await handler.fetch(new Request('https://ticonta-api.workers.dev/api/v1/health'), env);
  assert.equal(rUnknown.status, 404);

  // Host público para /api/v1/admin/* -> 404
  const rPubAdmin = await handler.fetch(new Request('https://ticonta-api.carpintariadigital.com/api/v1/admin/customers'), env);
  assert.equal(rPubAdmin.status, 404);

  // Host público para raiz do painel -> 404
  const rPubRoot = await handler.fetch(new Request('https://ticonta-api.carpintariadigital.com/'), env);
  assert.equal(rPubRoot.status, 404);

  // Host admin sem JWT -> 401
  const rNoJwt = await handler.fetch(new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers'), env);
  assert.equal(rNoJwt.status, 401);

  // Host admin com JWT assinatura inválida -> 401
  const rBadJwt = await handler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers', {
      headers: { 'Cf-Access-Jwt-Assertion': jwt.slice(0, -4) + 'AAAA' },
    }),
    env
  );
  assert.equal(rBadJwt.status, 401);

  // Host admin com email fora da lista -> 403
  const intruder = await setupKeysAndJwt('intruso@gmail.com');
  const intruderHandler = createWorkerHandler({ jwksKeys: [intruder.jwk] });
  const rForbidden = await intruderHandler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers', {
      headers: { 'Cf-Access-Jwt-Assertion': intruder.jwt },
    }),
    env
  );
  assert.equal(rForbidden.status, 403);

  // Variáveis em falta -> 503
  const rMissing = await handler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers', {
      headers: { 'Cf-Access-Jwt-Assertion': jwt },
    }),
    makeEnv(db, edPrivHex, { ADMIN_EMAILS: '' })
  );
  assert.equal(rMissing.status, 503);
});

test('Emissão TIC2, Renovação, Revogação, Anti-Enumeração e Audit Log', async () => {
  clearJwksCache();
  resetRateLimits();
  const db = createMockD1();
  const { jwt, jwk, edPrivHex, edPubHex } = await setupKeysAndJwt('admin@carpintariadigital.com');
  const handler = createWorkerHandler({ jwksKeys: [jwk] });
  const env = makeEnv(db, edPrivHex);
  const authHeaders = { 'Cf-Access-Jwt-Assertion': jwt, 'Content-Type': 'application/json' };

  // 1. Criar dois clientes
  const c1Res = await handler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Restaurante Maputo' }),
    }),
    env
  );
  assert.equal(c1Res.status, 201);
  const { customer: c1 } = await c1Res.json();
  assert.match(c1.code, /^CL-[A-Z2-9]{10}$/);

  const c2Res = await handler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/customers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Cliente Sem Licença' }),
    }),
    env
  );
  const { customer: c2 } = await c2Res.json();

  // 2. Anti-enumeração: código inexistente === cliente sem licença
  const syncInexistent = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/licenses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_code: 'CL-INEXISTENT', installation_id: 'AAAA-1111' }),
    }),
    env
  );
  const bodyInexistent = await syncInexistent.json();

  const syncNoLic = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/licenses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_code: c2.code, installation_id: 'BBBB-2222' }),
    }),
    env
  );
  const bodyNoLic = await syncNoLic.json();
  assert.equal(bodyInexistent.license, null);
  assert.equal(bodyNoLic.license, null);

  // 3. Emitir licença para c1 (restaurant 1000 MT + quotes 500 MT * 2 meses = 3000 MT = 300000 centavos)
  const issueRes = await handler.fetch(
    new Request('https://licencas.carpintariadigital.com/api/v1/admin/licenses/issue', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: c1.id,
        installation_id: 'AAAA-1111',
        mode: 'paid',
        months: 2,
        modules: ['restaurant', 'quotes'],
        record_payment: true,
      }),
    }),
    env
  );
  assert.equal(issueRes.status, 201);
  const issued = await issueRes.json();
  assert.equal(issued.total_charge_cents, 300000);
  assert.ok(issued.license.token.startsWith('TIC2.'));

  // Verificar assinatura com chave pública (vector partilhado)
  const verified = await verifyTic2Token(issued.license.token, edPubHex);
  assert.equal(verified.valid, true);
  assert.equal(verified.payload.installation_id, 'AAAA-1111');
  assert.equal(verified.payload.modules.length, 2);

  // 4. Cliente 2 nunca recebe licença de Cliente 1
  const syncC2After = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/licenses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_code: c2.code, installation_id: 'AAAA-1111' }),
    }),
    env
  );
  const c2Data = await syncC2After.json();
  assert.equal(c2Data.license, null);

  // 5. Cliente 1 recebe a sua licença
  const syncC1 = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/licenses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_code: c1.code, installation_id: 'AAAA-1111' }),
    }),
    env
  );
  const c1Data = await syncC1.json();
  assert.equal(c1Data.license.token, issued.license.token);

  // 6. Revogar licença -> sync deixa de a devolver
  const revRes = await handler.fetch(
    new Request(`https://licencas.carpintariadigital.com/api/v1/admin/licenses/${issued.license.id}/revoke`, {
      method: 'POST',
      headers: authHeaders,
      body: '{}',
    }),
    env
  );
  assert.equal(revRes.status, 200);

  const syncC1Revoked = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/licenses/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_code: c1.code, installation_id: 'AAAA-1111' }),
    }),
    env
  );
  assert.equal((await syncC1Revoked.json()).license, null);

  // 7. Pedido de módulo malicioso rejeitado
  const badReq = await handler.fetch(
    new Request('https://ticonta-api.carpintariadigital.com/api/v1/module-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ installation_id: 'AAAA-1111', modules: ['<script>alert(1)</script>'] }),
    }),
    env
  );
  assert.equal(badReq.status, 400);

  // 8. Audit log registou as escritas admin
  assert.ok(db.tables.audit_log.length >= 4);
});
