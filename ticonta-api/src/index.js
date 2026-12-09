import { verifyCloudflareAccess } from './lib/access.js';
import { buildCorsHeaders, jsonResponse } from './lib/http.js';
import { handleAdminRequest } from './routes/admin.js';
import { handlePublicRequest } from './routes/public.js';

const ADMIN_HOST = 'licencas.carpintariadigital.com';
const PUBLIC_HOST = 'ticonta-api.carpintariadigital.com';

export function createWorkerHandler(accessOptions = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const hostHeader = (request.headers.get('Host') || url.hostname || '').split(':')[0].toLowerCase();

      // 1. Host Público: ticonta-api.carpintariadigital.com
      if (hostHeader === PUBLIC_HOST) {
        const corsHeaders = buildCorsHeaders(request, env, false);
        const path = url.pathname.replace(/\/+$/, '') || '/';
        const allowedPublicPaths = [
          '/api/v1/health',
          '/api/v1/catalog',
          '/api/v1/licenses/sync',
          '/api/v1/module-requests',
        ];
        if (!allowedPublicPaths.includes(path)) {
          return jsonResponse({ ok: false, error: 'Não encontrado.' }, 404, corsHeaders);
        }
        return handlePublicRequest(request, env, url, corsHeaders);
      }

      // 2. Host Privado (Admin + Painel): licencas.carpintariadigital.com
      if (hostHeader === ADMIN_HOST) {
        const corsHeaders = buildCorsHeaders(request, env, true);

        const access = await verifyCloudflareAccess(request, env, accessOptions);
        if (!access.ok) {
          return jsonResponse({ ok: false, error: access.error }, access.status, corsHeaders);
        }

        if (url.pathname.startsWith('/api/v1/admin')) {
          return handleAdminRequest(request, env, url, corsHeaders, access.email);
        }

        if (env.ASSETS) {
          return env.ASSETS.fetch(request);
        }
        return jsonResponse({ ok: false, error: 'Painel indisponível.' }, 404, corsHeaders);
      }

      // 3. Qualquer outro host (incluindo *.workers.dev): 404 explícito
      return jsonResponse({ ok: false, error: 'Host não autorizado.' }, 404);
    },
  };
}

export default createWorkerHandler();
