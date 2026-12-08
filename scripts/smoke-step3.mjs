// 3단계 통합 점검(회원 관리). wrangler dev(로컬 D1) 실행 중일 때.
import { client, checker } from './smoke-lib.mjs';
const { check, done } = checker();
const PW = 'local-dev-only-1234';
const B = 'uiwang-gwacheon';
const api = `/api/branch/${B}`;
const n = String(Date.now()).slice(-4);

const mgr = client('10.2.0.1');
check('의왕과천 관리자 로그인', (await mgr('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: B } })).status === 200);

// PIN 추천
let r = await mgr(`${api}/pin-suggest?initials=lyh`);
check('PIN 번호 추천', r.status === 200 && /^LYH\d{4}$/.test(r.data.pin), r.data.pin);
const pin = r.data.pin;

// 등록 검사
const base = { name: '이영희', phone: '01098765432', area: '과천', pin: pin.toLowerCase(), memo: '테스트' };
check('구분 없으면 거부', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, area: '' } })).status === 400);
check('없는 구분 거부', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, area: '서울' } })).status === 400);
check('잘못된 연락처 거부', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, phone: '12' } })).status === 400);
check('잘못된 PIN 거부', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, pin: 'L1234' } })).status === 400);
check('이미 쓰는 PIN 거부(HGD1234)', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, pin: 'HGD1234' } })).status === 409);

r = await mgr(`${api}/members`, { method: 'POST', body: base });
check('회원 등록(이름·연락처·구분·PIN)', r.status === 200 && r.data.member.pin === pin && r.data.member.phone === '010-9876-5432' && r.data.member.area === '과천', JSON.stringify(r.data.member || r.data));
const id = r.data.member.id;

// 목록·검색·필터
r = await mgr(`${api}/members?area=과천`);
check('과천 필터에 보임', r.data.members.some((m) => m.id === id) && r.data.members.every((m) => m.area === '과천'));
r = await mgr(`${api}/members?area=의왕`);
check('의왕 필터에는 안 보임', !r.data.members.some((m) => m.id === id));
check('이름 검색', (await mgr(`${api}/members?q=${encodeURIComponent('영희')}`)).data.members.some((m) => m.id === id));
check('PIN 검색(소문자)', (await mgr(`${api}/members?q=${pin.toLowerCase()}`)).data.members.some((m) => m.id === id));
check('연락처 검색', (await mgr(`${api}/members?q=9876`)).data.members.some((m) => m.id === id));
check('목록에 PIN 원문 표시', (await mgr(`${api}/members?q=${pin}`)).data.members[0].pin === pin);

// 등록한 회원 로그인
const phone = client('10.2.0.2');
check('새 회원 로그인', (await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin } })).status === 200);
const me = await phone('/api/member/me');
check('이름·지점·구분 표시', me.data.name === '이영희' && me.data.area === '과천' && me.data.branch.name === '의왕과천점');

// 수정: 이름만 → 로그인 유지
r = await mgr(`${api}/members/${id}`, { method: 'PUT', body: { name: '이영희B', area: '의왕' } });
check('이름·구분 수정', r.status === 200 && r.data.member.name === '이영희B' && r.data.member.area === '의왕' && !r.data.pin_changed);
check('PIN 안 바꾸면 로그인 유지', (await phone('/api/member/me')).status === 200);

// 수정: PIN 변경 → 로그아웃, 새 PIN 로그인
const newPin = `LYH${(Number(pin.slice(-4)) % 9000) + 1000 === Number(pin.slice(-4)) ? '0000' : '0001'}`;
check('다른 회원 PIN 으로 변경 거부', (await mgr(`${api}/members/${id}`, { method: 'PUT', body: { pin: 'KGC5678' } })).status === 409);
r = await mgr(`${api}/members/${id}`, { method: 'PUT', body: { pin: newPin } });
check('PIN 변경', r.status === 200 && r.data.pin_changed && r.data.member.pin === newPin, r.data.message);
check('PIN 변경 후 회원 로그아웃', (await phone('/api/member/me')).status === 401);
check('옛 PIN 로그인 불가', (await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin } })).status === 401);
check('새 PIN 로그인', (await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin: newPin } })).status === 200);

// 탈퇴 → 로그아웃, 탈퇴 목록, 로그인 불가, 복구
check('탈퇴', (await mgr(`${api}/members/${id}/leave`, { method: 'POST' })).status === 200);
check('탈퇴하면 바로 로그아웃', (await phone('/api/member/me')).status === 401);
check('탈퇴 회원 로그인 불가', (await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin: newPin } })).status === 401);
check('이용 중 목록에서 빠짐', !(await mgr(`${api}/members`)).data.members.some((m) => m.id === id));
check('탈퇴 목록에 보임', (await mgr(`${api}/members?status=left`)).data.members.some((m) => m.id === id && m.left_at));
check('탈퇴 회원 PIN 은 재사용 불가', (await mgr(`${api}/members`, { method: 'POST', body: { ...base, pin: newPin } })).status === 409);
check('지점 관리자는 완전 삭제 불가', (await mgr(`${api}/members/${id}`, { method: 'DELETE' })).status === 403);
check('복구', (await mgr(`${api}/members/${id}/restore`, { method: 'POST' })).status === 200);
check('복구 후 같은 PIN 로그인', (await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin: newPin } })).status === 200);

// 지점 격리
const other = client('10.2.0.3');
await other('/api/admin/login', { method: 'POST', body: { login_id: 'test-admin', password: PW, branch_code: 'test-branch' } });
check('다른 지점 관리자: 의왕과천 회원 목록 403', (await other(`${api}/members`)).status === 403);
check('다른 지점 관리자: 회원 수정 403', (await other(`${api}/members/${id}`, { method: 'PUT', body: { name: 'x' } })).status === 403);
check('다른 지점 주소로 의왕과천 회원 수정 불가(404)', (await other(`/api/branch/test-branch/members/${id}`, { method: 'PUT', body: { name: 'x' } })).status === 404);
check('다른 지점 주소로 탈퇴 불가(404)', (await other(`/api/branch/test-branch/members/${id}/leave`, { method: 'POST' })).status === 404);
check('로그인 안 하면 401', (await client('10.2.0.9')(`${api}/members`)).status === 401);

// 통합관리자: 완전 삭제
const sup = client('10.2.0.4');
await sup('/api/admin/login', { method: 'POST', body: { login_id: 'choi0198', password: PW } });
check('통합관리자도 지점 회원 목록 조회', (await sup(`${api}/members`)).status === 200);
check('이용 중 회원은 완전 삭제 거부', (await sup(`${api}/members/${id}`, { method: 'DELETE' })).status === 409);
await sup(`${api}/members/${id}/leave`, { method: 'POST' });
check('탈퇴 회원 완전 삭제', (await sup(`${api}/members/${id}`, { method: 'DELETE' })).status === 200);
check('삭제 후 목록에 없음', !(await sup(`${api}/members?status=left`)).data.members.some((m) => m.id === id));

done();
