import { describe, it, expect } from 'vitest';
import { suggestInitials } from '../public/js/initials.js';

describe('영문 약자 추천', () => {
  it.each([
    ['홍길동', 'HGD'], ['김과천', 'KGC'], ['이영희', 'LYH'], ['박지성', 'PJS'], ['최유진', 'CYJ'],
    ['정우성', 'JUS'], ['오은영', 'OEY'], ['남궁민수', 'NGMS'], [' 김 민 ', 'KM'], ['Anna', 'ANNA'], ['', ''],
  ])('%s → %s', (name, out) => expect(suggestInitials(name)).toBe(out));
});
