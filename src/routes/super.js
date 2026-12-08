// 통합관리 API (super 만). 의왕과천점 외 지점 추가·관리, 지점 관리자 계정 관리.
import { Hono } from 'hono';
import { readJson, fail, parseAreas } from '../lib/http.js';
import { hashPassword } from '../lib/crypto.js';
import { revokeAllSessions } from '../lib/session.js';
import { audit } from '../lib/audit.js';
import { syncAudio } from '../lib/audio-sync.js';
import { searchAudio } from '../lib/audio-search.js';
import { checkBranchCode, checkName, cleanAreas, checkAreas, checkLoginId, checkPassword, tempPassword } from '../lib/validate.js';

const r = new Hono();

r.get('/branches', async (c) => {
  const db = c.env.DB;
  const [{ results: branches }, { results: managers }, { results: counts }] = await db.batch([
    db.prepare('SELECT id, code, name, areas, active, created_at FROM branches ORDER BY id'),
    db.prepare("SELECT id, branch_id, login_id, name, active FROM admins WHERE role = 'manager' ORDER BY id"),
    db.prepare('SELECT branch_id, COUNT(*) AS n FROM members WHERE active = 1 GROUP BY branch_id'),
  ]);
  return c.json({
    branches: branches.map((b) => ({
      code: b.code, name: b.name, areas: parseAreas(b.areas), active: b.active, created_at: b.created_at,
      member_count: counts.find((x) => x.branch_id === b.id)?.n || 0,
      managers: managers.filter((m) => m.branch_id === b.id).map(({ id, login_id, name, active }) => ({ id, login_id, name, active })),
    })),
  });
});

// 지점 추가 + 첫 지점 관리자 계정
r.post('/branches', async (c) => {
  const db = c.env.DB;
  const admin = c.get('admin');
  const body = await readJson(c);
  const name = String(body.name || '').trim();
  const code = String(body.code || '').trim().toLowerCase();
  const areas = cleanAreas(body.areas);
  const mLogin = String(body.manager_login_id || '').trim();
  const mName = String(body.manager_name || '').trim() || `${name} 관리자`;
  const err = checkName(name, '지점 이름') || checkBranchCode(code) || checkAreas(areas) || checkLoginId(mLogin);
  if (err) return fail(c, 400, 'BAD_INPUT', err);

  if (await db.prepare('SELECT 1 FROM branches WHERE code = ?').bind(code).first()) return fail(c, 409, 'DUP_CODE', '이미 있는 지점 코드입니다.');
  if (await db.prepare('SELECT 1 FROM branches WHERE name = ?').bind(name).first()) return fail(c, 409, 'DUP_NAME', '이미 있는 지점 이름입니다.');
  if (await db.prepare('SELECT 1 FROM admins WHERE login_id = ?').bind(mLogin).first()) return fail(c, 409, 'DUP_LOGIN', '이미 쓰고 있는 관리자 아이디입니다.');

  const password = tempPassword();
  const pwHash = await hashPassword(password);
  const res = await db.batch([
    db.prepare('INSERT INTO branches (code, name, areas) VALUES (?, ?, ?)').bind(code, name, JSON.stringify(areas)),
    db.prepare("INSERT INTO admins (branch_id, role, login_id, pw_hash, name) SELECT id, 'manager', ?, ?, ? FROM branches WHERE code = ?").bind(mLogin, pwHash, mName, code),
  ]);
  const branchId = res[0].meta.last_row_id;
  await audit(db, { branchId, actorKind: 'admin', actorId: admin.id, action: 'branch_create', target: code, detail: `manager=${mLogin}` });
  // 임시 비밀번호는 이 응답에서 한 번만 보여준다
  return c.json({ ok: true, code, manager_login_id: mLogin, temp_password: password });
});

// 지점 수정: 이름, 구분, 활성. (코드는 링크에 쓰이므로 바꾸지 않는다)
r.put('/branches/:code', async (c) => {
  const db = c.env.DB;
  const admin = c.get('admin');
  const b = await db.prepare('SELECT id, name, areas, active FROM branches WHERE code = ?').bind(c.req.param('code')).first();
  if (!b) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다.');
  const body = await readJson(c);
  const name = body.name === undefined ? b.name : String(body.name).trim();
  const areas = body.areas === undefined ? parseAreas(b.areas) : cleanAreas(body.areas);
  const active = body.active === undefined ? b.active : (body.active ? 1 : 0);
  const err = checkName(name, '지점 이름') || checkAreas(areas);
  if (err) return fail(c, 400, 'BAD_INPUT', err);
  if (name !== b.name && await db.prepare('SELECT 1 FROM branches WHERE name = ? AND id != ?').bind(name, b.id).first()) {
    return fail(c, 409, 'DUP_NAME', '이미 있는 지점 이름입니다.');
  }
  // 회원이 쓰고 있는 구분은 지울 수 없다
  const removed = parseAreas(b.areas).filter((a) => !areas.includes(a));
  for (const a of removed) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE branch_id = ? AND area = ? AND active = 1').bind(b.id, a).first('n');
    if (n) return fail(c, 409, 'AREA_IN_USE', `'${a}' 구분 회원이 ${n}명 있어 지울 수 없습니다.`);
  }
  const stmts = [db.prepare('UPDATE branches SET name = ?, areas = ?, active = ? WHERE id = ?').bind(name, JSON.stringify(areas), active, b.id)];
  if (!active && b.active) {
    // 비활성화: 그 지점 회원·관리자 로그인을 모두 끊는다
    stmts.push(db.prepare("UPDATE sessions SET revoked = 'logout' WHERE revoked = '' AND kind = 'member' AND user_id IN (SELECT id FROM members WHERE branch_id = ?)").bind(b.id));
    stmts.push(db.prepare("UPDATE sessions SET revoked = 'logout' WHERE revoked = '' AND kind = 'admin' AND user_id IN (SELECT id FROM admins WHERE branch_id = ?)").bind(b.id));
  }
  await db.batch(stmts);
  await audit(db, { branchId: b.id, actorKind: 'admin', actorId: admin.id, action: 'branch_update', target: c.req.param('code'), detail: `name=${name} areas=${areas.join('/')} active=${active}` });
  return c.json({ ok: true });
});

