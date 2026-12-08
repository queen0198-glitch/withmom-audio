// 통합 점검 공통 도우미 (쿠키를 기억하는 간단한 클라이언트)
export const BASE = process.env.BASE || 'http://localhost:8787';

export function client(ip) {
  const jar = new Map();
  return async (path, { method = 'GET', body, headers = {} } = {}) => {
    const h = { 'cf-connecting-ip': ip, ...headers };
    for (const k of Object.keys(h)) if (h[k] === undefined) delete h[k];
    if (method !== 'GET' && !('x-app' in headers)) { h['x-app'] = '1'; h['content-type'] = 'application/json'; }
    if (headers['content-type']) h['content-type'] = headers['content-type'];
    if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body) });
    for (const sc of res.headers.getSetCookie()) {
      const [kv] = sc.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /max-age=0/i.test(sc)) jar.delete(k); else jar.set(k, v);
    }
    let data = {};
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('json')) { try { data = await res.json(); } catch {} }
    return { status: res.status, data, headers: res.headers, res };
  };
}

export function checker() {
  let pass = 0, failN = 0;
  return {
    check(name, cond, extra = '') { cond ? pass++ : failN++; console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); },
    done() { console.log(`\n결과: ${pass} 통과, ${failN} 실패`); process.exit(failN ? 1 : 0); },
  };
}
