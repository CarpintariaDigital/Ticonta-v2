const state = {
  tab: 'overview',
  overview: null,
  customers: [],
  selectedCustomer: null,
  licenses: [],
  catalog: [],
  payments: [],
  requests: [],
  installations: [],
  auditLogs: [],
  lastIssuedToken: '',
};

const appEl = document.getElementById('app');
const actorEl = document.getElementById('actorEmail');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = 'block';
  setTimeout(() => {
    toastEl.style.display = 'none';
  }, 3200);
}

function formatMzn(cents) {
  return `${Math.round((Number(cents || 0) / 100)).toLocaleString('pt-MZ')} MT`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

function confirmAction(title, message) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirmDialog');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    const okBtn = document.getElementById('confirmOk');
    const cancelBtn = document.getElementById('confirmCancel');

    const cleanup = (result) => {
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      dlg.close();
      resolve(result);
    };

    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
    dlg.showModal();
  });
}

function buildWhatsAppUrl(phone, token) {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const msg = encodeURIComponent(
    `Olá! Aqui está a sua licença oficial do TiConta ERP v2:\n\n${token}\n\nPara ativar, abra A Minha Licença no TiConta e cole este código.`
  );
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
}

async function loadTabData(tab) {
  if (tab === 'overview') {
    const [ov, inst] = await Promise.all([
      api('/api/v1/admin/overview'),
      api('/api/v1/admin/installations'),
    ]);
    state.overview = ov;
    state.installations = inst.installations || [];
    actorEl.textContent = ov.actor_email || 'Admin';
  } else if (tab === 'customers') {
    const res = await api('/api/v1/admin/customers');
    state.customers = res.customers || [];
  } else if (tab === 'licenses') {
    const [licRes, custRes, catRes] = await Promise.all([
      api('/api/v1/admin/licenses'),
      api('/api/v1/admin/customers'),
      api('/api/v1/admin/catalog'),
    ]);
    state.licenses = licRes.licenses || [];
    state.customers = custRes.customers || [];
    state.catalog = catRes.modules || [];
  } else if (tab === 'catalog') {
    const res = await api('/api/v1/admin/catalog');
    state.catalog = res.modules || [];
  } else if (tab === 'payments') {
    const [payRes, custRes] = await Promise.all([
      api('/api/v1/admin/payments'),
      api('/api/v1/admin/customers'),
    ]);
    state.payments = payRes.payments || [];
    state.customers = custRes.customers || [];
  } else if (tab === 'requests') {
    const res = await api('/api/v1/admin/module-requests');
    state.requests = res.requests || [];
  } else if (tab === 'audit') {
    const res = await api('/api/v1/admin/audit-log');
    state.auditLogs = res.logs || [];
  }
}

function renderOverview() {
  const ov = state.overview;
  if (!ov) return '<div class="card">Sem dados.</div>';
  const unlinked = state.installations.filter((i) => !i.customer_id);

  return `
    <div class="grid-stats">
      <div class="card">
        <div class="stat-label">Clientes</div>
        <div class="stat-value">${ov.stats.customers_total}</div>
      </div>
      <div class="card">
        <div class="stat-label">Pedidos Pendentes</div>
        <div class="stat-value">${ov.stats.pending_requests}</div>
      </div>
      <div class="card">
        <div class="stat-label">Instalações s/ Cliente</div>
        <div class="stat-value">${ov.stats.unlinked_installations}</div>
      </div>
      <div class="card">
        <div class="stat-label">Receita do Mês</div>
        <div class="stat-value">${formatMzn(ov.stats.month_revenue_cents)}</div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin-top:0">Licenças a expirar nos próximos 30 dias</h3>
      ${
        ov.expiring_soon.length === 0
          ? '<p class="muted">Nenhuma licença a expirar nos próximos 30 dias.</p>'
          : ov.expiring_soon
              .map(
                (e) => `
          <div class="list-item row between">
            <div>
              <strong>${escapeHtml(e.customer_name)}</strong> <span class="mono muted">(${escapeHtml(e.customer_code)})</span><br/>
              <span class="muted">Módulo: <strong>${escapeHtml(e.module_id)}</strong> • Termina: ${escapeHtml(e.until.slice(0, 10))}</span>
            </div>
            <span class="badge ${e.days_remaining <= 7 ? 'badge-red' : 'badge-amber'}">${e.days_remaining} dias</span>
          </div>`
              )
              .join('')
      }
    </div>

    <div class="card">
      <h3 style="margin-top:0">Instalações por associar</h3>
      ${
        unlinked.length === 0
          ? '<p class="muted">Todas as instalações estão associadas a clientes.</p>'
          : unlinked
              .map(
                (i) => `
          <div class="list-item row between">
            <div>
              <strong class="mono">${escapeHtml(i.installation_id)}</strong>
              <span class="muted"> • ${escapeHtml(i.platform || 'web')} v${escapeHtml(i.app_version || '')}</span>
            </div>
            <span class="muted">${escapeHtml(i.last_seen.slice(0, 10))}</span>
          </div>`
              )
              .join('')
      }
    </div>
  `;
}

