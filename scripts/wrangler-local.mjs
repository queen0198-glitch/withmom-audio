// 셸 없이 프로젝트에 설치된 wrangler 를 실행한다(Windows/Mac/Linux 공통).
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

export function wrangler(args, { quiet = true } = {}) {
  return execFileSync(process.execPath, [BIN, ...args], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', quiet ? 'pipe' : 'inherit'],
  });
}

export function wranglerLive(args) {
  return spawn(process.execPath, [BIN, ...args], { cwd: ROOT, stdio: 'inherit' });
}
