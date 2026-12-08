import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseKey, normText, queryWords } from '../src/lib/normalize.js';

describe('R2 파일명 정리', () => {
  it.each([
    ['#01_The Magic School Bus_Plants Seeds.mp3', 'The Magic School Bus Plants Seeds', 0, 'the magic school bus plants seeds'],
    ['#1 the princess in black.mp3', 'the princess in black', 0, 'the princess in black'],
    ['#1. The Doll People cd1.mp3', 'The Doll People', 1, 'the doll people'],
    ['#1. The Doll People cd2.mp3', 'The Doll People', 2, 'the doll people'],
    ['Magic Tree House/#03 Dinosaurs Before Dark CD 1.mp3', 'Dinosaurs Before Dark', 1, 'dinosaurs before dark'],
    ['Book_Disc02.MP3', 'Book', 2, 'book'],
    ['12. Charlotte\'s Web part 3.m4a', 'Charlotte\'s Web', 3, 'charlottes web'],
    ['구름빵 CD1.mp3', '구름빵', 1, '구름빵'],
    ['Wonder (CD 10).mp3', 'Wonder', 10, 'wonder'],
    ['101 Dalmatians.mp3', '101 Dalmatians', 0, '101 dalmatians'],
    ['01 Matilda.mp3', 'Matilda', 0, 'matilda'],
  ])('%s', (key, title, part, norm) => {
    const r = parseKey(key);
    expect(r.title).toBe(title);
    expect(r.part_no).toBe(part);
    expect(r.norm_title).toBe(norm);
  });

  it('같은 제목 CD1/CD2 는 한 세트, 폴더가 다르면 다른 세트', () => {
    expect(parseKey('#1. The Doll People cd1.mp3').set_key).toBe(parseKey('#1. The Doll People cd2.mp3').set_key);
    expect(parseKey('A/x cd1.mp3').set_key).not.toBe(parseKey('B/x cd1.mp3').set_key);
  });

  it('폴더 이름도 검색된다', () => {
    expect(parseKey('Magic Tree House/#03 Dinosaurs Before Dark CD 1.mp3').search_text).toBe('dinosaurs before dark magic tree house');
  });

  it('fixtures/r2-keys.txt 전부 정리 가능', () => {
    const keys = readFileSync('fixtures/r2-keys.txt', 'utf8').split('\n').filter(Boolean);
    for (const k of keys) expect(parseKey(k).norm_title.length).toBeGreaterThan(0);
  });
});

describe('검색어', () => {
  it('대소문자·기호 무시', () => {
    expect(normText('Magic_School-BUS!')).toBe('magic school bus');
    expect(queryWords('  DOLL   people ')).toEqual(['doll', 'people']);
    expect(queryWords('Frog & Toad')).toEqual(['frog', 'toad']);
    expect(queryWords('구름빵')).toEqual(['구름빵']);
  });
});
