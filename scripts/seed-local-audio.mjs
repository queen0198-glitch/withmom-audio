// 로컬 개발용 샘플 음원을 "로컬 R2 시뮬레이터"에만 넣는다.
// 실제 Cloudflare R2(원격)에는 절대 쓰지 않는다: 항상 --local 을 붙인다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BUCKET = 'withmom-my-audio-book';
const keys = readFileSync('fixtures/r2-keys.txt', 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
mkdirSync('samples', { recursive: true });

keys.forEach((key, i) => {
  const file = join('samples', `sample-${i}.mp3`);
  // 30초짜리 사인파(곡마다 음 높이를 다르게)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=${300 + i * 60}:duration=30`, '-ac', '1', '-b:a', '64k', file]);
  execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--content-type', 'audio/mpeg', '--local'], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log('로컬 R2 저장:', key);
});
