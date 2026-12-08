import { describe, it, expect } from 'vitest';
import { makeStreamToken, readStreamToken, STREAM_TTL_SEC } from '../src/lib/stream-token.js';

const S = 'secret-key';
const P = { audioId: 7, sessionId: 3, memberId: 9 };

describe('임시 재생 토큰', () => {
  it('정상 토큰은 내용이 그대로', async () => {
    const t = await makeStreamToken(S, P);
    expect(await readStreamToken(S, t)).toMatchObject({ a: 7, s: 3, m: 9 });
  });
  it('10분이 지나면 무효', async () => {
    const t0 = Date.now();
    const t = await makeStreamToken(S, P, t0);
    expect(await readStreamToken(S, t, t0 + (STREAM_TTL_SEC - 5) * 1000)).not.toBeNull();
    expect(await readStreamToken(S, t, t0 + (STREAM_TTL_SEC + 5) * 1000)).toBeNull();
  });
  it('다른 비밀키·내용 변조·형식 오류는 무효', async () => {
    const t = await makeStreamToken(S, P);
    expect(await readStreamToken('other', t)).toBeNull();
    const [body, sig] = t.split('.');
    const forged = btoa(JSON.stringify({ a: 1, s: 3, m: 9, e: 9e9 })).replace(/=+$/, '');
    expect(await readStreamToken(S, `${forged}.${sig}`)).toBeNull();
    expect(await readStreamToken(S, body)).toBeNull();
    expect(await readStreamToken(S, '')).toBeNull();
  });
  it('토큰에 R2 키가 들어가지 않는다', async () => {
    const t = await makeStreamToken(S, P);
    expect(atob(t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('mp3');
  });
});
