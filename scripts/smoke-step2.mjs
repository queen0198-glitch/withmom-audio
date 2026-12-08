// 2단계 통합 점검(지점·관리자 관리). wrangler dev(로컬 D1) 실행 중일 때. 사용: node scripts/smoke-step2.mjs
import { client, checker } from './smoke-lib.mjs';
const { check, done } = checker();
const PW = 'local-dev-only-1234';
const sfx = Date.now().toString(36);
const code = `anyang-${sfx}`;

const sup = client('10.1.0.1');
check('통합관리자 로그인', (await sup('/api/admin/login', { method: 'POST', body: { login_id: 'choi0198', password: PW } })).status === 200);

// 지점 추가
let r = await sup('/api/super/branches', { method: 'POST', body: { name: `안양점${sfx}`, code, areas: '안양, 군포', manager_login_id: `ay-${sfx}` } });
check('지점 추가 + 임시 비밀번호 발급', r.status === 200 && r.data.temp_password?.length === 10, r.data.message);
const tmp = r.data.temp_password;
check('같은 코드 중복 거부', (await sup('/api/super/branches', { method: 'POST', body: { name: 'x' + sfx, code, manager_login_id: `zz-${sfx}` } })).status === 409);
check('잘못된 코드 거부', (await sup('/api/super/branches', { method: 'POST', body: { name: 'y' + sfx, code: 'Bad Code', manager_login_id: `yy-${sfx}` } })).status === 400);
check('같은 관리자 아이디 중복 거부', (await sup('/api/super/branches', { method: 'POST', body: { name: 'w' + sfx, code: `w-${sfx}`, manager_login_id: `ay-${sfx}` } })).status === 409);

const list = await sup('/api/super/branches');
const b = list.data.branches.find((x) => x.code === code);
check('목록에 새 지점·구분·관리자', b && b.areas.join() === '안양,군포' && b.managers[0]?.login_id === `ay-${sfx}`);
check('목록 응답에 비밀번호 해시 없음', !JSON.stringify(list.data).includes('pbkdf2'));

// 새 지점 관리자 로그인 (임시 비밀번호)
const m = client('10.1.0.2');
check('새 지점 관리자 로그인', (await m('/api/admin/login', { method: 'POST', body: { login_id: `ay-${sfx}`, password: tmp, branch_code: code } })).status === 200);
check('새 지점 관리자: 자기 지점 접근', (await m(`/api/branch/${code}/info`)).status === 200);
check('새 지점 관리자: 의왕과천점 접근 403', (await m('/api/branch/uiwang-gwacheon/info')).status === 403);
check('지점 관리자는 지점 추가 불가', (await m('/api/super/branches', { method: 'POST', body: { name: 'q', code: 'qq', manager_login_id: 'qqqq' } })).status === 403);
check('새 바로가기 manifest', (await m(`/manifest/a/${code}.webmanifest`)).data.start_url === `/a/${code}/`);

// 비밀번호 변경
check('약한 비밀번호 거부', (await m('/api/admin/password', { method: 'POST', body: { current_password: tmp, new_password: 'aaaaaaaa' } })).status === 400);
check('틀린 지금 비밀번호 거부', (await m('/api/admin/password', { method: 'POST', body: { current_password: 'nope', new_password: 'newpass123' } })).status === 400);
const m2 = client('10.1.0.3');
await m2('/api/admin/login', { method: 'POST', body: { login_id: `ay-${sfx}`, password: tmp, branch_code: code } });
check('비밀번호 변경', (await m('/api/admin/password', { method: 'POST', body: { current_password: tmp, new_password: 'newpass123' } })).status === 200);
check('변경한 기기는 유지', (await m(`/api/branch/${code}/info`)).status === 200);
check('다른 기기는 로그아웃', (await m2(`/api/branch/${code}/info`)).status === 401);
check('새 비밀번호로 로그인', (await client('10.1.0.4')('/api/admin/login', { method: 'POST', body: { login_id: `ay-${sfx}`, password: 'newpass123', branch_code: code } })).status === 200);

// 관리자 비밀번호 초기화 → 로그아웃 + 임시 비밀번호
const mid = b.managers[0].id;
r = await sup(`/api/super/managers/${mid}`, { method: 'PUT', body: { reset_password: true } });
check('통합관리자: 비밀번호 초기화', r.status === 200 && r.data.temp_password);
check('초기화 후 그 관리자 로그아웃', (await m(`/api/branch/${code}/info`)).status === 401);
check('임시 비밀번호로 로그인', (await m('/api/admin/login', { method: 'POST', body: { login_id: `ay-${sfx}`, password: r.data.temp_password, branch_code: code } })).status === 200);

// 관리자 사용 중지
check('관리자 사용 중지', (await sup(`/api/super/managers/${mid}`, { method: 'PUT', body: { active: false } })).status === 200);
check('사용 중지된 관리자 401', (await m(`/api/branch/${code}/info`)).status === 401);
check('사용 중지된 관리자 로그인 불가', (await client('10.1.0.5')('/api/admin/login', { method: 'POST', body: { login_id: `ay-${sfx}`, password: r.data.temp_password, branch_code: code } })).status === 401);
await sup(`/api/super/managers/${mid}`, { method: 'PUT', body: { active: true } });

// 관리자 추가
r = await sup('/api/super/managers', { method: 'POST', body: { branch_code: code, login_id: `ay2-${sfx}` } });
check('관리자 추가', r.status === 200 && r.data.temp_password);

// 지점 수정: 이름·구분, 쓰는 구분 삭제 거부(의왕과천점)
check('지점 이름·구분 수정', (await sup(`/api/super/branches/${code}`, { method: 'PUT', body: { name: `안양군포점${sfx}`, areas: ['안양'] } })).status === 200);
const del = await sup('/api/super/branches/uiwang-gwacheon', { method: 'PUT', body: { areas: ['의왕'] } });
check('회원이 쓰는 구분(과천)은 삭제 거부', del.status === 409, del.data.message);

// 지점 비활성화 → 그 지점 관리자·공개 정보 차단, 다시 활성화
const m3 = client('10.1.0.6');
await m3('/api/admin/login', { method: 'POST', body: { login_id: `ay2-${sfx}`, password: r.data.temp_password, branch_code: code } });
check('지점 비활성화', (await sup(`/api/super/branches/${code}`, { method: 'PUT', body: { active: false } })).status === 200);
check('비활성 지점 관리자 로그아웃', (await m3(`/api/branch/${code}/info`)).status === 401);
check('비활성 지점 회원 화면 404', (await m3(`/api/public/branch/${code}`)).status === 404);
check('통합관리자는 비활성 지점도 조회', (await sup(`/api/branch/${code}/info`)).status === 200);
check('다시 활성화', (await sup(`/api/super/branches/${code}`, { method: 'PUT', body: { active: true } })).status === 200);

done();
