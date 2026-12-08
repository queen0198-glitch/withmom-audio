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

// ---------- 이어듣기 ----------
const h = client('10.4.1.1');
await h('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });
const doll = (await h('/api/member/search?q=doll')).data.sets[0];
const [cd1, cd2] = doll.tracks.map((t) => t.id);
check('이어듣기 저장', (await h('/api/member/progress', { method: 'POST', body: { track: cd2, position: 123.4, duration: 600 } })).status === 200);
let s = (await h('/api/member/search?q=doll')).data.sets[0];
check('검색 결과에 이어듣기 위치(CD2 123초)', s.resume && s.resume.track === cd2 && s.resume.position === 123 && s.resume.label === 'CD2', JSON.stringify(s.resume));
const one = (await h(`/api/member/set/${cd1}`)).data.set;
check('플레이어용 세트 정보에도 같은 위치', one.resume?.track === cd2 && one.tracks.length === 2);
const k = client('10.4.1.2');
await k('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'KGC5678' } });
check('다른 회원에게는 내 이어듣기 위치가 안 보임', !(await k('/api/member/search?q=doll')).data.sets[0].resume);
check('잘못된 위치 거부', (await h('/api/member/progress', { method: 'POST', body: { track: cd1, position: -5 } })).status === 400);
check('없는 음원 위치 저장 404', (await h('/api/member/progress', { method: 'POST', body: { track: 'nope', position: 5, duration: 10 } })).status === 404);
// 화면 이탈 저장(sendBeacon): 같은 사이트에서 온 것만
const beacon = (headers) => h('/api/member/progress-beacon', { method: 'POST', headers: { 'x-app': undefined, 'content-type': 'text/plain', ...headers }, body: { track: cd1, position: 42, duration: 600 } });
check('beacon: 다른 사이트에서 온 요청 403', (await beacon({ 'sec-fetch-site': 'cross-site' })).status === 403);
check('beacon: 출처 정보 없으면 403', (await beacon({})).status === 403);
check('beacon: 같은 사이트 200', (await beacon({ 'sec-fetch-site': 'same-origin' })).status === 200);
s = (await h('/api/member/search?q=doll')).data.sets[0];
check('가장 최근 저장(CD1 42초)으로 이어듣기', s.resume?.track === cd1 && s.resume.position === 42);
await h('/api/member/progress', { method: 'POST', body: { track: cd2, position: 598, duration: 600 } });
check('마지막 CD 를 끝까지 들으면 처음부터', !(await h('/api/member/search?q=doll')).data.sets[0].resume);

done();
