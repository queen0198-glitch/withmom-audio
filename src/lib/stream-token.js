// 임시 재생 주소용 토큰: 서명(HMAC) + 만료 + 회원 세션에 묶음.
// 주소를 복사해도 (1) 10분 뒤 만료, (2) 같은 로그인 세션의 쿠키가 없으면 재생되지 않는다.
import { hmacHex, safeEqual } from './crypto.js';

export const STREAM_TTL_SEC = 10 * 60;

const enc = (obj) => btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = (s) => JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')));

export async function makeStreamToken(secret, { audioId, sessionId, memberId }, now = Date.now()) {
  const body = enc({ a: audioId, s: sessionId, m: memberId, e: Math.floor(now / 1000) + STREAM_TTL_SEC });
  return `${body}.${(await hmacHex(secret, body)).slice(0, 32)}`;
}

// 반환: payload 또는 null(위조·만료)
export async function readStreamToken(secret, token, now = Date.now()) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  if (!safeEqual((await hmacHex(secret, body)).slice(0, 32), sig)) return null;
  let p;
  try { p = dec(body); } catch { return null; }
  if (!p || typeof p.e !== 'number' || p.e * 1000 < now) return null;
  return p;
}