function renderCustomers() {
  const detail = state.selectedCustomer;
  const detailHtml = detail
    ? `
    <div class="card" style="border-color: var(--primary)">
      <div class="row between">
        <div>
          <h3 style="margin:0">${escapeHtml(detail.customer.name)}</h3>
          <div class="mono muted">${escapeHtml(detail.customer.code)} • NUIT: ${escapeHtml(detail.customer.nuit || 'N/D')} • Tel: ${escapeHtml(detail.customer.phone || 'N/D')}</div>
        </div>
        <button class="btn btn-sm" id="closeCustomerDetail">Fechar</button>
      </div>
      <hr style="border:none;border-top:1px solid var(--border);margin:12px 0"/>
      <strong>Licenças (${detail.licenses.length})</strong>
      ${detail.licenses
        .map(
          (l) => `
        <div class="list-item" style="margin-top:8px">
          <div class="row between">
            <span class="mono"><strong>${escapeHtml(l.id)}</strong> (${escapeHtml(l.status)})</span>
            <button class="btn btn-sm copy-token-btn" data-token="${escapeHtml(l.token)}">Copiar licença</button>
          </div>
          <div class="muted">Emitida: ${escapeHtml(l.issued_at.slice(0, 10))}</div>
        </div>`
        )
        .join('')}
      <strong>Pagamentos (${detail.payments.length})</strong>
      ${detail.payments
        .map(
          (p) => `<div class="muted">${escapeHtml(p.paid_at.slice(0, 10))} • ${formatMzn(p.amount_cents)} (${escapeHtml(p.method)})</div>`
        )
        .join('')}
    </div>`
    : '';

  return `
    ${detailHtml}
    <div class="card">
      <h3 style="margin-top:0">Novo Cliente</h3>
      <form id="newCustomerForm">
        <div class="row">
          <div class="field" style="flex:2; min-width:200px">
            <label>Nome / Empresa *</label>
            <input name="name" required placeholder="Ex: Padaria Central, Lda" />
          </div>
          <div class="field" style="flex:1; min-width:140px">
            <label>NUIT (opcional)</label>
            <input name="nuit" placeholder="9 dígitos" />
          </div>
          <div class="field" style="flex:1; min-width:150px">
            <label>Telefone / WhatsApp</label>
            <input name="phone" placeholder="25884..." />
          </div>
        </div>
        <button class="btn btn-primary" type="submit">Criar Cliente</button>
      </form>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <h3 style="margin:0">Lista de Clientes</h3>
        <input id="customerSearch" placeholder="Pesquisar nome, código ou NUIT..." style="padding:8px 12px;border:1px solid var(--border);border-radius:8px;min-width:220px" />
      </div>
      <div id="customersList">
        ${state.customers
          .map(
            (c) => `
          <div class="list-item row between">
            <div>
              <strong>${escapeHtml(c.name)}</strong>
              <span class="badge badge-gray mono">${escapeHtml(c.code)}</span><br/>
              <span class="muted">Tel: ${escapeHtml(c.phone || '—')} • NUIT: ${escapeHtml(c.nuit || '—')}</span>
            </div>
            <button class="btn btn-sm view-customer-btn" data-id="${escapeHtml(c.id)}">Abrir Ficha</button>
          </div>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderLicenses() {
  const customerOpts = state.customers
    .map((c) => `<option value="${escapeHtml(c.id)}" data-phone="${escapeHtml(c.phone || '')}">${escapeHtml(c.name)} (${escapeHtml(c.code)})</option>`)
    .join('');

  const modChecks = state.catalog
    .filter((m) => m.active)
    .map(
      (m) => `
      <label class="mod-check">
        <input type="checkbox" name="mod" value="${escapeHtml(m.module_id)}" data-price="${m.price_month_cents}" />
        <div>
          <strong>${escapeHtml(m.name)}</strong><br/>
          <span class="muted">${formatMzn(m.price_month_cents)}/mês</span>
        </div>
      </label>`
    )
    .join('');

  const lastTokenBox = state.lastIssuedToken
    ? `
    <div class="card" style="border-color: var(--primary); background: #ecfdf5">
      <strong>Licença gerada com sucesso!</strong>
      <p class="mono" style="word-break:break-all;font-size:12px">${escapeHtml(state.lastIssuedToken)}</p>
      <div class="row">
        <button class="btn btn-primary btn-sm copy-token-btn" data-token="${escapeHtml(state.lastIssuedToken)}">Copiar Licença</button>
        <a class="btn btn-sm" href="${buildWhatsAppUrl('', state.lastIssuedToken)}" target="_blank" rel="noreferrer">Abrir no WhatsApp</a>
      </div>
    </div>`
    : '';

  return `
    ${lastTokenBox}
    <div class="card">
      <h3 style="margin-top:0">Emitir Nova Licença (ou Teste)</h3>
      <form id="issueLicenseForm">
        <div class="row">
          <div class="field" style="flex:2;min-width:220px">
            <label>Cliente *</label>
            <select name="customer_id" required>${customerOpts}</select>
          </div>
          <div class="field" style="flex:1;min-width:150px">
            <label>Código Instalação (opcional)</label>
            <input name="installation_id" placeholder="Ex: K7M2-9QXA" />
          </div>
        </div>
        <div class="row">
          <div class="field" style="flex:1;min-width:140px">
            <label>Tipo</label>
            <select name="mode" id="licModeSelect">
              <option value="paid">Paga (Meses)</option>
              <option value="trial">Teste (Dias)</option>
            </select>
          </div>
          <div class="field" style="flex:1;min-width:120px" id="monthsBox">
            <label>Meses</label>
            <input type="number" name="months" id="licMonths" min="1" max="36" value="1" />
          </div>
          <div class="field" style="flex:1;min-width:120px;display:none" id="daysBox">
            <label>Dias de Teste</label>
            <input type="number" name="days" id="licDays" min="1" max="60" value="15" />
          </div>
          <div class="field" style="flex:1;min-width:120px">
            <label>Desconto (%)</label>
            <input type="number" name="discount_percent" id="licDiscount" min="0" max="100" value="0" />
          </div>
          <div class="field" style="flex:1;min-width:140px">
            <label>Máx. Utilizadores (opcional)</label>
            <input type="number" name="max_users" min="1" placeholder="Ilimitado" />
          </div>
        </div>

        <label style="font-size:13px;font-weight:600">Módulos a incluir:</label>
        <div class="modules-check-grid">${modChecks}</div>

        <div class="card" style="background:#f8fafc">
          <div class="row between">
            <div>
              <strong>Total a cobrar:</strong> <span id="licPreviewTotal" class="mono" style="font-size:18px;color:var(--primary)">0 MT</span><br/>
              <span id="licPreviewDate" class="muted">Selecione os módulos para ver a validade.</span>
            </div>
            <label class="row" style="font-size:13px;font-weight:600">
              <input type="checkbox" name="record_payment" checked /> Registar pagamento agora (M-Pesa)
            </label>
          </div>
        </div>

        <button class="btn btn-primary" type="submit">Confirmar e Emitir Licença</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin-top:0">Licenças Emitidas</h3>
      ${state.licenses
        .map(
          (l) => `
        <div class="list-item">
          <div class="row between">
            <div>
              <strong>${escapeHtml(l.customer_name)}</strong> <span class="mono muted">(${escapeHtml(l.customer_code)})</span>
              <span class="badge ${l.status === 'paid' ? 'badge-green' : l.status === 'trial' ? 'badge-amber' : l.status === 'revoked' ? 'badge-red' : 'badge-gray'}">${escapeHtml(l.status)}</span>
              <div class="muted">ID: ${escapeHtml(l.id)} • Emitida: ${escapeHtml(l.issued_at.slice(0, 10))}</div>
            </div>
            <div class="row">
              <button class="btn btn-sm copy-token-btn" data-token="${escapeHtml(l.token)}">Copiar</button>
              <a class="btn btn-sm" href="${buildWhatsAppUrl('', l.token)}" target="_blank" rel="noreferrer">WhatsApp</a>
              ${l.status !== 'revoked' ? `<button class="btn btn-sm renew-lic-btn" data-id="${escapeHtml(l.id)}">+1 Mês</button>` : ''}
              ${l.status !== 'revoked' ? `<button class="btn btn-danger btn-sm revoke-lic-btn" data-id="${escapeHtml(l.id)}">Revogar</button>` : ''}
            </div>
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderCatalog() {
  return `
    <div class="card">
      <h3 style="margin-top:0">Módulos e Preços Mensais (MZN)</h3>
      ${state.catalog
        .map(
          (m) => `
        <form class="list-item row between catalog-item-form" data-id="${escapeHtml(m.module_id)}">
          <div style="flex:2;min-width:200px">
            <strong>${escapeHtml(m.name)}</strong> <span class="mono muted">(${escapeHtml(m.module_id)})</span><br/>
            <span class="muted">${escapeHtml(m.description)}</span>
          </div>
          <div class="row">
            <input type="number" name="price_mzn" value="${Math.round(m.price_month_cents / 100)}" min="0" style="width:110px;padding:8px;border:1px solid var(--border);border-radius:8px" />
            <label class="row" style="font-size:13px">
              <input type="checkbox" name="active" ${m.active ? 'checked' : ''} /> Activo
            </label>
            <button class="btn btn-primary btn-sm" type="submit">Guardar</button>
          </div>
        </form>`
        )
        .join('')}
    </div>
  `;
}

function renderPayments() {
  const customerOpts = state.customers
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(c.code)})</option>`)
    .join('');

  return `
    <div class="card">
      <div class="row between">
        <h3 style="margin:0">Registar Pagamento</h3>
        <a class="btn btn-sm" href="/api/v1/admin/payments/export.csv" target="_blank">Exportar CSV</a>
      </div>
      <form id="newPaymentForm" style="margin-top:12px">
        <div class="row">
          <div class="field" style="flex:2;min-width:200px">
            <label>Cliente</label>
            <select name="customer_id" required>${customerOpts}</select>
          </div>
          <div class="field" style="flex:1;min-width:120px">
            <label>Valor (MT)</label>
            <input type="number" name="amount_mzn" min="0" required value="500" />
          </div>
          <div class="field" style="flex:1;min-width:130px">
            <label>Método</label>
            <select name="method">
              <option value="mpesa">M-Pesa</option>
              <option value="emola">e-Mola</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="banco">Banco</option>
              <option value="outro">Outro</option>
            </select>
          </div>
          <div class="field" style="flex:1;min-width:140px">
            <label>Referência</label>
            <input name="reference" placeholder="Ex: MPESA-1234" />
          </div>
        </div>
        <button class="btn btn-primary" type="submit">Registar Pagamento</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin-top:0">Histórico de Pagamentos</h3>
      ${state.payments
        .map(
          (p) => `
        <div class="list-item row between">
          <div>
            <strong>${escapeHtml(p.customer_name)}</strong> <span class="mono muted">(${escapeHtml(p.customer_code)})</span><br/>
            <span class="muted">${escapeHtml(p.paid_at.slice(0, 10))} • ${escapeHtml(p.method.toUpperCase())} ${p.reference ? `• Ref: ${escapeHtml(p.reference)}` : ''}</span>
          </div>
          <strong class="mono">${formatMzn(p.amount_cents)}</strong>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderRequests() {
  return `
    <div class="card">
      <h3 style="margin-top:0">Pedidos de Módulos dos Clientes</h3>
      ${
        state.requests.length === 0
          ? '<p class="muted">Sem pedidos recebidos.</p>'
          : state.requests
              .map(
                (r) => `
          <div class="list-item row between">
            <div>
              <strong>${escapeHtml(r.customer_name || 'Instalação não associada')}</strong>
              <span class="mono muted">(${escapeHtml(r.installation_id)})</span>
              <span class="badge ${r.status === 'approved' ? 'badge-green' : r.status === 'rejected' ? 'badge-red' : 'badge-amber'}">${escapeHtml(r.status)}</span><br/>
              <span class="muted">Módulos: <strong>${escapeHtml(r.modules_json)}</strong> ${r.message ? `• "${escapeHtml(r.message)}"` : ''}</span>
            </div>
            <div class="row">
              ${r.status === 'pending' ? `<button class="btn btn-primary btn-sm req-status-btn" data-id="${escapeHtml(r.id)}" data-status="approved">Aprovar</button>` : ''}
              ${r.status === 'pending' ? `<button class="btn btn-danger btn-sm req-status-btn" data-id="${escapeHtml(r.id)}" data-status="rejected">Rejeitar</button>` : ''}
            </div>
          </div>`
              )
              .join('')
      }
    </div>
  `;
}

function renderAudit() {
  return `
    <div class="card">
      <h3 style="margin-top:0">Registo de Actividade (Auditoria)</h3>
      ${state.auditLogs
        .map(
          (a) => `
        <div class="list-item">
          <div class="row between">
            <strong>${escapeHtml(a.action)}</strong>
            <span class="mono muted">${escapeHtml(a.at)}</span>
          </div>
          <div class="muted">${escapeHtml(a.actor_email)} • ${escapeHtml(a.entity)} (${escapeHtml(a.entity_id || '—')})</div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function bindTabEvents() {
  document.querySelectorAll('.copy-token-btn').forEach((btn) => {
    btn.onclick = async () => {
      await navigator.clipboard.writeText(btn.dataset.token || '');
      showToast('Licença copiada para a área de transferência!');
    };
  });

  const newCustForm = document.getElementById('newCustomerForm');
  if (newCustForm) {
    newCustForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(newCustForm);
      try {
        await api('/api/v1/admin/customers', {
          method: 'POST',
          body: JSON.stringify(Object.fromEntries(fd.entries())),
        });
        showToast('Cliente criado com sucesso!');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  }

  document.querySelectorAll('.view-customer-btn').forEach((btn) => {
    btn.onclick = async () => {
      state.selectedCustomer = await api(`/api/v1/admin/customers/${btn.dataset.id}`);
      renderOnly();
    };
  });

  const closeDetail = document.getElementById('closeCustomerDetail');
  if (closeDetail) {
    closeDetail.onclick = () => {
      state.selectedCustomer = null;
      renderOnly();
    };
  }

  const searchInput = document.getElementById('customerSearch');
  if (searchInput) {
    searchInput.oninput = async () => {
      const res = await api(`/api/v1/admin/customers?q=${encodeURIComponent(searchInput.value)}`);
      state.customers = res.customers || [];
      const list = document.getElementById('customersList');
      if (list) {
        list.innerHTML = state.customers
          .map(
            (c) => `
          <div class="list-item row between">
            <div>
              <strong>${escapeHtml(c.name)}</strong>
              <span class="badge badge-gray mono">${escapeHtml(c.code)}</span><br/>
              <span class="muted">Tel: ${escapeHtml(c.phone || '—')} • NUIT: ${escapeHtml(c.nuit || '—')}</span>
            </div>
            <button class="btn btn-sm view-customer-btn" data-id="${escapeHtml(c.id)}">Abrir Ficha</button>
          </div>`
          )
          .join('');
        bindTabEvents();
      }
    };
  }

  const issueForm = document.getElementById('issueLicenseForm');
  if (issueForm) {
    const updatePreview = () => {
      const mode = document.getElementById('licModeSelect').value;
      const months = Number(document.getElementById('licMonths').value || 1);
      const days = Number(document.getElementById('licDays').value || 15);
      const discount = Number(document.getElementById('licDiscount').value || 0);
      document.getElementById('monthsBox').style.display = mode === 'paid' ? 'block' : 'none';
      document.getElementById('daysBox').style.display = mode === 'trial' ? 'block' : 'none';

      let monthlyCents = 0;
      issueForm.querySelectorAll('input[name="mod"]:checked').forEach((chk) => {
        monthlyCents += Number(chk.dataset.price || 0);
      });
      const totalCents =
        mode === 'trial' ? 0 : Math.round((monthlyCents * months * (100 - Math.min(100, Math.max(0, discount)))) / 100);
      document.getElementById('licPreviewTotal').textContent = formatMzn(totalCents);

      const d = new Date();
      if (mode === 'trial') {
        d.setUTCDate(d.getUTCDate() + days);
      } else {
        d.setUTCMonth(d.getUTCMonth() + months);
      }
      document.getElementById('licPreviewDate').textContent = `Válida até: ${d.toISOString().slice(0, 10)}`;
    };

    issueForm.onchange = updatePreview;
    issueForm.oninput = updatePreview;

    issueForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(issueForm);
      const modules = Array.from(issueForm.querySelectorAll('input[name="mod"]:checked')).map((el) => el.value);
      if (modules.length === 0) {
        showToast('Seleciona pelo menos um módulo.');
        return;
      }
      const mode = fd.get('mode');
      const totalText = document.getElementById('licPreviewTotal').textContent;
      const dateText = document.getElementById('licPreviewDate').textContent;
      const ok = await confirmAction(
        'Confirmar Emissão',
        `Emitir licença (${mode}) para ${modules.length} módulo(s)? Total: ${totalText}. ${dateText}.`
      );
      if (!ok) return;

      try {
        const res = await api('/api/v1/admin/licenses/issue', {
          method: 'POST',
          body: JSON.stringify({
            customer_id: fd.get('customer_id'),
            installation_id: fd.get('installation_id'),
            mode,
            months: Number(fd.get('months') || 1),
            days: Number(fd.get('days') || 15),
            discount_percent: Number(fd.get('discount_percent') || 0),
            max_users: fd.get('max_users') ? Number(fd.get('max_users')) : null,
            modules,
            record_payment: fd.get('record_payment') === 'on',
          }),
        });
        state.lastIssuedToken = res.license?.token || '';
        showToast('Licença emitida com sucesso!');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  }

  document.querySelectorAll('.renew-lic-btn').forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction('Renovar Licença', 'Adicionar +1 mês a todos os módulos desta licença?');
      if (!ok) return;
      try {
        const res = await api(`/api/v1/admin/licenses/${btn.dataset.id}/renew`, {
          method: 'POST',
          body: JSON.stringify({ months: 1 }),
        });
        state.lastIssuedToken = res.license?.token || '';
        showToast('Licença renovada!');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('.revoke-lic-btn').forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmAction(
        'Revogar Licença',
        'Esta acção impede que a licença seja sincronizada novamente. Confirmar?'
      );
      if (!ok) return;
      try {
        await api(`/api/v1/admin/licenses/${btn.dataset.id}/revoke`, { method: 'POST', body: '{}' });
        showToast('Licença revogada.');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  document.querySelectorAll('.catalog-item-form').forEach((form) => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const priceMzn = Number(form.querySelector('input[name="price_mzn"]').value || 0);
      const active = form.querySelector('input[name="active"]').checked;
      try {
        await api(`/api/v1/admin/catalog/${form.dataset.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ price_month_cents: Math.round(priceMzn * 100), active }),
        });
        showToast('Módulo actualizado!');
      } catch (err) {
        showToast(err.message);
      }
    };
  });

  const payForm = document.getElementById('newPaymentForm');
  if (payForm) {
    payForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(payForm);
      try {
        await api('/api/v1/admin/payments', {
          method: 'POST',
          body: JSON.stringify({
            customer_id: fd.get('customer_id'),
            amount_cents: Math.round(Number(fd.get('amount_mzn') || 0) * 100),
            method: fd.get('method'),
            reference: fd.get('reference'),
          }),
        });
        showToast('Pagamento registado!');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  }

  document.querySelectorAll('.req-status-btn').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/v1/admin/module-requests/${btn.dataset.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: btn.dataset.status }),
        });
        showToast('Pedido actualizado!');
        await render();
      } catch (err) {
        showToast(err.message);
      }
    };
  });
}

function renderOnly() {
  const views = {
    overview: renderOverview,
    customers: renderCustomers,
    licenses: renderLicenses,
    catalog: renderCatalog,
    payments: renderPayments,
    requests: renderRequests,
    audit: renderAudit,
  };
  appEl.innerHTML = (views[state.tab] || renderOverview)();
  bindTabEvents();
}

async function render() {
  try {
    await loadTabData(state.tab);
    renderOnly();
  } catch (err) {
    appEl.innerHTML = `<div class="card"><strong>Erro ao carregar dados:</strong> ${escapeHtml(err.message)}</div>`;
  }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.tab = btn.dataset.tab;
    state.selectedCustomer = null;
    render();
  };
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

render();
