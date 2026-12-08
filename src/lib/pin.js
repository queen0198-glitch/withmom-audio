import { hmacHex } from './crypto.js';

// PIN = 이름 영문 약자(대문자 2~4자) + 숫자 4자리. 예: HGD1234
export const PIN_RE = /^[A-Z]{2,4}[0-9]{4}$/;

// 대소문자·공백·하이픈 무시
export function normalizePin(input) {
  return String(input ?? '').toUpperCase().replace(/[\s-]+/g, '');
}

export function isValidPin(pin) {
  return PIN_RE.test(pin);
}

export function pinLookup(env, branchId, pin) {
  return hmacHex(env.PIN_PEPPER, `${branchId}:${pin}`);
}
