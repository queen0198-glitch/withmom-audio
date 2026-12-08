// API 호출 도우미. 변경 요청에는 CSRF 방지 헤더(X-App)를 붙인다.
export async function api(path, { method = 'GET', body, keepalive = false } = {}) {
  const opt = { method, headers: { 'X-App': '1' }, credentials: 'same-origin', keepalive };
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  } else if (method !== 'GET') {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = '{}';
  }
  let res;
  try {
    res = await fetch(path, opt);
  } catch {
    return { ok: false, status: 0, data: { error: 'NETWORK', message: '인터넷 연결을 확인해 주세요.' } };
  }
  let data = {};
  try { data = await res.json(); } catch { /* 빈 응답 */ }
  return { ok: res.ok, status: res.status, data };
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function setManifest(href, themeColor) {
  document.getElementById('manifest').setAttribute('href', href);
  document.querySelector('meta[name=theme-color]').setAttribute('content', themeColor);
}

export function brandBar(title, right = '', icon = location.pathname.startsWith('/b/') ? 'icon' : 'icon-admin') {
  return `<header class="bar"><div class="brand"><img src="/brand/${icon}-192.png" alt=""><b>${title}</b></div>${right}</header>`;
}
