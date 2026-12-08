import { describe, it, expect } from 'vitest';
import { groupSets } from '../src/lib/audio-search.js';

describe('검색 결과 묶기', () => {
  it('같은 세트의 CD 를 한 결과로, 파트 순서대로', () => {
    const sets = groupSets([
      { track_id: 'a1', title: 'The Doll People', folder: '', set_key: '|the doll people', part_no: 1 },
      { track_id: 'a2', title: 'The Doll People', folder: '', set_key: '|the doll people', part_no: 2 },
      { track_id: 'b', title: 'Wonder', folder: 'Books/Pal', set_key: 'books pal|wonder', part_no: 0 },
    ]);
    expect(sets).toHaveLength(2);
    expect(sets[0]).toEqual({ id: 'a1', title: 'The Doll People', folder: '', tracks: [{ id: 'a1', part: 1, label: 'CD1' }, { id: 'a2', part: 2, label: 'CD2' }] });
    expect(sets[1].folder).toBe('Pal');
    expect(JSON.stringify(sets)).not.toContain('.mp3');
  });
});
