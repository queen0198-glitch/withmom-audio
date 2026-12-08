// 입력 검사. 오류면 한국어 메시지 문자열, 통과면 null.
export const CODE_RE = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
export const LOGIN_ID_RE = /^[A-Za-z0-9._-]{4,30}$/;
export const RESERVED_CODES = new Set(['admin', 'api', 'manifest', 'brand', 'js', 'a', 'b']);

export function checkBranchCode(code) {
  if (!CODE_RE.test(code)) return '지점 코드는 영문 소문자·숫자·- 로 2~40자여야 합니다. (예: anyang)';
  if (RESERVED_CODES.has(code)) return '사용할 수 없는 지점 코드입니다.';
  return null;
}
export function checkName(name, label = '이름', max = 30) {
  if (!name || name.length > max) return `${label}은(는) 1~${max}자로 입력해 주세요.`;
  return null;
}
export function cleanAreas(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[,·\n]/);
  const out = [];
  for (const raw of list) {
    const a = String(raw).trim();
    if (a && !out.includes(a)) out.push(a);
  }
  return out;
}
export function checkAreas(areas) {
  if (areas.length > 10) return '구분은 10개까지 넣을 수 있습니다.';
  if (areas.some((a) => a.length > 10)) return '구분 이름은 10자 이내로 입력해 주세요.';
  return null;
}
export function checkLoginId(id) {
  return LOGIN_ID_RE.test(id) ? null : '아이디는 영문·숫자·._- 로 4~30자여야 합니다.';
}
export function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100) return '비밀번호는 8자 이상으로 입력해 주세요.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return '비밀번호에는 영문과 숫자를 모두 넣어 주세요.';
  return null;
}

// 읽기 쉬운 임시 비밀번호 (헷갈리는 글자 제외), 영문+숫자 보장
export function tempPassword(len = 10) {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = letters + digits;
  const r = crypto.getRandomValues(new Uint32Array(len));
  let s = '';
  for (let i = 0; i < len; i++) s += all[r[i] % all.length];
  return letters[r[0] % letters.length] + s.slice(1, -1) + digits[r[len - 1] % digits.length];
}

// 연락처: 숫자만 9~11자리 → 010-1234-5678 형태로 맞춘다. 잘못되면 null.
export function normalizePhone(input) {
  const d = String(input || '').replace(/[^0-9]/g, '');
  if (d.length < 9 || d.length > 11) return null;
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return d.startsWith('02') ? `02-${d.slice(2, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
}
