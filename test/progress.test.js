import { describe, it, expect } from 'vitest';
import { pickResume } from '../src/lib/progress.js';

const set = { tracks: [{ id: 'c1', label: 'CD1' }, { id: 'c2', label: 'CD2' }, { id: 'c3', label: 'CD3' }] };
const h = (position_sec, duration_sec, last_played_at) => ({ position_sec, duration_sec, last_played_at });

describe('이어듣기 지점 고르기', () => {
  it('기록 없으면 처음부터', () => expect(pickResume(set, new Map())).toBeNull());
  it('가장 최근에 들은 CD 의 위치', () => {
    const m = new Map([['c1', h(100, 600, '2026-12-01 10:00:00')], ['c2', h(250.7, 600, '2026-12-02 10:00:00')]]);
    expect(pickResume(set, m)).toEqual({ track: 'c2', label: 'CD2', position: 250, duration: 600 });
  });
  it('CD 를 끝까지 들었으면 다음 CD 처음부터', () => {
    const m = new Map([['c2', h(598, 600, '2026-12-02 10:00:00')]]);
    expect(pickResume(set, m)).toMatchObject({ track: 'c3', position: 0, next: true });
  });
  it('마지막 CD 까지 다 들었으면 처음부터', () => {
    expect(pickResume(set, new Map([['c3', h(600, 600, '2026-12-03 10:00:00')]]))).toBeNull();
  });
  it('첫 CD 를 몇 초만 들었으면 처음부터', () => {
    expect(pickResume(set, new Map([['c1', h(3, 600, '2026-12-03 10:00:00')]]))).toBeNull();
  });
});
