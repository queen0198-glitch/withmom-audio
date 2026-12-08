// 이어듣기: 회원별·음원(파일)별 마지막 위치. 세트(CD1, CD2…)의 이어듣기 지점은 가장 최근에 들은 파일이다.
export const RESUME_MIN_SEC = 5;     // 이보다 앞이면 처음부터
export const END_MARGIN_SEC = 5;     // 끝에서 이만큼 안쪽이면 다 들은 것

export async function saveProgress(db, memberId, trackId, position, duration) {
  const a = await db.prepare('SELECT id FROM audio_files WHERE track_id = ?').bind(trackId).first();
  if (!a) return false;
  await db.prepare(
    `INSERT INTO play_history (member_id, audio_id, position_sec, duration_sec, last_played_at)
     VALUES (?1, ?2, ?3, ?4, strftime('%Y-%m-%d %H:%M:%f', 'now'))
     ON CONFLICT(member_id, audio_id) DO UPDATE SET position_sec = ?3, duration_sec = ?4, last_played_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`
  ).bind(memberId, a.id, position, duration).run();
  return true;
}

// 세트 목록에 이 회원의 이어듣기 정보(resume)를 붙인다.
//   resume = { track, label, position, duration } 또는 null(처음부터)
export async function attachResume(db, memberId, sets) {
  const ids = sets.flatMap((s) => s.tracks.map((t) => t.id));
  if (!ids.length) return sets;
  const rows = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const { results } = await db.prepare(
      `SELECT a.track_id, h.position_sec, h.duration_sec, h.last_played_at
         FROM play_history h JOIN audio_files a ON a.id = h.audio_id
        WHERE h.member_id = ? AND a.track_id IN (${chunk.map(() => '?').join(',')})`
    ).bind(memberId, ...chunk).all();
    rows.push(...results);
  }
  const byTrack = new Map(rows.map((r) => [r.track_id, r]));
  return sets.map((s) => ({ ...s, resume: pickResume(s, byTrack) }));
}

export function pickResume(set, byTrack) {
  let latest = null;
  set.tracks.forEach((t, index) => {
    const h = byTrack.get(t.id);
    if (h && (!latest || h.last_played_at >= latest.h.last_played_at)) latest = { h, index }; // 같은 시각이면 뒤 CD
  });
  if (!latest) return null;
  const { h, index } = latest;
  const finished = h.duration_sec > 0 && h.position_sec >= h.duration_sec - END_MARGIN_SEC;
  if (finished) {
    // 이 파일을 다 들었으면 다음 CD 처음부터, 마지막 CD 였으면 처음부터
    if (index + 1 < set.tracks.length) return { track: set.tracks[index + 1].id, label: set.tracks[index + 1].label, position: 0, duration: 0, next: true };
    return null;
  }
  if (h.position_sec < RESUME_MIN_SEC && index === 0) return null;
  return { track: set.tracks[index].id, label: set.tracks[index].label, position: Math.floor(h.position_sec), duration: Math.floor(h.duration_sec) };
}
