import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, aesEncrypt, aesDecrypt, hmacHex, safeEqual } from '../src/lib/crypto.js';
import { normalizePin, isValidPin } from '../src/lib/pin.js';

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

describe('비밀번호 해시', () => {
  it('맞는 비밀번호만 통과', async () => {
    const h = await hashPassword('secret-1');
    expect(h.startsWith('pbkdf2$100000$')).toBe(true);
    expect(await verifyPassword('secret-1', h)).toBe(true);
    expect(await verifyPassword('secret-2', h)).toBe(false);
    expect(await verifyPassword('secret-1', 'garbage')).toBe(false);
  });
  it('같은 비밀번호도 salt 가 달라 해시가 다르다', async () => {
    expect(await hashPassword('a')).not.toBe(await hashPassword('a'));
  });
});

describe('PIN', () => {
  it('대소문자·공백·하이픈을 무시하고 대문자로 맞춘다', () => {
    expect(normalizePin(' hgd 1234 ')).toBe('HGD1234');
    expect(normalizePin('Hgd-1234')).toBe('HGD1234');
  });
  it('형식: 영문 2~4자 + 숫자 4자리', () => {
    for (const ok of ['HG1234', 'HGD1234', 'ABCD0000']) expect(isValidPin(ok)).toBe(true);
    for (const bad of ['H1234', 'ABCDE1234', 'HGD123', 'HGD12345', '1234HGD', '홍길동1234', '']) expect(isValidPin(bad)).toBe(false);
  });
  it('관리자 열람용 암호화는 복호화하면 원문, 매번 다른 암호문', async () => {
    const a = await aesEncrypt(KEY, 'HGD1234');
    const b = await aesEncrypt(KEY, 'HGD1234');
    expect(a).not.toBe(b);
    expect(a).not.toContain('HGD1234');
    expect(await aesDecrypt(KEY, a)).toBe('HGD1234');
  });
  it('조회용 HMAC 은 지점이 다르면 값이 다르다', async () => {
    expect(await hmacHex('pepper', '1:HGD1234')).not.toBe(await hmacHex('pepper', '2:HGD1234'));
  });
  it('safeEqual', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
