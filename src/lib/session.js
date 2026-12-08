import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomToken, sha256hex } from './crypto.js';
import { sqlTime, DAY, HOUR } from './time.js';

const CFG = {
  admin: { cookie: 'wma_admin', ttl: 12 * HOUR },
  member: { cookie: 'wma_member', ttl: 30 * DAY },
};

function cookieOpts(c, maxAgeMs) {
  const secure = new URL(c.req.url).protocol === 'https:';
  return { path: '/', httpOnly: true, secure, sameSite: 'Lax', maxAge: Math.floor(maxAgeMs / 1000) };
}

export async function createSession(c, kind, userId, branchId) {
  const { cookie, ttl } = CFG[kind];
  const token = randomToken();
  await c.env.DB.prepare(
    'INSERT INTO sessions (token_hash, kind, user_id, branch_id, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(await sha256hex(token), kind, userId, branchId ?? null, sqlTime(ttl)).run();
  setCookie(c, cookie, token, cookieOpts(c, ttl));
}

// 회원 중복 로그인 방지: 기존 세션을 'replaced' 로 표시(이전 기기에 사유를 알려주기 위해 바로 지우지 않음)
export async function replaceOtherSessions(db, kind, userId) {
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE kind = ? AND user_id = ? AND (revoked != '' OR expires_at < datetime('now'))").bind(kind, userId),
    db.prepare("UPDATE sessions SET revoked = 'replaced' WHERE kind = ? AND user_id = ? AND revoked = ''").bind(kind, userId),
  ]);
}

export async function revokeAllSessions(db, kind, userId, reason = 'logout') {
  await db.prepare("UPDATE sessions SET revoked = ? WHERE kind = ? AND user_id = ? AND revoked = ''").bind(reason, kind, userId).run();
}

// 반환: { session } 또는 { error: 'UNAUTHORIZED' | 'SESSION_REPLACED' }
export async function readSession(c, kind) {
  const { cookie, ttl } = CFG[kind];
  const token = getCookie(c, cookie);
  if (!token) return { error: 'UNAUTHORIZED' };
  const db = c.env.DB;
  const s = await db.prepare(
    "SELECT id, user_id, branch_id, revoked, last_seen_at, expires_at FROM sessions WHERE token_hash = ? AND kind = ?"
  ).bind(await sha256hex(token), kind).first();
  const now = sqlTime();
  if (!s || s.expires_at <= now) {
    deleteCookie(c, cookie, { path: '/' });
    return { error: 'UNAUTHORIZED' };
  }
  if (s.revoked) {
    deleteCookie(c, cookie, { path: '/' });
    return { error: s.revoked === 'replaced' ? 'SESSION_REPLACED' : 'UNAUTHORIZED' };
  }
  // 사용 시 연장: D1 쓰기를 줄이려고 마지막 갱신 후 1시간이 지났을 때만
  if (s.last_seen_at <= sqlTime(-HOUR)) {
    await db.prepare("UPDATE sessions SET last_seen_at = datetime('now'), expires_at = ? WHERE id = ?").bind(sqlTime(ttl), s.id).run();
    setCookie(c, cookie, token, cookieOpts(c, ttl));
  }
  return { session: s };
}

export async function endSession(c, kind) {
  const { cookie } = CFG[kind];
  const token = getCookie(c, cookie);
  if (token) {
    await c.env.DB.prepare("UPDATE sessions SET revoked = 'logout' WHERE token_hash = ?").bind(await sha256hex(token)).run();
  }
  deleteCookie(c, cookie, { path: '/' });
}
