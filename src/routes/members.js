// 지점 회원 관리 API: /api/branch/:code/members...
// branchScope 미들웨어가 지점(c.get('branch'))과 권한을 이미 확인했다. 모든 쿼리에 branch_id 조건을 넣는다.
import { Hono } from 'hono';
import { readJson, fail } from '../lib/http.js';
import { aesEncrypt, aesDecrypt } from '../lib/crypto.js';
import { normalizePin, isValidPin, pinLookup } from '../lib/pin.js';
import { revokeAllSessions } from '../lib/session.js';
import { audit } from '../lib/audit.js';
import { checkName, normalizePhone } from '../lib/validate.js';

const r = new Hono();

async function toView(env, m) {
  let pin = '';
  try { pin = await aesDecrypt(env.PIN_ENC_KEY, m.pin_enc); } catch { pin = '(확인 불가)'; }
  return {
    id: m.id, name: m.name, phone: m.phone, area: m.area, memo: m.memo, pin,
    active: m.active, created_at: m.created_at, last_login_at: m.last_login_at, left_at: m.left_at,
  };
}

const COLS = 'id, name, phone, area, memo, pin_enc, active, created_at, last_login_at, left_at';

async function getMember(c) {
  const id = Number(c.req.param('id'));
  return c.env.DB.prepare(`SELECT ${COLS}, initials FROM members WHERE id = ? AND branch_id = ?`).bind(id, c.get('branch').id).first();
}

// 입력 검사 → { values } 또는 { error }
function readMemberInput(body, branch, partial = false) {
  const v = {};
  if (!partial || body.name !== undefined) {
    v.name = String(body.name ?? '').trim();
    const e = checkName(v.name, '이름', 30);
    if (e) return { error: e };
  }
  if (!partial || body.phone !== undefined) {
    v.phone = normalizePhone(body.phone);
    if (!v.phone) return { error: '연락처를 숫자로 정확히 입력해 주세요. (예: 010-1234-5678)' };
  }
  if (!partial || body.area !== undefined) {
    v.area = String(body.area ?? '').trim();
    if (branch.areas.length && !branch.areas.includes(v.area)) return { error: `구분을 선택해 주세요. (${branch.areas.join(' / ')})` };
    if (!branch.areas.length) v.area = '';
  }
  if (!partial || body.pin !== undefined) {
    v.pin = normalizePin(body.pin);
    if (!isValidPin(v.pin)) return { error: 'PIN 은 영문 약자 2~4자 + 숫자 4자리입니다. (예: HGD1234)' };
  }
  if (body.memo !== undefined) v.memo = String(body.memo).trim().slice(0, 200);
  return { values: v };
}

// 목록: ?q=검색어(이름·연락처·PIN) &area=구분 &status=active|left
r.get('/members', async (c) => {
  const b = c.get('branch');
  const status = c.req.query('status') === 'left' ? 0 : 1;
  const area = c.req.query('area') || '';
  const q = String(c.req.query('q') || '').trim().toLowerCase();
  let sql = `SELECT ${COLS} FROM members WHERE branch_id = ? AND active = ?`;
  const args = [b.id, status];
  if (area) { sql += ' AND area = ?'; args.push(area); }
  sql += status ? ' ORDER BY name COLLATE NOCASE, id' : ' ORDER BY left_at DESC';
  const { results } = await c.env.DB.prepare(sql).bind(...args).all();
  let list = await Promise.all(results.map((m) => toView(c.env, m)));
  if (q) {
    const qd = q.replace(/[^0-9]/g, '');
    list = list.filter((m) => m.name.toLowerCase().includes(q) || m.pin.toLowerCase().includes(q.replace(/\s/g, ''))
      || (qd.length >= 3 && m.phone.replace(/-/g, '').includes(qd)));
  }
  return c.json({ members: list });
});

// 비어 있는 PIN 숫자 추천: ?initials=HGD
r.get('/pin-suggest', async (c) => {
  const b = c.get('branch');
  const initials = normalizePin(c.req.query('initials'));
  if (!/^[A-Z]{2,4}$/.test(initials)) return fail(c, 400, 'BAD_INPUT', '영문 약자 2~4자를 먼저 입력해 주세요.');
  const rnd = crypto.getRandomValues(new Uint16Array(30));
  for (const n of rnd) {
    const pin = initials + String(1000 + (n % 9000));
    const taken = await c.env.DB.prepare('SELECT 1 FROM members WHERE branch_id = ? AND pin_lookup = ?').bind(b.id, await pinLookup(c.env, b.id, pin)).first();
    if (!taken) return c.json({ pin });
  }
  return fail(c, 409, 'NO_PIN', '추천할 번호를 찾지 못했습니다. 직접 입력해 주세요.');
});

async function pinTaken(c, pin, exceptId = 0) {
  const b = c.get('branch');
  return c.env.DB.prepare('SELECT 1 FROM members WHERE branch_id = ? AND pin_lookup = ? AND id != ?')
    .bind(b.id, await pinLookup(c.env, b.id, pin), exceptId).first();
}

