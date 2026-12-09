import { generateId } from '../lib/crypto.js';
import { checkRateLimit, jsonResponse, readJsonBody } from '../lib/http.js';

function cleanStr(value, maxLen = 120) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export async function handlePublicRequest(request, env, url, corsHeaders) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (method === 'GET' && path === '/api/v1/health') {
    try {
      await env.DB.prepare('SELECT 1 AS ok').first();
      return jsonResponse({ ok: true, service: 'ticonta-api', version: '2.0.0' }, 200, corsHeaders);
    } catch {
      return jsonResponse({ ok: false, error: 'Base de dados indisponível.' }, 503, corsHeaders);
    }
  }

  if (method === 'GET' && path === '/api/v1/catalog') {
    const res = await env.DB.prepare(
      'SELECT module_id, name, description, price_month_cents, active, updated_at FROM modules_catalog WHERE active = 1 ORDER BY price_month_cents ASC, name ASC'
    ).all();
    return jsonResponse({ ok: true, modules: res.results || [] }, 200, corsHeaders);
  }

  if (method === 'POST' && path === '/api/v1/licenses/sync') {
    if (!checkRateLimit(request, 30, 60_000)) {
      return jsonResponse({ ok: false, error: 'Demasiados pedidos. Tenta novamente em breve.' }, 429, corsHeaders);
    }

    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) {
      return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);
    }

    const customerCode = cleanStr(bodyRes.data.customer_code, 32).toUpperCase();
    const installationId = cleanStr(bodyRes.data.installation_id, 32).toUpperCase();
    const platform = cleanStr(bodyRes.data.platform, 40) || 'web';
    const appVersion = cleanStr(bodyRes.data.app_version, 24) || '2.4.0';

    if (!installationId || installationId.length < 4) {
      return jsonResponse({ ok: false, error: 'installation_id inválido.' }, 400, corsHeaders);
    }

    const nowIso = new Date().toISOString();
    let customer = null;
    if (customerCode) {
      customer = await env.DB.prepare('SELECT id, code, name FROM customers WHERE code = ?')
        .bind(customerCode)
        .first();
    }

    const existingInst = await env.DB.prepare(
      'SELECT id, customer_id, status FROM installations WHERE installation_id = ?'
    )
      .bind(installationId)
      .first();

    if (existingInst) {
      const nextCustomerId = customer ? customer.id : existingInst.customer_id;
      await env.DB.prepare(
        'UPDATE installations SET customer_id = ?, platform = ?, app_version = ?, last_seen = ? WHERE id = ?'
      )
        .bind(nextCustomerId, platform, appVersion, nowIso, existingInst.id)
        .run();
    } else {
      await env.DB.prepare(
        'INSERT INTO installations (id, installation_id, customer_id, platform, app_version, first_seen, last_seen, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(
          generateId('INST'),
          installationId,
          customer ? customer.id : null,
          platform,
          appVersion,
          nowIso,
          nowIso,
          'active'
        )
        .run();
    }

    // Resposta idêntica para código inexistente ou cliente sem licença válida (anti-enumeração)
    const emptySyncResponse = {
      ok: true,
      synced_at: nowIso,
      license: null,
    };

    if (!customer || (existingInst && existingInst.status === 'blocked')) {
      return jsonResponse(emptySyncResponse, 200, corsHeaders);
    }

    const latestLicense = await env.DB.prepare(
      `SELECT id, issued_at, status, token, installation_id
       FROM licenses
       WHERE customer_id = ?
         AND status IN ('paid', 'trial')
         AND (installation_id IS NULL OR installation_id = '' OR installation_id = ?)
       ORDER BY issued_at DESC
       LIMIT 1`
    )
      .bind(customer.id, installationId)
      .first();

    if (!latestLicense) {
      return jsonResponse(emptySyncResponse, 200, corsHeaders);
    }

    return jsonResponse(
      {
        ok: true,
        synced_at: nowIso,
        license: {
          id: latestLicense.id,
          status: latestLicense.status,
          issued_at: latestLicense.issued_at,
          token: latestLicense.token,
        },
      },
      200,
      corsHeaders
    );
  }

  if (method === 'POST' && path === '/api/v1/module-requests') {
    if (!checkRateLimit(request, 15, 60_000)) {
      return jsonResponse({ ok: false, error: 'Demasiados pedidos. Tenta novamente em breve.' }, 429, corsHeaders);
    }

    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) {
      return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);
    }

    const installationId = cleanStr(bodyRes.data.installation_id, 32).toUpperCase();
    const customerCode = cleanStr(bodyRes.data.customer_code, 32).toUpperCase();
    const message = cleanStr(bodyRes.data.message, 500);
    const rawModules = bodyRes.data.modules;

    if (!installationId || installationId.length < 4) {
      return jsonResponse({ ok: false, error: 'installation_id obrigatório.' }, 400, corsHeaders);
    }

    if (!Array.isArray(rawModules) || rawModules.length === 0 || rawModules.length > 20) {
      return jsonResponse({ ok: false, error: 'Lista de módulos inválida.' }, 400, corsHeaders);
    }

    const sanitizedModules = rawModules
      .map((m) => cleanStr(m, 40).toLowerCase())
      .filter((m) => /^[a-z0-9_]+$/.test(m));

    if (sanitizedModules.length === 0) {
      return jsonResponse({ ok: false, error: 'Nenhum módulo válido informado.' }, 400, corsHeaders);
    }

    let customerId = null;
    if (customerCode) {
      const cust = await env.DB.prepare('SELECT id FROM customers WHERE code = ?')
        .bind(customerCode)
        .first();
      if (cust) customerId = cust.id;
    }

    const id = generateId('REQ');
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO module_requests (id, customer_id, installation_id, modules_json, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, customerId, installationId, JSON.stringify(sanitizedModules), message || null, 'pending', nowIso)
      .run();

    return jsonResponse({ ok: true, id, status: 'pending' }, 201, corsHeaders);
  }

  return jsonResponse({ ok: false, error: 'Rota não encontrada.' }, 404, corsHeaders);
}
