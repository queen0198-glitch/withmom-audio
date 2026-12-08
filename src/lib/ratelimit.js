import { sqlTime, MIN } from './time.js';

// 잠겨 있으면 남은 분(올림)을 돌려준다. 아니면 0.
export async function lockedMinutes(db, key) {
  const row = await db.prepare('SELECT locked_until FROM login_attempts WHERE key = ?').bind(key).first();
  if (!row || !row.locked_until) return 0;
  const left = Date.parse(row.locked_until.replace(' ', 'T') + 'Z') - Date.now();
  return left > 0 ? Math.ceil(left / MIN) : 0;
}

// 실패 기록. max 번째 실패에서 lockMin 분 잠그고 횟수를 초기화한다.
export async function recordFailure(db, key, max, lockMin) {
  const row = await db.prepare('SELECT count, locked_until FROM login_attempts WHERE key = ?').bind(key).first();
  let count = row ? row.count : 0;
  // 지난 잠금이 끝났으면 새로 센다
  if (row && row.locked_until && row.locked_until <= sqlTime()) count = 0;
  count += 1;
  const lockedUntil = count >= max ? sqlTime(lockMin * MIN) : null;
  if (lockedUntil) count = 0;
  await db.prepare(
    `INSERT INTO login_attempts (key, count, locked_until, updated_at) VALUES (?1, ?2, ?3, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET count = ?2, locked_until = ?3, updated_at = datetime('now')`
  ).bind(key, count, lockedUntil).run();
  return !!lockedUntil;
}

export async function clearFailures(db, key) {
  await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
}
