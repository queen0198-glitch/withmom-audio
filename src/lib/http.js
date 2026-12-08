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

// 같은 사이트에서 온 요청인지 (브라우저가 붙이는 Sec-Fetch-Site / Origin 으로 확인)
export function sameOrigin(c) {
  const site = c.req.header('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = c.req.header('origin');
  return !!origin && origin === new URL(c.req.url).origin;
}

// 화면을 떠날 때 보내는 저장(sendBeacon)은 커스텀 헤더를 붙일 수 없어 같은 사이트 확인으로 대신한다
export const BEACON_PATHS = new Set(['/api/member/progress-beacon']);

// CSRF: 변경 요청은 JSON + 커스텀 헤더(X-App: 1)만 받는다
export async function csrfGuard(c, next) {
  const m = c.req.method;
  if (m === 'POST' && BEACON_PATHS.has(c.req.path)) {
    if (!sameOrigin(c)) return fail(c, 403, 'CSRF', '잘못된 요청입니다.');
    return next();
  }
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
