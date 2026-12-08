import { Hono } from 'hono';
import { clientIp, readJson, fail, parseAreas } from '../lib/http.js';
import { hashPassword, verifyPassword, safeEqual } from '../lib/crypto.js';
import { checkPassword } from '../lib/validate.js';
import { lockedMinutes, recordFailure, clearFailures } from '../lib/ratelimit.js';
import { createSession, readSession, endSession } from '../lib/session.js';
import { audit } from '../lib/audit.js';

const r = new Hono();

const ADMIN_MAX_FAIL = 5;
const ADMIN_LOCK_MIN = 10;
const BAD = '아이디 또는 비밀번호가 올바르지 않습니다.';

// 통합관리자 최초 계정: DB 에 super 가 하나도 없을 때만, 비밀값(SUPER_ADMIN_ID / SUPER_ADMIN_INITIAL_PASSWORD)과 일치하면 만든다.
async function bootstrapSuper(env, loginId, password) {
  if (!env.SUPER_ADMIN_ID || !env.SUPER_ADMIN_INITIAL_PASSWORD || loginId !== env.SUPER_ADMIN_ID) return;
  const exists = await env.DB.prepare("SELECT 1 FROM admins WHERE role = 'super' LIMIT 1").first();
  if (exists || !safeEqual(password, env.SUPER_ADMIN_INITIAL_PASSWORD)) return;
  await env.DB.prepare("INSERT INTO admins (branch_id, role, login_id, pw_hash, name) VALUES (NULL, 'super', ?, ?, '통합관리자')")
    .bind(loginId, await hashPassword(password)).run();
  await audit(env.DB, { actorKind: 'system', action: 'super_bootstrap', target: loginId });
}

// body: { login_id, password, branch_code? }
//  - branch_code 없음: 통합관리(/admin/) → super 만
//  - branch_code 있음: 지점 관리자(/a/{code}/) → 그 지점 manager 또는 super
r.post('/login', async (c) => {
  const db = c.env.DB;
  const body = await readJson(c);
  const loginId = String(body.login_id || '').trim();
  const password = String(body.password || '');
  if (!loginId || !password) return fail(c, 400, 'BAD_INPUT', '아이디와 비밀번호를 입력해 주세요.');

  const key = `a:${loginId.toLowerCase()}:${clientIp(c)}`;
  const left = await lockedMinutes(db, key);
  if (left) return fail(c, 429, 'LOCKED', `로그인 시도가 많아 ${left}분 후에 다시 시도해 주세요.`);

  await bootstrapSuper(c.env, loginId, password);
  const a = await db.prepare('SELECT id, role, branch_id, pw_hash FROM admins WHERE login_id = ? AND active = 1').bind(loginId).first();
  if (!a || !(await verifyPassword(password, a.pw_hash))) {
    const locked = await recordFailure(db, key, ADMIN_MAX_FAIL, ADMIN_LOCK_MIN);
    return locked
      ? fail(c, 429, 'LOCKED', `로그인 시도가 많아 ${ADMIN_LOCK_MIN}분 후에 다시 시도해 주세요.`)
      : fail(c, 401, 'BAD_LOGIN', BAD);
  }
  await clearFailures(db, key);

  let branchId = null;
  if (body.branch_code) {
    const b = await db.prepare('SELECT id FROM branches WHERE code = ? AND active = 1').bind(String(body.branch_code)).first();
    if (!b) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다.');
    if (a.role !== 'super' && a.branch_id !== b.id) return fail(c, 403, 'WRONG_BRANCH', '이 지점의 관리자 계정이 아닙니다.');
    branchId = b.id;
  } else if (a.role !== 'super') {
    return fail(c, 403, 'NOT_SUPER', '통합관리자만 들어올 수 있습니다. 지점 관리자 링크로 접속해 주세요.');
  }

  await createSession(c, 'admin', a.id, branchId); // 관리자는 여러 기기 허용
  await audit(db, { branchId, actorKind: 'admin', actorId: a.id, action: 'login' });
  return c.json({ ok: true });
});

// 관리자 인증 미들웨어
export async function requireAdmin(c, next) {
  const { session, error } = await readSession(c, 'admin');
  if (error) return fail(c, 401, 'UNAUTHORIZED', '다시 로그인해 주세요.');
  const a = await c.env.DB.prepare(
    `SELECT a.id, a.role, a.login_id, a.name, a.branch_id, b.code AS branch_code, b.name AS branch_name
       FROM admins a LEFT JOIN branches b ON b.id = a.branch_id
      WHERE a.id = ? AND a.active = 1`
  ).bind(session.user_id).first();
  if (!a || (a.role === 'manager' && !a.branch_code)) {
    await endSession(c, 'admin');
    return fail(c, 401, 'UNAUTHORIZED', '다시 로그인해 주세요.');
  }
  c.set('admin', a);
  c.set('sessionId', session.id);
  await next();
}

export async function requireSuper(c, next) {
  if (c.get('admin').role !== 'super') return fail(c, 403, 'NOT_SUPER', '통합관리자 권한이 필요합니다.');
  await next();
}

// /api/branch/:code/* 지점 범위 검사. manager 는 자기 지점만, super 는 모든 지점.
// 지점은 URL 이 아니라 서버가 확인한 값(c.get('branch'))만 쓴다.
export async function branchScope(c, next) {
  const a = c.get('admin');
  const b = await c.env.DB.prepare('SELECT id, code, name, areas, active FROM branches WHERE code = ?').bind(c.req.param('code')).first();
  if (!b || (!b.active && a.role !== 'super')) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다.');
  if (a.role !== 'super' && a.branch_id !== b.id) return fail(c, 403, 'WRONG_BRANCH', '다른 지점의 정보에는 접근할 수 없습니다.');
  c.set('branch', { ...b, areas: parseAreas(b.areas) });
  await next();
}

r.get('/me', requireAdmin, (c) => {
  const a = c.get('admin');
  return c.json({
    login_id: a.login_id, name: a.name, role: a.role,
    branch: a.branch_code ? { code: a.branch_code, name: a.branch_name } : null,
  });
});

// 본인 비밀번호 변경. 바꾸면 다른 기기의 로그인은 끊고 지금 기기는 유지한다.
r.post('/password', requireAdmin, async (c) => {
  const db = c.env.DB;
  const a = c.get('admin');
  const body = await readJson(c);
  const row = await db.prepare('SELECT pw_hash FROM admins WHERE id = ?').bind(a.id).first();
  if (!(await verifyPassword(String(body.current_password || ''), row.pw_hash))) {
    return fail(c, 400, 'BAD_CURRENT', '지금 비밀번호가 올바르지 않습니다.');
  }
  const pw = String(body.new_password || '');
  const err = checkPassword(pw);
  if (err) return fail(c, 400, 'BAD_INPUT', err);
  await db.batch([
    db.prepare('UPDATE admins SET pw_hash = ? WHERE id = ?').bind(await hashPassword(pw), a.id),
    db.prepare("UPDATE sessions SET revoked = 'logout' WHERE kind = 'admin' AND user_id = ? AND id != ? AND revoked = ''").bind(a.id, c.get('sessionId')),
  ]);
  await audit(db, { branchId: a.branch_id, actorKind: 'admin', actorId: a.id, action: 'password_change' });
  return c.json({ ok: true });
});

r.post('/logout', async (c) => {
  await endSession(c, 'admin');
  return c.json({ ok: true });
});

export default r;
