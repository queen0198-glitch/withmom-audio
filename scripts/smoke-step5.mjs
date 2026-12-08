// 5단계 통합 점검(보호 스트리밍). wrangler dev(로컬) 실행 중, 4단계 동기화가 된 상태에서.
import { client, checker } from './smoke-lib.mjs';
const { check, done } = checker();
const PW = 'local-dev-only-1234';
const B = 'uiwang-gwacheon';

const a = client('10.4.0.1');
await a('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });
const set = (await a('/api/member/search?q=doll')).data.sets[0];
const track = set.tracks[0].id;

let r = await a(`/api/member/play/${track}`);
check('재생 주소 발급', r.status === 200 && r.data.src.startsWith('/api/stream/'));
const src = r.data.src;
check('재생 주소에 파일명·R2 키 없음', !/mp3|doll|withmom-my-audio/i.test(decodeURIComponent(src)) && !/mp3|Doll/.test(Buffer.from(src.split('/').pop().split('.')[0], 'base64').toString()));

r = await a(src, { headers: { range: 'bytes=0-1023' } });
check('Range 요청 → 206 + Content-Range', r.status === 206 && /^bytes 0-1023\/\d+$/.test(r.headers.get('content-range')), r.headers.get('content-range'));
check('다운로드 억제 헤더', r.headers.get('content-disposition') === 'inline' && r.headers.get('cache-control') === 'private, no-store' && r.headers.get('x-content-type-options') === 'nosniff');
check('Accept-Ranges, audio/mpeg', r.headers.get('accept-ranges') === 'bytes' && r.headers.get('content-type') === 'audio/mpeg');
r = await a(src, { headers: { range: 'bytes=1000-' } });
check('열린 Range(bytes=1000-) 206', r.status === 206 && r.headers.get('content-range').startsWith('bytes 1000-'));
r = await a(src);
check('Range 없이 200 전체', r.status === 200);

check('쿠키 없이 주소만으로는 401', (await client('10.4.0.9')(src)).status === 401);
const b = client('10.4.0.2');
await b('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'KGC5678' } });
check('다른 회원이 주소를 복사해도 403', (await b(src)).status === 403);
check('위조 토큰 403', (await a('/api/stream/abc.def')).status === 403);
check('없는 음원 404', (await a('/api/member/play/nope')).status === 404);
check('로그인 안 하면 재생 주소 발급 401', (await client('10.4.0.8')(`/api/member/play/${track}`)).status === 401);

// 다른 기기 로그인 → 기존 재생 주소 즉시 무효
const a2 = client('10.4.0.3');
await a2('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });
r = await a(src, { headers: { range: 'bytes=0-1' } });
check('다른 기기 로그인 후 이전 기기 재생 401 SESSION_REPLACED', r.status === 401 && r.data.error === 'SESSION_REPLACED');
const src2 = (await a2(`/api/member/play/${track}`)).data.src;
check('새 기기는 재생 가능', (await a2(src2, { headers: { range: 'bytes=0-1' } })).status === 206);

// 탈퇴하면 즉시 재생 불가
const mgr = client('10.4.0.4');
await mgr('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: B } });
const kim = (await mgr(`/api/branch/${B}/members?q=KGC5678`)).data.members[0];
const srcB = (await b(`/api/member/play/${track}`)).data.src;
check('탈퇴 전 재생 가능', (await b(srcB, { headers: { range: 'bytes=0-1' } })).status === 206);
await mgr(`/api/branch/${B}/members/${kim.id}/leave`, { method: 'POST' });
check('탈퇴 후 같은 주소 재생 불가', (await b(srcB, { headers: { range: 'bytes=0-1' } })).status === 401);
await mgr(`/api/branch/${B}/members/${kim.id}/restore`, { method: 'POST' });

done();
