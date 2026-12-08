import { Hono } from 'hono';
import { clientIp, readJson, fail } from '../lib/http.js';
import { normalizePin, isValidPin, pinLookup } from '../lib/pin.js';
import { lockedMinutes, recordFailure, clearFailures } from '../lib/ratelimit.js';
import { searchAudio, groupSets } from '../lib/audio-search.js';
import { saveProgress, attachResume } from '../lib/progress.js';
import { createSession, readSession, replaceOtherSessions, endSession } from '../lib/session.js';

const r = new Hono();

const MEMBER_MAX_FAIL = 10;
const MEMBER_LOCK_MIN = 15;

r.post('/login', async (c) => {
  const db = c.env.DB;
  const body = await readJson(c);
  const branch = await db.prepare('SELECT id, name FROM branches WHERE code = ? AND active = 1')
    .bind(String(body.branch_code || '')).first();
  if (!branch) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다.');

  const key = `m:${branch.id}:${clientIp(c)}`;
  const left = await lockedMinutes(db, key);
  if (left) return fail(c, 429, 'LOCKED', `로그인 시도가 많아 ${left}분 후에 다시 시도해 주세요.`);

  const pin = normalizePin(body.pin);
  let member = null;
  if (isValidPin(pin)) {
    member = await db.prepare('SELECT id FROM members WHERE branch_id = ? AND pin_lookup = ? AND active = 1')
      .bind(branch.id, await pinLookup(c.env, branch.id, pin)).first();
  }
  if (!member) {
    const locked = await recordFailure(db, key, MEMBER_MAX_FAIL, MEMBER_LOCK_MIN);
    return locked
      ? fail(c, 429, 'LOCKED', `로그인 시도가 많아 ${MEMBER_LOCK_MIN}분 후에 다시 시도해 주세요.`)
      : fail(c, 401, 'BAD_PIN', 'PIN 이 올바르지 않습니다.');
  }

  await clearFailures(db, key);
  await replaceOtherSessions(db, 'member', member.id); // 다른 기기 로그아웃
  await createSession(c, 'member', member.id, branch.id);
  await db.prepare("UPDATE members SET last_login_at = datetime('now') WHERE id = ?").bind(member.id).run();
  return c.json({ ok: true });
});

// 회원 인증 미들웨어: 이후 회원 API 공통
export async function requireMember(c, next) {
  const { session, error } = await readSession(c, 'member');
  if (error) {
    return fail(c, 401, error, error === 'SESSION_REPLACED'
      ? '다른 기기에서 로그인되어 로그아웃되었습니다.' : '다시 로그인해 주세요.');
  }
  const m = await c.env.DB.prepare(
    `SELECT m.id, m.name, m.area, b.id AS branch_id, b.code AS branch_code, b.name AS branch_name
       FROM members m JOIN branches b ON b.id = m.branch_id
      WHERE m.id = ? AND m.active = 1 AND b.active = 1`
  ).bind(session.user_id).first();
  if (!m) {
    await endSession(c, 'member');
    return fail(c, 401, 'INACTIVE', '이용할 수 없는 계정입니다. 지점에 문의해 주세요.');
  }
  c.set('member', m);
  c.set('memberSessionId', session.id);
  await next();
}

r.get('/me', requireMember, (c) => {
  const m = c.get('member');
  return c.json({ name: m.name, area: m.area, branch: { code: m.branch_code, name: m.branch_name } });
});

// 음원 검색 (로그인한 회원은 모든 음원 검색 가능)
r.get('/search', requireMember, async (c) => {
  const q = String(c.req.query('q') || '').slice(0, 100);
  const sets = await searchAudio(c.env.DB, q);
  return c.json({ sets: await attachResume(c.env.DB, c.get('member').id, sets) });
});

// 세트 하나 + 이어듣기 정보 (플레이어를 열 때 최신 위치를 받는다)
r.get('/set/:trackId', requireMember, async (c) => {
  const db = c.env.DB;
  const a = await db.prepare('SELECT set_key FROM audio_files WHERE track_id = ? AND missing = 0').bind(c.req.param('trackId')).first();
  if (!a) return fail(c, 404, 'TRACK_NOT_FOUND', '음원을 찾을 수 없습니다.');
  const { results } = await db.prepare('SELECT track_id, title, folder, set_key, part_no FROM audio_files WHERE set_key = ? AND missing = 0 ORDER BY part_no').bind(a.set_key).all();
  const [set] = await attachResume(db, c.get('member').id, groupSets(results));
  return c.json({ set });
});

// 이어듣기 위치 저장: { track, position, duration } (재생 중 약 20초마다, 멈춤·화면 이탈 시)
async function progressHandler(c, body) {
  const position = Number(body.position);
  const duration = Number(body.duration) || 0;
  if (!body.track || !isFinite(position) || position < 0 || position > 86400 || duration < 0 || duration > 86400) {
    return fail(c, 400, 'BAD_INPUT', '잘못된 요청입니다.');
  }
  const ok = await saveProgress(c.env.DB, c.get('member').id, String(body.track), Math.min(position, duration || position), duration);
  return ok ? c.json({ ok: true }) : fail(c, 404, 'TRACK_NOT_FOUND', '음원을 찾을 수 없습니다.');
}
r.post('/progress', requireMember, async (c) => progressHandler(c, await readJson(c)));
// 화면을 떠날 때(새로고침·닫기) sendBeacon 으로 보내는 저장. 본문은 text/plain JSON.
r.post('/progress-beacon', requireMember, async (c) => {
  let body = {};
  try { body = JSON.parse(await c.req.text()); } catch { /* 빈 본문 */ }
  return progressHandler(c, body || {});
});

r.post('/logout', async (c) => {
  await endSession(c, 'member');
  return c.json({ ok: true });
});

export default r;
