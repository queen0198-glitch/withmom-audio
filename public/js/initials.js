// 한글 이름 → 영문 약자 추천 (예: 홍길동 → HGD, 김과천 → KGC). 관리자가 고칠 수 있는 "추천값"일 뿐이다.
const SURNAME = {
  김: 'K', 이: 'L', 박: 'P', 최: 'C', 정: 'J', 강: 'K', 조: 'J', 윤: 'Y', 장: 'J', 임: 'L', 한: 'H', 오: 'O', 서: 'S',
  신: 'S', 권: 'K', 황: 'H', 안: 'A', 송: 'S', 류: 'R', 유: 'Y', 전: 'J', 홍: 'H', 고: 'K', 문: 'M', 양: 'Y', 손: 'S',
  배: 'B', 백: 'B', 허: 'H', 노: 'N', 남: 'N', 심: 'S', 하: 'H', 곽: 'K', 성: 'S', 차: 'C', 주: 'J', 우: 'W', 구: 'K',
  민: 'M', 나: 'N', 진: 'J', 지: 'J', 엄: 'U', 채: 'C', 원: 'W', 천: 'C', 방: 'B', 공: 'K', 현: 'H', 함: 'H', 변: 'B',
  염: 'Y', 여: 'Y', 추: 'C', 도: 'D', 소: 'S', 석: 'S', 선: 'S', 설: 'S', 마: 'M', 길: 'G', 연: 'Y', 위: 'W', 표: 'P',
  명: 'M', 기: 'K', 반: 'B', 왕: 'W', 금: 'K', 옥: 'O', 육: 'Y', 인: 'I', 맹: 'M', 제: 'J', 모: 'M', 탁: 'T', 국: 'K',
  어: 'E', 은: 'E', 편: 'P', 용: 'Y', 예: 'Y', 경: 'K', 봉: 'B', 사: 'S', 부: 'B', 가: 'K', 복: 'B', 태: 'T', 목: 'M',
};
// 초성 19개 (ㅇ 은 모음으로 정한다)
const CHO = ['G', 'K', 'N', 'D', 'D', 'R', 'M', 'B', 'B', 'S', 'S', '', 'J', 'J', 'C', 'K', 'T', 'P', 'H'];
// 중성 21개의 첫 글자 (ㅇ 초성일 때 사용)
const JUNG = ['A', 'A', 'Y', 'Y', 'E', 'E', 'Y', 'Y', 'O', 'W', 'W', 'O', 'Y', 'U', 'W', 'W', 'W', 'Y', 'E', 'U', 'I'];

function syllableInitial(ch) {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return /[A-Za-z]/.test(ch) ? ch.toUpperCase() : '';
  const cho = Math.floor(code / 588);
  const jung = Math.floor((code % 588) / 28);
  return CHO[cho] || JUNG[jung];
}

export function suggestInitials(name) {
  const s = String(name || '').replace(/\s+/g, '');
  if (!s) return '';
  if (/^[A-Za-z]+$/.test(s)) return s.slice(0, 4).toUpperCase(); // 영문 이름은 앞 글자
  const chars = [...s];
  let out = SURNAME[chars[0]] || syllableInitial(chars[0]);
  for (const ch of chars.slice(1)) out += syllableInitial(ch);
  return out.slice(0, 4);
}
