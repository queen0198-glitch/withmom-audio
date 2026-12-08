// R2 목록 → audio_files 동기화. R2 는 읽기(list)만 한다.
import { parseKey, AUDIO_EXT } from './normalize.js';
import { randomToken } from './crypto.js';
import { sqlTime } from './time.js';

export async function syncAudio(env, trigger = 'manual') {
  const db = env.DB;
  const started = sqlTime();
  const log = await db.prepare('INSERT INTO audio_sync_log (started_at, trigger) VALUES (?, ?)').bind(started, trigger).run();
  const logId = log.meta.last_row_id;
  let total = 0;
  try {
    const before = await db.prepare('SELECT COUNT(*) AS n FROM audio_files').first('n');
    let cursor;
    do {
      const page = await env.AUDIO.list({ cursor, limit: 1000 });
      const stmts = [];
      for (const obj of page.objects) {
        if (!AUDIO_EXT.test(obj.key)) continue;
        const p = parseKey(obj.key);
        total++;
        stmts.push(db.prepare(
          `INSERT INTO audio_files (key, track_id, title, norm_title, search_text, part_no, size, uploaded_at, synced_at, missing, folder, set_key)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10, ?11)
           ON CONFLICT(key) DO UPDATE SET title = ?3, norm_title = ?4, search_text = ?5, part_no = ?6, size = ?7,
             uploaded_at = ?8, synced_at = ?9, missing = 0, folder = ?10, set_key = ?11`
        ).bind(obj.key, randomToken(12), p.title, p.norm_title, p.search_text, p.part_no, obj.size || 0,
          obj.uploaded ? new Date(obj.uploaded).toISOString().slice(0, 19).replace('T', ' ') : null, started, p.folder, p.set_key));
      }
      for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);

    // 이번 목록에 없는 파일은 지우지 않고 missing 표시(재생 기록 보존)
    const removed = await db.prepare('UPDATE audio_files SET missing = 1 WHERE missing = 0 AND (synced_at IS NULL OR synced_at < ?)').bind(started).run();
    const after = await db.prepare('SELECT COUNT(*) AS n FROM audio_files').first('n');
    const result = { total, added: after - before, removed: removed.meta.changes || 0 };
    await db.prepare("UPDATE audio_sync_log SET finished_at = datetime('now'), total = ?, added = ?, removed = ? WHERE id = ?")
      .bind(result.total, result.added, result.removed, logId).run();
    return result;
  } catch (e) {
    await db.prepare("UPDATE audio_sync_log SET finished_at = datetime('now'), error = ? WHERE id = ?").bind(String(e && e.message).slice(0, 300), logId).run();
    throw e;
  }
}
