// 음원 검색: 대소문자·기호 무시, 단어마다 부분 일치(AND). 결과는 세트(CD1, CD2…)로 묶는다.
// 응답에는 R2 키·원본 파일명을 넣지 않는다(정리된 제목과 track_id 만).
import { queryWords, partLabel } from './normalize.js';

const likeEscape = (w) => w.replace(/[\\%_]/g, (ch) => '\\' + ch);

export async function searchAudio(db, q, limitSets = 50) {
  const words = queryWords(q);
  if (!words.length) return [];
  const where = words.map(() => "search_text LIKE ? ESCAPE '\\'").join(' AND ');
  const { results } = await db.prepare(
    `SELECT track_id, title, folder, set_key, part_no FROM audio_files
      WHERE missing = 0 AND ${where}
      ORDER BY norm_title, set_key, part_no LIMIT 500`
  ).bind(...words.map((w) => `%${likeEscape(w)}%`)).all();
  return groupSets(results).slice(0, limitSets);
}

export function groupSets(rows) {
  const sets = new Map();
  for (const r of rows) {
    if (!sets.has(r.set_key)) {
      sets.set(r.set_key, { title: r.title, folder: r.folder.split('/').pop() || '', tracks: [] });
    }
    sets.get(r.set_key).tracks.push({ id: r.track_id, part: r.part_no, label: partLabel(r.part_no) });
  }
  return [...sets.values()].map((s) => ({ ...s, id: s.tracks[0].id }));
}
