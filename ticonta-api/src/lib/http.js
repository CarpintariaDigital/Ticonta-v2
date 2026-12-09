const MAX_BODY_BYTES = 32 * 1024;
const rateBucket = new Map();

export function parseAllowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function buildCorsHeaders(request, env, isAdminHost = false) {
  const origin = request.headers.get('Origin') || '';
  if (isAdminHost) {
    // Mesma origem para o painel admin
    if (origin === `https://licencas.carpintariadigital.com`) {
      return {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Credentials': 'true',
      };
    }
    return {};
  }

  const allowed = parseAllowedOrigins(env);
  if (origin && allowed.includes(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
  }
  return {};
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export async function readJsonBody(request) {
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Payload demasiado grande.' };
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Payload demasiado grande.' };
  }
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, status: 400, error: 'JSON deve ser um objecto.' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: 'JSON inválido.' };
  }
}

export function checkRateLimit(request, limit = 60, windowMs = 60_000) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown';
  const url = new URL(request.url);
  const key = `${ip}:${url.pathname}`;
  const now = Date.now();
  const entry = rateBucket.get(key);

  if (!entry || now - entry.windowStart >= windowMs) {
    rateBucket.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function resetRateLimits() {
  rateBucket.clear();
}
