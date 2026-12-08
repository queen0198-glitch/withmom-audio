// 내 컴퓨터에서 바로 시연하기: npm run demo
//  - 로컬 전용(가상 D1·R2). 실제 Cloudflare 계정·R2 에는 접근하지 않는다.
//  - 처음부터 다시: npm run demo -- --reset
import { existsSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { wrangler, wranglerLive } from './wrangler-local.mjs';

const say = (s) => console.log(`\n▶ ${s}`);
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) { console.error(`Node.js 20 이상이 필요합니다. (지금: ${process.versions.node}) https://nodejs.org 에서 LTS 를 설치하세요.`); process.exit(1); }
if (!existsSync('node_modules/wrangler')) { console.error('먼저 npm install 을 실행하세요.'); process.exit(1); }

if (process.argv.includes('--reset')) {
  say('로컬 데이터 초기화');
  rmSync('.wrangler/state', { recursive: true, force: true });
}

// 1) 로컬 비밀값(.dev.vars) — 없을 때만 만든다
const DEMO_PW = 'local-dev-only-1234';
if (!existsSync('.dev.vars')) {
  say('로컬 비밀값 파일(.dev.vars) 만들기');
  writeFileSync('.dev.vars', [
    `PIN_PEPPER=${randomBytes(32).toString('hex')}`,
    `PIN_ENC_KEY=${randomBytes(32).toString('base64')}`,
    `STREAM_SIGN_KEY=${randomBytes(32).toString('hex')}`,
    'SUPER_ADMIN_ID=choi0198',
    `SUPER_ADMIN_INITIAL_PASSWORD=${DEMO_PW}`,
  ].join('\n') + '\n');
}
const vars = Object.fromEntries(readFileSync('.dev.vars', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

// 2) 로컬 DB 준비 + 테스트 계정
say('로컬 데이터베이스 준비');
wrangler(['d1', 'migrations', 'apply', 'DB', '--local']);
await import('./seed-local-dev.mjs');

// 3) 샘플 음원 (ffmpeg 가 있을 때만, 처음 한 번)
const marker = '.wrangler/state/.demo-audio';
let hasFfmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { hasFfmpeg = false; }
if (!existsSync(marker)) {
  if (hasFfmpeg) {
    say('샘플 음원 만들기 (로컬 가상 저장소에만)');
    await import('./seed-local-audio.mjs');
    writeFileSync(marker, 'ok');
  } else {
    say('ffmpeg 가 없어 샘플 음원은 건너뜁니다. (음원 단계 전까지는 없어도 됩니다)');
  }
}

const URL = 'http://localhost:8787';
console.log(`
==================== 위드맘 오디오북 로컬 시연 ====================
 통합관리     ${URL}/admin/
   아이디 choi0198 / 비밀번호 ${vars.SUPER_ADMIN_INITIAL_PASSWORD || '(.dev.vars 의 SUPER_ADMIN_INITIAL_PASSWORD)'}
 의왕과천점 관리자  ${URL}/a/uiwang-gwacheon/
   아이디 uwgc-admin / 비밀번호 ${DEMO_PW}
 의왕과천점 회원    ${URL}/b/uiwang-gwacheon/
   PIN  HGD1234 (홍길동·의왕)   KGC5678 (김과천·과천)
 테스트지점 관리자  ${URL}/a/test-branch/   test-admin / ${DEMO_PW}

 * 내 컴퓨터 안의 가상 데이터베이스만 씁니다. 실제 서비스와 무관합니다.
 * 중복 로그인 시험: 같은 PIN 으로 다른 브라우저(또는 시크릿 창)에서 로그인해 보세요.
 * 끝내려면 이 창에서 Ctrl + C
===================================================================
`);

// 4) 서버 실행
const dev = wranglerLive(['dev', '--port', '8787', '--ip', '127.0.0.1']);
dev.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => dev.kill('SIGINT'));