// 회원 가입(등록)
r.post('/members', async (c) => {
  const b = c.get('branch');
  const admin = c.get('admin');
  const { values: v, error } = readMemberInput(await readJson(c), b);
  if (error) return fail(c, 400, 'BAD_INPUT', error);
  if (await pinTaken(c, v.pin)) return fail(c, 409, 'DUP_PIN', '이 지점에서 이미 쓰고 있는 PIN 입니다. (탈퇴 회원 포함)');
  const res = await c.env.DB.prepare(
    'INSERT INTO members (branch_id, area, name, phone, initials, pin_lookup, pin_enc, memo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(b.id, v.area, v.name, v.phone, v.pin.replace(/[0-9]/g, ''), await pinLookup(c.env, b.id, v.pin),
    await aesEncrypt(c.env.PIN_ENC_KEY, v.pin), v.memo || '').run();
  const id = res.meta.last_row_id;
  await audit(c.env.DB, { branchId: b.id, actorKind: 'admin', actorId: admin.id, action: 'member_create', target: `member:${id}`, detail: v.area });
  const m = await c.env.DB.prepare(`SELECT ${COLS} FROM members WHERE id = ?`).bind(id).first();
  return c.json({ ok: true, member: await toView(c.env, m) });
});

// 회원 수정 (이름·연락처·구분·PIN·메모). PIN 을 바꾸면 그 회원은 다시 로그인해야 한다.
r.put('/members/:id', async (c) => {
  const b = c.get('branch');
  const admin = c.get('admin');
  const m = await getMember(c);
  if (!m) return fail(c, 404, 'NOT_FOUND', '회원을 찾을 수 없습니다.');
  const { values: v, error } = readMemberInput(await readJson(c), b, true);
  if (error) return fail(c, 400, 'BAD_INPUT', error);

  const sets = [], args = [];
  for (const k of ['name', 'phone', 'area', 'memo']) if (v[k] !== undefined) { sets.push(`${k} = ?`); args.push(v[k]); }
  let pinChanged = false;
  if (v.pin !== undefined) {
    const lookup = await pinLookup(c.env, b.id, v.pin);
    const current = await aesDecrypt(c.env.PIN_ENC_KEY, m.pin_enc).catch(() => '');
    if (v.pin !== current) {
      if (await pinTaken(c, v.pin, m.id)) return fail(c, 409, 'DUP_PIN', '이 지점에서 이미 쓰고 있는 PIN 입니다. (탈퇴 회원 포함)');
      sets.push('pin_lookup = ?', 'pin_enc = ?', 'initials = ?');
      args.push(lookup, await aesEncrypt(c.env.PIN_ENC_KEY, v.pin), v.pin.replace(/[0-9]/g, ''));
      pinChanged = true;
    }
  }
  if (sets.length) {
    await c.env.DB.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ? AND branch_id = ?`).bind(...args, m.id, b.id).run();
  }
  if (pinChanged) await revokeAllSessions(c.env.DB, 'member', m.id);
  await audit(c.env.DB, { branchId: b.id, actorKind: 'admin', actorId: admin.id, action: 'member_update', target: `member:${m.id}`, detail: pinChanged ? 'pin_changed' : '' });
  const after = await c.env.DB.prepare(`SELECT ${COLS} FROM members WHERE id = ?`).bind(m.id).first();
  return c.json({ ok: true, pin_changed: pinChanged, member: await toView(c.env, after) });
});

// 탈퇴: 기록은 남기고 로그인만 막는다
r.post('/members/:id/leave', async (c) => {
  const b = c.get('branch');
  const m = await getMember(c);
  if (!m) return fail(c, 404, 'NOT_FOUND', '회원을 찾을 수 없습니다.');
  if (!m.active) return fail(c, 409, 'ALREADY_LEFT', '이미 탈퇴한 회원입니다.');
  await c.env.DB.prepare("UPDATE members SET active = 0, left_at = datetime('now') WHERE id = ? AND branch_id = ?").bind(m.id, b.id).run();
  await revokeAllSessions(c.env.DB, 'member', m.id);
  await audit(c.env.DB, { branchId: b.id, actorKind: 'admin', actorId: c.get('admin').id, action: 'member_leave', target: `member:${m.id}` });
  return c.json({ ok: true });
});

// 복구
r.post('/members/:id/restore', async (c) => {
  const b = c.get('branch');
  const m = await getMember(c);
  if (!m) return fail(c, 404, 'NOT_FOUND', '회원을 찾을 수 없습니다.');
  if (m.active) return fail(c, 409, 'ALREADY_ACTIVE', '이미 이용 중인 회원입니다.');
  await c.env.DB.prepare('UPDATE members SET active = 1, left_at = NULL WHERE id = ? AND branch_id = ?').bind(m.id, b.id).run();
  await audit(c.env.DB, { branchId: b.id, actorKind: 'admin', actorId: c.get('admin').id, action: 'member_restore', target: `member:${m.id}` });
  return c.json({ ok: true });
});

// 완전 삭제: 통합관리자만, 탈퇴한 회원만. 재생 기록·즐겨찾기·세션도 지운다.
r.delete('/members/:id', async (c) => {
  if (c.get('admin').role !== 'super') return fail(c, 403, 'NOT_SUPER', '완전 삭제는 통합관리자만 할 수 있습니다.');
  const b = c.get('branch');
  const m = await getMember(c);
  if (!m) return fail(c, 404, 'NOT_FOUND', '회원을 찾을 수 없습니다.');
  if (m.active) return fail(c, 409, 'STILL_ACTIVE', '먼저 탈퇴 처리한 회원만 완전 삭제할 수 있습니다.');
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM play_history WHERE member_id = ?').bind(m.id),
    db.prepare('DELETE FROM favorites WHERE member_id = ?').bind(m.id),
    db.prepare("DELETE FROM sessions WHERE kind = 'member' AND user_id = ?").bind(m.id),
    db.prepare('DELETE FROM members WHERE id = ? AND branch_id = ?').bind(m.id, b.id),
  ]);
  await audit(db, { branchId: b.id, actorKind: 'admin', actorId: c.get('admin').id, action: 'member_delete', target: `member:${m.id}` });
  return c.json({ ok: true });
});

export default r;
