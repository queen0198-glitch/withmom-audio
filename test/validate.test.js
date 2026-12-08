import { describe, it, expect } from 'vitest';
import { checkBranchCode, cleanAreas, checkAreas, checkLoginId, checkPassword, tempPassword } from '../src/lib/validate.js';

describe('입력 검사', () => {
  it('지점 코드', () => {
    expect(checkBranchCode('anyang')).toBeNull();
    expect(checkBranchCode('uiwang-gwacheon')).toBeNull();
    for (const bad of ['A', 'Anyang', 'an yang', '-anyang', 'anyang-', '안양', 'admin', 'api']) expect(checkBranchCode(bad)).not.toBeNull();
  });
  it('구분 정리: 공백 제거, 중복 제거, 쉼표/가운뎃점 구분', () => {
    expect(cleanAreas(' 의왕, 과천 ,의왕')).toEqual(['의왕', '과천']);
    expect(cleanAreas('안양·군포')).toEqual(['안양', '군포']);
    expect(cleanAreas(['a', '', 'b'])).toEqual(['a', 'b']);
    expect(checkAreas(Array.from({ length: 11 }, (_, i) => `g${i}`))).not.toBeNull();
  });
  it('아이디/비밀번호', () => {
    expect(checkLoginId('choi0198')).toBeNull();
    expect(checkLoginId('ab')).not.toBeNull();
    expect(checkPassword('abcd1234')).toBeNull();
    expect(checkPassword('abcdefgh')).not.toBeNull();
    expect(checkPassword('1234567')).not.toBeNull();
  });
  it('임시 비밀번호는 규칙을 통과하고 매번 다르다', () => {
    const set = new Set();
    for (let i = 0; i < 200; i++) { const p = tempPassword(); expect(checkPassword(p)).toBeNull(); set.add(p); }
    expect(set.size).toBe(200);
  });
});
