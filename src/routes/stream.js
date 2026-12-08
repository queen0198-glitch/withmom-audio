// 음원 보호 스트리밍. 매 요청(Range 포함)마다 회원 세션을 D1 로 확인한다.
// 응답·주소에는 R2 키나 버킷 주소가 나오지 않는다.
import { Hono } from 'hono';
import { fail } from '../lib/http.js';
import { readSession } from '../lib/session.js';
import { makeStreamToken, readStreamToken } from '../lib/stream-token.js';
import { requireMember } from './member.js';

export const memberPlay = new Hono();

// 재생 주소 발급: GET /api/member/play/:trackId
memberPlay.get('/play/:trackId', requireMember, async (c) => {
  const m = c.get('member');
  const a = await c.env.DB.prepare('SELECT id, title, part_no FROM audio_files WHERE track_id = ? AND missing = 0')
    .bind(c.req.param('trackId')).first();
  if (!a) return fail(c, 404, 'TRACK_NOT_FOUND', '음원을 찾을 수 없습니다.');
  const token = await makeStreamToken(c.env.STREAM_SIGN_KEY, { audioId: a.id, sessionId: c.get('memberSessionId'), memberId: m.id });
  return c.json({ src: `/api/stream/${token}` });
});

export const stream = new Hono();

stream.get('/:token', async (c) => {
  const p = await readStreamToken(c.env.STREAM_SIGN_KEY, c.req.param('token'));
  if (!p) return fail(c, 403, 'STREAM_EXPIRED', '재생 주소가 만료되었습니다.');

  // 같은 로그인 세션의 쿠키가 있어야 한다(주소만 복사해서는 재생 불가)
  const { session, error } = await readSession(c, 'member');
  if (error) return fail(c, 401, error, error === 'SESSION_REPLACED' ? '다른 기기에서 로그인되어 로그아웃되었습니다.' : '다시 로그인해 주세요.');
  if (session.id !== p.s || session.user_id !== p.m) return fail(c, 403, 'STREAM_FORBIDDEN', '재생할 수 없습니다.');

  const db = c.env.DB;
  const row = await db.prepare(
    `SELECT a.key FROM audio_files a, members m JOIN branches b ON b.id = m.branch_id
      WHERE a.id = ? AND a.missing = 0 AND m.id = ? AND m.active = 1 AND b.active = 1`
  ).bind(p.a, p.m).first();
  if (!row) return fail(c, 404, 'TRACK_NOT_FOUND', '음원을 찾을 수 없습니다.');

  const rangeHeader = c.req.header('range');
  let obj;
  try {
    obj = await c.env.AUDIO.get(row.key, rangeHeader ? { range: c.req.raw.headers } : undefined);
  } catch {
    return c.body(null, 416, { 'Content-Range': 'bytes */*' });
  }
  if (!obj) return fail(c, 404, 'TRACK_NOT_FOUND', '음원을 찾을 수 없습니다.');

  const headers = {
    'Content-Type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  const r = obj.range;
  if (rangeHeader && r) {
    const offset = r.offset ?? (r.suffix !== undefined ? obj.size - r.suffix : 0);
    const length = r.length ?? (obj.size - offset);
    headers['Content-Range'] = `bytes ${offset}-${offset + length - 1}/${obj.size}`;
    headers['Content-Length'] = String(length);
    return c.body(obj.body, 206, headers);
  }
  headers['Content-Length'] = String(obj.size);
  return c.body(obj.body, 200, headers);
});