// 지점 관리자 추가
r.post('/managers', async (c) => {
  const db = c.env.DB;
  const admin = c.get('admin');
  const body = await readJson(c);
  const b = await db.prepare('SELECT id, name FROM branches WHERE code = ?').bind(String(body.branch_code || '')).first();
  if (!b) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다.');
  const loginId = String(body.login_id || '').trim();
  const name = String(body.name || '').trim() || `${b.name} 관리자`;
  const err = checkLoginId(loginId) || checkName(name);
  if (err) return fail(c, 400, 'BAD_INPUT', err);
  if (await db.prepare('SELECT 1 FROM admins WHERE login_id = ?').bind(loginId).first()) return fail(c, 409, 'DUP_LOGIN', '이미 쓰고 있는 관리자 아이디입니다.');
  const password = tempPassword();
  await db.prepare("INSERT INTO admins (branch_id, role, login_id, pw_hash, name) VALUES (?, 'manager', ?, ?, ?)")
    .bind(b.id, loginId, await hashPassword(password), name).run();
  await audit(db, { branchId: b.id, actorKind: 'admin', actorId: admin.id, action: 'manager_create', target: loginId });
  return c.json({ ok: true, login_id: loginId, temp_password: password });
});

// 지점 관리자 수정: 이름, 활성, 비밀번호 초기화(reset_password: true → 임시 비밀번호 발급)
r.put('/managers/:id', async (c) => {
  const db = c.env.DB;
  const admin = c.get('admin');
  const m = await db.prepare("SELECT id, branch_id, login_id, name, active FROM admins WHERE id = ? AND role = 'manager'").bind(Number(c.req.param('id'))).first();
  if (!m) return fail(c, 404, 'NOT_FOUND', '관리자를 찾을 수 없습니다.');
  const body = await readJson(c);
  const name = body.name === undefined ? m.name : String(body.name).trim();
  const active = body.active === undefined ? m.active : (body.active ? 1 : 0);
  const err = checkName(name);
  if (err) return fail(c, 400, 'BAD_INPUT', err);

  let password = null;
  const stmts = [db.prepare('UPDATE admins SET name = ?, active = ? WHERE id = ?').bind(name, active, m.id)];
  if (body.reset_password) {
    password = tempPassword();
    stmts.push(db.prepare('UPDATE admins SET pw_hash = ? WHERE id = ?').bind(await hashPassword(password), m.id));
  }
  await db.batch(stmts);
  if (password || (!active && m.active)) await revokeAllSessions(db, 'admin', m.id);
  await audit(db, { branchId: m.branch_id, actorKind: 'admin', actorId: admin.id, action: password ? 'manager_reset_password' : 'manager_update', target: m.login_id, detail: `active=${active}` });
  return c.json(password ? { ok: true, temp_password: password } : { ok: true });
});

// ---------- 음원 목록 (R2 는 읽기만) ----------
r.get('/audio/status', async (c) => {
  const db = c.env.DB;
  const [files, sets, missing, last] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n FROM audio_files WHERE missing = 0'),
    db.prepare('SELECT COUNT(DISTINCT set_key) AS n FROM audio_files WHERE missing = 0'),
    db.prepare('SELECT COUNT(*) AS n FROM audio_files WHERE missing = 1'),
    db.prepare('SELECT started_at, finished_at, total, added, removed, trigger, error FROM audio_sync_log ORDER BY id DESC LIMIT 1'),
  ]);
  return c.json({ files: files.results[0].n, sets: sets.results[0].n, missing: missing.results[0].n, last_sync: last.results[0] || null });
});

r.post('/audio/sync', async (c) => {
  const admin = c.get('admin');
  try {
    const result = await syncAudio(c.env, 'manual');
    await audit(c.env.DB, { actorKind: 'admin', actorId: admin.id, action: 'audio_sync', detail: JSON.stringify(result) });
    return c.json({ ok: true, ...result });
  } catch (e) {
    console.error('audio sync failed', e && e.message);
    return fail(c, 500, 'SYNC_FAILED', '음원 목록을 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
});

// 관리자용 검색 미리보기 (회원 검색과 같은 결과)
r.get('/audio/search', async (c) => c.json({ sets: await searchAudio(c.env.DB, c.req.query('q')) }));

export default r;
