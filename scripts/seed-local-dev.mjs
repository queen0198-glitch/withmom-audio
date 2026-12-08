// 로컬 개발용 테스트 계정을 "로컬 D1"에만 만든다(원격 D1 사용 금지: 항상 --local).
//   지점 관리자: uwgc-admin / local-dev-only-1234 (의왕과천점)
//   회원: 홍길동(의왕) HGD1234, 김과천(과천) KGC5678
//   다른 지점(격리 테스트용): test-branch, 관리자 test-admin / local-dev-only-1234
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { hashPassword, hmacHex, aesEncrypt } from '../src/lib/crypto.js';

const vars = Object.fromEntries(readFileSync('.dev.vars', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const pw = await hashPassword('local-dev-only-1234');

const sql = [];
sql.push(`INSERT OR IGNORE INTO branches (code, name, areas) VALUES ('test-branch', '테스트지점', '[]');`);
sql.push(`INSERT OR IGNORE INTO admins (branch_id, role, login_id, pw_hash, name) SELECT id, 'manager', 'uwgc-admin', ${q(pw)}, '의왕과천 관리자' FROM branches WHERE code = 'uiwang-gwacheon';`);
sql.push(`INSERT OR IGNORE INTO admins (branch_id, role, login_id, pw_hash, name) SELECT id, 'manager', 'test-admin', ${q(pw)}, '테스트 관리자' FROM branches WHERE code = 'test-branch';`);

const run = (args) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
run(['--command', sql.join('\n')]);

const ids = JSON.parse(run(['--json', '--command', "SELECT id, code FROM branches"]))[0].results;
const idOf = (code) => ids.find((b) => b.code === code).id;

const members = [
  ['uiwang-gwacheon', '의왕', '홍길동', '010-1111-2222', 'HGD1234'],
  ['uiwang-gwacheon', '과천', '김과천', '010-3333-4444', 'KGC5678'],
  ['test-branch', '', '테스트회원', '010-5555-6666', 'TST0001'],
];
const msql = [];
for (const [code, area, name, phone, pin] of members) {
  const bid = idOf(code);
  msql.push(`INSERT OR IGNORE INTO members (branch_id, area, name, phone, initials, pin_lookup, pin_enc) VALUES (${bid}, ${q(area)}, ${q(name)}, ${q(phone)}, ${q(pin.replace(/[0-9]/g, ''))}, ${q(await hmacHex(vars.PIN_PEPPER, `${bid}:${pin}`))}, ${q(await aesEncrypt(vars.PIN_ENC_KEY, pin))});`);
}
run(['--command', msql.join('\n')]);
console.log('로컬 D1 테스트 데이터 준비 완료');
