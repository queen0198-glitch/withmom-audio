// R2 파일명 → 화면 제목·검색어·파트 번호
//   "#01_The Magic School Bus_Plants Seeds.mp3"        → The Magic School Bus Plants Seeds
//   "#1. The Doll People cd1.mp3"                      → The Doll People (CD1)
//   "Magic Tree House/#03 Dinosaurs Before Dark CD 2.mp3" → Dinosaurs Before Dark (CD2), 폴더: Magic Tree House
export const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|flac)$/i;

const PART_RE = /[\s_\-.()[\]]*(?:cd|disc|disk|part|pt)[\s_\-.]*0*(\d{1,3})[\s)\]]*$/i;
const LEAD_RE = /^\s*(?:#\s*\d+|\d+\s*[._)\-]|0\d+\s+(?=\D))[\s._\-)]*/; // "#01", "12.", "03_", "01 " (앞자리 0)

// 검색용 정규화: 소문자, _-. 및 특수문자 → 공백, 연속 공백 1개
export function normText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[_\-.,·/\\]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseKey(key) {
  const parts = String(key).split('/');
  const file = parts.pop();
  const folder = parts.join('/');
  let base = file.replace(AUDIO_EXT, '');
  let partNo = 0;
  const pm = base.match(PART_RE);
  if (pm) { partNo = Number(pm[1]); base = base.slice(0, pm.index); }
  base = base.replace(LEAD_RE, '');
  const title = base.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || file.replace(AUDIO_EXT, '');
  const normTitle = normText(title);
  const normFolder = normText(folder.split('/').pop() || '');
  return {
    title,
    folder,
    part_no: partNo,
    norm_title: normTitle,
    set_key: `${normText(folder)}|${normTitle}`, // 같은 폴더·같은 제목 = 한 세트(CD1, CD2…)
    search_text: [normTitle, normFolder].filter(Boolean).join(' '),
  };
}

// 검색어 → 단어 목록 (모두 포함해야 결과)
export function queryWords(q) {
  return normText(q).split(' ').filter(Boolean).slice(0, 6);
}

export const partLabel = (n) => (n > 0 ? `CD${n}` : '');
