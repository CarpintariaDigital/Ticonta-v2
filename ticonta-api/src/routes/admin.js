import { generateCustomerCode, generateId, signTic2Token } from '../lib/crypto.js';
import { jsonResponse, readJsonBody } from '../lib/http.js';

function cleanStr(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function addMonthsIso(baseDate, months) {
  const d = new Date(baseDate.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCHours(23, 59, 59, 0);
  return d.toISOString();
}

export function addDaysIso(baseDate, days) {
  const d = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
  d.setUTCHours(23, 59, 59, 0);
  return d.toISOString();
}

export function calculateChargeCents(modulePricesCents, months, discountPercent = 0) {
  const sumMonthly = modulePricesCents.reduce((acc, p) => acc + Math.max(0, Math.trunc(p)), 0);
  const gross = sumMonthly * Math.max(0, Math.trunc(months));
  const clampedDiscount = Math.min(100, Math.max(0, Math.trunc(discountPercent)));
  return Math.round((gross * (100 - clampedDiscount)) / 100);
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function logAudit(env, actorEmail, action, entity, entityId, details = null) {
  await env.DB.prepare(
    'INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      generateId('AUD'),
      new Date().toISOString(),
      actorEmail,
      action,
      entity,
      entityId || null,
      details ? JSON.stringify(details) : null
    )
    .run();
}

export async function handleAdminRequest(request, env, url, corsHeaders, actorEmail) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // --- OVERVIEW / INÍCIO ---
  if (method === 'GET' && path === '/api/v1/admin/overview') {
    const [customersCount, activeLicensesRes, pendingReqRes, unlinkedInstRes, monthPaymentsRes] =
      await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS total FROM customers').first(),
        env.DB.prepare(
          `SELECT l.id, l.customer_id, c.name AS customer_name, c.code AS customer_code, l.modules_json, l.status
           FROM licenses l
           JOIN customers c ON c.id = l.customer_id
           WHERE l.status IN ('paid', 'trial')`
        ).all(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM module_requests WHERE status = 'pending'").first(),
        env.DB.prepare('SELECT COUNT(*) AS total FROM installations WHERE customer_id IS NULL').first(),
        env.DB.prepare(
          "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM payments WHERE paid_at >= ?"
        )
          .bind(new Date().toISOString().slice(0, 7) + '-01T00:00:00.000Z')
          .first(),
      ]);

    const nowMs = Date.now();
    const in30DaysMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    const expiringSoon = [];

    for (const lic of activeLicensesRes.results || []) {
      try {
        const mods = JSON.parse(lic.modules_json || '[]');
        for (const m of mods) {
          const untilMs = new Date(m.until).getTime();
          if (untilMs >= nowMs - 7 * 24 * 60 * 60 * 1000 && untilMs <= in30DaysMs) {
            expiringSoon.push({
              license_id: lic.id,
              customer_id: lic.customer_id,
              customer_name: lic.customer_name,
              customer_code: lic.customer_code,
              module_id: m.id,
              until: m.until,
              days_remaining: Math.ceil((untilMs - nowMs) / (24 * 60 * 60 * 1000)),
            });
          }
        }
      } catch {
        // ignorar JSON malformado
      }
    }

    return jsonResponse(
      {
        ok: true,
        actor_email: actorEmail,
        stats: {
          customers_total: customersCount?.total || 0,
          pending_requests: pendingReqRes?.total || 0,
          unlinked_installations: unlinkedInstRes?.total || 0,
          month_revenue_cents: monthPaymentsRes?.total || 0,
        },
        expiring_soon: expiringSoon.sort((a, b) => a.days_remaining - b.days_remaining),
      },
      200,
      corsHeaders
    );
  }

  // --- CLIENTES ---
  if (method === 'GET' && path === '/api/v1/admin/customers') {
    const q = cleanStr(url.searchParams.get('q') || '', 80);
    let rows;
    if (q) {
      const like = `%${q}%`;
      rows = await env.DB.prepare(
        'SELECT * FROM customers WHERE name LIKE ? OR code LIKE ? OR nuit LIKE ? OR phone LIKE ? ORDER BY created_at DESC LIMIT 100'
      )
        .bind(like, like, like, like)
        .all();
    } else {
      rows = await env.DB.prepare('SELECT * FROM customers ORDER BY created_at DESC LIMIT 100').all();
    }
    return jsonResponse({ ok: true, customers: rows.results || [] }, 200, corsHeaders);
  }

  if (method === 'POST' && path === '/api/v1/admin/customers') {
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const name = cleanStr(bodyRes.data.name, 120);
    const nuit = cleanStr(bodyRes.data.nuit, 20) || null;
    const phone = cleanStr(bodyRes.data.phone, 30) || null;
    const notes = cleanStr(bodyRes.data.notes, 500) || null;

    if (!name) return jsonResponse({ ok: false, error: 'Nome do cliente é obrigatório.' }, 400, corsHeaders);

    const id = generateId('CUST');
    const code = generateCustomerCode();
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO customers (id, code, name, nuit, phone, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, code, name, nuit, phone, notes, nowIso)
      .run();

    await logAudit(env, actorEmail, 'create_customer', 'customer', id, { code, name });
    return jsonResponse({ ok: true, customer: { id, code, name, nuit, phone, notes, created_at: nowIso } }, 201, corsHeaders);
  }

  const customerDetailMatch = path.match(/^\/api\/v1\/admin\/customers\/([^/]+)$/);
  if (customerDetailMatch) {
    const customerId = customerDetailMatch[1];
    if (method === 'GET') {
      const customer = await env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(customerId).first();
      if (!customer) return jsonResponse({ ok: false, error: 'Cliente não encontrado.' }, 404, corsHeaders);

      const [installations, licenses, payments] = await Promise.all([
        env.DB.prepare('SELECT * FROM installations WHERE customer_id = ? ORDER BY last_seen DESC').bind(customerId).all(),
        env.DB.prepare('SELECT * FROM licenses WHERE customer_id = ? ORDER BY issued_at DESC').bind(customerId).all(),
        env.DB.prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY paid_at DESC').bind(customerId).all(),
      ]);

      return jsonResponse(
        {
          ok: true,
          customer,
          installations: installations.results || [],
          licenses: licenses.results || [],
          payments: payments.results || [],
        },
        200,
        corsHeaders
      );
    }

    if (method === 'PATCH') {
      const bodyRes = await readJsonBody(request);
      if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

      const existing = await env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(customerId).first();
      if (!existing) return jsonResponse({ ok: false, error: 'Cliente não encontrado.' }, 404, corsHeaders);

      const name = cleanStr(bodyRes.data.name, 120) || existing.name;
      const nuit = bodyRes.data.nuit !== undefined ? cleanStr(bodyRes.data.nuit, 20) || null : existing.nuit;
      const phone = bodyRes.data.phone !== undefined ? cleanStr(bodyRes.data.phone, 30) || null : existing.phone;
      const notes = bodyRes.data.notes !== undefined ? cleanStr(bodyRes.data.notes, 500) || null : existing.notes;

      await env.DB.prepare('UPDATE customers SET name = ?, nuit = ?, phone = ?, notes = ? WHERE id = ?')
        .bind(name, nuit, phone, notes, customerId)
        .run();

      await logAudit(env, actorEmail, 'update_customer', 'customer', customerId, { name });
      return jsonResponse({ ok: true }, 200, corsHeaders);
    }
  }

  // --- INSTALAÇÕES ---
  if (method === 'GET' && path === '/api/v1/admin/installations') {
    const rows = await env.DB.prepare(
      `SELECT i.*, c.name AS customer_name, c.code AS customer_code
       FROM installations i
       LEFT JOIN customers c ON c.id = i.customer_id
       ORDER BY i.last_seen DESC LIMIT 100`
    ).all();
    return jsonResponse({ ok: true, installations: rows.results || [] }, 200, corsHeaders);
  }

  const instPatchMatch = path.match(/^\/api\/v1\/admin\/installations\/([^/]+)$/);
  if (method === 'PATCH' && instPatchMatch) {
    const instRecordId = instPatchMatch[1];
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const existing = await env.DB.prepare('SELECT * FROM installations WHERE id = ?').bind(instRecordId).first();
    if (!existing) return jsonResponse({ ok: false, error: 'Instalação não encontrada.' }, 404, corsHeaders);

    const customerId =
      bodyRes.data.customer_id !== undefined ? cleanStr(bodyRes.data.customer_id, 64) || null : existing.customer_id;
    const status =
      bodyRes.data.status === 'blocked' || bodyRes.data.status === 'active'
        ? bodyRes.data.status
        : existing.status;

    await env.DB.prepare('UPDATE installations SET customer_id = ?, status = ? WHERE id = ?')
      .bind(customerId, status, instRecordId)
      .run();

    await logAudit(env, actorEmail, 'update_installation', 'installation', instRecordId, { customerId, status });
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // --- CATÁLOGO E PREÇOS ---
  if (method === 'GET' && path === '/api/v1/admin/catalog') {
    const rows = await env.DB.prepare('SELECT * FROM modules_catalog ORDER BY price_month_cents ASC, name ASC').all();
    return jsonResponse({ ok: true, modules: rows.results || [] }, 200, corsHeaders);
  }

  const catalogPatchMatch = path.match(/^\/api\/v1\/admin\/catalog\/([^/]+)$/);
  if (method === 'PATCH' && catalogPatchMatch) {
    const moduleId = catalogPatchMatch[1];
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const existing = await env.DB.prepare('SELECT * FROM modules_catalog WHERE module_id = ?').bind(moduleId).first();
    if (!existing) return jsonResponse({ ok: false, error: 'Módulo não encontrado.' }, 404, corsHeaders);

    const priceMonthCents =
      typeof bodyRes.data.price_month_cents === 'number' && bodyRes.data.price_month_cents >= 0
        ? Math.trunc(bodyRes.data.price_month_cents)
        : existing.price_month_cents;
    const active =
      typeof bodyRes.data.active === 'boolean' || bodyRes.data.active === 0 || bodyRes.data.active === 1
        ? bodyRes.data.active
          ? 1
          : 0
        : existing.active;
    const name = cleanStr(bodyRes.data.name, 80) || existing.name;
    const description =
      bodyRes.data.description !== undefined ? cleanStr(bodyRes.data.description, 300) : existing.description;
    const updatedAt = new Date().toISOString();

    await env.DB.prepare(
      'UPDATE modules_catalog SET name = ?, description = ?, price_month_cents = ?, active = ?, updated_at = ? WHERE module_id = ?'
    )
      .bind(name, description, priceMonthCents, active, updatedAt, moduleId)
      .run();

    await logAudit(env, actorEmail, 'update_catalog', 'modules_catalog', moduleId, { priceMonthCents, active });
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // --- LICENÇAS: LISTAR, EMITIR, RENOVAR, REVOGAR ---
  if (method === 'GET' && path === '/api/v1/admin/licenses') {
    const rows = await env.DB.prepare(
      `SELECT l.*, c.name AS customer_name, c.code AS customer_code
       FROM licenses l
       JOIN customers c ON c.id = l.customer_id
       ORDER BY l.issued_at DESC LIMIT 100`
    ).all();
    return jsonResponse({ ok: true, licenses: rows.results || [] }, 200, corsHeaders);
  }

  if (method === 'POST' && path === '/api/v1/admin/licenses/issue') {
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const customerId = cleanStr(bodyRes.data.customer_id, 64);
    const installationId = cleanStr(bodyRes.data.installation_id, 32).toUpperCase() || null;
    const mode = bodyRes.data.mode === 'trial' ? 'trial' : 'paid';
    const months = Number(bodyRes.data.months || 1);
    const days = Number(bodyRes.data.days || 15);
    const discountPercent = Number(bodyRes.data.discount_percent || 0);
    const note = cleanStr(bodyRes.data.note, 300) || null;
    const rawModules = bodyRes.data.modules;

    if (!customerId) return jsonResponse({ ok: false, error: 'customer_id obrigatório.' }, 400, corsHeaders);
    if (!Array.isArray(rawModules) || rawModules.length === 0) {
      return jsonResponse({ ok: false, error: 'Selecione pelo menos um módulo.' }, 400, corsHeaders);
    }

    const customer = await env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(customerId).first();
    if (!customer) return jsonResponse({ ok: false, error: 'Cliente não encontrado.' }, 404, corsHeaders);

    const catalogRows = await env.DB.prepare('SELECT module_id, price_month_cents FROM modules_catalog').all();
    const priceMap = new Map((catalogRows.results || []).map((r) => [r.module_id, r.price_month_cents]));

    const now = new Date();
    const untilIso = mode === 'trial' ? addDaysIso(now, Math.max(1, days)) : addMonthsIso(now, Math.max(1, months));
    const cleanModules = rawModules.map((id) => String(id).trim()).filter(Boolean);
    const modulesList = cleanModules.map((id) => ({ id, until: untilIso }));

    const modulePrices = cleanModules.map((id) => priceMap.get(id) ?? 0);
    const totalChargeCents = mode === 'trial' ? 0 : calculateChargeCents(modulePrices, months, discountPercent);

    const licenseId = generateId('LIC');
    const issuedAt = now.toISOString();
    const maxUsersRaw = Number(bodyRes.data.max_users || 0);
    const maxUsers = Number.isFinite(maxUsersRaw) && maxUsersRaw > 0 ? Math.trunc(maxUsersRaw) : null;

    const payload = {
      v: 2,
      licence_id: licenseId,
      customer: {
        name: customer.name,
        ...(customer.nuit ? { nuit: customer.nuit } : {}),
      },
      ...(installationId ? { installation_id: installationId } : {}),
      ...(maxUsers ? { max_users: maxUsers } : {}),
      issued_at: issuedAt,
      modules: modulesList,
    };

    const token = await signTic2Token(payload, env.LICENSE_PRIVATE_KEY);

    const statements = [
      env.DB.prepare(
        "UPDATE licenses SET status = 'superseded' WHERE customer_id = ? AND status IN ('paid', 'trial') AND COALESCE(installation_id, '') = COALESCE(?, '')"
      ).bind(customerId, installationId),
      env.DB.prepare(
        'INSERT INTO licenses (id, customer_id, issued_at, status, token, modules_json, installation_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(licenseId, customerId, issuedAt, mode, token, JSON.stringify(modulesList), installationId, note),
    ];

    let paymentId = null;
    if (bodyRes.data.record_payment && mode === 'paid') {
      paymentId = generateId('PAY');
      const payMethod = ['mpesa', 'emola', 'dinheiro', 'banco', 'outro'].includes(bodyRes.data.payment_method)
        ? bodyRes.data.payment_method
        : 'mpesa';
      const reference = cleanStr(bodyRes.data.payment_reference, 80) || null;
      const amountCents =
        typeof bodyRes.data.amount_cents === 'number' && bodyRes.data.amount_cents >= 0
          ? Math.trunc(bodyRes.data.amount_cents)
          : totalChargeCents;

      statements.push(
        env.DB.prepare(
          'INSERT INTO payments (id, customer_id, license_id, amount_cents, currency, method, reference, paid_at, months, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(paymentId, customerId, licenseId, amountCents, 'MZN', payMethod, reference, issuedAt, months, note)
      );
    }

    await env.DB.batch(statements);
    await logAudit(env, actorEmail, 'issue_license', 'license', licenseId, {
      customer_id: customerId,
      mode,
      months: mode === 'trial' ? 0 : months,
      total_charge_cents: totalChargeCents,
      payment_id: paymentId,
    });

    return jsonResponse(
      {
        ok: true,
        license: { id: licenseId, status: mode, issued_at: issuedAt, token, modules: modulesList },
        total_charge_cents: totalChargeCents,
        payment_id: paymentId,
      },
      201,
      corsHeaders
    );
  }

  const renewMatch = path.match(/^\/api\/v1\/admin\/licenses\/([^/]+)\/renew$/);
  if (method === 'POST' && renewMatch) {
    const oldLicenseId = renewMatch[1];
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const oldLic = await env.DB.prepare('SELECT * FROM licenses WHERE id = ?').bind(oldLicenseId).first();
    if (!oldLic) return jsonResponse({ ok: false, error: 'Licença não encontrada.' }, 404, corsHeaders);

    const customer = await env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(oldLic.customer_id).first();
    if (!customer) return jsonResponse({ ok: false, error: 'Cliente não encontrado.' }, 404, corsHeaders);

    const months = Math.max(1, Number(bodyRes.data.months || 1));
    const discountPercent = Number(bodyRes.data.discount_percent || 0);
    const oldMods = JSON.parse(oldLic.modules_json || '[]');
    const now = new Date();

    const newMods = oldMods.map((m) => {
      const currentUntil = new Date(m.until);
      const base = currentUntil.getTime() > now.getTime() ? currentUntil : now;
      return { id: m.id, until: addMonthsIso(base, months) };
    });

    const catalogRows = await env.DB.prepare('SELECT module_id, price_month_cents FROM modules_catalog').all();
    const priceMap = new Map((catalogRows.results || []).map((r) => [r.module_id, r.price_month_cents]));
    const totalChargeCents = calculateChargeCents(
      newMods.map((m) => priceMap.get(m.id) ?? 0),
      months,
      discountPercent
    );

    const newLicenseId = generateId('LIC');
    const issuedAt = now.toISOString();
    const payload = {
      v: 2,
      licence_id: newLicenseId,
      customer: { name: customer.name, ...(customer.nuit ? { nuit: customer.nuit } : {}) },
      ...(oldLic.installation_id ? { installation_id: oldLic.installation_id } : {}),
      issued_at: issuedAt,
      modules: newMods,
    };

    const token = await signTic2Token(payload, env.LICENSE_PRIVATE_KEY);
    await env.DB.batch([
      env.DB.prepare("UPDATE licenses SET status = 'superseded' WHERE id = ?").bind(oldLicenseId),
      env.DB.prepare(
        'INSERT INTO licenses (id, customer_id, issued_at, status, token, modules_json, installation_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        newLicenseId,
        customer.id,
        issuedAt,
        'paid',
        token,
        JSON.stringify(newMods),
        oldLic.installation_id,
        `Renovação de ${oldLicenseId}`
      ),
    ]);

    await logAudit(env, actorEmail, 'renew_license', 'license', newLicenseId, {
      previous_license_id: oldLicenseId,
      months,
      total_charge_cents: totalChargeCents,
    });

    return jsonResponse(
      {
        ok: true,
        license: { id: newLicenseId, status: 'paid', issued_at: issuedAt, token, modules: newMods },
        total_charge_cents: totalChargeCents,
      },
      201,
      corsHeaders
    );
  }

  const revokeMatch = path.match(/^\/api\/v1\/admin\/licenses\/([^/]+)\/revoke$/);
  if (method === 'POST' && revokeMatch) {
    const licenseId = revokeMatch[1];
    const existing = await env.DB.prepare('SELECT id, status FROM licenses WHERE id = ?').bind(licenseId).first();
    if (!existing) return jsonResponse({ ok: false, error: 'Licença não encontrada.' }, 404, corsHeaders);

    await env.DB.prepare("UPDATE licenses SET status = 'revoked' WHERE id = ?").bind(licenseId).run();
    await logAudit(env, actorEmail, 'revoke_license', 'license', licenseId, { previous_status: existing.status });
    return jsonResponse({ ok: true, id: licenseId, status: 'revoked' }, 200, corsHeaders);
  }

  // --- PAGAMENTOS & CSV ---
  if (method === 'GET' && path === '/api/v1/admin/payments') {
    const rows = await env.DB.prepare(
      `SELECT p.*, c.name AS customer_name, c.code AS customer_code
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       ORDER BY p.paid_at DESC LIMIT 200`
    ).all();
    return jsonResponse({ ok: true, payments: rows.results || [] }, 200, corsHeaders);
  }

  if (method === 'POST' && path === '/api/v1/admin/payments') {
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const customerId = cleanStr(bodyRes.data.customer_id, 64);
    const amountCents = Math.trunc(Number(bodyRes.data.amount_cents || 0));
    const methodPay = ['mpesa', 'emola', 'dinheiro', 'banco', 'outro'].includes(bodyRes.data.method)
      ? bodyRes.data.method
      : 'mpesa';
    const reference = cleanStr(bodyRes.data.reference, 80) || null;
    const months = Math.max(1, Math.trunc(Number(bodyRes.data.months || 1)));
    const note = cleanStr(bodyRes.data.note, 300) || null;

    if (!customerId || amountCents < 0) {
      return jsonResponse({ ok: false, error: 'Dados de pagamento inválidos.' }, 400, corsHeaders);
    }

    const id = generateId('PAY');
    const paidAt = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO payments (id, customer_id, license_id, amount_cents, currency, method, reference, paid_at, months, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, customerId, null, amountCents, 'MZN', methodPay, reference, paidAt, months, note)
      .run();

    await logAudit(env, actorEmail, 'create_payment', 'payment', id, { customer_id: customerId, amount_cents: amountCents });
    return jsonResponse({ ok: true, id, paid_at: paidAt }, 201, corsHeaders);
  }

  if (method === 'GET' && path === '/api/v1/admin/payments/export.csv') {
    const rows = await env.DB.prepare(
      `SELECT p.id, p.paid_at, c.code AS customer_code, c.name AS customer_name, p.amount_cents, p.currency, p.method, p.reference, p.months, p.note
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       ORDER BY p.paid_at DESC LIMIT 1000`
    ).all();

    const header = ['ID', 'Data', 'CodigoCliente', 'Cliente', 'ValorMZN', 'Moeda', 'Metodo', 'Referencia', 'Meses', 'Nota'];
    const lines = [header.join(',')];
    for (const r of rows.results || []) {
      const mzn = (Number(r.amount_cents || 0) / 100).toFixed(2);
      lines.push(
        [r.id, r.paid_at, r.customer_code, r.customer_name, mzn, r.currency, r.method, r.reference, r.months, r.note]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="pagamentos-ticonta.csv"',
        'Cache-Control': 'no-store',
        ...corsHeaders,
      },
    });
  }

  // --- PEDIDOS DE MÓDULOS ---
  if (method === 'GET' && path === '/api/v1/admin/module-requests') {
    const rows = await env.DB.prepare(
      `SELECT r.*, c.name AS customer_name, c.code AS customer_code
       FROM module_requests r
       LEFT JOIN customers c ON c.id = r.customer_id
       ORDER BY r.created_at DESC LIMIT 100`
    ).all();
    return jsonResponse({ ok: true, requests: rows.results || [] }, 200, corsHeaders);
  }

  const reqPatchMatch = path.match(/^\/api\/v1\/admin\/module-requests\/([^/]+)$/);
  if (method === 'PATCH' && reqPatchMatch) {
    const reqId = reqPatchMatch[1];
    const bodyRes = await readJsonBody(request);
    if (!bodyRes.ok) return jsonResponse({ ok: false, error: bodyRes.error }, bodyRes.status, corsHeaders);

    const status = ['pending', 'approved', 'rejected'].includes(bodyRes.data.status) ? bodyRes.data.status : null;
    if (!status) return jsonResponse({ ok: false, error: 'Status inválido.' }, 400, corsHeaders);

    await env.DB.prepare('UPDATE module_requests SET status = ? WHERE id = ?').bind(status, reqId).run();
    await logAudit(env, actorEmail, 'update_module_request', 'module_request', reqId, { status });
    return jsonResponse({ ok: true, id: reqId, status }, 200, corsHeaders);
  }

  // --- AUDITORIA ---
  if (method === 'GET' && path === '/api/v1/admin/audit-log') {
    const rows = await env.DB.prepare('SELECT * FROM audit_log ORDER BY at DESC LIMIT 200').all();
    return jsonResponse({ ok: true, logs: rows.results || [] }, 200, corsHeaders);
  }

  return jsonResponse({ ok: false, error: 'Rota de administração não encontrada.' }, 404, corsHeaders);
}
