// 공통 HTTP 도우미
export const clientIp = (c) => c.req.header('cf-connecting-ip') || 'local';

export async function readJson(c) {
  try {
    const v = await c.req.json();
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export const fail = (c, status, error, message) => c.json({ error, message }, status);

// CSRF: 변경 요청은 JSON + 커스텀 헤더(X-App: 1)만 받는다
export async function csrfGuard(c, next) {
  const m = c.req.method;
  if (m !== 'GET' && m !== 'HEAD') {
    const ct = c.req.header('content-type') || '';
    if (c.req.header('x-app') !== '1' || !ct.includes('application/json')) {
      return fail(c, 403, 'CSRF', '잘못된 요청입니다.');
    }
  }
  await next();
}

export const parseAreas = (s) => {
  try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
};
