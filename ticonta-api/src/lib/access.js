import { base64UrlToBytes } from './crypto.js';

const jwksCache = new Map();
const JWKS_TTL_MS = 5 * 60 * 1000;

export function parseAdminEmails(raw) {
  return String(raw || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function fetchTeamJwks(teamDomain, fetcher = fetch) {
  const now = Date.now();
  const cached = jwksCache.get(teamDomain);
  if (cached && now - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }

  const certsUrl = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetcher(certsUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Falha ao obter chaves públicas do Access (${res.status})`);
  }
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  jwksCache.set(teamDomain, { keys, fetchedAt: now });
  return keys;
}

export function clearJwksCache() {
  jwksCache.clear();
}

export async function verifyCloudflareAccess(request, env, options = {}) {
  const teamDomain = String(env.ACCESS_TEAM_DOMAIN || '').trim();
  const expectedAud = String(env.ACCESS_AUD || '').trim();
  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);
  const privateKey = String(env.LICENSE_PRIVATE_KEY || '').trim();

  if (!teamDomain || !expectedAud || adminEmails.length === 0 || !privateKey) {
    return {
      ok: false,
      status: 503,
      error: 'Configuração de segurança do servidor incompleta.',
    };
  }

  const jwtToken = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwtToken) {
    return {
      ok: false,
      status: 401,
      error: 'Autenticação obrigatória via Cloudflare Access.',
    };
  }

  const parts = jwtToken.trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Token JWT malformado.' };
  }

  let header;
  let payload;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
  } catch {
    return { ok: false, status: 401, error: 'Token JWT ilegível.' };
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return { ok: false, status: 401, error: 'Algoritmo ou kid JWT não suportado.' };
  }

  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, status: 401, error: 'Sessão Access expirada.' };
  }

  const expectedIss = `https://${teamDomain}`;
  if (payload.iss !== expectedIss) {
    return { ok: false, status: 401, error: 'Emissor (iss) do token inválido.' };
  }

  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.includes(expectedAud)) {
    return { ok: false, status: 401, error: 'Público-alvo (aud) do token inválido.' };
  }

  try {
    const keys = options.jwksKeys ?? (await fetchTeamJwks(teamDomain, options.fetcher));
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      return { ok: false, status: 401, error: 'Chave pública correspondente não encontrada.' };
    }

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sigBytes = base64UrlToBytes(parts[2]);
    const signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes,
      signedData
    );

    if (!signatureValid) {
      return { ok: false, status: 401, error: 'Assinatura do token Access inválida.' };
    }
  } catch {
    return { ok: false, status: 401, error: 'Erro na validação criptográfica do token Access.' };
  }

  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || !adminEmails.includes(email)) {
    return {
      ok: false,
      status: 403,
      error: 'Utilizador sem permissão de administrador.',
    };
  }

  return { ok: true, email, payload };
}
