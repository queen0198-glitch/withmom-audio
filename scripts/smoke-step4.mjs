// 4단계 통합 점검(R2 목록·검색). wrangler dev(로컬 D1·로컬 R2) 실행 중일 때. 샘플 음원(npm run seed:audio) 필요.
import { client, checker } from './smoke-lib.mjs';
import { wrangler } from './wrangler-local.mjs';
const { check, done } = checker();
const PW = 'local-dev-only-1234';
const B = 'uiwang-gwacheon';

const sup = client('10.3.0.1');
await sup('/api/admin/login', { method: 'POST', body: { login_id: 'choi0198', password: PW } });
let r = await sup('/api/super/audio/sync', { method: 'POST' });
check('R2 목록 새로고침(로컬)', r.status === 200 && r.data.total >= 7, JSON.stringify(r.data));
r = await sup('/api/super/audio/status');
check('세트 5개·파일 7개 이상', r.data.sets >= 5 && r.data.files >= 7, JSON.stringify(r.data));

const mgr = client('10.3.0.2');
await mgr('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: B } });
check('지점 관리자는 새로고침 불가', (await mgr('/api/super/audio/sync', { method: 'POST' })).status === 403);

check('로그인 안 한 회원 검색 401', (await client('10.3.0.9')('/api/member/search?q=doll')).status === 401);
const m = client('10.3.0.3');
await m('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });

const search = async (q) => (await m(`/api/member/search?q=${encodeURIComponent(q)}`)).data.sets;
let s = await search('DOLL');
check('대문자 검색 DOLL → The Doll People 1세트, CD1·CD2', s.length === 1 && s[0].title === 'The Doll People' && s[0].tracks.map((t) => t.label).join() === 'CD1,CD2');
check('소문자 검색 doll 도 같은 결과', JSON.stringify(await search('doll')) === JSON.stringify(s));
check('섞인 대소문자 dOlL pEoPlE', (await search('dOlL pEoPlE')).length === 1);
s = await search('magic');
check('magic → 제목·폴더(Magic Tree House) 모두 검색', s.length === 2 && s.some((x) => x.title === 'Dinosaurs Before Dark' && x.folder === 'Magic Tree House'));
check('단어 여러 개는 모두 포함(frog toad)', (await search('frog toad')).length === 1);
check('기호 무시(Frog & Toad!)', (await search('Frog & Toad!')).length === 1);
check('부분 일치(princ)', (await search('princ')).length === 1);
check('없는 제목 0건', (await search('zzzz')).length === 0);
check('% 같은 특수문자도 안전', (await m('/api/member/search?q=%25')).status === 200);
const raw = JSON.stringify(await search('a'));
check('응답에 R2 키·파일명 없음(.mp3, #01)', !raw.includes('.mp3') && !raw.includes('#0') && !raw.includes('"key"'));

// R2 에서 파일이 사라지면 검색에서 빠진다 (로컬 R2 에서만 시험)
const KEY = '#02_Frog and Toad Are Friends.mp3';
wrangler(['r2', 'object', 'get', `withmom-my-audio-book/${KEY}`, '--file', '.wrangler/frog.tmp', '--local']);
wrangler(['r2', 'object', 'delete', `withmom-my-audio-book/${KEY}`, '--local']);
r = await sup('/api/super/audio/sync', { method: 'POST' });
check('사라진 파일 감지', r.data.removed === 1, JSON.stringify(r.data));
check('사라진 파일은 검색 제외', (await search('frog')).length === 0);
wrangler(['r2', 'object', 'put', `withmom-my-audio-book/${KEY}`, '--file', '.wrangler/frog.tmp', '--content-type', 'audio/mpeg', '--local']);
r = await sup('/api/super/audio/sync', { method: 'POST' });
check('다시 생기면 검색 복귀', (await search('frog')).length === 1);

done();
